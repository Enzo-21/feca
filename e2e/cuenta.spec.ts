import { expect, test } from "@playwright/test";

/**
 * Los e2e corren sin base de datos ni mails (nunca hay secretos en los tests): las
 * cuentas quedan apagadas, el header no ofrece «Mi cuenta» y el panel de admin solo
 * existe en el subdominio admin.
 */
test.describe("Cuentas y panel sin credenciales", () => {
  test("/cuenta es noindex y avisa que no está disponible", async ({ page }) => {
    await page.goto("/cuenta");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByText("Las cuentas no están disponibles")).toBeVisible();
  });

  test("el header no muestra «Mi cuenta»", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Mi cuenta" })).toHaveCount(0);
  });

  test("/admin no existe en el sitio público", async ({ page }) => {
    const response = await page.goto("/admin");
    expect(response?.status()).toBe(404);
  });
});
