import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { buscarEnCartoCiudad, interpretar } from "./cartociudad.ts";

// Respuestas reales de CartoCiudad (geocoder/find), recortadas.
const portal = {
  type: "portal", tip_via: "CALLE", address: "MAYOR", portalNumber: 10, postalCode: "28801",
  muni: "Alcalá de Henares", poblacion: "Alcalá de Henares", lat: 40.48298319245092, lng: -3.3654190759184166,
};
const calleEquivocada = {
  type: "callejero", tip_via: "CALLE", address: "HOSPITAL", portalNumber: null, postalCode: "45420",
  muni: "Almonacid de Toledo", poblacion: "Almonacid de Toledo", lat: 39.75, lng: -3.85,
};

test("acepta un portal del municipio que escribió el usuario", () => {
  assert.deepEqual(interpretar("Calle Mayor 10, Alcalá de Henares", portal), {
    lat: 40.48298319245092, lon: -3.3654190759184166, encontrada: "CALLE MAYOR 10, 28801 Alcalá de Henares",
  });
});

test("compara el municipio sin tener en cuenta tildes ni mayúsculas", () => {
  assert.ok(interpretar("calle mayor 10, alcala de henares", portal));
});

test("rechaza lo que no es un portal: podría ser otro sitio con el mismo nombre", () => {
  assert.equal(interpretar("Hospital Universitario de Toledo", calleEquivocada), null);
});

test("rechaza un portal de un municipio que el usuario no escribió", () => {
  assert.equal(interpretar("Calle Mayor 10", portal), null);
  assert.equal(interpretar("Calle Mayor 10, Madrid", portal), null);
});

test("rechaza coordenadas ausentes o inválidas", () => {
  assert.equal(interpretar("Calle Mayor 10, Alcalá de Henares", { ...portal, lat: null }), null);
});

const fetchReal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchReal; });

test("busca la dirección en CartoCiudad", async () => {
  let url = "";
  globalThis.fetch = async (u) => { url = String(u); return Response.json(portal); };
  const resultado = await buscarEnCartoCiudad("Calle Mayor 10, Alcalá de Henares");
  assert.equal(new URL(url).searchParams.get("q"), "Calle Mayor 10, Alcalá de Henares");
  assert.ok(url.startsWith("https://www.cartociudad.es/geocoder/api/geocoder/find?"));
  assert.equal(resultado?.lat, portal.lat);
});

test("sin resultados (HTTP 204) devuelve null", async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 });
  assert.equal(await buscarEnCartoCiudad("Calle Inventada 99, Zamora"), null);
});

test("si CartoCiudad falla, lanza un error que el motor puede registrar", async () => {
  globalThis.fetch = async () => new Response("caído", { status: 503 });
  await assert.rejects(buscarEnCartoCiudad("Calle Mayor 10, Alcalá de Henares"), /CartoCiudad: error HTTP 503/);
});
