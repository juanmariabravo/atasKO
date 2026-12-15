// Borrador de un viaje mientras se crea: validación de cada paso y conversión a guardar_viaje.
// Sin dependencias de React Native: se prueba con `node --test`.
import type { Direccion } from "./direcciones";

export type Borrador = {
  nombre: string;
  origen: Direccion | null;
  destino: Direccion | null;
  modo: "semanal" | "puntual";
  /** Día de la semana (1 = lunes ... 7 = domingo) → hora de salida "HH:MM". */
  dias: Partial<Record<number, string>>;
  fecha: string | null; // "AAAA-MM-DD", para los puntuales
  horaPuntual: string;
  minimo: string; // texto tal cual lo escribe el usuario
  maximo: string;
};

export type Errores = Partial<Record<"nombre" | "origen" | "destino" | "horario" | "minimo" | "maximo", string>>;

export const DIAS = [
  { dia: 1, corto: "L", largo: "Lunes" },
  { dia: 2, corto: "M", largo: "Martes" },
  { dia: 3, corto: "X", largo: "Miércoles" },
  { dia: 4, corto: "J", largo: "Jueves" },
  { dia: 5, corto: "V", largo: "Viernes" },
  { dia: 6, corto: "S", largo: "Sábado" },
  { dia: 7, corto: "D", largo: "Domingo" },
];

export const borradorVacio = (): Borrador => ({
  nombre: "",
  origen: null,
  destino: null,
  modo: "semanal",
  dias: {},
  fecha: null,
  horaPuntual: "08:00",
  minimo: "",
  maximo: "",
});

export function validarDonde(b: Borrador): Errores {
  const e: Errores = {};
  if (!b.nombre.trim()) e.nombre = "Ponle un nombre, por ejemplo «Trabajo».";
  else if (b.nombre.trim().length > 60) e.nombre = "El nombre es demasiado largo.";
  if (!b.origen) e.origen = "Elige el origen entre las sugerencias.";
  if (!b.destino) e.destino = "Elige el destino entre las sugerencias.";
  else if (b.origen && b.origen.lat === b.destino.lat && b.origen.lon === b.destino.lon) {
    e.destino = "El destino no puede ser el mismo lugar que el origen.";
  }
  return e;
}

export function validarCuando(b: Borrador, hoy: string): Errores {
  if (b.modo === "semanal") {
    return Object.keys(b.dias).length ? {} : { horario: "Elige al menos un día." };
  }
  if (!b.fecha) return { horario: "Elige la fecha del viaje." };
  if (b.fecha < hoy) return { horario: "Esa fecha ya ha pasado." };
  return {};
}

const minutos = (texto: string) => (/^\d{1,3}$/.test(texto.trim()) ? Number(texto.trim()) : NaN);

export function validarCuanto(b: Borrador): Errores {
  const e: Errores = {};
  const min = minutos(b.minimo);
  const max = minutos(b.maximo);
  if (!(min > 0)) e.minimo = "Escribe los minutos que tardas en un día bueno.";
  if (!(max > 0)) e.maximo = "Escribe los minutos a partir de los cuales quieres el aviso.";
  else if (max > 600) e.maximo = "Como mucho, 600 minutos.";
  else if (min > 0 && max < min) e.maximo = "El máximo no puede ser menor que el mínimo.";
  return e;
}

/** Parámetros de la función guardar_viaje de la base de datos. */
export function aParametros(b: Borrador) {
  if (!b.origen || !b.destino) throw new Error("Faltan el origen o el destino");
  const horarios =
    b.modo === "semanal"
      ? Object.entries(b.dias)
          .map(([dia, hora]) => ({ dia: Number(dia), hora: hora! }))
          .sort((a, b) => a.dia - b.dia)
      : [{ fecha: b.fecha!, hora: b.horaPuntual }];
  return {
    p_nombre: b.nombre.trim(),
    p_origen: b.origen.texto,
    p_origen_lat: b.origen.lat,
    p_origen_lon: b.origen.lon,
    p_origen_encontrado: b.origen.texto,
    p_destino: b.destino.texto,
    p_destino_lat: b.destino.lat,
    p_destino_lon: b.destino.lon,
    p_destino_encontrado: b.destino.texto,
    p_minimo: minutos(b.minimo),
    p_maximo: minutos(b.maximo),
    p_horarios: horarios,
  };
}

/** Lo que la app lee de un viaje guardado. */
export type ViajeGuardado = {
  nombre: string;
  origen: string;
  origen_lat: number | null;
  origen_lon: number | null;
  destino: string;
  destino_lat: number | null;
  destino_lon: number | null;
  minimo: number;
  maximo: number;
};
export type HorarioGuardado = { dia: number | null; fecha: string | null; hora: string };

const lugar = (texto: string, lat: number | null, lon: number | null): Direccion | null =>
  lat !== null && lon !== null ? { texto, lat, lon } : null;

/** Convierte un viaje guardado en el borrador que se edita. La hora llega como "HH:MM:SS". */
export function aBorrador(v: ViajeGuardado, horarios: HorarioGuardado[]): Borrador {
  const fecha = horarios.find((h) => h.fecha !== null);
  const base: Borrador = {
    ...borradorVacio(),
    nombre: v.nombre,
    // Sin coordenadas (direcciones antiguas), el usuario vuelve a elegirla de las sugerencias.
    origen: lugar(v.origen, v.origen_lat, v.origen_lon),
    destino: lugar(v.destino, v.destino_lat, v.destino_lon),
    minimo: String(v.minimo),
    maximo: String(v.maximo),
  };
  if (fecha) return { ...base, modo: "puntual", fecha: fecha.fecha, horaPuntual: fecha.hora.slice(0, 5) };
  const dias: Borrador["dias"] = {};
  for (const h of [...horarios].sort((a, b) => a.dia! - b.dia!)) if (h.dia !== null) dias[h.dia] = h.hora.slice(0, 5);
  return { ...base, modo: "semanal", dias };
}

/** «De lunes a viernes a las 08:00», «Lunes a las 08:00 · Viernes a las 07:00» o «Viernes 15 de enero a las 10:30». */
export function resumenHorario(b: Borrador): string {
  if (b.modo === "puntual") {
    if (!b.fecha) return "Sin fecha";
    const texto = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
      .format(new Date(`${b.fecha}T12:00:00Z`))
      .replace(",", "");
    return `${texto.charAt(0).toUpperCase()}${texto.slice(1)} a las ${b.horaPuntual}`;
  }
  const dias = Object.keys(b.dias).map(Number).sort((a, c) => a - c);
  if (!dias.length) return "Sin días";
  const horas = new Set(dias.map((d) => b.dias[d]));
  const seguidos = dias.every((d, i) => i === 0 || d === dias[i - 1] + 1);
  const nombre = (d: number) => DIAS[d - 1].largo;
  if (horas.size === 1 && seguidos && dias.length >= 3) {
    return `De ${nombre(dias[0]).toLowerCase()} a ${nombre(dias.at(-1)!).toLowerCase()} a las ${b.dias[dias[0]]}`;
  }
  return dias.map((d) => `${nombre(d)} a las ${b.dias[d]}`).join(" · ");
}
