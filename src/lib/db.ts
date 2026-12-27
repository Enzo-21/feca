import { MongoClient, type Collection, type Db, type Document } from "mongodb";

/**
 * MongoDB Atlas (proyecto `feca`, cluster `feca-cluster`, AWS São Paulo).
 * `MONGODB_URI` + `MONGODB_DB` (`feca_test` en local, `feca` en producción).
 * Sin `MONGODB_URI` el pago online y las cuentas quedan apagados.
 */
export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI);
}

// Un solo cliente por proceso (y por recarga de `next dev`): el driver maneja el pool.
const globalForMongo = globalThis as typeof globalThis & { __fecaDb?: Promise<Db> };

/** Índices: se crean una vez por proceso (`createIndex` no hace nada si ya existen). */
async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("orders").createIndex({ "buyer.email": 1, createdAt: -1 }),
    db.collection("orders").createIndex({ state: 1, createdAt: -1 }),
    // TTL: Mongo borra solos los códigos, sesiones y contadores vencidos.
    db.collection("login_codes").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("rate_limits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

function database(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI no está configurado");
  globalForMongo.__fecaDb ??= new MongoClient(uri, {
    appName: "feca-web",
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 8000,
  })
    .connect()
    .then(async (client) => {
      const db = client.db(process.env.MONGODB_DB || "feca");
      await ensureIndexes(db);
      return db;
    })
    .catch((error: unknown) => {
      globalForMongo.__fecaDb = undefined;
      throw error;
    });
  return globalForMongo.__fecaDb;
}

export async function collection<T extends Document>(name: string): Promise<Collection<T>> {
  return (await database()).collection<T>(name);
}
