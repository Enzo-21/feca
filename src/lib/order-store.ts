import { MongoServerError } from "mongodb";
import type { CheckoutData } from "@/lib/checkout-schema";
import { collection, isDatabaseConfigured } from "@/lib/db";
import type { PaymentState } from "@/lib/mercadopago";
import type { ShippingMethod, ShippingZone } from "@/lib/shipping";

/**
 * Registro de cada pedido online. Mercado Pago (API de Orders) no guarda datos
 * propios (`metadata` no existe y la descripción de un ítem admite 256 caracteres),
 * así que los datos de envío viven acá y MP solo guarda el número de pedido
 * (`external_reference`).
 *
 * Colecciones de MongoDB (`src/lib/db.ts`): `orders` (`_id` = número de pedido) y
 * `order_claims` (avisos ya mandados, `_id` único: cada mail sale una sola vez).
 */
export type OrderLine = {
  slug: string;
  name: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type OrderRecord = {
  number: string;
  createdAt: string;
  lines: OrderLine[];
  subtotal: number;
  shipping: {
    method: ShippingMethod;
    cost: number;
    zone: ShippingZone;
    weightG: number;
    bandKg: number;
  };
  total: number;
  buyer: CheckoutData;
  mpOrderId?: string;
  state: PaymentState | "created";
  mpPaymentId?: string;
  paymentMethod?: string;
  paidAt?: string;
  updatedAt?: string;
  /** Clave del link de vuelta de Mercado Pago: sin ella, la página de resultado no muestra el pedido. */
  accessKey?: string;
  /** El comprador tildó «Crear mi cuenta» en el checkout. */
  account?: boolean;
  /** Lo carga el dueño en el panel de admin al despachar por MiCorreo. */
  fulfillment?: { status: "shipped"; trackingNumber: string; shippedAt: string };
};

const ORDER_NUMBER = /^FECA-\d{8}-[A-Z0-9]{4}$/;

type OrderDoc = OrderRecord & { _id: string };
type ClaimDoc = { _id: string; at: Date };

export function isOrderStoreConfigured(): boolean {
  return isDatabaseConfigured();
}

function checkNumber(number: string): void {
  if (!ORDER_NUMBER.test(number)) throw new Error(`Número de pedido inválido: ${number}`);
}

const orders = () => collection<OrderDoc>("orders");

export async function saveOrder(record: OrderRecord): Promise<void> {
  checkNumber(record.number);
  await (await orders()).replaceOne({ _id: record.number }, record, { upsert: true });
}

export async function loadOrder(number: string): Promise<OrderRecord | null> {
  if (!ORDER_NUMBER.test(number)) return null;
  return (await orders()).findOne({ _id: number }, { projection: { _id: 0 } });
}

/** Pedidos que el comprador ve en «Mi cuenta» (sin los que nunca llegaron a pagarse). */
export async function listOrdersByEmail(email: string): Promise<OrderRecord[]> {
  return (await orders())
    .find(
      { "buyer.email": email, state: { $in: ["approved", "pending", "refunded"] } },
      { projection: { _id: 0 }, sort: { createdAt: -1 }, limit: 50 }
    )
    .toArray();
}

export type AdminOrderFilter = "por-despachar" | "despachados" | "todos";

export async function listOrdersForAdmin(filter: AdminOrderFilter): Promise<OrderRecord[]> {
  const query =
    filter === "por-despachar"
      ? { state: "approved" as const, fulfillment: { $exists: false } }
      : filter === "despachados"
        ? { fulfillment: { $exists: true } }
        : { state: { $ne: "created" as const } };
  return (await orders())
    .find(query, { projection: { _id: 0 }, sort: { createdAt: -1 }, limit: 200 })
    .toArray();
}

export async function markOrderShipped(number: string, trackingNumber: string): Promise<OrderRecord | null> {
  checkNumber(number);
  const now = new Date().toISOString();
  return (await orders()).findOneAndUpdate(
    { _id: number, state: "approved" },
    { $set: { fulfillment: { status: "shipped", trackingNumber, shippedAt: now }, updatedAt: now } },
    { returnDocument: "after", projection: { _id: 0 } }
  );
}

/**
 * Marca un aviso como enviado una sola vez (el webhook y la página de resultado
 * pueden llegar a la vez). Devuelve `true` solo para quien lo reclama primero.
 */
export async function claimOnce(number: string, what: string): Promise<boolean> {
  checkNumber(number);
  const claims = await collection<ClaimDoc>("order_claims");
  try {
    await claims.insertOne({ _id: `${number}:${what}`, at: new Date() });
    return true;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) return false;
    throw error;
  }
}

/** Libera un aviso reclamado cuyo envío falló, para que se reintente. */
export async function releaseClaim(number: string, what: string): Promise<void> {
  const claims = await collection<ClaimDoc>("order_claims");
  await claims.deleteOne({ _id: `${number}:${what}` });
}

/** Número de pedido `FECA-AAAAMMDD-XXXX` (fecha de Argentina). */
export function newOrderNumber(now = new Date()): string {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(now)
    .replaceAll("-", "");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const suffix = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
  return `FECA-${date}-${suffix}`;
}
