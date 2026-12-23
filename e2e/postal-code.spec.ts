import { expect, test } from "@playwright/test";
import { postalCodeError } from "../src/lib/checkout-schema";

/** Validación del código postal del checkout (`postalCodeError`), sin navegador. */
test.describe("Código postal", () => {
  test("acepta el CP de la provincia elegida", () => {
    expect(postalCodeError("5000", "Córdoba")).toBeNull();
    expect(postalCodeError("X5000ABC", "Córdoba")).toBeNull();
    expect(postalCodeError("1900", "Buenos Aires")).toBeNull();
    expect(postalCodeError("1425", "Ciudad Autónoma de Buenos Aires")).toBeNull();
    expect(postalCodeError("4600", "Jujuy")).toBeNull();
    expect(postalCodeError("9410", "Tierra del Fuego")).toBeNull();
  });

  test("rechaza un CP de otra provincia", () => {
    expect(postalCodeError("1900", "Córdoba")).toMatch(/no corresponde/);
    expect(postalCodeError("B1900ABC", "Córdoba")).toMatch(/no corresponde/);
    expect(postalCodeError("5500", "Ciudad Autónoma de Buenos Aires")).toMatch(/no corresponde/);
  });

  test("rechaza un CP que no existe o con formato inválido", () => {
    expect(postalCodeError("0123", "Córdoba")).toMatch(/No encontramos/);
    expect(postalCodeError("9999")).toMatch(/No encontramos/);
    expect(postalCodeError("123123", "Córdoba")).toMatch(/4 dígitos/);
  });

  test("sin provincia elegida solo exige que el CP exista", () => {
    expect(postalCodeError("1900")).toBeNull();
  });
});
