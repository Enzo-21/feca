import { expect, test } from "@playwright/test";

/**
 * Los e2e corren sin credenciales de Mercado Pago ni almacén de pedidos (nunca hay
 * secretos en los tests ni en la nube): el pago online tiene que quedar oculto y la
 * compra por WhatsApp, intacta. El pago real se prueba a mano con credenciales de
 * prueba (ver `docs/plan-checkout-mercadopago.md`).
 */
test.describe("Checkout sin credenciales", () => {
  test("/checkout es noindex y avisa que el pago online no está disponible", async ({ page }) => {
    await page.goto("/checkout");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByText("El pago online no está disponible")).toBeVisible();
  });

  test("el carrito no ofrece pagar online y sigue con WhatsApp", async ({ page }) => {
    await page.goto("/comprar");
    await page.getByRole("button", { name: "Añadir al carrito" }).first().click();
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByRole("combobox", { name: "Provincia" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Pagar online" })).toHaveCount(0);
  });

  test("el buscador de direcciones no responde sin clave de Google", async ({ request }) => {
    const response = await request.get("/api/direcciones?q=Av.%20Col%C3%B3n%201234&s=sesion-de-prueba");
    expect(response.status()).toBe(503);
  });

  test("/checkout/resultado sin pedido no rompe", async ({ page }) => {
    await page.goto("/checkout/resultado?pedido=FECA-20260101-ABCD");
    await expect(page.getByTestId("checkout-result")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});
