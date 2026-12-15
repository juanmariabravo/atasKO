// Edge Function «comprobar»: la llama el cron de la base de datos cada minuto.
// Reclama las comprobaciones que vencen, consulta el tráfico y avisa si se supera el máximo.

import { procesarTodas, type Dependencias } from "../_shared/motor.ts";
import { crearGoogle, crearTomTom, type Proveedor } from "../_shared/proveedores.ts";
import { crearExpoPush } from "../_shared/push.ts";
import { crearBd } from "./bd.ts";

const entorno = (nombre: string) => Deno.env.get(nombre) ?? "";

// Fuera del manejador: mientras la función sigue caliente, TomTom no repite la búsqueda de direcciones.
const proveedores: Record<string, Proveedor | undefined> = {
  tomtom: entorno("TOMTOM_API_KEY") ? crearTomTom(entorno("TOMTOM_API_KEY")) : undefined,
  google: entorno("GOOGLE_API_KEY") ? crearGoogle(entorno("GOOGLE_API_KEY")) : undefined,
};
const bd = crearBd(entorno("SUPABASE_URL"), entorno("SUPABASE_SERVICE_ROLE_KEY"));
const push = crearExpoPush();

const deps: Dependencias = {
  proveedor(nombre) {
    const proveedor = proveedores[nombre];
    if (!proveedor) throw new Error(`El proveedor «${nombre}» no tiene clave configurada en el servidor`);
    return proveedor;
  },
  tokensDe: bd.tokensDe,
  registrarAlerta: bd.registrarAlerta,
  enviarPush: push.enviar,
  terminar: bd.terminar,
  ahora: () => new Date(),
};

/** Compara sin dar pistas por el tiempo que tarda. */
function mismoSecreto(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diferencia = 0;
  for (let i = 0; i < a.length; i++) diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferencia === 0;
}

Deno.serve(async (peticion) => {
  if (!mismoSecreto(peticion.headers.get("x-cron-secreto") ?? "", entorno("CRON_SECRETO"))) {
    return new Response("No autorizado", { status: 401 });
  }
  try {
    const reclamadas = await bd.reclamar(50);
    const resultados = await procesarTodas(reclamadas, deps);
    const resumen: Record<string, number> = {};
    for (const r of resultados) resumen[r] = (resumen[r] ?? 0) + 1;
    if (reclamadas.length) console.log(`Comprobaciones: ${JSON.stringify(resumen)}`);
    return Response.json({ procesadas: reclamadas.length, resumen });
  } catch (error) {
    console.error((error as Error).message);
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
});
