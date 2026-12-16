import assert from "node:assert/strict";
import { test } from "node:test";
import { urlRuta } from "./ruta.ts";

test("abre la ruta en coche con las coordenadas guardadas", () => {
  const url = new URL(urlRuta({ origen: "CALLE MAYOR 10, Alcalá", origen_lat: 40.483, origen_lon: -3.365,
    destino: "CALLE ALCALA 50, Madrid", destino_lat: 40.419, destino_lon: -3.697 }));
  assert.equal(url.origin + url.pathname, "https://www.google.com/maps/dir/");
  assert.equal(url.searchParams.get("api"), "1");
  assert.equal(url.searchParams.get("origin"), "40.483,-3.365");
  assert.equal(url.searchParams.get("destination"), "40.419,-3.697");
  assert.equal(url.searchParams.get("travelmode"), "driving");
});

test("sin coordenadas usa el texto de la dirección", () => {
  const url = new URL(urlRuta({ origen: "Calle A 1, Sonseca", origen_lat: null, origen_lon: null,
    destino: "Hospital, Toledo", destino_lat: null, destino_lon: null }));
  assert.equal(url.searchParams.get("origin"), "Calle A 1, Sonseca");
  assert.equal(url.searchParams.get("destination"), "Hospital, Toledo");
});
