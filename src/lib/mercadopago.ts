import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Cliente mínimo de Mercado Pago (Checkout Pro vía API de Orders), con `fetch` y sin
 * SDK. Solo servidor: usa `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET`.
 *
 * Probado contra la API el 2026-12-22 con credenciales de prueba:
 * - `POST /v1/orders` con `type: "online"` devuelve `checkout_url` (la página de pago).
 * - El esquema es estricto: NO acepta `metadata`, `notification_url` ni
 *   `statement_descriptor`; la descripción de cada ítem admite hasta 256 caracteres y
 *   `external_reference` hasta 64. Si se manda `shipment`, la respuesta no trae
 *   `checkout_url`. Por eso los datos de envío se guardan aparte (`order-store.ts`).
 * - La URL de notificación es la configurada en el panel de la aplicación (evento Order).
 */
const API = "https://api.mercadopago.com";

export function isMercadoPagoConfigured(): boolean {
  return Boolean(process.env.MP_ACCESS_TOKEN);
}

export type MpOrderItem = {
  title: string;
  unit_price: string;
  quantity: number;
  description?: string;
  external_code?: string;
  picture_url?: string;
};

export type MpPayment = {
  id: string;
  status?: string;
  status_detail?: string;
  amount?: string;
  paid_amount?: string;
  payment_method?: { id?: string; type?: string; installments?: number };
};

export type MpOrder = {
  id: string;
  status: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string;
  total_paid_amount?: string;
  checkout_url?: string;
  user_id?: string;
  items?: MpOrderItem[];
  transactions?: { payments?: MpPayment[] };
};

export class MercadoPagoError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown
  ) {
    super(message);
    this.name = "MercadoPagoError";
  }
}

async function call<T>(path: string, init: RequestInit & { idempotencyKey?: string }): Promise<T> {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) throw new MercadoPagoError("Falta MP_ACCESS_TOKEN", 500, null);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  if (init.body) headers["Content-Type"] = "application/json";
  if (init.idempotencyKey) headers["X-Idempotency-Key"] = init.idempotencyKey;
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!response.ok) {
    throw new MercadoPagoError(`Mercado Pago respondió ${response.status} en ${path}`, response.status, body);
  }
  return body as T;
}

export function createOrder(
  body: {
    total_amount: string;
    external_reference: string;
    items: MpOrderItem[];
    payer: { email: string; first_name?: string; last_name?: string };
    description?: string;
    expiration_time?: string;
    config: {
      online: {
        success_url: string;
        failure_url: string;
        pending_url: string;
        auto_return: "approved" | "all";
      };
    };
  },
  idempotencyKey: string
): Promise<MpOrder> {
  return call<MpOrder>("/v1/orders", {
    method: "POST",
    body: JSON.stringify({ type: "online", processing_mode: "manual", ...body }),
    idempotencyKey,
  });
}

export function getOrder(orderId: string): Promise<MpOrder> {
  if (!/^[A-Za-z0-9]+$/.test(orderId)) {
    return Promise.reject(new MercadoPagoError("id de order inválido", 400, null));
  }
  return call<MpOrder>(`/v1/orders/${orderId}`, { method: "GET" });
}

/** Estado del pedido para nuestra web, a partir del estado de la order de MP. */
export type PaymentState = "approved" | "pending" | "rejected" | "refunded";

export function paymentState(order: Pick<MpOrder, "status" | "status_detail">): PaymentState {
  switch (order.status) {
    case "processed":
      // accredited (o partially_refunded: igual hay que despachar lo que quedó cobrado)
      return "approved";
    case "refunded":
    case "charged_back":
      return "refunded";
    case "failed":
    case "canceled":
    case "cancelled":
    case "expired":
      return "rejected";
    default:
      // created, action_required, processing, …: todavía sin acreditar
      return "pending";
  }
}

/**
 * Verifica el header `x-signature` de un webhook (`ts=…,v1=…`): HMAC-SHA256 en hex,
 * con la clave secreta de la aplicación, sobre el manifiesto
 * `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`. Si `data.id` es alfanumérico,
 * MP lo firma en minúsculas; por las dudas se aceptan ambas formas.
 */
export function verifyWebhookSignature({
  signature,
  requestId,
  dataId,
  secret = process.env.MP_WEBHOOK_SECRET,
  maxAgeMs = 10 * 60 * 1000,
  now = Date.now(),
}: {
  signature: string | null;
  requestId: string | null;
  dataId: string | null;
  secret?: string;
  maxAgeMs?: number;
  now?: number;
}): boolean {
  if (!signature || !secret || !dataId) return false;
  const parts = Object.fromEntries(
    signature.split(",").map((part) => {
      const [key, ...rest] = part.split("=");
      return [key.trim(), rest.join("=").trim()];
    })
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  const tsMs = Number(ts) < 1e12 ? Number(ts) * 1000 : Number(ts);
  if (!Number.isFinite(tsMs) || Math.abs(now - tsMs) > maxAgeMs) return false;

  const expected = Buffer.from(v1.toLowerCase(), "hex");
  const candidates = new Set([dataId.toLowerCase(), dataId]);
  for (const id of candidates) {
    let manifest = `id:${id};`;
    if (requestId) manifest += `request-id:${requestId};`;
    manifest += `ts:${ts};`;
    const digest = createHmac("sha256", secret).update(manifest).digest();
    if (digest.length === expected.length && timingSafeEqual(digest, expected)) return true;
  }
  return false;
}
