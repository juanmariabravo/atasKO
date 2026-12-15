import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { crearAlarmaNtfy, evaluarSalud, mismoSecreto } from "./salud.ts";

const ahora = new Date("2026-12-16T07:00:00Z");
const sano = { atrasadas: 0, cron_activo: true, ultima_ejecucion: "2026-12-16T06:59:50+00:00" };

test("planificador sano: sin problemas", () => {
  assert.deepEqual(evaluarSalud(sano, ahora), { ok: true, problemas: [] });
});

test("detecta comprobaciones atrasadas", () => {
  const salud = evaluarSalud({ ...sano, atrasadas: 3 }, ahora);
  assert.equal(salud.ok, false);
  assert.match(salud.problemas[0], /3 comprobaciones atrasadas/);
});

test("detecta el cron desactivado", () => {
  assert.match(evaluarSalud({ ...sano, cron_activo: false }, ahora).problemas[0], /desactivado/);
});

test("detecta que el cron lleva más de 5 minutos sin ejecutarse", () => {
  assert.equal(evaluarSalud({ ...sano, ultima_ejecucion: "2026-12-16T06:55:30+00:00" }, ahora).ok, true);
  assert.match(evaluarSalud({ ...sano, ultima_ejecucion: "2026-12-16T06:54:00+00:00" }, ahora).problemas[0], /sin ejecutarse/);
  assert.match(evaluarSalud({ ...sano, ultima_ejecucion: null }, ahora).problemas[0], /sin ejecutarse/);
});

const fetchReal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchReal; });

test("la alarma se envía al tema de ntfy configurado", async () => {
  let cuerpo: any;
  globalThis.fetch = async (_url, opciones) => {
    cuerpo = JSON.parse(String(opciones?.body));
    return new Response("{}");
  };
  await crearAlarmaNtfy("tema-secreto")("TomTom: 80 % del tope diario");
  assert.equal(cuerpo.topic, "tema-secreto");
  assert.equal(cuerpo.message, "TomTom: 80 % del tope diario");
});

test("sin tema configurado, la alarma solo queda en el registro", async () => {
  let llamadas = 0;
  globalThis.fetch = async () => { llamadas++; return new Response("{}"); };
  await crearAlarmaNtfy("")("algo");
  assert.equal(llamadas, 0);
});

test("el secreto debe coincidir exactamente, y sin secreto configurado no entra nadie", () => {
  assert.equal(mismoSecreto("abc", "abc"), true);
  assert.equal(mismoSecreto("abd", "abc"), false);
  assert.equal(mismoSecreto("ab", "abc"), false);
  assert.equal(mismoSecreto("", ""), false);
});
