import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { crearGoogle, crearTomTom } from "../supabase/functions/_shared/proveedores.ts";
import { hayAtasco, instante, resumir, salidaPendiente, textoAviso, validarRutas, type Ruta } from "./reglas.ts";

const ruta: Ruta = {
  nombre: "Trabajo", origen: "A", destino: "B", salida: "08:00",
  dias: ["L", "M", "X", "J", "V"], minimo: 25, maximo: 35,
};
const fetchReal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchReal; });
const json = (datos: unknown, status = 200) => new Response(JSON.stringify(datos), { status });

test("avisa solo si se supera el máximo", () => {
  assert.equal(hayAtasco(35, ruta), false);
  assert.equal(hayAtasco(36, ruta), true);
});

test("las 8:00 se calculan bien en invierno, en verano y en los cambios de hora", () => {
  assert.equal(instante("2026-12-16", "08:00").toISOString(), "2026-12-16T07:00:00.000Z");
  assert.equal(instante("2027-07-01", "08:00").toISOString(), "2027-07-01T06:00:00.000Z");
  assert.equal(instante("2027-03-28", "08:00").toISOString(), "2027-03-28T06:00:00.000Z");
  assert.equal(instante("2027-10-31", "08:00").toISOString(), "2027-10-31T07:00:00.000Z");
});

test("comprueba solo dentro de la antelación y en los días elegidos", () => {
  const es = (iso: string, r = ruta) => salidaPendiente(r, new Date(iso)) !== null;
  assert.equal(es("2026-12-16T06:54:59Z"), false);
  assert.equal(es("2026-12-16T06:55:00Z"), true);
  assert.equal(es("2026-12-16T07:00:00Z"), false); // ya ha salido
  assert.equal(es("2026-12-19T06:57:00Z"), false); // sábado
  assert.equal(es("2026-12-16T06:30:00Z", { ...ruta, antelacion: 30 }), true);
});

test("una salida justo después de medianoche se comprueba el día anterior", () => {
  const nocturna = { ...ruta, salida: "00:02", dias: ["J"] };
  const salida = salidaPendiente(nocturna, new Date("2026-12-16T22:58:00Z")); // miércoles 23:58
  assert.equal(salida?.toISOString(), "2026-12-16T23:02:00.000Z");
});

test("el texto del aviso da cifras concretas", () => {
  const texto = textoAviso(ruta, 43, new Date("2026-12-16T07:00:00Z"), new Date("2026-12-16T06:55:00Z"));
  assert.equal(texto.titulo, "Trabajo: 43 min, 8 más que tu máximo");
  assert.match(texto.cuerpo, /^Sales en 5 min/);
});

test("detecta errores en rutas.json", () => {
  assert.throws(() => validarRutas([{ ...ruta, salida: "8:00" }]), /salida/);
  assert.throws(() => validarRutas([{ ...ruta, maximo: 10 }]), /maximo/);
  assert.throws(() => validarRutas([ruta, ruta]), /repetido/);
});

test("el resumen cruza avisos con tiempos reales", () => {
  const aviso = (fecha: string, si: boolean) => ({ fecha, ruta: "Trabajo", proveedor: "TomTom", aviso: si });
  const viaje = (fecha: string, minutos: number) => ({ fecha, ruta: "Trabajo", minutos });
  assert.deepEqual(
    resumir([aviso("d1", true), aviso("d2", true), aviso("d3", false), aviso("d4", false), aviso("d5", true)],
      [viaje("d1", 45), viaje("d2", 30), viaje("d3", 50), viaje("d4", 30)], [ruta]),
    { TomTom: { aciertos: 1, falsos: 1, perdidos: 1, tranquilos: 1 } },
  );
});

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
  const consulta = { origen: "Calle Mayor 1, Madrid", destino: "B", salida };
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

  await tomtom.minutosPrevistos(consulta);
  assert.equal(peticiones.length, 4); // la segunda vez no vuelve a buscar las direcciones
  assert.equal(encontradas.length, 2);
});

test("TomTom Orbis: avisa si no encuentra la dirección", async () => {
  globalThis.fetch = async () => json({ results: [] });
  await assert.rejects(
    crearTomTom("k").minutosPrevistos({ origen: "Calle Inventada", destino: "B", salida: new Date() }),
    /no encuentra la dirección "Calle Inventada"/,
  );
});

test("Google: envía la petición correcta y convierte a minutos", async () => {
  let cuerpo: any;
  globalThis.fetch = async (_url, opciones) => {
    cuerpo = JSON.parse(String(opciones?.body));
    return json({ routes: [{ duration: "2580s" }] });
  };
  assert.equal(await crearGoogle("clave").minutosPrevistos({ origen: "A", destino: "B", salida: new Date() }), 43);
  assert.equal(cuerpo.routingPreference, "TRAFFIC_AWARE");
  assert.equal("departureTime" in cuerpo, false); // salida inmediata: sin hora pasada
});

test("reintenta los fallos pasajeros, no los de clave, y no muestra la clave", async () => {
  let llamadas = 0;
  globalThis.fetch = async () => (++llamadas < 3 ? json({}, 503) : json({ routes: [{ duration: "600s" }] }));
  const consulta = { origen: "A", destino: "B", salida: new Date() };
  assert.equal(await crearGoogle("k").minutosPrevistos(consulta), 10);
  llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return json({}, 403); };
  await assert.rejects(crearTomTom("SECRETA").minutosPrevistos(consulta), (e: Error) =>
    /403/.test(e.message) && !e.message.includes("SECRETA"));
  assert.equal(llamadas, 1);
});

test("sin ruta disponible da error en vez de inventar un dato", async () => {
  globalThis.fetch = async () => json({});
  await assert.rejects(crearGoogle("k").minutosPrevistos({ origen: "A", destino: "B", salida: new Date() }), /válida/);
});
