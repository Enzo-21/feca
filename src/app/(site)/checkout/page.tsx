import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/page-hero";
import CheckoutForm from "@/components/checkout/checkout-form";
import { currentSession, isAccountsEnabled } from "@/lib/accounts";
import { isOnlineCheckoutEnabled } from "@/lib/orders";
import { isPlacesConfigured } from "@/lib/places";

export const metadata: Metadata = {
  title: "Pagar online",
  description: "Completá tus datos de envío y pagá tu pedido FECA con Mercado Pago.",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  const enabled = isOnlineCheckoutEnabled();
  const accounts = enabled && isAccountsEnabled();
  const session = accounts ? await currentSession("cliente") : null;
  return (
    <>
      <PageHero
        eyebrow="Pagar online"
        title="Finalizá tu compra"
        description="Completá los datos de envío, elegí domicilio o sucursal de Correo Argentino y pagá con Mercado Pago."
      />
      <section className="px-3 pb-20 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-2 lg:px-0">
          {enabled ? (
            <CheckoutForm accounts={accounts} sessionEmail={session?.email ?? null} addressSearch={isPlacesConfigured()} />
          ) : (
            <div className="rounded-3xl bg-white p-6 text-graphite shadow-sm sm:p-10">
              <p>
                El pago online no está disponible en este momento. Podés
                coordinar tu compra por WhatsApp desde el{" "}
                <Link href="/comprar" className="font-semibold text-brand underline">
                  carrito
                </Link>
                .
              </p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
