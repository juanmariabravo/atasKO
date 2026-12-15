import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { crearExpoPush } from "./push.ts";

const fetchReal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchReal; });

test("Expo Push: envía con prioridad alta y traduce cada respuesta", async () => {
  let peticion: { url: string; cuerpo: any } | undefined;
  globalThis.fetch = async (url, opciones) => {
    peticion = { url: String(url), cuerpo: JSON.parse(String(opciones?.body)) };
    return Response.json({ data: [
      { status: "ok", id: "x" },
      { status: "error", message: "no registrado", details: { error: "DeviceNotRegistered" } },
    ] });
  };
  const resultado = await crearExpoPush().enviar([
    { to: "ExponentPushToken[a]", title: "T", body: "C", data: { comprobacion_id: 1 } },
    { to: "ExponentPushToken[b]", title: "T", body: "C" },
  ]);
  assert.equal(peticion?.url, "https://exp.host/--/api/v2/push/send");
  assert.equal(peticion?.cuerpo[0].priority, "high");
  assert.equal(peticion?.cuerpo[0].channelId, "alertas");
  assert.deepEqual(resultado, [{ ok: true }, { ok: false, error: "DeviceNotRegistered" }]);
});

test("Expo Push: si el servicio falla, todos los envíos cuentan como fallidos", async () => {
  globalThis.fetch = async () => new Response("caído", { status: 503 });
  const resultado = await crearExpoPush().enviar([{ to: "ExponentPushToken[a]", title: "T", body: "C" }]);
  assert.deepEqual(resultado, [{ ok: false, error: "Expo Push: error HTTP 503" }]);
});
