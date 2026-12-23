# Documentación de FECA

Esta carpeta reúne la documentación técnica del sitio. El objetivo es que
cualquier persona (o agente) pueda entender **cómo se generan los documentos
de marca** y **cómo se estructura la información de calidad** sin depender del
conocimiento de quien lo implementó.

## Índice

| Documento | Qué contiene |
| --- | --- |
| [`brand-pdf-system.md`](./brand-pdf-system.md) | Sistema de diseño compartido para **todos** los PDF de marca (colores, tipografías, logo, reglas de layout y de una página). Fuente de verdad de la identidad en documentos. Incluye el módulo de referencia `scripts/lib/brand-pdf.mjs`. |
| [`certificados-por-lote.md`](./certificados-por-lote.md) | **Operación** del pipeline de certificados: estructura de `data/lotes/`, formato del JSON del proveedor, flag `demo` (sin uso hoy), runbook paso a paso, comandos de verificación, reglas de armado (una página + merge) y limitaciones. |
| [`ficha-tecnica-pdf.md`](./ficha-tecnica-pdf.md) | Cómo se genera **hoy** la Ficha Técnica (PDF de una página) del producto: datos, script, toolchain, cómo regenerarla y cómo verificarla. Historial de la implementación. |
| [`plan-certificados-por-lote.md`](./plan-certificados-por-lote.md) | **Plan (historial)**: la arquitectura elegida —una carpeta por lote con el PDF de materia prima + JSON, generación automática del PDF de marca en el `prebuild`, e integración en la web—. Incluye fases, etapas, contrato de datos, riesgos y la investigación de build/Vercel. Estado: implementado. |
| [`seo-pseo-agentes.md`](./seo-pseo-agentes.md) | **Operación** del posicionamiento: rutas nuevas, datos estructurados (JSON-LD), `robots.txt`/`sitemap.xml`, activos para agentes (`llms.txt`, `productos.json`, `lotes.json`), el generador `scripts/generate-seo-assets.mjs`, cómo agregar contenido/lotes y cómo verificar. |
| [`autoria-eeat.md`](./autoria-eeat.md) | **Guía editorial** de autoría y E-E-A-T: regla de no inventar personas/credenciales, roles (FECA institucional vs. revisor profesional), dónde viven `published`/`reviewedBy` en código, claims permitidos y checklist de publicación. |
| [`plan-checkout-mercadopago.md`](./plan-checkout-mercadopago.md) | **Plan (compra online)**: pago con Mercado Pago (Checkout Pro) y envío por Correo Argentino cargado a mano en MiCorreo, sin sacar la compra por WhatsApp; tabla de envío, datos que exige el formulario, webhook y mails, textos legales, y Google (JSON-LD de comerciante + Merchant Center). Estado: fases 1–3 listas para desplegar (pago, envío, cuentas y panel de admin). |
| [`plan-seo-pseo-agentes.md`](./plan-seo-pseo-agentes.md) | **Plan (posicionamiento)**: documento maestro que separa **SEO, pSEO, AEO/GEO y descubrimiento por agentes**, audita el estado actual del sitio, define fuentes únicas, plantillas, datos estructurados, backlog de contenido y roadmap por fases. Estado: implementado. |

## Convenciones

- Los planes usan el prefijo `plan-*.md` (ver `AGENTS.md`).
- Todo se escribe en español (es-AR), salvo nombres de archivos/código.
- Los documentos de calidad muestran la información técnica **verbatim** (los
  nombres de parámetros quedan en inglés tal como vienen en la ficha de
  materia prima); solo el "chrome" del documento (títulos, encabezados,
  etiquetas, pie) está en español.

## Estado actual (resumen)

- La **Ficha Técnica** y el **CoA de marca por lote** se generan en build con el
  mismo toolkit (`@react-pdf/renderer`, JS puro → corre en Vercel). Los PDFs
  están **gitignored**; se recrean con `prebuild`/`predev` o con
  `npm run documentos`.
- Los lotes viven en `data/lotes/<LOT>/<LOT>.json` (fuente de verdad commiteada);
  si existe `<LOT>.pdf`, se mergea como página 2 del CoA. La web lee un índice
  generado (`src/lib/certificates.generated.ts`) — **no hay** lista hardcodeada.
- Hoy hay **un solo certificado real**: el lote `202604-013` (creatina
  monohidrato 200 mesh), que incluye el PDF del proveedor como página 2. El
  pipeline soporta lotes de ejemplo (`"demo": true`), pero no hay ninguno
  cargado.
- Para operar el sistema, ver [`certificados-por-lote.md`](./certificados-por-lote.md);
  para el historial de la decisión, [`plan-certificados-por-lote.md`](./plan-certificados-por-lote.md).
- El **posicionamiento** (SEO/pSEO/AEO y descubrimiento por agentes) está
  implementado: rutas por producto, lote y hub de contenido, JSON-LD, `robots`/
  `sitemap` y activos para agentes generados en build. Para operarlo, ver
  [`seo-pseo-agentes.md`](./seo-pseo-agentes.md).

## Dependencias y seguridad

- **`next` 16.4.1** (subido desde 16.3.5 para corregir el aviso crítico de RCE en
  `next/og`); `sharp` y `source-map-js` quedaron al día con `npm audit fix`.
- **`shadcn` ya no es dependencia**: su único uso era el preset de Tailwind v4
  (`` @import "shadcn/tailwind.css" ``). Ese preset está **vendido verbatim** en
  [`src/app/shadcn-preset.css`](../src/app/shadcn-preset.css) (MIT) para sacar del
  árbol la cadena `ts-morph`/`fast-glob`/`micromatch`. Para actualizarlo, volvé a
  copiar `node_modules/shadcn/dist/tailwind.css` (con `npx shadcn@latest`).
- **`braces` (CVE-2026-93687)**: `npm audit` lo marca *high* **sin parche
  disponible** (afecta todas las versiones hasta 3.0.3). Hoy llega solo por
  `eslint-config-next → @next/eslint-plugin-next → fast-glob → micromatch →
  braces` — tooling de *lint*/build, nunca código en runtime. No es remediable
  por versión; queda a la espera de un release upstream.
