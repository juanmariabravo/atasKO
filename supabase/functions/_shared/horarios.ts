// Fechas y horas locales con zona horaria. Sin llamadas ni archivos: se prueba con `node --test`
// y se usa igual desde Node (validación) y Deno (Edge Functions).

export const ZONA = "Europe/Madrid";

function partes(fecha: Date, zona: string): Record<string, number> {
  const formato = new Intl.DateTimeFormat("en-GB", {
    timeZone: zona,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  return Object.fromEntries(
    formato.formatToParts(fecha).filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]),
  );
}

/** Fecha local en formato AAAA-MM-DD. */
export function fechaLocal(ahora: Date, zona = ZONA): string {
  const p = partes(ahora, zona);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Convierte una fecha y hora locales en un instante real, teniendo en cuenta el cambio de hora. */
export function instante(fecha: string, hora: string, zona = ZONA): Date {
  const deseado = Date.parse(`${fecha}T${hora}:00Z`);
  let resultado = deseado;
  // Dos pasadas bastan para corregir el desfase, incluso el día del cambio de hora.
  for (let i = 0; i < 2; i++) {
    const p = partes(new Date(resultado), zona);
    const visto = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    resultado += deseado - visto;
  }
  return new Date(resultado);
}
