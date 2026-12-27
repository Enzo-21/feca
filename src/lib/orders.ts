import type { CheckoutData } from "@/lib/checkout-schema";
import { getOrder, isMercadoPagoConfigured, paymentState, type MpOrder } from "@/lib/mercadopago";
import { notifyOrderPaid } from "@/lib/order-email";
import { isOrderStoreConfigured, loadOrder, saveOrder, type OrderLine, type OrderRecord } from "@/lib/order-store";
import { getProduct } from "@/lib/products";
import { quoteShipping, type ShippingItem, type ShippingQuote } from "@/lib/shipping";

/** El pago online aparece solo si están las credenciales de MP y dónde guardar los pedidos. */
export function isOnlineCheckoutEnabled(): boolean {
  return isMercadoPagoConfigured() && isOrderStoreConfigured();
}

/** Líneas y totales recalculados en el servidor (nunca con montos del navegador). */
export function priceOrder(
  items: ShippingItem[],
  buyer: Pick<CheckoutData, "province" | "postalCode" | "method">
): { lines: OrderLine[]; subtotal: number; quote: ShippingQuote | null } {
  const lines: OrderLine[] = items.flatMap((item) => {
    const product = getProduct(item.slug);
    if (!product) return [];
    return [
      {
        slug: product.slug,
        name: product.name,
        size: product.size,
        quantity: item.quantity,
        unitPrice: product.price,
        lineTotal: product.price * item.quantity,
      },
    ];
  });
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const quote = quoteShipping({ province: buyer.province, postalCode: buyer.postalCode, items });
  return { lines, subtotal, quote };
}

function describePayment(order: MpOrder): { id?: string; method?: string } {
  const payment = order.transactions?.payments?.find((p) => p.status === "processed") ??
    order.transactions?.payments?.[0];
  if (!payment) return {};
  const pm = payment.payment_method;
  const method = pm
    ? [pm.id, pm.type, pm.installments && pm.installments > 1 ? `${pm.installments} cuotas` : ""]
        .filter(Boolean)
        .join(" · ")
    : undefined;
  return { id: payment.id, method };
}

/**
 * Consulta la order en Mercado Pago (nunca confía en lo que trae la URL o el
 * webhook), actualiza el registro y, si quedó pagada, manda los avisos una sola vez.
 */
export async function syncOrder(number: string): Promise<OrderRecord | null> {
  const record = await loadOrder(number);
  if (!record?.mpOrderId) return record;
  const mpOrder = await getOrder(record.mpOrderId);
  if (mpOrder.external_reference !== record.number) {
    throw new Error(`La order ${mpOrder.id} no corresponde al pedido ${record.number}`);
  }
  const state = paymentState(mpOrder);
  const payment = describePayment(mpOrder);
  const updated: OrderRecord = {
    ...record,
    state,
    mpPaymentId: payment.id ?? record.mpPaymentId,
    paymentMethod: payment.method ?? record.paymentMethod,
    paidAt: state === "approved" ? (record.paidAt ?? new Date().toISOString()) : record.paidAt,
    updatedAt: new Date().toISOString(),
  };
  if (updated.state !== record.state || updated.mpPaymentId !== record.mpPaymentId) {
    await saveOrder(updated);
  }
  if (state === "approved") {
    // Si el mail falla, el aviso queda libre y se reintenta en la próxima consulta.
    await notifyOrderPaid(updated).catch((error: unknown) =>
      console.error(`[pedidos] no se pudieron mandar los avisos de ${record.number}`, error)
    );
  }
  return updated;
}
