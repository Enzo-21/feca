import type { NextRequest } from "next/server";
import { getOrder, MercadoPagoError, verifyWebhookSignature } from "@/lib/mercadopago";
import { isOnlineCheckoutEnabled, syncOrder } from "@/lib/orders";

/**
 * Webhook de Mercado Pago (evento «Order», configurado en el panel de la aplicación).
 * Verifica la firma `x-signature`, consulta la order a la API y sincroniza el pedido.
 * Responde 200 aunque la order no sea nuestra (para que MP no reintente) y 500 si
 * algo falló de nuestro lado (MP reintenta).
 */
export async function POST(request: NextRequest) {
  if (!isOnlineCheckoutEnabled()) return new Response(null, { status: 503 });

  const params = request.nextUrl.searchParams;
  let body: { type?: string; data?: { id?: string } } = {};
  try {
    body = await request.json();
  } catch {
    // MP puede mandar el id solo en la query
  }
  const dataId = params.get("data.id") ?? body.data?.id ?? null;
  const type = params.get("type") ?? body.type ?? "";

  const valid = verifyWebhookSignature({
    signature: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId,
  });
  if (!valid) {
    console.warn(`[mercadopago] webhook con firma inválida (type=${type}, id=${dataId})`);
    return new Response(null, { status: 401 });
  }

  if (type !== "order" || !dataId) return new Response(null, { status: 200 });

  try {
    const mpOrder = await getOrder(dataId);
    const number = mpOrder.external_reference;
    if (!number) return new Response(null, { status: 200 });
    const record = await syncOrder(number);
    console.info(`[mercadopago] webhook ${dataId} → ${number}: ${record?.state ?? "pedido desconocido"}`);
    return new Response(null, { status: 200 });
  } catch (error) {
    if (error instanceof MercadoPagoError && error.status === 404) {
      return new Response(null, { status: 200 });
    }
    console.error("[mercadopago] error procesando el webhook", error);
    return new Response(null, { status: 500 });
  }
}
