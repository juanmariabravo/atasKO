// Acceso a la base de datos a través de la API REST de Supabase (PostgREST), sin dependencias.
// Usa la clave de servicio: solo se ejecuta en el servidor.

import type { EstadoFinal, Reclamada } from "../_shared/motor.ts";

export function crearBd(url: string, clave: string) {
  async function pedir(ruta: string, opciones: RequestInit = {}): Promise<any> {
    const respuesta = await fetch(`${url}/rest/v1/${ruta}`, {
      ...opciones,
      headers: {
        apikey: clave,
        Authorization: `Bearer ${clave}`,
        "Content-Type": "application/json",
        ...opciones.headers,
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) throw new Error(`Base de datos: HTTP ${respuesta.status} en ${ruta.split("?")[0]}: ${await respuesta.text()}`);
    const texto = await respuesta.text();
    return texto ? JSON.parse(texto) : null;
  }

  return {
    reclamar(limite: number): Promise<Reclamada[]> {
      return pedir("rpc/reclamar_comprobaciones", { method: "POST", body: JSON.stringify({ p_limite: limite }) });
    },

    async tokensDe(usuarioId: string): Promise<string[]> {
      const filas = await pedir(`dispositivos?select=token_push&usuario_id=eq.${encodeURIComponent(usuarioId)}`);
      return filas.map((f: { token_push: string }) => f.token_push);
    },

    async registrarAlerta(comprobacionId: number): Promise<boolean> {
      // Si ya existe, PostgREST no inserta nada y devuelve una lista vacía.
      const filas = await pedir("alertas?on_conflict=comprobacion_id", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
        body: JSON.stringify({ comprobacion_id: comprobacionId }),
      });
      return filas.length > 0;
    },

    async terminar(id: number, estado: EstadoFinal, error?: string): Promise<void> {
      await pedir("rpc/terminar_comprobacion", {
        method: "POST",
        body: JSON.stringify({ p_id: id, p_estado: estado, p_error: error ?? null }),
      });
    },
  };
}
