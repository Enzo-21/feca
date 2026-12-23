"use server";

import { currentSession, endSession } from "@/lib/accounts";
import { runLoginStep, type LoginState } from "@/lib/login-step";
import { notifyOrderShipped } from "@/lib/order-email";
import { markOrderShipped } from "@/lib/order-store";

// En el subdominio admin, `/` es el panel y `/ingresar` el ingreso (next.config.ts). Las
// acciones no redirigen: el navegador recarga la página para que se aplique el rewrite.
export async function adminLogin(_prev: LoginState, formData: FormData): Promise<LoginState> {
  return runLoginStep("admin", formData);
}

export async function adminLogout(): Promise<void> {
  await endSession("admin");
}

export type ShipState = { error?: string; ok?: string; shipped?: boolean };

export async function markShipped(_prev: ShipState, formData: FormData): Promise<ShipState> {
  if (!(await currentSession("admin"))) return { error: "Tu sesión venció. Volvé a entrar." };
  const number = String(formData.get("number") ?? "");
  const tracking = String(formData.get("tracking") ?? "").replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z0-9-]{6,40}$/.test(tracking)) {
    return { error: "Revisá el número de seguimiento (letras y números, sin espacios)." };
  }
  const order = await markOrderShipped(number, tracking);
  if (!order) return { error: "No se pudo marcar: el pedido no existe o no está pago." };
  // Sin revalidatePath: el pedido saldría de «Por despachar» y con él este mensaje. Si sale
  // bien, el formulario recarga el panel con el aviso arriba (`?despachado=`); si falla el
  // mail, el pedido queda en pantalla con el error para reintentar.
  try {
    await notifyOrderShipped(order);
  } catch (error) {
    console.error(`[admin] no se pudo avisar el despacho de ${number}`, error);
    return { error: "Quedó despachado, pero no se pudo mandar el mail. Volvé a guardar para reintentar." };
  }
  return { ok: `Listo: le avisamos a ${order.buyer.email}.`, shipped: true };
}
