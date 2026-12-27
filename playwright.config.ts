import { defineConfig, devices } from "@playwright/test";

const PORT = 3120;
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: baseURL,
    timeout: 180_000,
    reuseExistingServer: false,
    // Los e2e corren sin credenciales, en local igual que en la nube: las variables vacías
    // tienen prioridad sobre `.env.local` (Next no pisa las que ya existen).
    env: { MP_ACCESS_TOKEN: "", MONGODB_URI: "", RESEND_API_KEY: "", MAIL_FROM: "", GOOGLE_MAPS_API_KEY: "" },
  },
});