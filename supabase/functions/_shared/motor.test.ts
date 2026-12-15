import assert from "node:assert/strict";
import { test } from "node:test";
import { procesar, procesarTodas, type Dependencias, type Reclamada } from "./motor.ts";
import type { Proveedor } from "./proveedores.ts";
import type { MensajePush } from "./push.ts";
import type { Coordenadas } from "./cartociudad.ts";
import type { Lugar } from "./proveedores.ts";

const ahora = new Date("2026-12-16T06:55:00Z");
const reclamada = (cambios: Partial<Reclamada> = {}): Reclamada => ({
  id: 1, viaje_id: "v1", fecha: "2026-12-16", salida_en: "2026-12-16T07:00:00+00:00", intentos: 1,
  nombre: "Trabajo", origen: "Calle A 1, Sonseca", destino: "Calle B 2, Yuncler", paradas: [], maximo: 35,
  origen_lat: null, origen_lon: null, destino_lat: null, destino_lon: null,
  proveedor: "tomtom", usuario_id: "u1", ...cambios,
});

/** Dependencias falsas que anotan lo que se les pide. */
function falsas(minutos: number | Error, opciones: {
  tokens?: string[]; alertaNueva?: boolean; pushFalla?: boolean;
  reserva?: { permitida: boolean; alarma: string | null };
  /** Lo que devuelve CartoCiudad para cada texto; si falta, no lo encuentra. */
  carto?: Record<string, Coordenadas | Error>;
} = {}) {
  const registro = {
    consultas: [] as { proveedor: string; salida: Date; origen: Lugar; destino: Lugar }[],
    push: [] as MensajePush[],
    alertas: [] as number[],
    terminadas: [] as { id: number; estado: string; error?: string }[],
    reservas: [] as [string, number][],
    ubicadas: [] as string[],
    guardadas: [] as { viajeId: string; extremo: string; texto: string; coordenadas: Coordenadas }[],
    alarmas: [] as string[],
    olvidados: [] as string[],
  };
  const proveedor = (nombre: string): Proveedor => ({
    nombre,
    async minutosPrevistos({ salida, origen, destino }) {
      registro.consultas.push({ proveedor: nombre, salida, origen, destino });
      if (minutos instanceof Error) throw minutos;
      return minutos;
    },
  });
  const deps: Dependencias = {
    proveedor,
    async tokensDe() { return opciones.tokens ?? ["ExponentPushToken[movil]"]; },
    async registrarAlerta(id) { registro.alertas.push(id); return opciones.alertaNueva ?? true; },
    async enviarPush(mensajes) {
      registro.push.push(...mensajes);
      return mensajes.map(() => (opciones.pushFalla ? { ok: false, error: "DeviceNotRegistered" } : { ok: true }));
    },
    async terminar(id, estado, error) { registro.terminadas.push({ id, estado, error }); },
    async reservarPeticion(proveedor, peticiones) {
      registro.reservas.push([proveedor, peticiones]);
      return opciones.reserva ?? { permitida: true, alarma: null };
    },
    async alarma(texto) { registro.alarmas.push(texto); },
    async olvidarDispositivo(token) { registro.olvidados.push(token); },
    async ubicar(texto) {
      registro.ubicadas.push(texto);
      const r = opciones.carto?.[texto];
      if (r instanceof Error) throw r;
      return r ?? null;
    },
    async guardarCoordenadas(viajeId, extremo, texto, coordenadas) {
      registro.guardadas.push({ viajeId, extremo, texto, coordenadas });
    },
    ahora: () => ahora,
  };
  return { deps, registro };
}

test("sin atasco: no avisa y cierra como normal", async () => {
  const { deps, registro } = falsas(35);
  assert.equal(await procesar(reclamada(), deps), "normal");
  assert.equal(registro.push.length, 0);
  assert.deepEqual(registro.terminadas, [{ id: 1, estado: "normal", error: undefined }]);
});

test("consulta al proveedor del usuario con la hora de salida", async () => {
  const { deps, registro } = falsas(30);
  await procesar(reclamada({ proveedor: "google" }), deps);
  assert.deepEqual(registro.consultas.map((c) => [c.proveedor, c.salida]), [["google", new Date("2026-12-16T07:00:00Z")]]);
});

test("con atasco: registra la alerta, envía el push con cifras concretas y cierra como aviso", async () => {
  const { deps, registro } = falsas(43, { tokens: ["ExponentPushToken[a]", "ExponentPushToken[b]"] });
  assert.equal(await procesar(reclamada(), deps), "aviso");
  assert.deepEqual(registro.alertas, [1]);
  assert.equal(registro.push.length, 2);
  assert.equal(registro.push[0].title, "Trabajo: 43 min, 8 más que tu máximo");
  assert.match(registro.push[0].body, /^Sales en 5 min/);
  // La app muestra en el aviso los botones de esta categoría: abrir la ruta y silenciar por hoy.
  assert.equal(registro.push[0].categoryId, "aviso");
  assert.deepEqual(registro.terminadas, [{ id: 1, estado: "aviso", error: undefined }]);
});

test("con Google, el aviso cita la fuente", async () => {
  const { deps, registro } = falsas(43);
  await procesar(reclamada({ proveedor: "google" }), deps);
  assert.match(registro.push[0].body, /Google Maps/);
});

test("si la alerta ya estaba registrada no se repite el push", async () => {
  const { deps, registro } = falsas(43, { alertaNueva: false });
  assert.equal(await procesar(reclamada(), deps), "aviso");
  assert.equal(registro.push.length, 0);
});

test("si el proveedor falla: sin datos, nunca normal", async () => {
  const { deps, registro } = falsas(new Error("TomTom: error HTTP 503"));
  assert.equal(await procesar(reclamada(), deps), "sin_datos");
  assert.deepEqual(registro.terminadas, [{ id: 1, estado: "sin_datos", error: "TomTom: error HTTP 503" }]);
});

test("si la salida ya ha pasado no consulta ni avisa", async () => {
  const { deps, registro } = falsas(43);
  assert.equal(await procesar(reclamada({ salida_en: "2026-12-16T06:54:00Z" }), deps), "descartada");
  assert.equal(registro.consultas.length, 0);
  assert.equal(registro.push.length, 0);
});

test("sin móviles registrados: cierra como aviso y lo anota", async () => {
  const { deps, registro } = falsas(43, { tokens: [] });
  assert.equal(await procesar(reclamada(), deps), "aviso");
  assert.equal(registro.alertas.length, 0);
  assert.match(registro.terminadas[0].error ?? "", /sin dispositivos/);
});

test("si el push falla, se anota el error", async () => {
  const { deps, registro } = falsas(43, { pushFalla: true });
  assert.equal(await procesar(reclamada(), deps), "aviso");
  assert.match(registro.terminadas[0].error ?? "", /DeviceNotRegistered/);
});

test("un error inesperado en una comprobación no frena a las demás", async () => {
  const { deps, registro } = falsas(30);
  const terminar = deps.terminar;
  deps.terminar = async (id, estado, error) => {
    if (id === 2) throw new Error("base de datos caída");
    return terminar(id, estado, error);
  };
  const resultados = await procesarTodas([reclamada({ id: 1 }), reclamada({ id: 2 }), reclamada({ id: 3 })], deps);
  assert.deepEqual(resultados, ["normal", "error", "normal"]);
  assert.deepEqual(registro.terminadas.map((t) => t.id), [1, 3]);
});

test("no hace más consultas a la vez que el límite", async () => {
  let enCurso = 0;
  let maximo = 0;
  const { deps } = falsas(30);
  deps.proveedor = (nombre) => ({
    nombre,
    async minutosPrevistos() {
      maximo = Math.max(maximo, ++enCurso);
      await new Promise((r) => setTimeout(r, 5));
      enCurso--;
      return 30;
    },
  });
  await procesarTodas(Array.from({ length: 12 }, (_, i) => reclamada({ id: i })), deps, 3);
  assert.equal(maximo, 3);
});

test("cuenta cada consulta contra el tope del proveedor", async () => {
  const { deps, registro } = falsas(30);
  await procesar(reclamada({ proveedor: "google" }), deps);
  assert.deepEqual(registro.reservas, [["google", 1]]);
});

test("con el tope alcanzado no consulta: sin datos", async () => {
  const { deps, registro } = falsas(43, { reserva: { permitida: false, alarma: null } });
  assert.equal(await procesar(reclamada(), deps), "sin_datos");
  assert.equal(registro.consultas.length, 0);
  assert.match(registro.terminadas[0].error ?? "", /tope/);
});

test("al llegar al 80 % del tope lanza la alarma y sigue consultando", async () => {
  const { deps, registro } = falsas(30, { reserva: { permitida: true, alarma: "TomTom: 80 % del tope diario" } });
  assert.equal(await procesar(reclamada(), deps), "normal");
  assert.deepEqual(registro.alarmas, ["TomTom: 80 % del tope diario"]);
});

test("si la alarma falla, la comprobación sigue su curso", async () => {
  const { deps } = falsas(30, { reserva: { permitida: true, alarma: "aviso" } });
  deps.alarma = async () => { throw new Error("ntfy caído"); };
  assert.equal(await procesar(reclamada(), deps), "normal");
});

test("una comprobación descartada no gasta cuota", async () => {
  const { deps, registro } = falsas(43);
  await procesar(reclamada({ salida_en: "2026-12-16T06:54:00Z" }), deps);
  assert.equal(registro.reservas.length, 0);
});

test("olvida los móviles que Expo da por desinstalados, y solo esos", async () => {
  const { deps, registro } = falsas(43, { tokens: ["ExponentPushToken[viejo]", "ExponentPushToken[nuevo]"] });
  deps.enviarPush = async (mensajes) => mensajes.map((m) =>
    m.to.includes("viejo") ? { ok: false, error: "DeviceNotRegistered" } : { ok: true });
  await procesar(reclamada(), deps);
  assert.deepEqual(registro.olvidados, ["ExponentPushToken[viejo]"]);
});

test("otros fallos del push no borran el móvil", async () => {
  const { deps, registro } = falsas(43);
  deps.enviarPush = async (mensajes) => mensajes.map(() => ({ ok: false, error: "MessageRateExceeded" }));
  await procesar(reclamada(), deps);
  assert.deepEqual(registro.olvidados, []);
});

const enA = { lat: 39.68, lon: -3.95, encontrada: "CALLE A 1, 45100 Sonseca" };
const enB = { lat: 40.1, lon: -3.9, encontrada: "CALLE B 2, 45529 Yuncler" };

test("TomTom sin coordenadas: las busca en CartoCiudad, las guarda y consulta solo la ruta", async () => {
  const { deps, registro } = falsas(30, { carto: { "Calle A 1, Sonseca": enA, "Calle B 2, Yuncler": enB } });
  await procesar(reclamada(), deps);
  assert.deepEqual(registro.guardadas, [
    { viajeId: "v1", extremo: "origen", texto: "Calle A 1, Sonseca", coordenadas: enA },
    { viajeId: "v1", extremo: "destino", texto: "Calle B 2, Yuncler", coordenadas: enB },
  ]);
  assert.deepEqual(registro.consultas[0].origen, { texto: "Calle A 1, Sonseca", lat: 39.68, lon: -3.95 });
  assert.deepEqual(registro.reservas, [["tomtom", 1]]);
});

test("TomTom con coordenadas guardadas: ni las busca ni gasta más de una petición", async () => {
  const { deps, registro } = falsas(30);
  await procesar(reclamada({ origen_lat: 39.68, origen_lon: -3.95, destino_lat: 40.1, destino_lon: -3.9 }), deps);
  assert.deepEqual(registro.ubicadas, []);
  assert.deepEqual(registro.consultas[0].destino, { texto: "Calle B 2, Yuncler", lat: 40.1, lon: -3.9 });
  assert.deepEqual(registro.reservas, [["tomtom", 1]]);
});

test("si CartoCiudad no está seguro, TomTom busca esa dirección y se cuenta la petición extra", async () => {
  const { deps, registro } = falsas(30, { carto: { "Calle A 1, Sonseca": enA } });
  await procesar(reclamada(), deps);
  assert.deepEqual(registro.consultas[0].destino, { texto: "Calle B 2, Yuncler" });
  assert.equal(registro.guardadas.length, 1);
  assert.deepEqual(registro.reservas, [["tomtom", 2]]);
});

test("si CartoCiudad falla, la comprobación sigue con la búsqueda de TomTom", async () => {
  const caida = new Error("CartoCiudad: error HTTP 503");
  const { deps, registro } = falsas(30, { carto: { "Calle A 1, Sonseca": caida, "Calle B 2, Yuncler": caida } });
  assert.equal(await procesar(reclamada(), deps), "normal");
  assert.deepEqual(registro.reservas, [["tomtom", 3]]);
});

test("si no se pueden guardar las coordenadas, se usan igualmente en esta consulta", async () => {
  const { deps, registro } = falsas(30, { carto: { "Calle A 1, Sonseca": enA, "Calle B 2, Yuncler": enB } });
  deps.guardarCoordenadas = async () => { throw new Error("base de datos caída"); };
  assert.equal(await procesar(reclamada(), deps), "normal");
  assert.deepEqual(registro.reservas, [["tomtom", 1]]);
});

test("Google recibe el texto de las direcciones: no se buscan coordenadas", async () => {
  const { deps, registro } = falsas(30, { carto: { "Calle A 1, Sonseca": enA } });
  await procesar(reclamada({ proveedor: "google" }), deps);
  assert.deepEqual(registro.ubicadas, []);
  assert.deepEqual(registro.consultas[0].origen, { texto: "Calle A 1, Sonseca" });
});
