export const SITE_URL =
  process.env.SITE_URL ?? "https://www.creatinafeca.com.ar";

export const SITE_NAME = "FECA";
/** Panel de admin (pedidos y despachos): `admin.` + el dominio del sitio. */
export const ADMIN_URL =
  process.env.ADMIN_URL ?? SITE_URL.replace("://www.", "://admin.");
