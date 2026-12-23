import { formatAddress } from "@/lib/checkout-schema";
import { formatARS } from "@/lib/format";
import { emailHtml, sendMail } from "@/lib/mail";
import { claimOnce, releaseClaim, type OrderRecord } from "@/lib/order-store";
import { seller } from "@/lib/sellers";
import {
  CORREO_TRACKING_URL,
  formatShippingCost,
  PROVINCE_CODE,
  SHIPPING_METHOD_LABEL,
  SHIPPING_TRANSIT,
} from "@/lib/shipping";
import { ADMIN_URL, SITE_URL } from "@/lib/site";

/**
 * Avisos de cada pedido (mails con `src/lib/mail.ts`):
 * - pago aprobado → al dueño (`ORDER_NOTIFY_EMAIL`), con los datos para MiCorreo y
 *   Reply-To al comprador, y al comprador, con la confirmación;
 * - despachado (desde el panel de admin) → al comprador, con el número de seguimiento.
 * Cada aviso sale una sola vez (`claimOnce`).
 */
function kg(grams: number): string {
  return (grams / 1000).toLocaleString("es-AR", { maximumFractionDigits: 2 });
}

const ACCOUNT_URL = `${SITE_URL}/cuenta`;

/**
 * Los datos del pedido en el mismo orden que el formulario «Nuevo envío →
 * Individual» de MiCorreo, para copiarlos tal cual (mail al dueño y panel de admin).
 */
export function miCorreoFields(order: OrderRecord): { section: string; rows: [string, string][] }[] {
  const b = order.buyer;
  const destination: [string, string][] =
    b.method === "domicilio"
      ? [
          ["Tipo de entrega", "Entrega en Domicilio"],
          ["CP (CPA)", b.postalCode],
          ["Nombre y apellido", b.name],
          ["Correo electrónico", b.email],
          ["Provincia", `${b.province} (${PROVINCE_CODE[b.province]})`],
          ["Cód. Área (sin 0)", b.areaCode],
          ["Celular", b.phone],
          ["Localidad", b.city],
          ["Dirección (calle, altura, piso y dpto.)", formatAddress(b)],
          ["Observaciones", b.notes || "—"],
        ]
      : [
          ["Tipo de entrega", "Entrega en Sucursal"],
          ["Nombre y apellido", b.name],
          ["Provincia", `${b.province} (${PROVINCE_CODE[b.province]})`],
          ["Sucursal de destino", b.branch],
          ["Localidad y CP del comprador", `${b.city}, CP ${b.postalCode}`],
          ["Correo electrónico", b.email],
          ["Cód. Área (sin 0)", b.areaCode],
          ["Celular", b.phone],
        ];
  return [
    {
      section: "Paquete",
      rows: [
        ["Peso (kg)", `cargá el peso real (cotizado con ${kg(order.shipping.weightG)} kg neto)`],
        ["Valor del contenido ($)", String(order.subtotal)],
      ],
    },
    { section: "Destino", rows: destination },
    {
      section: "Servicio",
      rows: [["PAQ.AR Clásico", `${SHIPPING_TRANSIT} — cobrado al cliente: ${formatShippingCost(order.shipping.cost)}`]],
    },
  ];
}

function productLines(order: OrderRecord): string[] {
  return order.lines.map(
    (line) => `${line.quantity} × ${line.name} ${line.size} — ${formatARS(line.lineTotal)}`
  );
}

export function ownerEmail(order: OrderRecord): { subject: string; text: string } {
  const text = [
    `Pedido ${order.number} — PAGADO con Mercado Pago`,
    ``,
    `Para despacharlo: ${ADMIN_URL} (ahí cargás el número de seguimiento y le avisamos al comprador).`,
    ``,
    `== Para cargar en MiCorreo (Nuevo envío → Individual) ==`,
    ...miCorreoFields(order).flatMap(({ section, rows }) => [
      ``,
      section,
      ...rows.map(([label, value]) => `${label}: ${value}`),
    ]),
    ``,
    `== Productos ==`,
    ...productLines(order),
    `Envío (${SHIPPING_METHOD_LABEL[order.shipping.method].toLowerCase()}): ${formatShippingCost(order.shipping.cost)}`,
    `Total cobrado: ${formatARS(order.total)}`,
    ``,
    `Mercado Pago: order ${order.mpOrderId ?? "—"}, pago ${order.mpPaymentId ?? "—"}${
      order.paymentMethod ? ` (${order.paymentMethod})` : ""
    }`,
    `Respondé este mail para escribirle al comprador.`,
  ].join("\n");

  return { subject: `Nuevo pedido pagado ${order.number} — ${formatARS(order.total)}`, text };
}

function destinationText(order: OrderRecord): string {
  const b = order.buyer;
  return b.method === "domicilio"
    ? `a ${formatAddress(b)}, ${b.city} (${b.postalCode}), ${b.province}`
    : `para retirar en la sucursal ${b.branch} (${b.city}, ${b.province})`;
}

function totalsRows(order: OrderRecord): [string, string][] {
  return [
    ...order.lines.map(
      (line): [string, string] => [`${line.quantity} × ${line.name} ${line.size}`, formatARS(line.lineTotal)]
    ),
    ["Envío por Correo Argentino", formatShippingCost(order.shipping.cost)],
    ["Total", formatARS(order.total)],
  ];
}

export function buyerEmail(order: OrderRecord): { subject: string; text: string; html: string } {
  const firstName = order.buyer.name.split(" ")[0];
  const account = order.account
    ? `Creamos tu cuenta FECA: entrá a ${ACCOUNT_URL} con tu email para ver tus pedidos y el seguimiento.`
    : `Podés ver tus pedidos y el seguimiento en ${ACCOUNT_URL} (entrás con tu email).`;
  const shipping = `Lo despachamos por Correo Argentino ${destinationText(order)}. Demora ${SHIPPING_TRANSIT} desde el despacho; te mandamos el número de seguimiento apenas lo despachemos.`;
  const help = `Si ves un error en los datos de envío, respondé este mail o escribinos por WhatsApp: https://wa.me/${seller.whatsapp}`;
  const text = [
    `¡Hola, ${firstName}! Recibimos el pago de tu pedido ${order.number}.`,
    ``,
    ...productLines(order),
    `Envío por Correo Argentino: ${formatShippingCost(order.shipping.cost)}`,
    `Total: ${formatARS(order.total)}`,
    ``,
    shipping,
    ``,
    account,
    ``,
    help,
    ``,
    `Gracias por elegir FECA.`,
  ].join("\n");
  const html = emailHtml({
    preview: `Recibimos el pago de tu pedido ${order.number}.`,
    title: `¡Gracias, ${firstName}! Tu pedido está confirmado`,
    paragraphs: [`Recibimos el pago de tu pedido ${order.number}.`, shipping, account, help],
    rows: totalsRows(order),
    button: { label: "Ver mis pedidos", href: ACCOUNT_URL },
  });
  return { subject: `Tu pedido FECA ${order.number} está confirmado`, text, html };
}

export function shippedEmail(order: OrderRecord): { subject: string; text: string; html: string } {
  const tracking = order.fulfillment?.trackingNumber ?? "";
  const firstName = order.buyer.name.split(" ")[0];
  const intro = `Despachamos tu pedido ${order.number} por Correo Argentino ${destinationText(order)}.`;
  const how = `Tu número de seguimiento es ${tracking}. Podés seguirlo en ${CORREO_TRACKING_URL} (demora ${SHIPPING_TRANSIT}).`;
  const notice =
    order.buyer.method === "sucursal"
      ? "Cuando llegue a la sucursal, Correo te avisa por SMS o mail. Para retirarlo llevá tu DNI."
      : "Correo te avisa por SMS o mail antes de la entrega.";
  const text = [
    `¡Hola, ${firstName}! ${intro}`,
    ``,
    how,
    notice,
    ``,
    `También lo ves en ${ACCOUNT_URL}.`,
    ``,
    `Gracias por elegir FECA.`,
  ].join("\n");
  const html = emailHtml({
    preview: `Tu pedido ${order.number} está en camino. Seguimiento: ${tracking}`,
    title: "Tu pedido está en camino",
    paragraphs: [intro, how, notice],
    code: tracking,
    button: { label: "Seguir mi envío", href: CORREO_TRACKING_URL },
  });
  return { subject: `Tu pedido FECA ${order.number} está en camino`, text, html };
}

/** Manda los dos avisos de un pedido pagado, una sola vez por pedido. */
export async function notifyOrderPaid(order: OrderRecord): Promise<void> {
  if (!(await claimOnce(order.number, "notified"))) return;
  try {
    await sendPaidMails(order);
  } catch (error) {
    await releaseClaim(order.number, "notified");
    throw error;
  }
}

async function sendPaidMails(order: OrderRecord): Promise<void> {
  const owner = ownerEmail(order);
  const ownerTo = process.env.ORDER_NOTIFY_EMAIL;
  if (ownerTo) {
    await sendMail({
      to: ownerTo,
      ...owner,
      replyTo: order.buyer.email,
      idempotencyKey: `pedido-${order.number}-dueno`,
    });
  } else {
    console.warn(`[pedidos] ${owner.subject}: falta ORDER_NOTIFY_EMAIL para avisarle al dueño`);
  }
  await sendMail({
    to: order.buyer.email,
    ...buyerEmail(order),
    idempotencyKey: `pedido-${order.number}-comprador`,
  });
}

/** Avisa al comprador que su pedido salió (una vez por número de seguimiento). */
export async function notifyOrderShipped(order: OrderRecord): Promise<void> {
  const tracking = order.fulfillment?.trackingNumber;
  if (!tracking) return;
  const what = `shipped-${tracking}`;
  if (!(await claimOnce(order.number, what))) return;
  try {
    await sendMail({
      to: order.buyer.email,
      ...shippedEmail(order),
      idempotencyKey: `pedido-${order.number}-despacho-${tracking}`,
    });
  } catch (error) {
    await releaseClaim(order.number, what);
    throw error;
  }
}
