"use client";

import { useActionState, useEffect } from "react";
import { Loader2, Truck } from "lucide-react";
import { markShipped, type ShipState } from "@/app/admin/actions";

/** Carga el número de seguimiento de MiCorreo y le avisa al comprador por mail. */
export default function ShipForm({ number, current }: { number: string; current?: string }) {
  const [state, action, pending] = useActionState<ShipState, FormData>(markShipped, {});
  useEffect(() => {
    if (!state.shipped) return;
    // Recarga completa (pasa por el rewrite del subdominio) con el aviso arriba del panel.
    const url = new URL(window.location.href);
    url.searchParams.set("despachado", number);
    window.location.assign(url);
  }, [state, number]);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="number" value={number} />
      <label htmlFor={`tracking-${number}`} className="text-xs font-bold uppercase tracking-[2px] text-muted-foreground">
        {current ? "Corregir número de seguimiento" : "Número de seguimiento (MiCorreo)"}
      </label>
      <div className="flex flex-wrap gap-2">
        <input id={`tracking-${number}`} name="tracking" required defaultValue={current} autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-white px-3 font-mono text-sm uppercase text-ink outline-none focus-visible:border-brand" />
        <button type="submit" disabled={pending || state.shipped}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-xs font-bold uppercase tracking-[1px] text-white hover:bg-brand-dark disabled:opacity-60">
          {pending || state.shipped ? <Loader2 className="h-4 w-4 animate-spin" /> : <Truck className="h-4 w-4" />}
          {current ? "Guardar y reavisar" : "Despachado: avisar"}
        </button>
      </div>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.ok && <p role="status" className="text-sm text-brand-dark">{state.ok}</p>}
    </form>
  );
}
