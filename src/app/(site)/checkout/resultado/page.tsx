import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import PageHero from "@/components/page-hero";
import ClearCart from "@/components/checkout/clear-cart";
import { formatARS } from "@/lib/format";
import { formatAddress } from "@/lib/checkout-schema";
import { isAccountsEnabled } from "@/lib/accounts";
import { isOnlineCheckoutEnabled, syncOrder } from "@/lib/orders";
import { loadOrder, type OrderRecord } from "@/lib/order-store";
import { seller } from "@/lib/sellers";
import { formatShippingCost, SHIPPING_TRANSIT } from "@/lib/shipping";

export const metadata: Metadata = {
  title: "Estado de tu pedido",
  robots: { index: false, follow: false },
};

async function loadState(number: string | undefined, key: string | undefined): Promise<OrderRecord | null> {
  if (!number || !isOnlineCheckoutEnabled()) return null;
  try {
    // El link de vuelta lleva una clave: sin ella no se muestran los datos del comprador.
    const stored = await loadOrder(number);
    if (!stored || (stored.accessKey && stored.accessKey !== key)) return null;
    // Nunca se confía en el `status` de la URL: se consulta la order a Mercado Pago.
    return await syncOrder(number);
  } catch (error) {
    console.error(`[checkout] no se pudo consultar el pedido ${number}`, error);
    return null;
  }
}

export default async function ResultadoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { pedido, k } = await searchParams;
  const order = await loadState(
    typeof pedido === "string" ? pedido : undefined,
    typeof k === "string" ? k : undefined
  );
  const whatsapp = `https://wa.me/${seller.whatsapp}`;

  const view =
    order?.state === "approved"
      ? {
          icon: <CheckCircle2 className="h-10 w-10 text-brand" />,
          title: "¡Pago aprobado!",
          text: `Recibimos tu pago. Te mandamos la confirmación a ${order.buyer.email} y el número de seguimiento cuando despachemos (24/48 h hábiles; Correo demora ${SHIPPING_TRANSIT}).`,
        }
      : order?.state === "pending" || order?.state === "created"
        ? {
            icon: <Clock className="h-10 w-10 text-brand" />,
            title: "Pago pendiente",
            text: "Tu pago todavía no se acreditó (por ejemplo, si elegiste pagar en efectivo). Cuando se acredite te llega un mail y despachamos el pedido.",
          }
        : order
          ? {
              icon: <XCircle className="h-10 w-10 text-destructive" />,
              title: "El pago no se completó",
              text: "Mercado Pago no aprobó el pago. Podés intentar de nuevo con otro medio o coordinar la compra por WhatsApp.",
            }
          : {
              icon: <XCircle className="h-10 w-10 text-muted-foreground" />,
              title: "No encontramos el pedido",
              text: "Si ya pagaste, escribinos por WhatsApp con el comprobante de Mercado Pago y lo resolvemos.",
            };

  return (
    <>
      {order?.state === "approved" && <ClearCart />}
      <PageHero eyebrow={order ? `Pedido ${order.number}` : "Pedido"} title={view.title} />
      <section className="px-3 pb-20 sm:px-6 lg:px-8">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 rounded-3xl bg-white p-6 text-graphite shadow-sm sm:p-10">
          <div className="flex items-start gap-4">
            {view.icon}
            <p className="leading-relaxed" data-testid="checkout-result">{view.text}</p>
          </div>

          {order && (
            <dl className="grid gap-2 border-t border-border pt-5 text-sm">
              {order.lines.map((line) => (
                <div key={line.slug} className="flex justify-between gap-3">
                  <dt>{line.quantity} × {line.name} {line.size}</dt>
                  <dd className="font-semibold text-ink">{formatARS(line.lineTotal)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3">
                <dt>Envío por Correo Argentino ({order.shipping.method})</dt>
                <dd className="font-semibold text-ink">{formatShippingCost(order.shipping.cost)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-border pt-2">
                <dt className="font-semibold uppercase tracking-wide">Total</dt>
                <dd className="font-display text-xl text-ink">{formatARS(order.total)}</dd>
              </div>
              <p className="pt-2 text-xs text-muted-foreground">
                {order.buyer.method === "domicilio"
                  ? `Envío a ${formatAddress(order.buyer)}, ${order.buyer.city} (${order.buyer.postalCode}), ${order.buyer.province}.`
                  : `Retiro en la sucursal ${order.buyer.branch} (${order.buyer.city}, ${order.buyer.province}).`}
              </p>
            </dl>
          )}

          {order?.state === "approved" && isAccountsEnabled() && (
            <p className="rounded-2xl bg-feather p-4 text-sm leading-relaxed">
              {order.account ? "Creamos tu cuenta FECA. " : ""}
              En{" "}
              <Link href="/cuenta" className="font-semibold text-brand underline">Mi cuenta</Link>{" "}
              ves tus pedidos y el número de seguimiento cuando lo despachemos (entrás con un código que te llega al email).
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            {order && order.state !== "approved" && order.state !== "pending" && order.state !== "created" && (
              <Link href="/checkout"
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-6 text-sm font-bold uppercase tracking-[1px] text-white hover:bg-brand-dark">
                Intentar de nuevo
              </Link>
            )}
            <a href={whatsapp} target="_blank" rel="noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-brand px-6 text-sm font-bold uppercase tracking-[1px] text-brand hover:bg-brand-light/60">
              Escribir por WhatsApp
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
