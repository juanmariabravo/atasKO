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
