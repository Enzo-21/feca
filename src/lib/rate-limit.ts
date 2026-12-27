import { headers } from "next/headers";
import { collection } from "@/lib/db";

/**
 * Límite de pedidos por IP con ventana fija, guardado en la colección `rate_limits`
 * (se vence sola: índice TTL en `src/lib/db.ts`). Lo usan los códigos de ingreso
 * (`src/lib/accounts.ts`) y el buscador de direcciones (`src/lib/places.ts`).
 */
export type RateRule = { name: string; limit: number; windowMs: number };

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

type RateDoc = { _id: string; count: number; expiresAt: Date };

export async function isIpRateLimited(rule: RateRule): Promise<boolean> {
  const now = new Date();
  const limits = await collection<RateDoc>("rate_limits");
  const live = { $gt: ["$expiresAt", now] };
  const doc = await limits.findOneAndUpdate(
    { _id: `${rule.name}:${await clientIp()}` },
    [
      {
        $set: {
          count: { $cond: [live, { $add: ["$count", 1] }, 1] },
          expiresAt: { $cond: [live, "$expiresAt", new Date(now.getTime() + rule.windowMs)] },
        },
      },
    ],
    { upsert: true, returnDocument: "after" }
  );
  return (doc?.count ?? 0) > rule.limit;
}
