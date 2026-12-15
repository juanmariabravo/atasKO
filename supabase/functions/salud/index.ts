// Edge Function «salud»: la consulta la vigilancia de GitHub Actions cada hora.
// Responde 200 si el planificador funciona y 503 si no, con los problemas encontrados.

import { crearBd } from "../_shared/bd.ts";
import { evaluarSalud, mismoSecreto } from "../_shared/salud.ts";

const entorno = (nombre: string) => Deno.env.get(nombre) ?? "";
const bd = crearBd(entorno("SUPABASE_URL"), entorno("SUPABASE_SERVICE_ROLE_KEY"));

Deno.serve(async (peticion) => {
  if (!mismoSecreto(peticion.headers.get("x-cron-secreto") ?? "", entorno("CRON_SECRETO"))) {
    return new Response("No autorizado", { status: 401 });
  }
  try {
    const salud = evaluarSalud(await bd.estadoPlanificador(), new Date());
    return Response.json(salud, { status: salud.ok ? 200 : 503 });
  } catch (error) {
    return Response.json({ ok: false, problemas: [(error as Error).message] }, { status: 503 });
  }
});
