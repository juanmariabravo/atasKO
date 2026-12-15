// Formatos de fecha y hora para la app, en español y con la hora de España.
// Sin dependencias de React Native: se prueba con `node --test`.

const ZONA = "Europe/Madrid";

const fechaLocal = (fecha: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(fecha);

const hora = (fecha: Date) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, hour: "numeric", minute: "2-digit" }).format(fecha);

/** «Hoy a las 8:00», «Mañana a las 7:30» o «Lunes 21 de diciembre a las 8:00». */
export function cuandoSale(salidaIso: string, ahora = new Date()): string {
  const salida = new Date(salidaIso);
  const dia = fechaLocal(salida);
  const manana = new Date(ahora.getTime() + 24 * 3600_000);
  if (dia === fechaLocal(ahora)) return `Hoy a las ${hora(salida)}`;
  if (dia === fechaLocal(manana)) return `Mañana a las ${hora(salida)}`;
  const texto = new Intl.DateTimeFormat("es-ES", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" })
    .format(salida)
    .replace(",", "");
  return `${texto.charAt(0).toUpperCase()}${texto.slice(1)} a las ${hora(salida)}`;
}

/** Fecha de hoy en España, "AAAA-MM-DD". */
export const hoyEnEspaña = (ahora = new Date()) => fechaLocal(ahora);
