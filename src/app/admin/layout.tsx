import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s | Panel FECA" },
  robots: { index: false, follow: false },
};

/**
 * Panel de admin. Vive en `admin.creatinafeca.com.ar` (en local, `admin.localhost`):
 * `next.config.ts` reescribe ese subdominio a `/admin`. Desde el sitio público
 * `/admin` no existe.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const host = (await headers()).get("host") ?? "";
  if (!host.startsWith("admin.")) notFound();
  return (
    <div className="flex min-h-full flex-1 flex-col bg-cream">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
          <Link href="/" className="font-display text-lg uppercase tracking-wide text-brand">
            FECA <span className="text-graphite">· Panel</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
