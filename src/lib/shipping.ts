import { formatARS } from "@/lib/format";
import { getProduct } from "@/lib/products";
import type { Province } from "@/lib/sellers";

/**
 * Envío por Correo Argentino (PAQ.AR Clásico), cargado a mano en MiCorreo.
 *
 * Fuente única del costo de envío: la usan el formulario (para mostrarlo) y el
 * servidor (para cobrarlo). Las tarifas salen de cotizar en MiCorreo, con la cuenta
 * de FECA, despachando desde la sucursal de Córdoba (CP 5000) con una caja de
 * 20 × 15 × 15 cm. Cuando Correo actualice tarifas: recotizar y editar SOLO este archivo.
 *
 * Última cotización: 2026-12-22.
 *
 * Al comprador se le cobra como máximo la tarifa del primer tramo (hasta 1 kg), pese lo
 * que pese el pedido, y el envío es gratis desde `FREE_SHIPPING_FROM` (decisiones del
 * dueño, 2026-12-23). La diferencia con lo que cobra Correo la pone FECA. El peso
 * (neto, `packageWeightG`) solo decide si el paquete entra en la tabla.
 */
export const SHIPPING_QUOTED_AT = "2026-12-22";

export type ShippingMethod = "domicilio" | "sucursal";

export const SHIPPING_METHOD_LABEL: Record<ShippingMethod, string> = {
  domicilio: "Envío a domicilio",
  sucursal: "Retiro en sucursal de Correo",
};

/** Plazo de entrega de PAQ.AR Clásico según MiCorreo (más el día de despacho). */
export const SHIPPING_TRANSIT = "2 a 5 días hábiles";

/**
 * Zonas tal como las cobra MiCorreo desde Córdoba:
 * - `local`: casi toda la provincia de Córdoba.
 * - `centro`: CABA, Buenos Aires, Litoral sur, Cuyo, NOA cercano y el sur de Córdoba.
 * - `norte`: NEA/NOA lejano y Comahue.
 * - `sur`: Misiones y la Patagonia austral.
 */
export type ShippingZone = "local" | "centro" | "norte" | "sur";

/** Código de provincia de Correo Argentino (el mismo que usa MiCorreo y la letra del CPA). */
export const PROVINCE_CODE: Record<Province, string> = {
  "Ciudad Autónoma de Buenos Aires": "C",
  "Buenos Aires": "B",
  Catamarca: "K",
  Chaco: "H",
  Chubut: "U",
  Córdoba: "X",
  Corrientes: "W",
  "Entre Ríos": "E",
  Formosa: "P",
  Jujuy: "Y",
  "La Pampa": "L",
  "La Rioja": "F",
  Mendoza: "M",
  Misiones: "N",
  Neuquén: "Q",
  "Río Negro": "R",
  Salta: "A",
  "San Juan": "J",
  "San Luis": "D",
  "Santa Cruz": "Z",
  "Santa Fe": "S",
  "Santiago del Estero": "G",
  "Tierra del Fuego": "V",
  Tucumán: "T",
};

const PROVINCE_ZONE: Record<Province, ShippingZone> = {
  "Ciudad Autónoma de Buenos Aires": "centro",
  "Buenos Aires": "centro",
  Catamarca: "centro",
  Chaco: "norte",
  Chubut: "sur",
  Córdoba: "local",
  Corrientes: "norte",
  "Entre Ríos": "centro",
  Formosa: "norte",
  Jujuy: "norte",
  "La Pampa": "centro",
  "La Rioja": "centro",
  Mendoza: "centro",
  Misiones: "sur",
  Neuquén: "norte",
  "Río Negro": "norte",
  Salta: "norte",
  "San Juan": "centro",
  "San Luis": "centro",
  "Santa Cruz": "sur",
  "Santa Fe": "centro",
  "Santiago del Estero": "centro",
  "Tierra del Fuego": "sur",
  Tucumán: "centro",
};

/**
 * Tramos de peso de MiCorreo (kg, inclusive) y costo en pesos por zona y modalidad.
 * Al comprador se le cobra solo el primer tramo; los demás quedan como referencia de lo
 * que le cuesta a FECA. Un pedido más pesado que el último tramo (10 kg) no se ofrece
 * online (se coordina por WhatsApp).
 */
const RATES: { maxKg: number; cost: Record<ShippingZone, Record<ShippingMethod, number>> }[] = [
  {
    maxKg: 1,
    cost: {
      local: { domicilio: 9041, sucursal: 5754 },
      centro: { domicilio: 10841, sucursal: 7143 },
      norte: { domicilio: 11808, sucursal: 7860 },
      sur: { domicilio: 11894, sucursal: 8210 },
    },
  },
  {
    maxKg: 2,
    cost: {
      local: { domicilio: 9921, sucursal: 6165 },
      centro: { domicilio: 11161, sucursal: 8404 },
      norte: { domicilio: 12195, sucursal: 9156 },
      sur: { domicilio: 12896, sucursal: 9872 },
    },
  },
  {
    maxKg: 3,
    cost: {
      local: { domicilio: 10219, sucursal: 6352 },
      centro: { domicilio: 11785, sucursal: 9294 },
      norte: { domicilio: 13293, sucursal: 10543 },
      sur: { domicilio: 14182, sucursal: 11950 },
    },
  },
  {
    maxKg: 5,
    cost: {
      local: { domicilio: 13505, sucursal: 8395 },
      centro: { domicilio: 17929, sucursal: 14893 },
      norte: { domicilio: 20090, sucursal: 17943 },
      sur: { domicilio: 22161, sucursal: 21054 },
    },
  },
  {
    maxKg: 10,
    cost: {
      local: { domicilio: 16805, sucursal: 12180 },
      centro: { domicilio: 23980, sucursal: 22782 },
      norte: { domicilio: 28565, sucursal: 27137 },
      sur: { domicilio: 34346, sucursal: 32629 },
    },
  },
];

/**
 * Envío gratis (ambas modalidades) cuando los productos suman al menos este monto
 * (decisión del dueño, 2026-12-23). Para cambiarlo, editar solo esta constante.
 */
export const FREE_SHIPPING_FROM = 95000;

/** Lo cobrado se redondea hacia arriba a la centena (nunca menos que la tarifa real). */
const ROUND_TO = 100;

export type ShippingItem = { slug: string; quantity: number };

export type ShippingQuote = {
  zone: ShippingZone;
  weightG: number;
  /** Tramo de MiCorreo en el que cae el paquete (kg). */
  bandKg: number;
  /** Lo que se le cobra al comprador: la tarifa de hasta 1 kg, o 0 si el envío es gratis. */
  cost: Record<ShippingMethod, number>;
  /** El pedido llega a `FREE_SHIPPING_FROM`. */
  free: boolean;
};

/** Peso con el que se cotiza el paquete, en gramos. */
export function packageWeightG(items: ShippingItem[]): number {
  return items.reduce((sum, item) => {
    const product = getProduct(item.slug);
    return product ? sum + product.packageWeightG * item.quantity : sum;
  }, 0);
}

/** Lo que suman los productos (precios de `products.ts`). */
function itemsSubtotal(items: ShippingItem[]): number {
  return items.reduce((sum, item) => sum + (getProduct(item.slug)?.price ?? 0) * item.quantity, 0);
}

/** Cuánto le falta al pedido para el envío gratis (0 si ya lo tiene). */
export function missingForFreeShipping(subtotal: number): number {
  return Math.max(0, FREE_SHIPPING_FROM - subtotal);
}

/** El costo de envío como se le muestra al comprador. */
export function formatShippingCost(cost: number): string {
  return cost === 0 ? "Gratis" : formatARS(cost);
}

/** Zona de MiCorreo para un destino. El CP solo importa en Córdoba (el sur cobra como `centro`). */
export function shippingZone(province: Province, postalCode: string): ShippingZone {
  if (province === "Córdoba" && /^(58|6)\d*$/.test(postalCode)) return "centro";
  return PROVINCE_ZONE[province];
}

/**
 * Costo de envío para ambas modalidades, o `null` si el pedido excede el último
 * tramo (o está vacío) y no se puede ofrecer online.
 */
export function quoteShipping({
  province,
  postalCode,
  items,
}: {
  province: Province;
  postalCode: string;
  items: ShippingItem[];
}): ShippingQuote | null {
  const weightG = packageWeightG(items);
  if (weightG === 0) return null;
  const band = RATES.find((rate) => weightG <= rate.maxKg * 1000);
  if (!band) return null;
  const zone = shippingZone(province, postalCode);
  // Tope: siempre la tarifa del primer tramo, aunque el paquete caiga en uno más pesado.
  const raw = RATES[0].cost[zone];
  const free = missingForFreeShipping(itemsSubtotal(items)) === 0;
  const round = (value: number) => (free ? 0 : Math.ceil(value / ROUND_TO) * ROUND_TO);
  return {
    zone,
    weightG,
    bandKg: band.maxKg,
    cost: { domicilio: round(raw.domicilio), sucursal: round(raw.sucursal) },
    free,
  };
}

/** Link al buscador oficial de sucursales (para que el comprador elija la suya). */
export const CORREO_BRANCH_FINDER_URL =
  "https://www.correoargentino.com.ar/formularios/sucursales";

/** Seguimiento público de Correo Argentino (se ingresa el número de seguimiento). */
export const CORREO_TRACKING_URL = "https://www.correoargentino.com.ar/seguimiento-de-envios";
