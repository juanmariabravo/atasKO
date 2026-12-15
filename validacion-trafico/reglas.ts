// Reglas de horarios y alertas. No hacen llamadas ni leen archivos: son fáciles de probar.

import { hayAtasco } from "../supabase/functions/_shared/alertas.ts";
import { fechaLocal, instante, ZONA } from "../supabase/functions/_shared/horarios.ts";

export { hayAtasco, textoAviso } from "../supabase/functions/_shared/alertas.ts";
export { fechaLocal, instante, ZONA } from "../supabase/functions/_shared/horarios.ts";

export type Ruta = {
  nombre: string;
  origen: string;
  destino: string;
  salida: string; // "08:00", hora local
  dias: string[]; // "L" "M" "X" "J" "V" "S" "D"
  minimo: number;
  maximo: number;
  antelacion?: number; // minutos; 5 si no se indica
};

const DIAS = ["D", "L", "M", "X", "J", "V", "S"];
export const ANTELACION = 5;

/** Próxima salida cuya comprobación toca ahora, o null si no toca. */
export function salidaPendiente(ruta: Ruta, ahora: Date, zona = ZONA): Date | null {
  const antelacion = (ruta.antelacion ?? ANTELACION) * 60_000;
  // Se mira también mañana: una salida a las 00:02 se comprueba el día anterior.
  for (const base of [ahora, new Date(ahora.getTime() + antelacion)]) {
    const fecha = fechaLocal(base, zona);
    const dia = DIAS[new Date(`${fecha}T00:00:00Z`).getUTCDay()];
    if (!ruta.dias.includes(dia)) continue;
    const salida = instante(fecha, ruta.salida, zona);
    const falta = salida.getTime() - ahora.getTime();
    if (falta > 0 && falta <= antelacion) return salida;
  }
  return null;
}

export function validarRutas(datos: unknown): Ruta[] {
  if (!Array.isArray(datos) || datos.length === 0) throw new Error("rutas.json debe contener al menos una ruta");
  const nombres = new Set<string>();
  for (const r of datos) {
    const donde = `Ruta "${r?.nombre ?? "sin nombre"}"`;
    for (const campo of ["nombre", "origen", "destino"]) {
      if (typeof r?.[campo] !== "string" || !r[campo].trim()) throw new Error(`${donde}: falta "${campo}"`);
    }
    if (/[,;\n"]/.test(r.nombre)) throw new Error(`${donde}: el nombre no puede llevar comas ni comillas`);
    if (nombres.has(r.nombre)) throw new Error(`${donde}: el nombre está repetido`);
    nombres.add(r.nombre);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.salida)) throw new Error(`${donde}: "salida" debe ser como "08:00"`);
    if (!Array.isArray(r.dias) || !r.dias.length || !r.dias.every((d: string) => DIAS.includes(d))) {
      throw new Error(`${donde}: "dias" solo admite L, M, X, J, V, S y D`);
    }
    if (!(r.minimo > 0 && r.maximo >= r.minimo)) throw new Error(`${donde}: revisa "minimo" y "maximo"`);
    if (r.antelacion !== undefined && !(r.antelacion >= 1 && r.antelacion <= 120)) {
      throw new Error(`${donde}: "antelacion" debe estar entre 1 y 120`);
    }
  }
  return datos;
}

export type Comprobacion = { fecha: string; ruta: string; proveedor: string; aviso: boolean };
export type Viaje = { fecha: string; ruta: string; minutos: number };

/** Compara los avisos con lo que tardaste de verdad. */
export function resumir(comprobaciones: Comprobacion[], viajes: Viaje[], rutas: Ruta[]) {
  const resultado: Record<string, { aciertos: number; falsos: number; perdidos: number; tranquilos: number }> = {};
  for (const c of comprobaciones) {
    const viaje = viajes.findLast((v) => v.fecha === c.fecha && v.ruta === c.ruta);
    const ruta = rutas.find((r) => r.nombre === c.ruta);
    if (!viaje || !ruta) continue;
    const huboAtasco = hayAtasco(viaje.minutos, ruta);
    const cuenta = (resultado[c.proveedor] ??= { aciertos: 0, falsos: 0, perdidos: 0, tranquilos: 0 });
    if (c.aviso && huboAtasco) cuenta.aciertos++;
    else if (c.aviso) cuenta.falsos++;
    else if (huboAtasco) cuenta.perdidos++;
    else cuenta.tranquilos++;
  }
  return resultado;
}
