import assert from "node:assert/strict";
import { test } from "node:test";
import { cuandoSale } from "./formato.ts";

const ahora = new Date("2026-12-16T05:00:00Z"); // miércoles 16, 6:00 en Madrid

test("hoy y mañana se dicen así, con la hora local", () => {
  assert.equal(cuandoSale("2026-12-16T07:00:00Z", ahora), "Hoy a las 8:00");
  assert.equal(cuandoSale("2026-12-17T06:30:00Z", ahora), "Mañana a las 7:30");
});

test("más adelante, con el día de la semana y la fecha", () => {
  assert.equal(cuandoSale("2026-12-21T07:00:00Z", ahora), "Lunes 21 de diciembre a las 8:00");
});

test("usa la hora de España también en verano", () => {
  assert.equal(cuandoSale("2027-07-01T06:00:00Z", new Date("2027-07-01T04:00:00Z")), "Hoy a las 8:00");
});

test("a medianoche, el día local manda", () => {
  // 23:30 UTC del miércoles son las 0:30 del jueves en Madrid.
  assert.equal(cuandoSale("2026-12-16T23:30:00Z", ahora), "Mañana a las 0:30");
});
