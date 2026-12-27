import type { NextRequest } from "next/server";
import { isDatabaseConfigured } from "@/lib/db";
import { addressDetails, isPlacesConfigured, suggestAddresses } from "@/lib/places";
import { isIpRateLimited } from "@/lib/rate-limit";

/**
 * Buscador de direcciones del checkout (`src/lib/places.ts`):
 * - `?q=<texto>&s=<sesión>` → sugerencias;
 * - `?id=<placeId>&s=<sesión>` → los campos de la dirección elegida.
 * Cada consulta a Google cuesta: se limita por IP (sin base de datos, en local, no).
 */
const LIMIT = { name: "places", limit: 150, windowMs: 15 * 60 * 1000 };
const SESSION = /^[A-Za-z0-9_-]{8,64}$/;
const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: NextRequest) {
  if (!isPlacesConfigured()) return json({ error: "no disponible" }, 503);

  const params = request.nextUrl.searchParams;
  const session = params.get("s") ?? "";
  const query = (params.get("q") ?? "").trim();
  const id = params.get("id") ?? "";
  if (!SESSION.test(session)) return json({ error: "sesión inválida" }, 400);
  if (id ? !PLACE_ID.test(id) : query.length < 3 || query.length > 120) {
    return json({ error: "consulta inválida" }, 400);
  }
  if (isDatabaseConfigured() && (await isIpRateLimited(LIMIT))) {
    return json({ error: "demasiadas consultas" }, 429);
  }

  try {
    return id
      ? json({ address: await addressDetails(id, session) })
      : json({ suggestions: await suggestAddresses(query, session) });
  } catch (error) {
    console.error("[direcciones] falló la consulta a Google", error);
    return json({ error: "no se pudo buscar" }, 502);
  }
}
