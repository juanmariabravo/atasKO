import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { sugerir, ubicar } from "./direcciones.ts";

const fetchReal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchReal; });

// Respuestas reales de CartoCiudad (geocoder/candidates), recortadas.
const candidatos = [
  { id: "13.PV.MUN_280050431949", type: "portal", address: "CALLE MAYOR 10, Alcalá de Henares", lat: 40.483, lng: -3.365 },
  { id: "451680012250", type: "callejero", address: "SUBIDA HOSPITAL, Toledo", lat: 0, lng: 0 },
];

test("con menos de 3 letras no pide sugerencias", async () => {
  let llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return Response.json([]); };
  assert.deepEqual(await sugerir("ca"), []);
  assert.equal(llamadas, 0);
});

test("pide sugerencias a CartoCiudad y las devuelve con su texto", async () => {
  let url = "";
  globalThis.fetch = async (u) => { url = String(u); return Response.json(candidatos); };
  const lista = await sugerir("calle mayor 10 alcala");
  assert.equal(new URL(url).pathname, "/geocoder/api/geocoder/candidates");
  assert.equal(new URL(url).searchParams.get("q"), "calle mayor 10 alcala");
  assert.deepEqual(lista.map((s) => s.texto), ["CALLE MAYOR 10, Alcalá de Henares", "SUBIDA HOSPITAL, Toledo"]);
});

test("una sugerencia con coordenadas se ubica sin otra petición", async () => {
  let llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return Response.json(candidatos); };
  const [portal] = await sugerir("calle mayor 10 alcala");
  llamadas = 0;
  assert.deepEqual(await ubicar(portal), { texto: "CALLE MAYOR 10, Alcalá de Henares", lat: 40.483, lon: -3.365 });
  assert.equal(llamadas, 0);
});

test("una calle sin coordenadas las pide por su identificador", async () => {
  globalThis.fetch = async () => Response.json(candidatos);
  const [, calle] = await sugerir("hospital toledo");
  let url = "";
  globalThis.fetch = async (u) => { url = String(u); return Response.json({ lat: 39.86, lng: -4.013 }); };
  assert.deepEqual(await ubicar(calle), { texto: "SUBIDA HOSPITAL, Toledo", lat: 39.86, lon: -4.013 });
  assert.equal(new URL(url).searchParams.get("id"), "451680012250");
  assert.equal(new URL(url).searchParams.get("type"), "callejero");
});

test("descarta sugerencias fuera de España", async () => {
  globalThis.fetch = async () => Response.json([{ id: "x", type: "portal", address: "Lejos", lat: 51.5, lng: -0.1 }]);
  assert.deepEqual(await sugerir("calle lejana"), []);
});

test("si CartoCiudad falla, lo dice con un error claro", async () => {
  globalThis.fetch = async () => new Response("", { status: 503 });
  await assert.rejects(sugerir("calle mayor"), /No se pueden buscar direcciones/);
});
