import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, PackageCheck, RotateCcw } from "lucide-react";
import PageHero from "@/components/page-hero";
import LoginForm from "@/components/account/login-form";
import { currentSession, isAccountsEnabled } from "@/lib/accounts";
import { formatAddress } from "@/lib/checkout-schema";
import { formatARS } from "@/lib/format";
import { listOrdersByEmail, type OrderRecord } from "@/lib/order-store";
import { seller } from "@/lib/sellers";
import { CORREO_TRACKING_URL, formatShippingCost, SHIPPING_METHOD_LABEL } from "@/lib/shipping";
import { customerLogin, customerLogout } from "./actions";

export const metadata: Metadata = {
  title: "Mi cuenta",
  description: "Tus pedidos FECA y el seguimiento de tus envíos.",
  robots: { index: false, follow: false },
};

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "America/Argentina/Buenos_Aires",
});

function status(order: OrderRecord) {
  if (order.fulfillment) {
    return { icon: PackageCheck, label: "Despachado", tone: "bg-brand text-white" };
  }
  if (order.state === "approved") {
    return { icon: CheckCircle2, label: "Pago aprobado · preparando el envío", tone: "bg-brand-light text-brand-dark" };
  }
  if (order.state === "refunded") {
    return { icon: RotateCcw, label: "Pago devuelto", tone: "bg-muted text-graphite" };
  }
  return { icon: Clock, label: "Pago pendiente", tone: "bg-feather text-graphite" };
}

function OrderCard({ order }: { order: OrderRecord }) {
  const s = status(order);
  const b = order.buyer;
  return (
    <article className="flex flex-col gap-4 rounded-3xl bg-white p-6 shadow-sm sm:p-8" data-testid="account-order">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg uppercase text-ink">Pedido {order.number}</h2>
          <p className="text-sm text-muted-foreground">{dateFormat.format(new Date(order.createdAt))}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold uppercase tracking-wide ${s.tone}`}>
          <s.icon className="h-4 w-4" />
          {s.label}
        </span>
      </header>

      {order.fulfillment && (
        <div className="rounded-2xl bg-feather p-4 text-sm leading-relaxed text-graphite">
          Número de seguimiento:{" "}
          <span className="font-mono text-base font-bold text-ink">{order.fulfillment.trackingNumber}</span>
          <br />
          Seguilo en el{" "}
          <a href={CORREO_TRACKING_URL} target="_blank" rel="noreferrer" className="font-semibold text-brand underline">
            seguimiento de Correo Argentino
          </a>
          .
        </div>
      )}

      <dl className="grid gap-2 text-sm text-graphite">
        {order.lines.map((line) => (
          <div key={line.slug} className="flex justify-between gap-3">
            <dt>{line.quantity} × {line.name} {line.size}</dt>
            <dd className="font-semibold text-ink">{formatARS(line.lineTotal)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3">
          <dt>{SHIPPING_METHOD_LABEL[order.shipping.method]}</dt>
          <dd className="font-semibold text-ink">{formatShippingCost(order.shipping.cost)}</dd>
        </div>
        <div className="flex justify-between gap-3 border-t border-border pt-2">
          <dt className="font-semibold uppercase tracking-wide">Total</dt>
          <dd className="font-display text-lg text-ink">{formatARS(order.total)}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        {b.method === "domicilio"
          ? `Envío a ${formatAddress(b)}, ${b.city} (${b.postalCode}), ${b.province}.`
          : `Retiro en la sucursal ${b.branch} (${b.city}, ${b.province}).`}
      </p>
    </article>
  );
}

export default async function CuentaPage() {
  const enabled = isAccountsEnabled();
  const session = enabled ? await currentSession("cliente") : null;
  const orders = session ? await listOrdersByEmail(session.email) : [];

  return (
    <>
      <PageHero
        eyebrow="Mi cuenta"
        title={session ? "Mis pedidos" : "Entrá a tu cuenta"}
        description={
          session
            ? `Entraste como ${session.email}.`
            : "Sin contraseña: te mandamos un código al email con el que compraste."
        }
      />
      <section className="px-3 pb-20 sm:px-6 lg:px-8">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 sm:px-2 lg:px-0">
          {!enabled ? (
            <div className="rounded-3xl bg-white p-6 text-graphite shadow-sm sm:p-10">
              <p>
                Las cuentas no están disponibles en este momento. Para consultar un pedido escribinos por{" "}
                <a href={`https://wa.me/${seller.whatsapp}`} target="_blank" rel="noreferrer"
                  className="font-semibold text-brand underline">WhatsApp</a>.
              </p>
            </div>
          ) : !session ? (
            <div className="rounded-3xl bg-white p-6 shadow-sm sm:p-10">
              <LoginForm action={customerLogin} doneHref="/cuenta"
                emailHint="Si todavía no tenés cuenta, la creamos con este email." />
            </div>
          ) : (
            <>
              {orders.length === 0 ? (
                <div className="rounded-3xl bg-white p-6 text-graphite shadow-sm sm:p-10">
                  <p>
                    Todavía no tenés pedidos online con este email.{" "}
                    <Link href="/comprar" className="font-semibold text-brand underline">Elegí tu FECA</Link>.
                  </p>
                </div>
              ) : (
                orders.map((order) => <OrderCard key={order.number} order={order} />)
              )}
              <form action={customerLogout} className="flex justify-center">
                <button type="submit" className="text-sm font-semibold text-graphite underline hover:text-brand">
                  Cerrar sesión
                </button>
              </form>
            </>
          )}
        </div>
      </section>
    </>
  );
}
