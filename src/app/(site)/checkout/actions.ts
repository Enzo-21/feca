"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  parseCartItems,
  parseCheckout,
  type CheckoutErrors,
  type CheckoutField,
} from "@/lib/checkout-schema";
import { isAccountsEnabled, registerCustomer } from "@/lib/accounts";
import { createOrder, MercadoPagoError } from "@/lib/mercadopago";
import { newOrderNumber, saveOrder, type OrderRecord } from "@/lib/order-store";
import { getProduct } from "@/lib/products";
import { isOnlineCheckoutEnabled, priceOrder } from "@/lib/orders";
import { SHIPPING_METHOD_LABEL } from "@/lib/shipping";
import { SITE_URL } from "@/lib/site";

export type CheckoutState = {
  errors: CheckoutErrors;
  values: Partial<Record<CheckoutField, string>>;
};

/** Origen de la web que atendió el pedido (para las URLs de vuelta de Mercado Pago). */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return SITE_URL;
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const money = (value: number) => value.toFixed(2);

export async function startCheckout(
  _prev: CheckoutState,
  formData: FormData
): Promise<CheckoutState> {
  const raw = Object.fromEntries(
    [...formData.entries()].filter(([key]) => !key.startsWith("$ACTION"))
  );
  const values = Object.fromEntries(
    Object.entries(raw).filter(
      ([key, value]) => key !== "items" && key !== "createAccount" && typeof value === "string"
    )
  ) as CheckoutState["values"];

  if (!isOnlineCheckoutEnabled()) {
    return { values, errors: { form: "El pago online no está disponible. Coordiná tu compra por WhatsApp." } };
  }

  const items = parseCartItems(raw.items);
  const { data, errors } = parseCheckout(raw);
  if (!items) errors.items = "Tu carrito está vacío o cambió. Volvé a armarlo.";
  if (!data || !items) return { values, errors };

  const { lines, subtotal, quote } = priceOrder(items, data);
  if (!quote) {
    return {
      values,
      errors: { form: "Tu pedido supera el peso máximo para el envío online. Coordinalo por WhatsApp." },
    };
  }
  const wantsAccount = raw.createAccount === "on" && isAccountsEnabled();
  if (wantsAccount) await registerCustomer(data.email, "checkout", data.name);
  const shippingCost = quote.cost[data.method];
  const total = subtotal + shippingCost;

  const record: OrderRecord = {
    number: newOrderNumber(),
    accessKey: randomBytes(12).toString("base64url"),
    createdAt: new Date().toISOString(),
    lines,
    subtotal,
    shipping: {
      method: data.method,
      cost: shippingCost,
      zone: quote.zone,
      weightG: quote.weightG,
      bandKg: quote.bandKg,
    },
    total,
    buyer: data,
    state: "created",
    ...(wantsAccount ? { account: true } : {}),
  };
  await saveOrder(record);

  const origin = await requestOrigin();
  const back = `${origin}/checkout/resultado?pedido=${record.number}&k=${record.accessKey}`;
  const [firstName, ...rest] = data.name.split(" ");

  let checkoutUrl: string | undefined;
  try {
    const mpOrder = await createOrder(
      {
        total_amount: money(total),
        external_reference: record.number,
        description: `Pedido FECA ${record.number}`,
        expiration_time: "P3D",
        payer: { email: data.email, first_name: firstName, last_name: rest.join(" ") },
        items: [
          ...lines.map((line) => ({
            title: `${line.name} ${line.size}`,
            unit_price: money(line.unitPrice),
            quantity: line.quantity,
            external_code: line.slug,
            picture_url: `${SITE_URL}${getProduct(line.slug)?.image ?? "/icons/icon-512.png"}`,
          })),
          // Con envío gratis no va el ítem: MP no acepta montos en 0.
          ...(shippingCost > 0
            ? [
                {
                  title: `Envío Correo Argentino — ${SHIPPING_METHOD_LABEL[data.method].toLowerCase()}`,
                  unit_price: money(shippingCost),
                  quantity: 1,
                  external_code: "envio",
                },
              ]
            : []),
        ],
        config: {
          online: { success_url: back, failure_url: back, pending_url: back, auto_return: "approved" },
        },
      },
      record.number
    );
    checkoutUrl = mpOrder.checkout_url;
    await saveOrder({ ...record, mpOrderId: mpOrder.id });
  } catch (error) {
    console.error(
      `[checkout] no se pudo crear la order de ${record.number}`,
      error instanceof MercadoPagoError ? JSON.stringify(error.body) : error
    );
  }

  if (!checkoutUrl) {
    return {
      values,
      errors: { form: "No pudimos conectar con Mercado Pago. Probá de nuevo en un momento o coordiná por WhatsApp." },
    };
  }
  redirect(checkoutUrl);
}
