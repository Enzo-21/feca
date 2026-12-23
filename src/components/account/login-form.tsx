"use client";

import { useActionState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { initialLoginState, type LoginState } from "@/lib/login-state";

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-white px-4 text-base text-ink outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/20 aria-invalid:border-destructive";
const primary =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-brand-dark disabled:opacity-60";
const linkButton = "text-sm font-semibold text-brand underline disabled:opacity-60";

/** Ingreso con código por email (sin contraseña). La acción decide el alcance. */
export default function LoginForm({
  action,
  doneHref,
  emailHint,
}: {
  action: (state: LoginState, formData: FormData) => Promise<LoginState>;
  /** Adónde ir con la sesión abierta (recarga completa). */
  doneHref: string;
  emailHint?: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialLoginState);

  useEffect(() => {
    if (state.done) window.location.assign(doneHref);
  }, [state.done, doneHref]);

  if (state.step === "email") {
    return (
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="intent" value="send" />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="login-email" className="text-xs font-bold uppercase tracking-[2px] text-muted-foreground">
            Email
          </label>
          <input id="login-email" name="email" type="email" autoComplete="email" required maxLength={80}
            defaultValue={state.email} className={inputClass}
            aria-invalid={state.error ? true : undefined}
            aria-describedby={state.error ? "login-error" : undefined} />
          {state.error ? (
            <p id="login-error" className="text-sm text-destructive">{state.error}</p>
          ) : emailHint ? (
            <p className="text-xs leading-relaxed text-muted-foreground">{emailHint}</p>
          ) : null}
        </div>
        <button type="submit" disabled={pending} className={primary}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          Recibir código
        </button>
      </form>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="email" value={state.email} />
      {state.message && <p className="text-sm leading-relaxed text-graphite">{state.message}</p>}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="login-code" className="text-xs font-bold uppercase tracking-[2px] text-muted-foreground">
          Código de 6 dígitos
        </label>
        <input id="login-code" name="code" inputMode="numeric" autoComplete="one-time-code" required
          maxLength={7} pattern="[0-9 ]*" autoFocus placeholder="123456"
          className={`${inputClass} text-center text-2xl tracking-[8px]`}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "login-error" : undefined} />
        {state.error && <p id="login-error" className="text-sm text-destructive">{state.error}</p>}
      </div>
      <button type="submit" name="intent" value="verify" disabled={pending || state.done} className={primary}>
        {(pending || state.done) && <Loader2 className="h-4 w-4 animate-spin" />}
        Entrar
      </button>
      <div className="flex flex-wrap justify-center gap-5">
        <button type="submit" name="intent" value="send" disabled={pending} formNoValidate className={linkButton}>
          Reenviar código
        </button>
        <button type="submit" name="intent" value="back" disabled={pending} formNoValidate className={linkButton}>
          Usar otro email
        </button>
      </div>
    </form>
  );
}
