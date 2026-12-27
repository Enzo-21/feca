import { expect, test } from "@playwright/test";
import { products } from "../src/lib/products";
import {
  FREE_SHIPPING_FROM,
  formatShippingCost,
  missingForFreeShipping,
  packageWeightG,
  quoteShipping,
} from "../src/lib/shipping";

/**
 * Reglas del costo de envío (`src/lib/shipping.ts`), sin navegador. Montos y pesos
 * derivados de `products.ts` y de las constantes de envío, nunca literales.
 */
const destination = { province: "Mendoza" as const, postalCode: "5500" };
const cheapest = [...products].sort((a, b) => a.price - b.price)[0];
const priciest = [...products].sort((a, b) => b.price - a.price)[0];

test.describe("Costo de envío", () => {
  test("se cotiza con el peso neto de cada presentación", () => {
    for (const product of products) {
      expect(packageWeightG([{ slug: product.slug, quantity: 1 }])).toBe(product.grams);
    }
  });

  test("por debajo del mínimo se cobra el envío", () => {
    const quote = quoteShipping({ ...destination, items: [{ slug: cheapest.slug, quantity: 1 }] });
    expect(cheapest.price).toBeLessThan(FREE_SHIPPING_FROM);
    expect(quote?.free).toBe(false);
    expect(quote?.cost.domicilio).toBeGreaterThan(0);
    expect(quote?.cost.sucursal).toBeGreaterThan(0);
    expect(missingForFreeShipping(cheapest.price)).toBe(FREE_SHIPPING_FROM - cheapest.price);
  });

  test("se cobra como máximo la tarifa de hasta 1 kg", () => {
    // El pedido más pesado que todavía paga envío: la presentación más cara, sin llegar al mínimo.
    const quantity = Math.ceil(FREE_SHIPPING_FROM / priciest.price) - 1;
    const heavy = quoteShipping({ ...destination, items: [{ slug: priciest.slug, quantity }] });
    const light = quoteShipping({ ...destination, items: [{ slug: cheapest.slug, quantity: 1 }] });
    expect(priciest.grams * quantity).toBeGreaterThan(1000);
    expect(heavy?.bandKg).toBeGreaterThan(1);
    expect(heavy?.free).toBe(false);
    expect(heavy?.cost).toEqual(light?.cost);
  });

  test("desde el mínimo el envío es gratis en las dos modalidades", () => {
    const quantity = Math.ceil(FREE_SHIPPING_FROM / priciest.price);
    const quote = quoteShipping({ ...destination, items: [{ slug: priciest.slug, quantity }] });
    expect(priciest.price * quantity).toBeGreaterThanOrEqual(FREE_SHIPPING_FROM);
    expect(quote).toMatchObject({ free: true, cost: { domicilio: 0, sucursal: 0 } });
    expect(missingForFreeShipping(priciest.price * quantity)).toBe(0);
    expect(formatShippingCost(0)).toBe("Gratis");
  });
});
