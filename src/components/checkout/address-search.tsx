"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, MapPin, Search } from "lucide-react";
import type { AddressFields, AddressSuggestion } from "@/lib/places";

const DEBOUNCE_MS = 300;
const MIN_CHARS = 3;

const newSession = () => crypto.randomUUID();

/**
 * Buscador de direcciones (Google Places, vía `/api/direcciones`): sugiere mientras se
 * escribe (con espera de 300 ms) y, al elegir una, completa los campos que puede.
 */
export default function AddressSearch({ onSelect }: { onSelect: (fields: AddressFields) => void }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const session = useRef<string | null>(null);
  // El texto que pone `choose` (la dirección elegida) no dispara otra búsqueda.
  const chosenText = useRef<string | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const text = query.trim();
    if (text.length < MIN_CHARS || query === chosenText.current) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      session.current ??= newSession();
      setLoading(true);
      try {
        const params = new URLSearchParams({ q: text, s: session.current });
        const response = await fetch(`/api/direcciones?${params}`, { signal: controller.signal });
        const data = (await response.json()) as { suggestions?: AddressSuggestion[] };
        setSuggestions(data.suggestions ?? []);
        setActive(-1);
        setOpen(true);
        setMessage(response.ok ? null : "No pudimos buscar la dirección. Completala abajo.");
      } catch (error) {
        if ((error as Error).name !== "AbortError") setMessage("No pudimos buscar la dirección. Completala abajo.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  async function choose(suggestion: AddressSuggestion) {
    setOpen(false);
    const text = [suggestion.main, suggestion.secondary].filter(Boolean).join(", ");
    chosenText.current = text;
    setQuery(text);
    setLoading(true);
    try {
      const params = new URLSearchParams({ id: suggestion.id, s: session.current ?? newSession() });
      const response = await fetch(`/api/direcciones?${params}`);
      const data = (await response.json()) as { address?: AddressFields };
      if (!response.ok || !data.address) throw new Error("sin dirección");
      onSelect(data.address);
      setMessage("Listo: revisá los datos de abajo y completá lo que falte.");
    } catch {
      setMessage("No pudimos traer esa dirección. Completala abajo.");
    } finally {
      setLoading(false);
      session.current = null; // la sesión de Google termina con el detalle
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      void choose(suggestions[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const listId = `${id}-sugerencias`;
  const showList = open && query.trim().length >= MIN_CHARS;

  return (
    <div ref={wrapper} className="relative flex flex-col gap-1.5">
      <label htmlFor={`${id}-input`} className="text-xs font-bold uppercase tracking-[2px] text-muted-foreground">
        Buscá tu dirección
      </label>
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          placeholder="Calle y altura, p. ej. Av. Colón 1234, Córdoba"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            if (event.target.value.trim().length < MIN_CHARS) setOpen(false);
          }}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          onKeyDown={onKeyDown}
          className="h-12 w-full rounded-xl border border-border bg-white pr-11 pl-11 text-base text-ink outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:ring-3 focus-visible:ring-brand/20"
        />
        {loading && (
          <Loader2 aria-hidden="true" className="absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        )}
      </div>
      {showList && (
        <ul id={listId} role="listbox" aria-label="Direcciones sugeridas"
          className="absolute top-full right-0 left-0 z-20 mt-1 max-h-72 overflow-auto rounded-xl border border-border bg-white py-1 shadow-lg">
          {suggestions.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted-foreground">Sin resultados. Completá la dirección abajo.</li>
          ) : (
            suggestions.map((suggestion, index) => (
              <li key={suggestion.id} id={`${listId}-${index}`} role="option" aria-selected={index === active}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => void choose(suggestion)}
                onMouseEnter={() => setActive(index)}
                className={`flex cursor-pointer items-start gap-3 px-4 py-2.5 text-sm ${index === active ? "bg-brand-light/40" : ""}`}>
                <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                <span>
                  <span className="font-semibold text-ink">{suggestion.main}</span>
                  {suggestion.secondary && <span className="block text-muted-foreground">{suggestion.secondary}</span>}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground" aria-live="polite">
        {message ?? "Elegí una sugerencia y completamos los campos. Si no aparece, escribila abajo."}
      </p>
    </div>
  );
}
