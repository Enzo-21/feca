import { expect, test } from "@playwright/test";
import { matchProvince } from "../src/lib/places";

/** Provincia que devuelve Google → la de nuestro formulario (`src/lib/places.ts`). */
test("traduce la provincia de Google a la del formulario", () => {
  expect(matchProvince("Córdoba")).toBe("Córdoba");
  expect(matchProvince("Provincia de Buenos Aires")).toBe("Buenos Aires");
  expect(matchProvince("Buenos Aires")).toBe("Buenos Aires");
  expect(matchProvince("Ciudad Autónoma de Buenos Aires")).toBe("Ciudad Autónoma de Buenos Aires");
  expect(matchProvince("Buenos Aires", "Ciudad Autónoma de Buenos Aires")).toBe("Ciudad Autónoma de Buenos Aires");
  expect(matchProvince("Tierra del Fuego, Antártida e Islas del Atlántico Sur")).toBe("Tierra del Fuego");
  expect(matchProvince("Entre Rios")).toBe("Entre Ríos");
  expect(matchProvince("Santa Fe")).toBe("Santa Fe");
  expect(matchProvince("Montevideo")).toBeUndefined();
});
