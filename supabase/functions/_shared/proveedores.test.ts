import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { crearGoogle, crearTomTom } from "./proveedores.ts";

const fetchReal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchReal; });
const json = (datos: unknown, status = 200) => new Response(JSON.stringify(datos), { status });

test("TomTom Orbis: localiza, pide la hora de salida y convierte a minutos", async () => {
  const peticiones: { url: URL; cabeceras: Headers; cuerpo: any }[] = [];
  globalThis.fetch = async (url, opciones) => {
    peticiones.push({
      url: new URL(String(url)),
      cabeceras: new Headers(opciones?.headers),
      cuerpo: opciones?.body ? JSON.parse(String(opciones.body)) : undefined,
    });
    return String(url).includes("/geocode")
      ? json({ results: [{ title: "Calle Mayor 1, 28013 Madrid", position: { type: "Point", coordinates: [-3.7, 40.4, 650] } }] })
      : json({ routes: [{ summary: { travelDurationInSeconds: 2580 } }] });
  };
  const encontradas: string[] = [];
  const salida = new Date(Date.now() + 300_000);
  const tomtom = crearTomTom("clave", (_direccion, encontrada) => encontradas.push(encontrada));
  const consulta = { origen: { texto: "Calle Mayor 1, Madrid" }, destino: { texto: "B" }, salida };
  assert.equal(await tomtom.minutosPrevistos(consulta), 43);

  const [busqueda, , ruta] = peticiones;
  assert.equal(busqueda.url.pathname, "/maps/orbis/places/geocode");
  assert.equal(busqueda.url.searchParams.get("query"), "Calle Mayor 1, Madrid");
  assert.equal(busqueda.cabeceras.get("TomTom-Api-Version"), "2");
  assert.equal(ruta.url.pathname, "/maps/orbis/routing/routes/calculate");
  assert.equal(ruta.cabeceras.get("TomTom-Api-Version"), "3");
  assert.equal(ruta.cabeceras.get("Attributes"), "routes.summary");
  assert.equal(ruta.cuerpo.departureDateTime, salida.toISOString());
  // Orbis usa longitud y después latitud.
  assert.deepEqual(ruta.cuerpo.routePlanningLocations.origin, { type: "Point", coordinates: [-3.7, 40.4] });
  // La clave viaja en la cabecera, nunca en la dirección web.
  assert.ok(peticiones.every((p) => p.cabeceras.get("TomTom-Api-Key") === "clave" && !p.url.href.includes("clave")));

  // Las condiciones de TomTom (Cache-Control: no-cache) no permiten reutilizar búsquedas: se repiten siempre.
  await tomtom.minutosPrevistos(consulta);
  assert.equal(peticiones.length, 6);
  assert.equal(encontradas.length, 4);
});

test("TomTom Orbis: con coordenadas no busca direcciones, solo calcula la ruta", async () => {
  const peticiones: { url: string; cuerpo: any }[] = [];
  globalThis.fetch = async (url, opciones) => {
    peticiones.push({ url: String(url), cuerpo: JSON.parse(String(opciones?.body ?? "null")) });
    return String(url).includes("/geocode")
      ? json({ results: [{ title: "Puerta del Sol, Madrid", position: { type: "Point", coordinates: [-3.70, 40.42] } }] })
      : json({ routes: [{ summary: { travelDurationInSeconds: 1800 } }] });
  };
  const minutos = await crearTomTom("k").minutosPrevistos({
    origen: { texto: "Calle Mayor 10, Alcalá de Henares", lat: 40.483, lon: -3.365 },
    destino: { texto: "Puerta del Sol, Madrid" },
    salida: new Date(),
  });
  assert.equal(minutos, 30);
  assert.equal(peticiones.filter((p) => p.url.includes("/geocode")).length, 1); // solo el destino, sin coordenadas
  const ruta = peticiones.find((p) => p.url.includes("/routing/"));
  assert.deepEqual(ruta?.cuerpo.routePlanningLocations.origin, { type: "Point", coordinates: [-3.365, 40.483] });
});

test("TomTom Orbis: avisa si no encuentra la dirección", async () => {
  globalThis.fetch = async () => json({ results: [] });
  await assert.rejects(
    crearTomTom("k").minutosPrevistos({ origen: { texto: "Calle Inventada" }, destino: { texto: "B" }, salida: new Date() }),
    /no encuentra la dirección "Calle Inventada"/,
  );
});

test("Google: envía la petición correcta y convierte a minutos", async () => {
  let cuerpo: any;
  globalThis.fetch = async (_url, opciones) => {
    cuerpo = JSON.parse(String(opciones?.body));
    return json({ routes: [{ duration: "2580s" }] });
  };
  assert.equal(await crearGoogle("clave").minutosPrevistos({ origen: { texto: "A" }, destino: { texto: "B" }, salida: new Date() }), 43);
  assert.equal(cuerpo.routingPreference, "TRAFFIC_AWARE");
  assert.equal("departureTime" in cuerpo, false); // salida inmediata: sin hora pasada
});

test("reintenta los fallos pasajeros, no los de clave, y no muestra la clave", async () => {
  let llamadas = 0;
  globalThis.fetch = async () => (++llamadas < 3 ? json({}, 503) : json({ routes: [{ duration: "600s" }] }));
  const consulta = { origen: { texto: "A" }, destino: { texto: "B" }, salida: new Date() };
  assert.equal(await crearGoogle("k").minutosPrevistos(consulta), 10);
  llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return json({}, 403); };
  await assert.rejects(crearTomTom("SECRETA").minutosPrevistos(consulta), (e: Error) =>
    /403/.test(e.message) && !e.message.includes("SECRETA"));
  assert.equal(llamadas, 1);
});

test("sin ruta disponible da error en vez de inventar un dato", async () => {
  globalThis.fetch = async () => json({});
  await assert.rejects(crearGoogle("k").minutosPrevistos({ origen: { texto: "A" }, destino: { texto: "B" }, salida: new Date() }), /válida/);
});
