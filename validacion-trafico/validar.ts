import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { crearGoogle, crearTomTom, type Proveedor } from "../supabase/functions/_shared/proveedores.ts";
import {
  fechaLocal, hayAtasco, resumir, salidaPendiente, textoAviso, validarRutas,
  type Comprobacion, type Ruta, type Viaje,
} from "./reglas.ts";

const archivo = (nombre: string) => join(import.meta.dirname, nombre);
const AVISOS = archivo("avisos.csv");
const VIAJES = archivo("viajes.csv");

function cargarRutas(): Ruta[] {
  if (!existsSync(archivo("rutas.json"))) {
    throw new Error("Falta rutas.json. Copia rutas.ejemplo.json con ese nombre y pon tus rutas.");
  }
  return validarRutas(JSON.parse(readFileSync(archivo("rutas.json"), "utf8")));
}

function cargarProveedores(): Proveedor[] {
  const lista: Proveedor[] = [];
  if (process.env.TOMTOM_API_KEY) {
    lista.push(crearTomTom(process.env.TOMTOM_API_KEY, (direccion, encontrada) =>
      console.log(`  TomTom ha entendido "${direccion}" como "${encontrada}"`)));
  }
  if (process.env.GOOGLE_API_KEY) lista.push(crearGoogle(process.env.GOOGLE_API_KEY));
  if (!lista.length) throw new Error("No hay ninguna clave. Pon TOMTOM_API_KEY o GOOGLE_API_KEY en el archivo .env.");
  return lista;
}

function leerCsv(ruta: string): string[][] {
  if (!existsSync(ruta)) return [];
  return readFileSync(ruta, "utf8").trim().split("\n").slice(1).map((linea) => linea.trim().split(","));
}

function anadirCsv(ruta: string, cabecera: string, fila: (string | number)[]) {
  if (!existsSync(ruta)) appendFileSync(ruta, cabecera + "\n");
  appendFileSync(ruta, fila.join(",") + "\n");
}

async function notificar(titulo: string, cuerpo: string) {
  const tema = process.env.NTFY_TEMA;
  if (!tema) return;
  try {
    const respuesta = await fetch("https://ntfy.sh/", {
      method: "POST",
      body: JSON.stringify({ topic: tema, title: titulo, message: cuerpo, priority: 4 }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!respuesta.ok) console.error(`  No se pudo enviar la notificación (HTTP ${respuesta.status})`);
  } catch {
    console.error("  No se pudo enviar la notificación (sin conexión)");
  }
}

async function comprobar(ruta: Ruta, proveedores: Proveedor[], salida: Date, registrar: boolean) {
  console.log(`\n${ruta.nombre} (tu rango: ${ruta.minimo} a ${ruta.maximo} min)`);
  await Promise.all(proveedores.map(async (proveedor) => {
    try {
      const minutos = await proveedor.minutosPrevistos({ origen: { texto: ruta.origen }, destino: { texto: ruta.destino }, salida });
      const aviso = hayAtasco(minutos, ruta);
      console.log(`  ${proveedor.nombre}: ${minutos} min ${aviso ? "→ AVISO" : "→ normal"}`);
      if (!registrar) return;
      // Se guarda si hubo aviso, nunca los minutos: Google no permite almacenarlos.
      anadirCsv(AVISOS, "fecha,ruta,proveedor,aviso", [fechaLocal(salida), ruta.nombre, proveedor.nombre, aviso ? "si" : "no"]);
      if (aviso) {
        const texto = textoAviso(ruta, minutos, salida, new Date());
        const origen = proveedor.nombre === "Google" ? "Google Maps" : proveedor.nombre;
        await notificar(texto.titulo, `${texto.cuerpo} (${origen})`);
      }
    } catch (error) {
      console.error(`  ${(error as Error).message} → sin datos`);
    }
  }));
}

async function vigilar() {
  const rutas = cargarRutas();
  const proveedores = cargarProveedores();
  // Si se reinicia el script, no repite las comprobaciones ya registradas.
  const hechas = new Set(leerCsv(AVISOS).map(([fecha, ruta]) => `${fecha}|${ruta}`));
  console.log(`Vigilando ${rutas.length} rutas con ${proveedores.map((p) => p.nombre).join(" y ")}. Ctrl+C para salir.`);
  if (!process.env.NTFY_TEMA) console.log("Sin NTFY_TEMA: los avisos solo se verán aquí.");
  while (true) {
    const pendientes = rutas.flatMap((ruta) => {
      const salida = salidaPendiente(ruta, new Date());
      if (!salida) return [];
      const clave = `${fechaLocal(salida)}|${ruta.nombre}`;
      if (hechas.has(clave)) return [];
      hechas.add(clave);
      return [{ ruta, salida }];
    });
    for (const { ruta, salida } of pendientes) await comprobar(ruta, proveedores, salida, true);
    await new Promise((r) => setTimeout(r, 15_000));
  }
}

function anotar(nombre?: string, minutos?: string, fecha = fechaLocal(new Date())) {
  const ruta = cargarRutas().find((r) => r.nombre.toLowerCase() === nombre?.toLowerCase());
  if (!ruta) throw new Error(`No existe la ruta "${nombre ?? ""}" en rutas.json`);
  if (!(Number(minutos) > 0)) throw new Error('Indica los minutos reales, por ejemplo: anotar "Trabajo" 43');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error("La fecha debe ser como 2026-12-16");
  anadirCsv(VIAJES, "fecha,ruta,minutos", [fecha, ruta.nombre, Number(minutos)]);
  console.log(`Anotado: ${ruta.nombre}, ${fecha}, ${minutos} min`);
}

function resumen() {
  const comprobaciones: Comprobacion[] = leerCsv(AVISOS)
    .map(([fecha, ruta, proveedor, aviso]) => ({ fecha, ruta, proveedor, aviso: aviso === "si" }));
  const viajes: Viaje[] = leerCsv(VIAJES).map(([fecha, ruta, minutos]) => ({ fecha, ruta, minutos: Number(minutos) }));
  const resultado = resumir(comprobaciones, viajes, cargarRutas());
  if (!Object.keys(resultado).length) {
    console.log("Aún no hay viajes con comprobación y tiempo real anotado.");
    return;
  }
  console.table(Object.fromEntries(Object.entries(resultado).map(([proveedor, c]) => [proveedor, {
    "Avisó y hubo atasco": c.aciertos,
    "Avisó sin atasco": c.falsos,
    "Atasco sin aviso": c.perdidos,
    "Normal y sin aviso": c.tranquilos,
  }])));
}

const [orden, ...argumentos] = process.argv.slice(2);
try {
  if (existsSync(archivo(".env"))) process.loadEnvFile(archivo(".env"));
  if (orden === "ahora") {
    const proveedores = cargarProveedores();
    for (const ruta of cargarRutas()) await comprobar(ruta, proveedores, new Date(), false);
  } else if (orden === "prueba-aviso") {
    if (!process.env.NTFY_TEMA) throw new Error("Falta NTFY_TEMA en el archivo .env");
    await notificar("Trabajo: 43 min, 8 más que tu máximo", "Es una prueba. Si lees esto, los avisos funcionan.");
    console.log("Prueba enviada. Mira tus móviles.");
  } else if (orden === "vigilar") await vigilar();
  else if (orden === "anotar") anotar(argumentos[0], argumentos[1], argumentos[2]);
  else if (orden === "resumen") resumen();
  else console.log("Uso: node validar.ts ahora | prueba-aviso | vigilar | anotar <ruta> <minutos> [fecha] | resumen");
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
