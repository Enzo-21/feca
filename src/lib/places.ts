import { provinces, type Province } from "@/lib/sellers";

/**
 * Buscador de direcciones con Google Places API (New), solo desde el servidor: la clave
 * (`GOOGLE_MAPS_API_KEY`, proyecto `feca-web` de Google Cloud, cuenta de FECA) nunca
 * llega al navegador. El formulario le pregunta a `/api/direcciones` y esta ruta a Google.
 *
 * Costos: las sugerencias y el detalle van con el mismo `sessionToken`, así Google
 * cobra una sesión por dirección elegida (y el detalle pide solo campos «Essentials»).
 * Sin la clave, el buscador no aparece y el comprador completa los campos a mano.
 */
export function isPlacesConfigured(): boolean {
  return Boolean(process.env.GOOGLE_MAPS_API_KEY);
}

const API = "https://places.googleapis.com/v1";

export type AddressSuggestion = { id: string; main: string; secondary: string };

/** Lo que se puede completar del formulario con la dirección elegida. */
export type AddressFields = {
  street?: string;
  streetNumber?: string;
  city?: string;
  province?: Province;
  postalCode?: string;
};

export class PlacesError extends Error {}

async function call<T>(path: string, init: RequestInit & { fieldMask?: string } = {}): Promise<T> {
  const { fieldMask, ...rest } = init;
  const response = await fetch(`${API}${path}`, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": process.env.GOOGLE_MAPS_API_KEY ?? "",
      ...(fieldMask ? { "X-Goog-FieldMask": fieldMask } : {}),
    },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    throw new PlacesError(`Places respondió ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }
  return response.json() as Promise<T>;
}

type AutocompleteResponse = {
  suggestions?: {
    placePrediction?: {
      placeId: string;
      text?: { text: string };
      structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } };
    };
  }[];
};

/** Sugerencias de direcciones en Argentina para lo que escribió el comprador. */
export async function suggestAddresses(input: string, sessionToken: string): Promise<AddressSuggestion[]> {
  const data = await call<AutocompleteResponse>("/places:autocomplete", {
    method: "POST",
    body: JSON.stringify({
      input,
      sessionToken,
      includedRegionCodes: ["ar"],
      includedPrimaryTypes: ["street_address", "premise", "subpremise", "route"],
      languageCode: "es",
    }),
  });
  return (data.suggestions ?? []).flatMap(({ placePrediction: p }) =>
    p
      ? [
          {
            id: p.placeId,
            main: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "",
            secondary: p.structuredFormat?.secondaryText?.text ?? "",
          },
        ]
      : []
  );
}

type PlaceResponse = {
  addressComponents?: { longText: string; shortText: string; types: string[] }[];
};

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^provincia de /, "")
    .trim();

/** Provincia de Google («Provincia de Buenos Aires», «Tierra del Fuego, Antártida…») → la nuestra. */
export function matchProvince(name: string, locality?: string): Province | undefined {
  const folded = fold(name);
  if (/ciudad autonoma|capital federal|^caba$/.test(folded)) return "Ciudad Autónoma de Buenos Aires";
  // Google a veces devuelve «Buenos Aires» como provincia para la Ciudad.
  if (folded === "buenos aires" && locality && /ciudad autonoma|capital federal/.test(fold(locality))) {
    return "Ciudad Autónoma de Buenos Aires";
  }
  return (
    provinces.find((p) => fold(p) === folded) ??
    provinces.find((p) => folded.startsWith(fold(p)) && p !== "Buenos Aires")
  );
}

/** Los campos del formulario a partir de la dirección elegida. */
export async function addressDetails(placeId: string, sessionToken: string): Promise<AddressFields> {
  const data = await call<PlaceResponse>(
    `/places/${encodeURIComponent(placeId)}?languageCode=es&regionCode=ar&sessionToken=${encodeURIComponent(sessionToken)}`,
    { fieldMask: "addressComponents" }
  );
  const find = (type: string) => data.addressComponents?.find((c) => c.types.includes(type));
  const city =
    find("locality")?.longText ??
    find("sublocality")?.longText ??
    find("administrative_area_level_2")?.longText;
  const provinceName = find("administrative_area_level_1")?.longText;
  // Google da el CP como «5000», «X5000» o el CPA completo «X5000ABC»: nos quedamos con lo que valida el formulario.
  const rawPostal = find("postal_code")?.longText?.toUpperCase().replace(/\s/g, "") ?? "";
  const postalCode = /^[A-Z]\d{4}[A-Z]{3}$/.test(rawPostal)
    ? rawPostal
    : (/\d{4}/.exec(rawPostal)?.[0] ?? undefined);
  return {
    street: find("route")?.longText,
    streetNumber: find("street_number")?.longText,
    city,
    province: provinceName ? matchProvince(provinceName, city) : undefined,
    postalCode,
  };
}
