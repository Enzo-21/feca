import { SITE_URL } from "@/lib/site";

/**
 * Mails transaccionales (códigos de ingreso, pago aprobado, pedido despachado) con
 * Resend. Hacen falta `RESEND_API_KEY` y `MAIL_FROM` (p. ej.
 * `FECA <pedidos@creatinafeca.com.ar>`, de un dominio verificado en Resend).
 *
 * Sin eso, en desarrollo el mail se imprime en la consola del servidor (así se
 * prueban los códigos en local); en producción no se manda y queda un aviso en el log.
 */
export function isMailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  /** Resend no manda dos veces el mismo mail con la misma clave (24 h). */
  idempotencyKey: string;
};

export async function sendMail(message: MailMessage): Promise<void> {
  if (!isMailConfigured()) {
    if (process.env.NODE_ENV === "production") {
      console.warn(`[mail] sin servicio de mail: no se mandó «${message.subject}»`);
    } else {
      console.info(`[mail] (desarrollo, no se manda) Para: ${message.to}\n${message.subject}\n\n${message.text}`);
    }
    return;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": message.idempotencyKey,
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
      ...(message.replyTo ? { reply_to: message.replyTo } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Resend respondió ${response.status}: ${await response.text()}`);
  }
}

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * HTML simple y compatible con clientes de mail (tablas y estilos en línea), con los
 * colores de la marca. El contenido llega como texto y se escapa siempre.
 */
export function emailHtml({
  preview,
  title,
  paragraphs,
  code,
  button,
  rows,
}: {
  preview: string;
  title: string;
  paragraphs: string[];
  code?: string;
  button?: { label: string; href: string };
  rows?: [string, string][];
}): string {
  const p = (text: string) =>
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#3a3a3a">${escape(text)}</p>`;
  const codeBox = code
    ? `<div style="margin:8px 0 22px;padding:18px;border-radius:14px;background:#f2d8c4;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#1f1f1f">${escape(code)}</div>`
    : "";
  const table = rows?.length
    ? `<table role="presentation" width="100%" style="margin:4px 0 18px;border-collapse:collapse;font-size:14px">${rows
        .map(
          ([label, value]) =>
            `<tr><td style="padding:6px 0;color:#6b6b6b;vertical-align:top">${escape(label)}</td><td style="padding:6px 0;text-align:right;color:#1f1f1f;font-weight:600">${escape(value)}</td></tr>`
        )
        .join("")}</table>`
    : "";
  const cta = button
    ? `<p style="margin:8px 0 18px"><a href="${escape(button.href)}" style="display:inline-block;padding:13px 26px;border-radius:999px;background:#cc5e21;color:#ffffff;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none">${escape(button.label)}</a></p>`
    : "";
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f7f6f5;font-family:Montserrat,Helvetica,Arial,sans-serif">
<span style="display:none;max-height:0;overflow:hidden">${escape(preview)}</span>
<table role="presentation" width="100%" style="background:#f7f6f5;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:22px;padding:30px">
<tr><td>
<p style="margin:0 0 20px;font-size:22px;font-weight:800;letter-spacing:2px;color:#cc5e21">FECA</p>
<h1 style="margin:0 0 16px;font-size:21px;line-height:1.3;color:#1f1f1f">${escape(title)}</h1>
${paragraphs.slice(0, 1).map(p).join("")}${codeBox}${table}${paragraphs.slice(1).map(p).join("")}${cta}
<p style="margin:22px 0 0;font-size:12px;color:#8a8a8a">FECA · Creatina monohidrato pura · <a href="${SITE_URL}" style="color:#8a8a8a">${escape(SITE_URL.replace(/^https?:\/\//, ""))}</a></p>
</td></tr></table></td></tr></table></body></html>`;
}
