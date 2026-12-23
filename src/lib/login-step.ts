import { requestLoginCode, verifyLoginCode, type Scope } from "@/lib/accounts";
import type { LoginState } from "@/lib/login-state";

export type { LoginState };

/**
 * Un paso del ingreso con código, compartido por «Mi cuenta» y el panel de admin.
 * `intent`: `send` pide (o reenvía) el código, `verify` lo valida, `back` vuelve al email.
 * Con la sesión abierta devuelve `done`: el formulario recarga la página de destino
 * (una recarga completa, para que en el subdominio admin se aplique el rewrite de
 * `next.config.ts`; un `redirect()` de la acción se resuelve sin él).
 */
export async function runLoginStep(scope: Scope, formData: FormData): Promise<LoginState> {
  const intent = formData.get("intent");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();

  if (intent === "back") return { step: "email", email };

  if (intent === "verify") {
    const result = await verifyLoginCode(email, formData.get("code"), scope);
    return result.ok ? { step: "code", email, done: true } : { step: "code", email, error: result.error };
  }

  const result = await requestLoginCode(email, scope);
  return result.ok
    ? { step: "code", email, message: result.message }
    : { step: "email", email, error: result.error };
}
