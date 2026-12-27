# Plan: compra online con Mercado Pago + envío por Correo Argentino (y Google Shopping)

> **Estado: en curso (2026-12-22).** Fases 1–3 implementadas para probar en local con
> credenciales de prueba (ver «Hallazgos de la implementación» abajo). Pedidos en MongoDB Atlas.
> Vercel listo para producción (2026-12-22): variables de Mongo y Resend cargadas (tipo
> Config), dominio `admin.creatinafeca.com.ar` y funciones en São Paulo (`gru1`,
> `vercel.json`). Falta: desplegar, legal (D8/D9) y Google (Fase 5).

## Hallazgos de la implementación (2026-12-22)

- **App de MP «FECA Web»** creada (Checkout Pro, API de Orders); credenciales de prueba en
  `.env.local`, de producción en Vercel (ver memoria del proyecto). Resuelve D1 y D10
  (Vercel está en plan Pro).
- **La API de Orders es estricta y no guarda datos propios:** rechaza `metadata`,
  `notification_url` y `statement_descriptor`; la descripción de un ítem admite 256
  caracteres y `external_reference` 64; si se manda `shipment`, la respuesta no trae
  `checkout_url`. **Cambio de arquitectura:** los datos de envío viven en un registro
  propio (`src/lib/order-store.ts`); MP solo guarda el número de pedido.
- **Almacén: MongoDB Atlas** (dueño, 2026-12-22). Proyecto `feca`, cluster gratuito (M0)
  `feca-cluster` en AWS São Paulo (`sa-east-1`, lo más cerca de Argentina), acceso de red
  `0.0.0.0/0` (Vercel no tiene IPs fijas) y usuario de base creado por Atlas (el dueño va
  a crear otro y revocar este si hace falta). Variables: `MONGODB_URI` y `MONGODB_DB`
  (`feca_test` en local, `feca` en producción). Colecciones `orders` (`_id` = número de
  pedido), `order_claims` (avisos mandados una sola vez) y las de cuentas (ver abajo).
  Sin `MONGODB_URI` el pago online no aparece. Las funciones de Vercel corren en
  São Paulo (`"regions": ["gru1"]` en `vercel.json`), la misma región que la base y Resend.
- **Cuentas de compradores y panel de admin** (dueño, 2026-12-22):
  - **Ingreso con código por email**, mismo esquema que mercadosuite (`src/lib/otp.ts`): 6
    dígitos, vence en 1 hora, 5 intentos, 1 minuto entre reenvíos, límites por IP (10
    envíos y 30 intentos cada 15 min) y un solo uso. La cuenta se crea al pedir el primer
    código o tildando «Crear mi cuenta FECA» en el checkout (destildada por defecto). Sin
    Auth.js (en mercadosuite está para Google; acá no hace falta): sesiones propias en
    Mongo con cookie `httpOnly` (`src/lib/accounts.ts`).
  - **`/cuenta`**: los pedidos del email (pagados, pendientes y devueltos) con el
    seguimiento. Ícono «Mi cuenta» en el header solo si las cuentas están activas.
  - **Panel en `admin.creatinafeca.com.ar`** (local: `admin.localhost:3131`):
    `next.config.ts` reescribe ese host a `src/app/admin`; desde el sitio, `/admin` da
    404. Entran solo los emails de `ADMIN_EMAILS`, con el mismo código. Lista «Por
    despachar / Despachados / Todos» con los datos en el orden de MiCorreo; al cargar el
    número de seguimiento le llega al comprador «Tu pedido está en camino».
  - Las páginas de la tienda pasaron a `src/app/(site)` (mismas URLs) para que el panel
    no cargue header, footer ni carrito; `src/app/not-found.tsx` mantiene el 404 con el
    diseño del sitio.
  - **Mails con Resend** (`src/lib/mail.ts`, cuenta en el Chrome de FECA): dominio
    `creatinafeca.com.ar` en São Paulo, registros DKIM/SPF/DMARC cargados en el DNS de
    Vercel el 2026-12-22. La API key es solo de envío. Sin `MAIL_FROM` (desarrollo) el
    mail se imprime en la consola del servidor.
  - La página de resultado exige la clave `k` que viaja en el link de vuelta de MP: el
    número de pedido solo ya no muestra los datos del comprador.
- **D6 resuelto: formulario real de MiCorreo** (Nuevo envío → Individual):
  - Paquete: largo/ancho/alto (cm), peso (kg, coma decimal), valor del contenido ($).
  - Domicilio: nombre y apellido/razón social, provincia (código de Correo: C, B, X…),
    localidad, dirección (calle, altura, piso y dpto. en **un solo campo**), CP de
    **4 dígitos** (MiCorreo valida que corresponda a la provincia), email, código de área
    sin 0 (2–4 dígitos), celular sin 15 (6–10 dígitos), observaciones (opcional, **máx. 30**).
  - Sucursal: nombre, provincia, **sucursal de destino** (lista de ~3.600 sucursales por
    provincia), email, código de área y celular. No pide CP ni dirección.
  - **No pide DNI**: se sacó del formulario (minimización de datos).
  - Servicios: PAQ.AR Clásico (2 a 5 días hábiles) y Expreso (1 a 3). Se usa Clásico.
  - La lista de sucursales no se incrusta en la web: el buscador público de Correo usa
    reCAPTCHA. El comprador la elige con el link al buscador y la escribe.
- **D4 resuelto con datos reales:** tabla por zona y tramo (1/2/3/5/10 kg) cotizada en
  MiCorreo desde Córdoba, en `src/lib/shipping.ts`. Se cobra la tarifa real redondeada a
  la centena.
- **D3 resuelto (dueño, 2026-12-23):** se cotiza con el peso **neto** (300/500/1000 g,
  `packageWeightG`) y sin caja exterior: la bolsa ya viene protegida y la etiqueta va
  pegada encima. El comprador paga un poco menos y la diferencia la pone FECA; en
  MiCorreo se carga el peso real.
- **Tope del envío (dueño, 2026-12-23):** al comprador se le cobra como máximo la tarifa
  de hasta 1 kg de su zona y modalidad, pese lo que pese el pedido (p. ej. 10 × 1 kg paga
  lo mismo que 1 × 300 g). Los tramos más pesados de la tabla quedan como referencia de
  lo que cuesta; el límite de 10 kg para comprar online sigue.
- **D5 resuelto (dueño, 2026-12-23):** envío gratis, en las dos modalidades, cuando los
  productos suman al menos $95.000 (`FREE_SHIPPING_FROM` en `src/lib/shipping.ts`). Con
  envío gratis la order de Mercado Pago va sin el ítem de envío (no acepta montos en 0).
- **Mismo precio con cualquier medio de pago (dueño, 2026-12-23):** el que figura en la
  web, pague por transferencia o por Mercado Pago. Sin descuentos ni recargos.
- **Código postal validado contra la provincia (2026-12-23):** `src/lib/postal-codes.ts`
  (generado; 2.664 CP de 4 dígitos por provincia, del buscador de CPA de Correo según el
  relevamiento del gist `lucasvazq/c4723278…`, 2024-12). Sin datos de CABA ni Jujuy: CABA
  usa 1000–1499 y Jujuy 4500–4699 (aproximado). `postalCodeError` corre en vivo en el
  formulario y en el servidor. La lista está incompleta (faltaba 5019, Córdoba capital):
  un CP que no figura se ACEPTA (solo se revisa formato y rango 1000–9499); se rechaza solo
  si figura en otra provincia y no en la elegida («no corresponde»).
- **Buscador de direcciones con Google (dueño, 2026-12-23):** Places API (New) desde el
  servidor (`src/lib/places.ts`, ruta `/api/direcciones`, componente
  `src/components/checkout/address-search.tsx`). El comprador escribe, ve sugerencias (espera
  de 300 ms) y al elegir se completan calle, altura, localidad, provincia y CP; todo sigue
  editable. Clave `GOOGLE_MAPS_API_KEY` (proyecto `feca-web` de Google Cloud, cuenta de
  FECA, restringida a Places API (New); Config en Vercel), nunca en el navegador. Una
  sesión de Google por dirección elegida; límite de 150 consultas cada 15 min por IP. Sin
  la clave el buscador no aparece.
- **D9 resuelto (dueño, 2026-12-23):** una sola política en `src/lib/policies.ts`, que usan
  `/comprar` (resumen) y `/terminos` (texto completo): mal estado o error → cambio o
  reintegro con envío a cargo de FECA; arrepentimiento dentro de 10 días corridos
  (Ley 24.240, art. 34) con el envase cerrado y el precinto intacto, envío de la
  devolución a cargo de FECA (lo exige la ley; el dueño lo aceptó) y reintegro por el
  mismo medio de pago. Ahí también viven los textos de envíos y pagos (mismo precio con
  cualquier medio). Revisar con el contador junto con D8.
- **D2 (dueño, 2026-12-23):** el plazo de acreditación que deje más plata. Configurado el
  mismo día en Mercado Pago → Costos y cuotas → Checkout: **35 días, 1,56 %** + IVA (las
  otras opciones: al instante 6,60 %, 10 días 4,60 %, 18 días 3,55 %, que era el anterior).


---

## 0. Objetivo

Sumar una segunda forma de comprar en la web **sin sacar la actual**:

| Camino | Para quién | Qué pasa |
| --- | --- | --- |
| **Coordinar por WhatsApp** (existe hoy) | Córdoba, retiro en mano, quien prefiere hablar | Igual que hoy: provincia → mensaje armado → WhatsApp con Meli. |
| **Pagar online y recibir por Correo Argentino** (nuevo) | Otras provincias, quien quiere comprar "como en cualquier tienda" | Completa sus datos de envío → ve el costo → paga con Mercado Pago → llega un mail con el pedido listo para cargar en MiCorreo. |

Y, aprovechando que la web pasa a tener compra online, **que los productos aparezcan
en Google Shopping** (fichas gratuitas de Merchant Center) y con precio/envío/devoluciones
en los resultados normales.

### Decisión tomada: el envío se carga a mano en MiCorreo

No se integra la API de Correo Argentino. El dueño ya despacha con **su cuenta de
MiCorreo**; la web solo tiene que **exigir los datos que pide el formulario de MiCorreo**
y entregarlos ordenados para copiarlos. Ventajas: cero credenciales de Correo, cero
dependencia de una API sin documentación oficial pública, y se puede salir ya.

Consecuencia: el **costo de envío lo calcula la web con una tabla propia** (§3), cargada
a partir de cotizaciones hechas en MiCorreo. La cotización en vivo queda como mejora
opcional (§9).

---

## 1. Decisiones y datos que tiene que resolver el dueño (Fase 0)

Nada de esto lo puede hacer un agente; bloquea las fases indicadas.

| # | Qué | Para qué | Bloquea |
| --- | --- | --- | --- |
| D1 | ✅ CREATINAFECA. **Cuenta de Mercado Pago que cobra** (¿la de FECA? ¿la del dueño?) y sus credenciales de producción y de prueba (panel *Tus integraciones* → crear aplicación *Checkout Pro*). | Crear los pagos. | Fase 3 |
| D2 | ✅ 35 días, 1,56 % (configurado 2026-12-23). **Plazo de acreditación** elegido en Mercado Pago (al instante ≈ 6,29 % + IVA … 35 días ≈ 1,49 % + IVA; confirmar en el panel). | Margen. No cambia el código. | — |
| D3 | ✅ Peso neto, sin caja. **Peso y medidas de la caja** de cada presentación ya embalada (300 g, 500 g, 1 kg) y de combinaciones típicas (p. ej. 2 × 1 kg). | Calcular el envío. | Fase 1 |
| D4 | ✅ (ver hallazgos) **Tabla de envío** (§3): cotizar en MiCorreo desde el CP de origen (Córdoba) a domicilio y a sucursal, por tramo de peso. Elegir entre *tarifa por zona* o *tarifa única nacional*. | Precio del envío. | Fase 1 |
| D5 | ✅ Desde $95.000. **Envío gratis** a partir de cierto monto: ¿sí/no y desde cuánto? | Regla en la tabla. | Fase 1 |
| D6 | ✅ (ver hallazgos) **Campos exactos del formulario de MiCorreo** (abrir un envío nuevo y anotar cuáles son obligatorios). El §4 propone una lista; hay que confirmarla contra el formulario real. | Que no falte ningún dato al cargar. | Fase 2 |
| D7 | ✅ Resend con `creatinafeca.com.ar` verificado; avisos a `ORDER_NOTIFY_EMAIL`. **Mail donde llegan los pedidos** y alta en un servicio de envío de mails (recomendado: Resend, plan gratis) con el dominio `creatinafeca.com.ar` verificado (registros DNS). | Avisos de pedido y confirmación al comprador. | Fase 3 |
| D8 | **Cumplimiento legal** (consultarlo con el contador): QR de *Data Fiscal* de ARCA en el sitio, **botón de arrepentimiento** (Res. 424/2020) y facturación de las ventas online. | Vender online en regla; Merchant Center también lo mira. | Fase 4 |
| D9 | ✅ Fuente única `src/lib/policies.ts` (ver hallazgos). **Política de cambios real.** Hoy `/comprar` dice "podés cambiarlo sin preguntas" y `/terminos` dice "si llega en mal estado o no coincide". Hay que elegir una sola. | Coherencia legal y requisito de Google. | Fase 4–5 |
| D10 | ✅ Pro. Plan de Vercel: confirmar que el plan contratado permite uso comercial (Hobby es solo personal). | Evitar problemas con Vercel. | — |

---

## 2. Arquitectura

Sin base de datos. **Mercado Pago es el registro de los pedidos** (cada pago guarda el
pedido completo en `metadata` y un número de pedido en `external_reference`) y el
**mail es la notificación**.

```
Carrito (drawer)
  └─ "Continuar" → elegir camino
       ├─ WhatsApp ─────────────► igual que hoy (wa.me con el mensaje)
       └─ Pagar online ─► /checkout (formulario + envío + resumen)
                             └─ Server Action: valida, recalcula precios y envío
                                en el servidor, crea el pago en Mercado Pago
                                └─ redirect a Checkout Pro (página de MP)
                                     └─ vuelve a /checkout/resultado
Mercado Pago ──webhook──► /api/mercadopago/webhook
                             └─ verifica firma, consulta el pago a MP
                                └─ si está aprobado: mail al dueño (datos para
                                   MiCorreo) + mail de confirmación al comprador
```

Piezas nuevas:

| Archivo | Qué hace |
| --- | --- |
| `src/lib/products.ts` | + `packageWeightG` y medidas de caja por presentación (fuente única, también para Google). |
| `src/lib/shipping.ts` | Tabla de envío y `quoteShipping({ province, postalCode, items, method })`. Pura, sin red; la usan el cliente (mostrar) y el servidor (cobrar). |
| `src/lib/checkout-schema.ts` | Validación de los datos del comprador (compartida cliente/servidor). Sin dependencias nuevas si alcanza con validación propia. |
| `src/lib/mercadopago.ts` | Cliente mínimo con `fetch` (sin SDK, para no sumar dependencias ni warnings): crear pago, consultar pago, verificar firma del webhook. |
| `src/lib/order-email.ts` | Arma los dos mails (dueño y comprador). |
| `src/app/checkout/page.tsx` + `actions.ts` | Página del formulario y Server Action que crea el pago. `noindex`. |
| `src/app/checkout/resultado/page.tsx` | Vuelta desde MP: consulta el estado real del pago (no confía en la URL), vacía el carrito si está aprobado. `noindex`. |
| `src/app/api/mercadopago/webhook/route.ts` | Route Handler `POST` del webhook. |
| `src/components/cart/cart-drawer.tsx` | El paso "checkout" pasa a ofrecer los dos caminos. |

Variables de entorno (solo en Vercel, **nunca** en el repo ni en la nube de Claude):
`MP_ACCESS_TOKEN`, `MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`, `MONGODB_URI`, `MONGODB_DB`
(`feca` en Production, `feca_test` en Preview y Development), `RESEND_API_KEY`,
`MAIL_FROM`, `ORDER_NOTIFY_EMAIL` y `ADMIN_EMAILS`. Tipo **Config** (`vercel env add …
--no-sensitive`; la CLI 68 las crea «Sensitive» por defecto en Production y Preview, y
una Sensitive no se puede pasar a Config: hay que borrarla y crearla de nuevo).
Son de **runtime**: el build tiene que seguir pasando sin ellas (los builds en la nube
de `AGENTS.md` no las tienen). Si faltan, el botón "Pagar online" no aparece y queda
solo WhatsApp.

Antes de escribir código, leer en `node_modules/next/dist/docs/`:
`01-getting-started/15-route-handlers.md`, `02-guides/forms.md`,
`02-guides/environment-variables.md`, `02-guides/data-security.md` y
`03-api-reference/04-functions/after.md` (Next 16 cambia APIs respecto de versiones previas).

---

## 3. Cálculo del envío

### Datos

- `products.ts`: `packageWeightG` (peso de la caja ya armada) por presentación.
- Peso del pedido = Σ `packageWeightG × cantidad` (peso neto, sin caja: ver D3).
- `shipping.ts`: tabla `{ zona → { domicilio, sucursal } }` por **tramo de peso**
  (p. ej. ≤ 1 kg, ≤ 2 kg, ≤ 5 kg, ≤ 10 kg) y el mapa `provincia → zona`.
- Pedido por encima del último tramo → no se ofrece pago online, se deriva a WhatsApp.
- Envío gratis desde `FREE_SHIPPING_FROM` (D5).

### Zona vs. tarifa única (D4)

| Opción | A favor | En contra |
| --- | --- | --- |
| **Por zona/provincia** | Más justa; Córdoba sale más barato. | Más trabajo cargarla; en Google Merchant Center puede no poder segmentarse por provincia y hay que declarar el valor más alto. |
| **Tarifa única nacional por peso** | Simple de comunicar ("envío a todo el país $X"), coincide 1 a 1 con Google. | Algunos envíos cercanos subsidian a los lejanos. |

El código soporta las dos (una tarifa única es una tabla con una sola zona). Se
recomienda empezar con **tarifa única por peso** (domicilio y sucursal) y pasar a
zonas solo si la diferencia de precio se nota en las ventas.

### Mantenimiento

Correo Argentino actualiza tarifas seguido. Cada vez que cambien: recotizar en
MiCorreo y editar **solo** `src/lib/shipping.ts` (igual que los precios en `products.ts`).
Agregar al encabezado de la tabla la fecha de la última cotización.

---

## 4. Datos que exige el formulario (para cargar en MiCorreo)

Propuesta, **a confirmar contra el formulario real de MiCorreo (D6)**:

| Campo | Obligatorio | Validación |
| --- | --- | --- |
| Nombre y apellido | sí | ≥ 2 palabras |
| DNI | sí | 7–8 dígitos (Correo lo pide al retirar en sucursal; sirve para factura) |
| Email | sí | formato email (MP y la confirmación) |
| Celular | sí | código de área + número (Correo avisa por SMS) |
| Modalidad | sí | `domicilio` o `sucursal` |
| Provincia | sí | lista de `sellers.ts` |
| Localidad | sí | texto |
| Código postal | sí | 4 dígitos, o CPA de 8 caracteres (se guarda también el de 4) |
| Calle, número | si domicilio | texto + número o "S/N" |
| Piso / depto | no | texto |
| Entre calles / referencias | no | texto (va a "observaciones") |
| Sucursal de Correo | si sucursal | texto libre + enlace al buscador de sucursales de Correo Argentino; el dueño la elige en MiCorreo por CP |

El costo se recalcula en vivo cuando cambian provincia, CP, modalidad o el carrito.

En el paso de elegir camino, si la provincia elegida es **Córdoba**, mostrar un aviso
"¿Sos de Córdoba? También podés coordinar entrega o retiro por WhatsApp".

---

## 5. Fases

### Fase 1 — Datos y envío (sin UI)

1. `packageWeightG` y medidas en `products.ts` (D3).
2. `src/lib/shipping.ts` con la tabla (D4/D5) y `quoteShipping`.
3. Tests unitarios simples de `quoteShipping` (tramos, envío gratis, pedido excedido).
   Los tests derivan precios de `products.ts` (regla de `AGENTS.md`).

### Fase 2 — Checkout en la web (sin cobrar todavía)

1. Drawer: el paso "checkout" muestra dos tarjetas — **Pagar online y recibir por
   Correo Argentino** / **Coordinar por WhatsApp**. WhatsApp mantiene exactamente el
   flujo actual (el e2e `agrega al carrito y llega hasta WhatsApp con Meli` no cambia
   salvo el clic extra).
2. `/checkout`: formulario del §4, resumen (productos, envío, total) y botón "Pagar con
   Mercado Pago". Página completa (no el drawer) porque el formulario es largo y MP
   necesita URLs de vuelta. Funciona en mobile (teclado numérico en DNI/CP/celular,
   `autocomplete` correctos).
3. `noindex` en `/checkout*` y fuera del `sitemap`.
4. Textos: "El envío lo despachamos por Correo Argentino en 24/48 h hábiles".

### Fase 3 — Mercado Pago

1. **Producto:** Checkout Pro (redirección a la página de MP: tarjetas, cuotas, dinero
   en cuenta, efectivo). Al implementar, revisar si conviene la **API de Orders**
   (la documentación marca Preferences como *legacy*: sigue soportada, pero lo nuevo
   sale en Orders) y usar la que soporte Checkout Pro en Argentina.
2. **Server Action** de `/checkout`:
   - valida los datos con `checkout-schema.ts`;
   - **recalcula todo en el servidor**: precios desde `products.ts`, envío desde
     `shipping.ts`. Nunca usa montos que vengan del navegador;
   - genera el número de pedido (`FECA-AAAAMMDD-XXXX`) como `external_reference`;
   - crea el pago con: ítems (cada presentación + una línea "Envío Correo Argentino
     — domicilio/sucursal"), `payer` (nombre, email), `metadata` con todos los datos
     del §4, `back_urls` a `/checkout/resultado`, `notification_url` al webhook,
     `statement_descriptor` "FECA";
   - redirige al link de pago de MP.
3. **Webhook** `/api/mercadopago/webhook`:
   - verifica la firma `x-signature` con `MP_WEBHOOK_SECRET`; si no valida, 401;
   - consulta el pago por id a MP (la notificación no se cree tal cual);
   - si `approved`: envía los dos mails. Responde 200 rápido (MP reintenta si no).
   - **Duplicados:** MP puede notificar varias veces. Sin base de datos, se usa la
     *idempotency key* del servicio de mails (`pedido-<payment_id>`) para que el mail
     salga una sola vez.
4. **Mail al dueño** (Reply-To = comprador): asunto `Nuevo pedido pagado FECA-… — $total`;
   cuerpo con los datos **en el mismo orden que el formulario de MiCorreo**, peso y
   medidas del paquete, productos, total cobrado, id de pago de MP.
5. **Mail al comprador:** confirmación, resumen, "te mandamos el número de seguimiento
   cuando despachemos", contacto por WhatsApp.
6. **`/checkout/resultado`:** consulta el pago por `payment_id`; muestra aprobado /
   pendiente (pago en efectivo: "cuando pagues te llega el mail") / rechazado (botón
   reintentar y alternativa WhatsApp). Si está aprobado, vacía el carrito.

### Fase 4 — Legal y textos

1. `/terminos`: precios y pagos (Mercado Pago), envíos (Correo Argentino, plazos,
   costos según la tabla), cambios y devoluciones (D9), derecho de arrepentimiento
   (10 días corridos).
2. `/privacidad`: ahora se recolectan DNI, dirección y teléfono; para qué se usan,
   que los procesa Mercado Pago y que no se guardan en una base propia.
3. **Botón de arrepentimiento** visible (footer) → formulario o WhatsApp, según lo que
   confirme el contador (D8).
4. QR de Data Fiscal en el footer (D8).
5. `/comprar`: metadata y perks ("Pagá con Mercado Pago o coordiná por WhatsApp"),
   alinear la promesa de cambios con D9.

### Fase 5 — Google

Leer antes `docs/seo-pseo-agentes.md` (regla del proyecto).

**a) Datos estructurados (resultados normales).** En `src/lib/structured-data.ts`:

1. `Offer.shippingDetails` (`OfferShippingDetails`: destino AR, costo desde la tabla,
   `deliveryTime` con días de preparación y de tránsito).
2. `hasMerchantReturnPolicy` (`MerchantReturnPolicy`: AR, días de la política D9,
   devolución por correo). Puede ir a nivel `Organization`.
3. `gtin` si el envase tiene código de barras; si no, omitirlo (no inventar).
4. **Corregir `certificateSchema`**: hoy cada certificado de lote se declara como
   `Product` con `Offer` y precio. Para Google son productos duplicados. Pasarlo a un
   tipo documento (p. ej. `Report`/`DigitalDocument` con `about` → el producto real) y
   actualizar `e2e/seo.spec.ts`.
5. Validar con la Prueba de resultados enriquecidos y el informe "Fichas de comerciante"
   de Search Console.

**b) Google Merchant Center (fichas gratuitas en Shopping, Imágenes, Lens, Maps).**

1. `scripts/generate-seo-assets.mjs` genera `public/merchant-feed.xml` (RSS con
   espacio `g:`) desde `products.ts`: `id`, `title`, `description`, `link`,
   `image_link`, `price` (`19000.00 ARS`), `availability`, `condition`, `brand`,
   `gtin` o `identifier_exists=no`, `shipping_weight`, categoría de Google de
   suplementos. Gitignored como el resto de los activos, y cubierto por `e2e/seo.spec.ts`.
2. Dueño: crear la cuenta de Merchant Center, verificar y reclamar el dominio (Search
   Console o meta tag), cargar el feed por URL (descarga diaria), configurar envío
   (tabla por peso igual a la web; si va por zonas y no se puede segmentar por
   provincia, declarar **el valor más alto**, nunca uno menor al real) y política de
   devoluciones.
3. Revisar las fotos de producto: sin textos promocionales ni marcas de agua encima.
4. Textos sin *claims* médicos (ya es regla en `seo-pseo-agentes.md`). La creatina
   monohidrato no está entre los suplementos prohibidos de Google.
5. Actualizar `productos.json` / `llms.txt` con medios de pago y envío.

> Esta fase depende de la 3: Merchant Center pide que el producto se pueda **comprar
> en la página** a la que lleva la ficha. Con solo WhatsApp es probable que lo rechace.

### Fase 6 — Opcional, más adelante

- **Panel `/admin/pedidos`** protegido por contraseña: lista los pagos aprobados
  consultando la API de MP (sin base de datos) con un botón "copiar datos para MiCorreo".
- **Número de seguimiento:** campo en el panel que manda el mail al comprador.
- **Cotización en vivo** con la API de MiCorreo, si en algún momento Correo entrega
  credenciales de API.
- **Google Business Profile** para Córdoba.

---

## 6. Operación diaria (runbook para el dueño)

1. Llega el mail "Nuevo pedido pagado FECA-…".
2. MiCorreo → nuevo envío → copiar los datos del mail en el orden en que aparecen.
3. Pagar la etiqueta, imprimirla y despachar en la sucursal.
4. Responder el mail (va directo al comprador) con el número de seguimiento.
5. Reintegros o cancelaciones: desde el panel de Mercado Pago, buscando el número de pedido.

---

## 7. Verificación

- `npm run lint`, `npx tsc --noEmit`, `npm run build` **sin warnings** y
  `npm run check:dev` limpio (reglas de `AGENTS.md`; antes de cada trabajo pesado,
  `scripts/cloud/heavy-check.sh`).
- e2e (`npm run test:e2e`):
  - WhatsApp sigue llegando a Meli con el mensaje correcto;
  - `/checkout` valida campos obligatorios y muestra el envío correcto según tabla
    (precios y envío derivados de `products.ts` / `shipping.ts`, nunca literales);
  - el botón "Pagar" llama a la acción y redirige (la llamada a MP se intercepta en el
    test; los e2e no usan credenciales);
  - sin variables de entorno, el pago online no aparece y la página no tira errores;
  - `/checkout*` es `noindex`; feed y JSON-LD nuevos válidos.
- **Prueba real en preview:** rama aparte → deploy de preview de Vercel con
  credenciales **de prueba** de MP y usuarios de prueba (comprador/vendedor) → pago
  aprobado, pendiente (efectivo) y rechazado → llegan los mails una sola vez.
- **Prueba en producción:** una compra real de bajo monto con credenciales de
  producción, cargarla en MiCorreo de punta a punta, reintegrarla desde MP.

---

## 8. Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Tarifas de Correo suben y la tabla queda vieja | Fecha de cotización en `shipping.ts`; revisión mensual; margen chico en la tabla. |
| Sin control de stock | Hoy tampoco hay; si algo se agota, ocultar la presentación en `products.ts`. Avisar por mail ante pedidos grandes. |
| Mail que no llega (DNS, spam) | Dominio verificado (D7); el pedido igual queda en MP con todos los datos (y el panel de la Fase 6). |
| Webhook caído | MP reintenta; el pedido queda en MP; `/checkout/resultado` muestra el estado. |
| Datos de envío mal escritos | Validaciones del §4 + confirmación por mail al comprador con los datos para que avise si hay un error. |
| Rechazo en Merchant Center | Checkout online, políticas visibles y coherentes (D8/D9), precios y envío iguales en web, JSON-LD y feed. |

---

## 9. Fuera de alcance (por ahora)

- API de Correo Argentino (cotización en vivo, etiquetas, seguimiento automático).
- Base de datos de pedidos, cuentas de usuario, cupones.
- Mercado Envíos (requiere gestión con Mercado Pago y cambia el operador logístico).
- Publicidad paga en Google Shopping (se puede activar después sobre el mismo feed).
