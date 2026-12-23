"use client";

import { useEffect } from "react";
import { useCart } from "@/components/cart/cart-provider";

/** Vacía el carrito una vez que el pago quedó aprobado. */
export default function ClearCart() {
  const { clearCart } = useCart();
  useEffect(() => {
    clearCart();
  }, [clearCart]);
  return null;
}
