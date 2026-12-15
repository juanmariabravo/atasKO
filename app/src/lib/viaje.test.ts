import assert from "node:assert/strict";
import { test } from "node:test";
import { aBorrador, aParametros, borradorVacio, resumenHorario, validarCuando, validarCuanto, validarDonde, type Borrador } from "./viaje.ts";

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

test("un viaje guardado vuelve a ser un borrador para editarlo", () => {
  const guardado = {
    nombre: "Trabajo",
    origen: casa.texto, origen_lat: casa.lat, origen_lon: casa.lon,
    destino: oficina.texto, destino_lat: oficina.lat, destino_lon: oficina.lon,
    minimo: 30, maximo: 40,
  };
  const b = aBorrador(guardado, [{ dia: 5, fecha: null, hora: "07:00:00" }, { dia: 1, fecha: null, hora: "08:00:00" }]);
  assert.deepEqual(b, completo());
  // Ida y vuelta: al guardarlo sin cambios, la base de datos recibe lo mismo.
  assert.deepEqual(aParametros(b).p_horarios, [{ dia: 1, hora: "08:00" }, { dia: 5, hora: "07:00" }]);
});

test("un viaje puntual vuelve con su fecha y hora", () => {
  const b = aBorrador(
    { nombre: "Médico", origen: "A", origen_lat: null, origen_lon: null, destino: "B", destino_lat: 40, destino_lon: -3, minimo: 20, maximo: 30 },
    [{ dia: null, fecha: "2027-01-15", hora: "10:30:00" }],
  );
  assert.equal(b.modo, "puntual");
  assert.equal(b.fecha, "2027-01-15");
  assert.equal(b.horaPuntual, "10:30");
  // Sin coordenadas guardadas, el usuario tendrá que volver a elegir la dirección.
  assert.equal(b.origen, null);
  assert.deepEqual(b.destino, { texto: "B", lat: 40, lon: -3 });
});

test("resumen de los horarios para el detalle", () => {
  assert.equal(resumenHorario(completo()), "Lunes a las 08:00 · Viernes a las 07:00");
  assert.equal(resumenHorario(completo({ dias: { 1: "08:00", 2: "08:00", 3: "08:00", 4: "08:00", 5: "08:00" } })),
    "De lunes a viernes a las 08:00");
  assert.equal(resumenHorario(completo({ modo: "puntual", fecha: "2027-01-15", horaPuntual: "10:30" })),
    "Viernes 15 de enero a las 10:30");
});
