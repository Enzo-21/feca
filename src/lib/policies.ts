import { formatARS } from "@/lib/format";
import { FREE_SHIPPING_FROM, SHIPPING_TRANSIT } from "@/lib/shipping";

/**
 * Políticas de compra: fuente única de lo que se le promete al comprador. Las usan
 * `/comprar` (resumen) y `/terminos` (texto completo); más adelante, también los datos
 * estructurados para Google (Merchant Center exige que coincidan con el sitio).
 *
 * Decisiones del dueño (2026-12-23, ver `docs/plan-checkout-mercadopago.md`, D9): el
 * arrepentimiento exige el envase cerrado y el envío de la devolución lo paga FECA,
 * como manda el art. 34 de la Ley 24.240. Revisar con el contador junto con D8.
 */

/** Días corridos para arrepentirse de una compra a distancia (Ley 24.240, art. 34). */
export const RETURN_WINDOW_DAYS = 10;

export const returnPolicy = {
  title: "Cambios y devoluciones",
  summary: `Tenés ${RETURN_WINDOW_DAYS} días para arrepentirte con el envase cerrado; el envío de la devolución corre por nuestra cuenta.`,
  paragraphs: [
    "Si el producto llega en mal estado o no coincide con lo que pediste, escribinos: lo cambiamos o te devolvemos el dinero, y el envío corre por nuestra cuenta.",
    `Además, en las compras a distancia tenés ${RETURN_WINDOW_DAYS} días corridos desde que recibís el pedido para arrepentirte, sin dar motivos (art. 34 de la Ley 24.240). Por tratarse de un suplemento dietario, el envase tiene que estar cerrado y con el precinto intacto. El envío de la devolución corre por nuestra cuenta y te reintegramos el total por el mismo medio de pago.`,
    "Para iniciar un cambio o una devolución, escribinos por WhatsApp con tu número de pedido.",
  ],
};

export const shippingPolicy = {
  title: "Envíos",
  summary: `Despachamos en 24/48 h con seguimiento. Gratis desde ${formatARS(FREE_SHIPPING_FROM)}.`,
  paragraphs: [
    `Enviamos a todo el país por Correo Argentino (PAQ.AR Clásico, ${SHIPPING_TRANSIT} desde el despacho), a domicilio o para retirar en una sucursal. Despachamos en 24/48 h hábiles y te mandamos el número de seguimiento por mail.`,
    `El costo depende del destino y se muestra antes de pagar. Las compras desde ${formatARS(FREE_SHIPPING_FROM)} tienen envío gratis.`,
  ],
};

export const paymentPolicy = {
  title: "Precios y pagos",
  paragraphs: [
    "Los precios se expresan en pesos argentinos y pueden actualizarse sin aviso previo. El precio vigente es el que ves al confirmar el pedido.",
    "Podés pagar online con Mercado Pago (tarjetas, cuotas, dinero en cuenta o efectivo) o coordinar la compra por WhatsApp. El precio es el mismo con cualquier medio de pago.",
  ],
};
