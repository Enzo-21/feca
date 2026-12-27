import Link from "next/link";
import SiteLayout from "./(site)/layout";

/** 404 de todo el sitio, con el header y el footer de la tienda. */
export default function NotFound() {
  return (
    <SiteLayout>
      <section className="flex flex-1 flex-col items-center justify-center gap-5 px-6 pb-24 pt-40 text-center">
        <p className="font-display text-6xl text-brand">404</p>
        <h1 className="font-display text-2xl uppercase text-ink">No encontramos esta página</h1>
        <Link href="/"
          className="inline-flex min-h-12 items-center rounded-full bg-brand px-6 text-sm font-bold uppercase tracking-[1px] text-white hover:bg-brand-dark">
          Volver al inicio
        </Link>
      </section>
    </SiteLayout>
  );
}
