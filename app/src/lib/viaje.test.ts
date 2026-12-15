import assert from "node:assert/strict";
import { test } from "node:test";
import { aParametros, borradorVacio, validarCuando, validarCuanto, validarDonde, type Borrador } from "./viaje.ts";

const casa = { texto: "CALLE MAYOR 10, Alcalá de Henares", lat: 40.483, lon: -3.365 };
const oficina = { texto: "CALLE ALCALA 50, Madrid", lat: 40.419, lon: -3.697 };
const completo = (cambios: Partial<Borrador> = {}): Borrador => ({
  ...borradorVacio(),
  nombre: "Trabajo",
  origen: casa,
  destino: oficina,
  dias: { 1: "08:00", 5: "07:00" },
  minimo: "30",
  maximo: "40",
  ...cambios,
});

test("dónde: pide nombre, origen y destino distintos", () => {
  assert.deepEqual(validarDonde(completo()), {});
  assert.ok(validarDonde(completo({ nombre: "  " })).nombre);
  assert.ok(validarDonde(completo({ origen: null })).origen);
  assert.ok(validarDonde(completo({ destino: casa })).destino);
});

test("cuándo: al menos un día de la semana, o una fecha futura", () => {
  const hoy = "2026-12-16";
  assert.deepEqual(validarCuando(completo(), hoy), {});
  assert.ok(validarCuando(completo({ dias: {} }), hoy).horario);
  assert.deepEqual(validarCuando(completo({ modo: "puntual", fecha: "2026-12-20", horaPuntual: "10:30" }), hoy), {});
  assert.ok(validarCuando(completo({ modo: "puntual", fecha: null }), hoy).horario);
  assert.ok(validarCuando(completo({ modo: "puntual", fecha: "2026-12-15" }), hoy).horario);
});

test("cuánto: números enteros, mínimo hasta el máximo", () => {
  assert.deepEqual(validarCuanto(completo()), {});
  assert.ok(validarCuanto(completo({ minimo: "" })).minimo);
  assert.ok(validarCuanto(completo({ maximo: "abc" })).maximo);
  assert.ok(validarCuanto(completo({ minimo: "40", maximo: "30" })).maximo);
  assert.ok(validarCuanto(completo({ maximo: "700" })).maximo);
});

test("se convierte en los parámetros de guardar_viaje, con una hora por día", () => {
  assert.deepEqual(aParametros(completo()), {
    p_nombre: "Trabajo",
    p_origen: casa.texto, p_origen_lat: casa.lat, p_origen_lon: casa.lon, p_origen_encontrado: casa.texto,
    p_destino: oficina.texto, p_destino_lat: oficina.lat, p_destino_lon: oficina.lon, p_destino_encontrado: oficina.texto,
    p_minimo: 30, p_maximo: 40,
    p_horarios: [{ dia: 1, hora: "08:00" }, { dia: 5, hora: "07:00" }],
  });
});

test("un viaje puntual se guarda con su fecha", () => {
  const p = aParametros(completo({ modo: "puntual", fecha: "2026-12-20", horaPuntual: "10:30" }));
  assert.deepEqual(p.p_horarios, [{ fecha: "2026-12-20", hora: "10:30" }]);
});
