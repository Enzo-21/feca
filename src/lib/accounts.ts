import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { collection, isDatabaseConfigured } from "@/lib/db";
import { emailHtml, isMailConfigured, sendMail } from "@/lib/mail";
import {
  checkOtp,
  generateOtpCode,
  hashOtp,
  isWithinResendCooldown,
  OTP_TTL_MS,
  RATE_LIMITS,
} from "@/lib/otp";

/**
 * Cuentas de compradores y acceso al panel de admin, con código por email (sin
 * contraseñas). Mismo flujo que mercadosuite: se pide un código, se crea la cuenta
 * si no existía, el código llega por mail y con él se abre la sesión.
 *
 * Colecciones: `customers` (`_id` = email), `login_codes` (un código vigente por
 * email y alcance, solo su hash), `sessions` (`_id` = hash del token de la cookie) y
 * `rate_limits`. Las tres últimas se vencen solas (índices TTL, `src/lib/db.ts`).
 *
 * Dos alcances con cookies distintas: `cliente` (la tienda, «Mi cuenta») y `admin`
 * (el panel en `admin.creatinafeca.com.ar`, solo los emails de `ADMIN_EMAILS`).
 */
export type Scope = "cliente" | "admin";

const COOKIE: Record<Scope, string> = { cliente: "feca_sesion", admin: "feca_admin" };
const SESSION_DAYS: Record<Scope, number> = { cliente: 30, admin: 7 };

const INVALID_CODE = "Este código no es válido.";
const RATE_LIMITED = "Demasiados intentos desde tu conexión. Esperá unos minutos y probá de nuevo.";

/** Las cuentas necesitan la base y, en producción, poder mandar el código por mail. */
export function isAccountsEnabled(): boolean {
  return isDatabaseConfigured() && (isMailConfigured() || process.env.NODE_ENV !== "production");
}

export function normalizeEmail(raw: unknown): string | null {
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 80 ? email : null;
}

export function isAdminEmail(email: string): boolean {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
    .includes(email);
}

// ---------------------------------------------------------------- clientes

type CustomerDoc = {
  _id: string;
  email: string;
  name?: string;
  createdAt: Date;
  source: "checkout" | "ingreso";
  lastLoginAt?: Date;
};

/** Crea la cuenta si no existe (no pisa nada de una cuenta existente). */
export async function registerCustomer(email: string, source: CustomerDoc["source"], name?: string) {
  const customers = await collection<CustomerDoc>("customers");
  await customers.updateOne(
    { _id: email },
    { $setOnInsert: { email, createdAt: new Date(), source, ...(name ? { name } : {}) } },
    { upsert: true }
  );
}

// ---------------------------------------------------------------- límite por IP

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

type RateDoc = { _id: string; count: number; expiresAt: Date };

async function isIpRateLimited(rule: { name: string; limit: number; windowMs: number }): Promise<boolean> {
  const now = new Date();
  const limits = await collection<RateDoc>("rate_limits");
  const live = { $gt: ["$expiresAt", now] };
  const doc = await limits.findOneAndUpdate(
    { _id: `${rule.name}:${await clientIp()}` },
    [
      {
        $set: {
          count: { $cond: [live, { $add: ["$count", 1] }, 1] },
          expiresAt: { $cond: [live, "$expiresAt", new Date(now.getTime() + rule.windowMs)] },
        },
      },
    ],
    { upsert: true, returnDocument: "after" }
  );
  return (doc?.count ?? 0) > rule.limit;
}

// ---------------------------------------------------------------- códigos

type CodeDoc = {
  _id: string;
  email: string;
  scope: Scope;
  hash: string;
  expiresAt: Date;
  attempts: number;
};

function loginCodeEmail(code: string, scope: Scope) {
  const where = scope === "admin" ? "al panel de FECA" : "a tu cuenta FECA";
  const subject = `${code} es tu código para entrar ${scope === "admin" ? "al panel de FECA" : "a FECA"}`;
  const text = `Tu código para entrar ${where} es ${code}. Vence en 1 hora. Si no lo pediste, ignorá este mail: nadie puede entrar sin el código.`;
  const html = emailHtml({
    preview: `Tu código es ${code}. Vence en 1 hora.`,
    title: "Tu código para entrar",
    paragraphs: [
      "Escribilo en la pantalla de ingreso.",
      "Vence en 1 hora. Si no lo pediste, ignorá este mail: nadie puede entrar sin el código.",
    ],
    code,
  });
  return { subject, text, html };
}

export type CodeRequestResult = { ok: true; message: string } | { ok: false; error: string };

export async function requestLoginCode(rawEmail: unknown, scope: Scope): Promise<CodeRequestResult> {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, error: "Ingresá un email válido." };
  if (await isIpRateLimited(RATE_LIMITS.otpSend)) return { ok: false, error: RATE_LIMITED };

  const sent = { ok: true as const, message: `Te mandamos un código a ${email}. Revisá tu bandeja de entrada (y la carpeta de spam).` };
  // El panel no dice qué emails son admin: a los demás no les llega nada.
  if (scope === "admin" && !isAdminEmail(email)) return sent;
  if (scope === "cliente") await registerCustomer(email, "ingreso");

  const codes = await collection<CodeDoc>("login_codes");
  const id = `${scope}:${email}`;
  const existing = await codes.findOne({ _id: id });
  if (existing && isWithinResendCooldown(existing)) {
    return { ok: true, message: "Ya te mandamos un código hace instantes. Revisá tu correo (también la carpeta de spam)." };
  }

  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  await codes.replaceOne(
    { _id: id },
    { email, scope, hash: hashOtp(email, code), expiresAt, attempts: 0 },
    { upsert: true }
  );
  try {
    await sendMail({ to: email, ...loginCodeEmail(code, scope), idempotencyKey: `codigo-${id}-${expiresAt.getTime()}` });
  } catch (error) {
    console.error("[cuentas] no se pudo mandar el código", error);
    await codes.deleteOne({ _id: id });
    return { ok: false, error: "No pudimos mandarte el código. Probá de nuevo en un momento." };
  }
  return sent;
}

export type CodeVerifyResult = { ok: true; email: string } | { ok: false; error: string };

export async function verifyLoginCode(rawEmail: unknown, rawCode: unknown, scope: Scope): Promise<CodeVerifyResult> {
  const email = normalizeEmail(rawEmail);
  const code = typeof rawCode === "string" ? rawCode.replace(/\s/g, "") : "";
  if (!email || !/^\d{6}$/.test(code)) return { ok: false, error: INVALID_CODE };
  if (await isIpRateLimited(RATE_LIMITS.otpVerify)) return { ok: false, error: RATE_LIMITED };

  const codes = await collection<CodeDoc>("login_codes");
  const id = `${scope}:${email}`;
  const record = await codes.findOne({ _id: id });
  if (!record) return { ok: false, error: INVALID_CODE };

  const status = checkOtp(record, code);
  if (status === "expired") return { ok: false, error: "Este código venció. Pedí uno nuevo." };
  if (status === "locked") return { ok: false, error: "Demasiados intentos fallidos. Pedí un código nuevo." };
  if (status === "invalid") {
    await codes.updateOne({ _id: id }, { $inc: { attempts: 1 } });
    return { ok: false, error: INVALID_CODE };
  }
  // Se borra condicionado al mismo hash: el código sirve una sola vez.
  const { deletedCount } = await codes.deleteOne({ _id: id, hash: record.hash });
  if (deletedCount !== 1) return { ok: false, error: INVALID_CODE };
  if (scope === "admin" && !isAdminEmail(email)) return { ok: false, error: INVALID_CODE };

  if (scope === "cliente") {
    const customers = await collection<CustomerDoc>("customers");
    await customers.updateOne({ _id: email }, { $set: { lastLoginAt: new Date() } });
  }
  await createSession(email, scope);
  return { ok: true, email };
}

// ---------------------------------------------------------------- sesiones

type SessionDoc = { _id: string; email: string; scope: Scope; createdAt: Date; expiresAt: Date };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function createSession(email: string, scope: Scope): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const maxAge = SESSION_DAYS[scope] * 24 * 60 * 60;
  const sessions = await collection<SessionDoc>("sessions");
  await sessions.insertOne({
    _id: hashToken(token),
    email,
    scope,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + maxAge * 1000),
  });
  (await cookies()).set(COOKIE[scope], token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

/** La sesión abierta en este navegador, o `null`. Solo para Server Components y acciones. */
export async function currentSession(scope: Scope): Promise<{ email: string } | null> {
  if (!isDatabaseConfigured()) return null;
  const token = (await cookies()).get(COOKIE[scope])?.value;
  if (!token || token.length > 100) return null;
  const sessions = await collection<SessionDoc>("sessions");
  const doc = await sessions.findOne({ _id: hashToken(token), scope, expiresAt: { $gt: new Date() } });
  if (!doc) return null;
  if (scope === "admin" && !isAdminEmail(doc.email)) return null;
  return { email: doc.email };
}

export async function endSession(scope: Scope): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE[scope])?.value;
  if (token) {
    const sessions = await collection<SessionDoc>("sessions");
    await sessions.deleteOne({ _id: hashToken(token) });
  }
  store.delete(COOKIE[scope]);
}
