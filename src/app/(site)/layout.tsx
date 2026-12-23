import type { ReactNode } from "react";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { CartProvider } from "@/components/cart/cart-provider";
import CartDrawer from "@/components/cart/cart-drawer";
import JsonLd from "@/components/json-ld";
import { isAccountsEnabled } from "@/lib/accounts";
import { isOnlineCheckoutEnabled } from "@/lib/orders";
import { organizationSchema, websiteSchema } from "@/lib/structured-data";

/** La tienda (todas las páginas públicas). El panel de admin tiene su propio layout. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <JsonLd data={[organizationSchema(), websiteSchema()]} />
      <CartProvider>
        <Header accounts={isAccountsEnabled()} />
        <main className="flex flex-1 flex-col">{children}</main>
        <Footer />
        <CartDrawer onlineCheckout={isOnlineCheckoutEnabled()} />
      </CartProvider>
    </>
  );
}
