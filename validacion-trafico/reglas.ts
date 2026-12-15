// Reglas de horarios y alertas. No hacen llamadas ni leen archivos: son fáciles de probar.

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
export const ZONA = "Europe/Madrid";
export const ANTELACION = 5;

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

/** La única regla de alerta: la previsión supera el máximo del usuario. */
export function hayAtasco(minutos: number, ruta: Ruta): boolean {
  return minutos > ruta.maximo;
}

export function textoAviso(ruta: Ruta, minutos: number, salida: Date, ahora: Date) {
  const falta = Math.max(0, Math.round((salida.getTime() - ahora.getTime()) / 60_000));
  return {
    titulo: `${ruta.nombre}: ${minutos} min, ${minutos - ruta.maximo} más que tu máximo`,
    cuerpo: `Sales en ${falta} min. Puedes esperar o mirar otra ruta.`,
  };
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
