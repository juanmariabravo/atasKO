// Salud del servicio: si el planificador funciona, y alarmas para el responsable.

/** Compara el secreto recibido con el esperado sin dar pistas por el tiempo que tarda. */
export function mismoSecreto(recibido: string, esperado: string): boolean {
  if (!esperado || recibido.length !== esperado.length) return false;
  let diferencia = 0;
  for (let i = 0; i < esperado.length; i++) diferencia |= recibido.charCodeAt(i) ^ esperado.charCodeAt(i);
  return diferencia === 0;
}

export type EstadoPlanificador = { atrasadas: number; cron_activo: boolean; ultima_ejecucion: string | null };

/** El cron se ejecuta cada 15 segundos: 5 minutos sin hacerlo es un fallo claro. */
const SIN_EJECUTARSE = 5 * 60_000;

export function evaluarSalud(estado: EstadoPlanificador, ahora: Date): { ok: boolean; problemas: string[] } {
  const problemas: string[] = [];
  if (!estado.cron_activo) problemas.push("el cron de comprobaciones está desactivado");
  const ultima = estado.ultima_ejecucion ? new Date(estado.ultima_ejecucion).getTime() : 0;
  if (ahora.getTime() - ultima > SIN_EJECUTARSE) problemas.push("el cron lleva más de 5 minutos sin ejecutarse");
  if (estado.atrasadas > 0) problemas.push(`${estado.atrasadas} comprobaciones atrasadas más de 3 minutos`);
  return { ok: problemas.length === 0, problemas };
}

/**
 * Alarmas por ntfy (gratuito, app para el móvil). Quien conozca el tema puede leerlas:
 * usa un nombre largo y difícil de adivinar. Sin tema, la alarma solo queda en el registro.
 */
export function crearAlarmaNtfy(tema: string) {
  return async (texto: string): Promise<void> => {
    console.warn(`ALARMA: ${texto}`);
    if (!tema) return;
    const respuesta = await fetch("https://ntfy.sh/", {
      method: "POST",
      body: JSON.stringify({ topic: tema, title: "atasKO: alarma del servidor", message: texto, priority: 4 }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) throw new Error(`ntfy: error HTTP ${respuesta.status}`);
  };
}
