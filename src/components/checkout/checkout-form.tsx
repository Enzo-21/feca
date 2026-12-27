"use client";

import Link from "next/link";
import { startTransition, useActionState, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Loader2, Lock, MessageCircle } from "lucide-react";
import { useCart } from "@/components/cart/cart-provider";
import AddressSearch from "@/components/checkout/address-search";
import { startCheckout, type CheckoutState } from "@/app/(site)/checkout/actions";
import { LIMITS, normalizePostalCode, postalCodeError, type CheckoutField } from "@/lib/checkout-schema";
import { formatARS } from "@/lib/format";
import type { AddressFields } from "@/lib/places";
import { provinces, seller, type Province } from "@/lib/sellers";
import {
  CORREO_BRANCH_FINDER_URL,
  FREE_SHIPPING_FROM,
  formatShippingCost,
  missingForFreeShipping,
  quoteShipping,
  SHIPPING_METHOD_LABEL,
  SHIPPING_TRANSIT,
  type ShippingMethod,
} from "@/lib/shipping";

const initialState: CheckoutState = { errors: {}, values: {} };

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-white px-4 text-base text-ink outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/20 aria-invalid:border-destructive";

function Field({
  id,
  label,
  error,
  hint,
  children,
  className,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="text-xs font-bold uppercase tracking-[2px] text-muted-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export default function CheckoutForm({
  accounts,
  sessionEmail,
  addressSearch = false,
}: {
  accounts: boolean;
  sessionEmail: string | null;
  /** Muestra el buscador de direcciones de Google (si está `GOOGLE_MAPS_API_KEY`). */
  addressSearch?: boolean;
}) {
  const { detailedItems, subtotal } = useCart();
  const [state, formAction, pending] = useActionState(startCheckout, initialState);
  const v = state.values;
  const errors = state.errors;

  const [method, setMethod] = useState<ShippingMethod>(
    v.method === "sucursal" ? "sucursal" : "domicilio"
  );
  const [province, setProvince] = useState<string>(v.province ?? "");
  const [postalCode, setPostalCode] = useState<string>(v.postalCode ?? "");
  const [postalTouched, setPostalTouched] = useState(false);
  const cityRef = useRef<HTMLInputElement>(null);
  const streetRef = useRef<HTMLInputElement>(null);
  const streetNumberRef = useRef<HTMLInputElement>(null);

  /** Completa con la dirección elegida en el buscador (los campos siguen editables). */
  function fillAddress(fields: AddressFields) {
    if (fields.province) setProvince(fields.province);
    if (fields.postalCode) {
      setPostalCode(fields.postalCode);
      setPostalTouched(true);
    }
    if (fields.city && cityRef.current) cityRef.current.value = fields.city;
    if (fields.street && streetRef.current) streetRef.current.value = fields.street;
    if (fields.streetNumber && streetNumberRef.current) streetNumberRef.current.value = fields.streetNumber;
  }

  const items = useMemo(
    () => detailedItems.map(({ product, quantity }) => ({ slug: product.slug, quantity })),
    [detailedItems]
  );

  const quote = useMemo(() => {
    const cp = normalizePostalCode(postalCode);
    if (!cp || postalCodeError(postalCode, province) || !(provinces as readonly string[]).includes(province)) {
      return null;
    }
    return quoteShipping({ province: province as Province, postalCode: cp.cp, items });
  }, [province, postalCode, items]);

  const shipping = quote ? quote.cost[method] : null;
  const total = shipping === null ? null : subtotal + shipping;

  // El CP se valida en vivo: al salir del campo, o enseguida si ya tiene más de 4 dígitos.
  const showPostalError = postalTouched || /^\d{5,}$/.test(postalCode.trim());
  const postalError = showPostalError
    ? (postalCodeError(postalCode, province) ?? undefined)
    : errors.postalCode;

  const err = (field: CheckoutField, message = errors[field]) =>
    message ? { "aria-invalid": true as const, "aria-describedby": `${field}-error` } : {};

  if (detailedItems.length === 0) {
    return (
      <div className="rounded-3xl bg-white p-6 text-graphite shadow-sm sm:p-10">
        <p>
          Tu carrito está vacío.{" "}
          <Link href="/comprar" className="font-semibold text-brand underline">
            Elegí tu FECA
          </Link>{" "}
          para empezar.
        </p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="grid gap-8 lg:grid-cols-[1fr_380px]"
      onSubmit={(event) => {
        // Sin `action={…}`: así React no resetea el formulario y no se pierde lo escrito.
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
    >
      <input type="hidden" name="items" value={JSON.stringify(items)} />

      <div className="flex flex-col gap-8 rounded-3xl bg-white p-6 shadow-sm sm:p-10">
        <fieldset className="flex flex-col gap-5">
          <legend className="mb-5 font-display text-xl uppercase text-ink">Tus datos</legend>
          <Field id="name" label="Nombre y apellido" error={errors.name}>
            <input id="name" name="name" autoComplete="name" required maxLength={LIMITS.name}
              defaultValue={v.name} className={inputClass} {...err("name")} />
          </Field>
          <Field id="email" label="Email" error={errors.email}
            hint="Te llega la confirmación del pago y el seguimiento del envío.">
            <input id="email" name="email" type="email" autoComplete="email" required
              maxLength={LIMITS.email} defaultValue={v.email ?? sessionEmail ?? undefined}
              className={inputClass} {...err("email")} />
          </Field>
          {accounts && !sessionEmail && (
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-feather p-4 text-sm leading-relaxed text-graphite">
              <input type="checkbox" name="createAccount"
                className="mt-1 h-4 w-4 shrink-0 accent-brand" />
              <span>
                <span className="font-semibold text-ink">Crear mi cuenta FECA</span> para ver mis pedidos y
                el seguimiento de los envíos. Sin contraseña: entrás con un código que te llega al email.
              </span>
            </label>
          )}
          <div className="grid grid-cols-[110px_1fr] gap-3">
            <Field id="areaCode" label="Cód. área" error={errors.areaCode}>
              <input id="areaCode" name="areaCode" inputMode="numeric" autoComplete="tel-area-code"
                placeholder="351" maxLength={5} required defaultValue={v.areaCode}
                className={inputClass} {...err("areaCode")} />
            </Field>
            <Field id="phone" label="Celular" error={errors.phone}
              hint="Sin el 0 ni el 15. Correo te avisa por SMS.">
              <input id="phone" name="phone" inputMode="numeric" autoComplete="tel-local"
                placeholder="1234567" maxLength={12} required defaultValue={v.phone}
                className={inputClass} {...err("phone")} />
            </Field>
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-5">
          <legend className="mb-5 font-display text-xl uppercase text-ink">Envío por Correo Argentino</legend>

          <div role="radiogroup" aria-label="Modalidad de entrega" className="grid gap-3 sm:grid-cols-2">
            {(["domicilio", "sucursal"] as const).map((option) => (
              <label key={option}
                className={`flex cursor-pointer flex-col gap-1 rounded-2xl border-2 p-4 transition-colors ${
                  method === option ? "border-brand bg-brand-light/30" : "border-border hover:border-brand/40"
                }`}>
                <span className="flex items-center gap-2">
                  <input type="radio" name="method" value={option} checked={method === option}
                    onChange={() => setMethod(option)} className="accent-brand" />
                  <span className="text-sm font-bold uppercase tracking-wide text-ink">
                    {SHIPPING_METHOD_LABEL[option]}
                  </span>
                </span>
                <span className="pl-6 text-sm text-graphite">
                  {quote
                    ? formatShippingCost(quote.cost[option])
                    : postalError
                      ? "Revisá el código postal"
                      : "Completá provincia y CP"}
                </span>
              </label>
            ))}
          </div>

          {addressSearch && <AddressSearch onSelect={fillAddress} />}

          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="province" label="Provincia" error={errors.province}>
              <div className="relative">
                <select id="province" name="province" autoComplete="address-level1" required
                  value={province} onChange={(event) => setProvince(event.target.value)}
                  className={`${inputClass} appearance-none pr-11`} {...err("province")}>
                  <option value="">Elegí tu provincia</option>
                  {provinces.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
                <ChevronDown aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              </div>
            </Field>
            <Field id="postalCode" label="Código postal" error={postalError}>
              <input id="postalCode" name="postalCode" autoComplete="postal-code" required
                placeholder="5000" maxLength={9} value={postalCode}
                onChange={(event) => setPostalCode(event.target.value)}
                onBlur={() => setPostalTouched(true)}
                className={inputClass} {...err("postalCode", postalError)} />
            </Field>
          </div>

          {province === "Córdoba" && (
            <p className="flex gap-2 rounded-2xl bg-feather p-4 text-sm leading-relaxed text-graphite">
              <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              <span>
                ¿Sos de Córdoba? También podés coordinar la entrega o el retiro con {seller.name}{" "}
                <a href={`https://wa.me/${seller.whatsapp}`} target="_blank" rel="noreferrer"
                  className="font-semibold text-brand underline">por WhatsApp</a>.
              </span>
            </p>
          )}

          <Field id="city" label="Localidad" error={errors.city}>
            <input ref={cityRef} id="city" name="city" autoComplete="address-level2" required maxLength={LIMITS.city}
              defaultValue={v.city} className={inputClass} {...err("city")} />
          </Field>

          {method === "domicilio" ? (
            <>
              <div className="grid grid-cols-[1fr_120px] gap-3">
                <Field id="street" label="Calle" error={errors.street}>
                  <input ref={streetRef} id="street" name="street" autoComplete="address-line1" required
                    maxLength={LIMITS.street} defaultValue={v.street} className={inputClass} {...err("street")} />
                </Field>
                <Field id="streetNumber" label="Altura" error={errors.streetNumber}>
                  <input ref={streetNumberRef} id="streetNumber" name="streetNumber" inputMode="numeric" required placeholder="1234"
                    maxLength={LIMITS.streetNumber} defaultValue={v.streetNumber} className={inputClass}
                    {...err("streetNumber")} />
                </Field>
              </div>
              <Field id="floorApt" label="Piso y depto. (opcional)" error={errors.floorApt}>
                <input id="floorApt" name="floorApt" autoComplete="address-line2" placeholder="3° B"
                  maxLength={LIMITS.floorApt} defaultValue={v.floorApt} className={inputClass} {...err("floorApt")} />
              </Field>
              <Field id="notes" label="Indicaciones para el cartero (opcional)" error={errors.notes}
                hint={`Hasta ${LIMITS.notes} caracteres, p. ej. «timbre 2» o «portón negro».`}>
                <input id="notes" name="notes" maxLength={LIMITS.notes} defaultValue={v.notes}
                  className={inputClass} {...err("notes")} />
              </Field>
            </>
          ) : (
            <Field id="branch" label="Sucursal de Correo donde retirás" error={errors.branch}
              hint={
                <>
                  Buscala en el{" "}
                  <a href={CORREO_BRANCH_FINDER_URL} target="_blank" rel="noreferrer"
                    className="font-semibold text-brand underline">buscador de sucursales de Correo Argentino</a>{" "}
                  y escribí el nombre o la dirección.
                </>
              }>
              <input id="branch" name="branch" required maxLength={LIMITS.branch} defaultValue={v.branch}
                placeholder="p. ej. Rosario Centro, Córdoba 721" className={inputClass} {...err("branch")} />
            </Field>
          )}
        </fieldset>
      </div>

      <aside className="flex h-fit flex-col gap-5 rounded-3xl bg-white p-6 shadow-sm sm:p-8 lg:sticky lg:top-28">
        <h2 className="font-display text-xl uppercase text-ink">Tu pedido</h2>
        <ul className="flex flex-col gap-3 text-sm">
          {detailedItems.map(({ product, quantity, lineTotal }) => (
            <li key={product.slug} className="flex justify-between gap-3">
              <span className="text-graphite">
                {quantity} × {product.size}
              </span>
              <span className="font-semibold text-ink">{formatARS(lineTotal)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-3">
            <span className="text-graphite">Envío ({method})</span>
            <span className="font-semibold text-ink">
              {shipping === null ? "—" : formatShippingCost(shipping)}
            </span>
          </li>
        </ul>
        <div className="flex items-center justify-between border-t border-border pt-4">
          <span className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Total</span>
          <span className="font-display text-2xl text-ink" data-testid="checkout-total">
            {total === null ? formatARS(subtotal) : formatARS(total)}
          </span>
        </div>
        <p className="rounded-2xl bg-feather p-3 text-sm text-graphite" data-testid="free-shipping">
          {missingForFreeShipping(subtotal) === 0
            ? "Tenés envío gratis."
            : `Sumá ${formatARS(missingForFreeShipping(subtotal))} más y el envío es gratis (desde ${formatARS(FREE_SHIPPING_FROM)}).`}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Despachamos en 24/48 h hábiles por Correo Argentino (PAQ.AR Clásico, {SHIPPING_TRANSIT}).
        </p>

        {(errors.form || errors.items) && (
          <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">
            {errors.form ?? errors.items}
          </p>
        )}

        <button type="submit" disabled={pending}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand px-6 text-sm font-bold uppercase tracking-[1px] text-white transition-colors hover:bg-brand-dark disabled:opacity-60">
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
          Pagar con Mercado Pago
        </button>
        <p className="text-center text-xs text-muted-foreground">
          Tarjetas, cuotas, dinero en cuenta o efectivo. El pago se hace en Mercado Pago.
        </p>
      </aside>
    </form>
  );
}
