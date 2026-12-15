import assert from "node:assert/strict";
import { test } from "node:test";
import { hayAtasco, instante, resumir, salidaPendiente, textoAviso, validarRutas, type Ruta } from "./reglas.ts";

const ruta: Ruta = {
  nombre: "Trabajo", origen: "A", destino: "B", salida: "08:00",
  dias: ["L", "M", "X", "J", "V"], minimo: 25, maximo: 35,
};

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
