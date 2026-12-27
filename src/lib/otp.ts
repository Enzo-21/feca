// Códigos de un solo uso para entrar con el email. Mismo esquema que mercadosuite
// (`src/lib/otp.ts` de ese repo): 6 dígitos sin sesgo, vencen en 1 hora, se
// bloquean después de 5 intentos fallidos y no se reenvían antes de 1 minuto.
// Acá además se guarda solo el hash del código, nunca el código.
import { createHash } from "node:crypto";

export const OTP_TTL_MS = 60 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

const OTP_RANGE = 900000; // 100000..999999
const UINT32_RANGE = 0x100000000;
const UNBIASED_LIMIT = UINT32_RANGE - (UINT32_RANGE % OTP_RANGE);

export function generateOtpCode(): string {
  const buffer = new Uint32Array(1);
  let value: number;
  // Rejection sampling: todos los códigos de 6 dígitos son igual de probables.
  do {
    globalThis.crypto.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= UNBIASED_LIMIT);
  return (100000 + (value % OTP_RANGE)).toString();
}

export function hashOtp(email: string, code: string): string {
  return createHash("sha256").update(`${email}:${code.trim()}`).digest("hex");
}

export type OtpRecord = { hash: string; email: string; expiresAt: Date; attempts: number };
export type OtpCheckResult = "valid" | "invalid" | "expired" | "locked";

export function checkOtp(record: OtpRecord, code: string, now = new Date()): OtpCheckResult {
  if (record.expiresAt.getTime() <= now.getTime()) return "expired";
  if (record.attempts >= OTP_MAX_ATTEMPTS) return "locked";
  return record.hash === hashOtp(record.email, code) ? "valid" : "invalid";
}

/** Un código se crea con expiresAt = creado + OTP_TTL_MS. */
export function isWithinResendCooldown(record: Pick<OtpRecord, "expiresAt">, now = new Date()): boolean {
  const createdAt = record.expiresAt.getTime() - OTP_TTL_MS;
  return now.getTime() < createdAt + OTP_RESEND_COOLDOWN_MS;
}

const MINUTE_MS = 60 * 1000;

/** Límites por IP (ventana fija), los mismos que mercadosuite. */
export const RATE_LIMITS = {
  // Envío de códigos desde una IP (cada email además tiene 1 minuto de espera)
  otpSend: { name: "otp-send", limit: 10, windowMs: 15 * MINUTE_MS },
  // Intentos de código desde una IP (cada código además se bloquea a los 5)
  otpVerify: { name: "otp-verify", limit: 30, windowMs: 15 * MINUTE_MS },
} as const;
