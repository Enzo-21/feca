import { provinces, type Province } from "@/lib/sellers";
import { PROVINCE_CODE, type ShippingItem, type ShippingMethod } from "@/lib/shipping";
import { provincesForPostalCode } from "@/lib/postal-codes";
import { getProduct } from "@/lib/products";

/**
 * Datos del comprador para cargar el envío en MiCorreo. Los campos y límites copian
 * el formulario «Nuevo envío» de MiCorreo (relevado el 2026-12-22):
 *
 * - Domicilio: nombre y apellido, provincia, localidad, dirección (calle, altura,
 *   piso y dpto. en un solo campo), CP de 4 dígitos, email, código de área sin 0
 *   (2–4 dígitos), celular sin 15 (6–10 dígitos) y observaciones (opcional, máx. 30).
 * - Sucursal: nombre y apellido, provincia, sucursal de destino, email, código de
 *   área y celular. Acá además se piden localidad y CP para calcular el envío.
 *
 * Validación propia (sin dependencias) compartida por el formulario y la Server Action.
 */
export type CheckoutData = {
  name: string;
  email: string;
  areaCode: string;
  phone: string;
  method: ShippingMethod;
  province: Province;
  city: string;
  postalCode: string;
  street: string;
  streetNumber: string;
  floorApt: string;
  notes: string;
  branch: string;
};

export type CheckoutField = keyof CheckoutData;
export type CheckoutErrors = Partial<Record<CheckoutField | "items" | "form", string>>;

export const LIMITS = {
  name: 50,
  email: 80,
  city: 50,
  street: 60,
  streetNumber: 8,
  floorApt: 20,
  notes: 30,
  branch: 80,
} as const;

/** Máximo de unidades por presentación en un pedido online. */
export const MAX_QUANTITY = 10;

const clean = (value: unknown) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
const digits = (value: unknown) => (typeof value === "string" ? value.replace(/\D/g, "") : "");

/**
 * Normaliza el código postal: acepta el CP de 4 dígitos o el CPA de 8 caracteres
 * (p. ej. X5000ABC). Devuelve los 4 dígitos (lo que pide MiCorreo) y, si vino un CPA,
 * la letra de provincia para chequearla.
 */
export function normalizePostalCode(value: string): { cp: string; provinceLetter?: string } | null {
  const raw = value.toUpperCase().replace(/[\s-]/g, "");
  if (/^\d{4}$/.test(raw)) return { cp: raw };
  const cpa = /^([A-Z])(\d{4})[A-Z]{3}$/.exec(raw);
  if (cpa) return { cp: cpa[2], provinceLetter: cpa[1] };
  return null;
}

/** Los CP argentinos de 4 dígitos van de 1000 (CABA) a 9421 (Tierra del Fuego). */
const POSTAL_CODE_RANGE = { min: 1000, max: 9499 };

/**
 * Error del código postal, o `null` si está bien. La misma regla en el formulario (en
 * vivo) y en el servidor. La lista de `src/lib/postal-codes.ts` está incompleta (le
 * faltan CP reales, p. ej. 5019 de Córdoba), así que solo se usa para rechazar un CP que
 * figura en OTRA provincia y no en la elegida; un CP que no está en la lista se acepta.
 */
export function postalCodeError(value: string, province?: string): string | null {
  const postal = normalizePostalCode(value);
  if (!postal) return "Código postal de 4 dígitos (o el CPA, p. ej. X5000ABC).";
  const number = Number(postal.cp);
  if (number < POSTAL_CODE_RANGE.min || number > POSTAL_CODE_RANGE.max) {
    return "Ese código postal no existe. Revisalo.";
  }
  if (!province || !(province in PROVINCE_CODE)) return null;
  const wrongLetter = postal.provinceLetter && postal.provinceLetter !== PROVINCE_CODE[province as Province];
  const owners = provincesForPostalCode(number);
  if (wrongLetter || (owners.length > 0 && !owners.includes(province as Province))) {
    return "El código postal no corresponde a la provincia elegida.";
  }
  return null;
}

export function parseCheckout(input: Record<string, unknown>): {
  data?: CheckoutData;
  errors: CheckoutErrors;
} {
  const errors: CheckoutErrors = {};

  const name = clean(input.name);
  if (name.split(" ").filter((part) => part.length > 0).length < 2) {
    errors.name = "Escribí nombre y apellido.";
  } else if (name.length > LIMITS.name) {
    errors.name = `Máximo ${LIMITS.name} caracteres.`;
  }

  const email = clean(input.email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > LIMITS.email) {
    errors.email = "Revisá el email.";
  }

  const areaCode = digits(input.areaCode).replace(/^0+/, "");
  let phone = digits(input.phone);
  if (phone.startsWith("15") && areaCode.length + phone.length === 12) phone = phone.slice(2);
  if (areaCode.length < 2 || areaCode.length > 4) {
    errors.areaCode = "Código de área sin el 0 (p. ej. 11, 351).";
  }
  if (phone.length < 6 || phone.length > 10) {
    errors.phone = "Número sin el 15.";
  } else if (!errors.areaCode && areaCode.length + phone.length !== 10) {
    errors.phone = "El código de área más el número tienen que sumar 10 dígitos.";
  }

  const method: ShippingMethod | null =
    input.method === "domicilio" || input.method === "sucursal" ? input.method : null;
  if (!method) errors.method = "Elegí cómo querés recibirlo.";

  const provinceValue = clean(input.province);
  const province = (provinces as readonly string[]).includes(provinceValue)
    ? (provinceValue as Province)
    : null;
  if (!province) errors.province = "Elegí tu provincia.";

  const city = clean(input.city);
  if (city.length < 2 || city.length > LIMITS.city) errors.city = "Escribí tu localidad.";

  const postal = normalizePostalCode(clean(input.postalCode));
  const postalError = postalCodeError(clean(input.postalCode), province ?? undefined);
  if (postalError) errors.postalCode = postalError;

  const street = clean(input.street);
  const streetNumber = clean(input.streetNumber).toUpperCase();
  const floorApt = clean(input.floorApt);
  const notes = clean(input.notes);
  const branch = clean(input.branch);

  if (method === "domicilio") {
    if (street.length < 2 || street.length > LIMITS.street) errors.street = "Escribí la calle.";
    if (!/^(\d{1,6}[A-Z]?|S\/?N)$/.test(streetNumber)) {
      errors.streetNumber = "Altura en números (o S/N).";
    }
    if (floorApt.length > LIMITS.floorApt) errors.floorApt = `Máximo ${LIMITS.floorApt} caracteres.`;
    if (notes.length > LIMITS.notes) errors.notes = `Máximo ${LIMITS.notes} caracteres.`;
  }
  if (method === "sucursal" && (branch.length < 3 || branch.length > LIMITS.branch)) {
    errors.branch = "Escribí la sucursal de Correo donde vas a retirar.";
  }

  if (Object.keys(errors).length > 0 || !method || !province || !postal) return { errors };

  return {
    errors,
    data: {
      name,
      email,
      areaCode,
      phone,
      method,
      province,
      city,
      postalCode: postal.cp,
      street: method === "domicilio" ? street : "",
      streetNumber: method === "domicilio" ? (streetNumber === "SN" ? "S/N" : streetNumber) : "",
      floorApt: method === "domicilio" ? floorApt : "",
      notes: method === "domicilio" ? notes : "",
      branch: method === "sucursal" ? branch : "",
    },
  };
}

/**
 * Valida el carrito que manda el navegador: solo se confía en slug y cantidad
 * (los precios se recalculan siempre en el servidor desde `products.ts`).
 */
export function parseCartItems(value: unknown): ShippingItem[] | null {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return null;
  const items: ShippingItem[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== "object") return null;
    const { slug, quantity } = entry as { slug?: unknown; quantity?: unknown };
    if (typeof slug !== "string" || !getProduct(slug)) return null;
    if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > MAX_QUANTITY) {
      return null;
    }
    if (items.some((item) => item.slug === slug)) return null;
    items.push({ slug, quantity: quantity as number });
  }
  return items;
}

/** Dirección en el formato del campo único de MiCorreo: «calle altura, piso y dpto.». */
export function formatAddress(data: Pick<CheckoutData, "street" | "streetNumber" | "floorApt">): string {
  return [`${data.street} ${data.streetNumber}`.trim(), data.floorApt].filter(Boolean).join(", ");
}
