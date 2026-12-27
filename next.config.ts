import type { NextConfig } from "next";

// El panel de admin vive en el subdominio `admin.` (producción: admin.creatinafeca.com.ar;
// local: admin.localhost). Todo lo de ese host, salvo `/_next`, `/api` y los archivos
// (rutas con extensión), se sirve desde `src/app/admin`.
const ADMIN_HOST = [{ type: "host" as const, value: "admin\\..+" }];

const nextConfig: NextConfig = {
  // Solo `next dev`: permite abrir el sitio local por un túnel de Cloudflare (pruebas de
  // pago con Mercado Pago, que necesita una URL pública para volver y para el webhook) y
  // el panel en admin.localhost.
  allowedDevOrigins: ["*.trycloudflare.com", "admin.localhost"],
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/:path((?!_next/|api/)(?!.*\\.[^/]+$).*)",
          has: ADMIN_HOST,
          destination: "/admin/:path",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [{ source: "/:path*", has: ADMIN_HOST, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
  },
};

export default nextConfig;
