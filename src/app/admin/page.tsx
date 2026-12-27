import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import ShipForm from "@/components/admin/ship-form";
import LogoutButton from "@/components/account/logout-button";
import { currentSession } from "@/lib/accounts";
import { formatARS } from "@/lib/format";
import { miCorreoFields } from "@/lib/order-email";
import { listOrdersForAdmin, loadOrder, type AdminOrderFilter, type OrderRecord } from "@/lib/order-store";
import { adminLogout } from "./actions";

export const metadata: Metadata = { title: { absolute: "Pedidos | Panel FECA" } };

const FILTERS: { value: AdminOrderFilter; label: string }[] = [
  { value: "por-despachar", label: "Por despachar" },
  { value: "despachados", label: "Despachados" },
  { value: "todos", label: "Todos" },
];

const STATE_LABEL: Record<OrderRecord["state"], string> = {
  created: "Sin pagar",
  pending: "Pago pendiente",
  approved: "Pagado",
  rejected: "Rechazado",
  refunded: "Devuelto",
};

const dateTime = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

function AdminOrder({ order }: { order: OrderRecord }) {
  return (
    <article className="flex flex-col gap-5 rounded-3xl bg-white p-6 shadow-sm" data-testid="admin-order">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="font-display text-lg uppercase text-ink">{order.number}</h2>
          <p className="text-sm text-muted-foreground">
            {dateTime.format(new Date(order.createdAt))} · {order.buyer.name} · {order.buyer.email}
          </p>
        </div>
        <p className="text-sm font-semibold text-ink">
          {STATE_LABEL[order.state]}
          {order.fulfillment ? ` · despachado ${order.fulfillment.trackingNumber}` : ""} · {formatARS(order.total)}
        </p>
      </header>

      <div className="grid gap-5 md:grid-cols-3">
        {miCorreoFields(order).map(({ section, rows }) => (
          <section key={section} className="flex flex-col gap-2">
            <h3 className="text-xs font-bold uppercase tracking-[2px] text-muted-foreground">{section}</h3>
            <dl className="flex flex-col gap-1.5 text-sm">
              {rows.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="select-all font-semibold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      <p className="text-sm text-graphite">
        {order.lines.map((line) => `${line.quantity} × ${line.name} ${line.size}`).join(" · ")}
        {order.paymentMethod ? ` — ${order.paymentMethod}` : ""}
      </p>

      {order.state === "approved" && (
        <ShipForm number={order.number} current={order.fulfillment?.trackingNumber} />
      )}
    </article>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await currentSession("admin");
  if (!session) redirect("/ingresar");

  const { estado, despachado } = await searchParams;
  const filter = FILTERS.find((f) => f.value === estado)?.value ?? "por-despachar";
  const orders = await listOrdersForAdmin(filter);
  // Aviso después de marcar un pedido como despachado (lo pone ShipForm al recargar).
  const shipped = typeof despachado === "string" ? await loadOrder(despachado) : null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl uppercase text-ink">Pedidos online</h1>
        <p className="flex items-center gap-3 text-sm text-muted-foreground">
          {session.email}
          <LogoutButton action={adminLogout} href="/ingresar"
            className="font-semibold text-graphite underline hover:text-brand">Salir</LogoutButton>
        </p>
      </div>

      {shipped?.fulfillment && (
        <p role="status" data-testid="shipped-notice"
          className="rounded-3xl border border-brand/30 bg-brand-light/40 p-5 text-sm text-graphite">
          <strong className="font-semibold text-ink">Pedido {shipped.number} despachado</strong> con el
          seguimiento <span className="font-mono font-semibold text-ink">{shipped.fulfillment.trackingNumber}</span>.
          Le avisamos a {shipped.buyer.email}.{" "}
          <Link href="/?estado=despachados" className="font-semibold text-brand underline">Ver despachados</Link>
        </p>
      )}

      <nav className="flex flex-wrap gap-2" aria-label="Filtrar pedidos">
        {FILTERS.map((f) => (
          <a key={f.value} href={`/?estado=${f.value}`}
            aria-current={f.value === filter ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-wide ${
              f.value === filter ? "bg-brand text-white" : "bg-white text-graphite hover:text-brand"
            }`}>
            {f.label}
          </a>
        ))}
      </nav>

      {orders.length === 0 ? (
        <p className="rounded-3xl bg-white p-6 text-graphite shadow-sm">No hay pedidos en esta lista.</p>
      ) : (
        orders.map((order) => <AdminOrder key={order.number} order={order} />)
      )}
    </>
  );
}
