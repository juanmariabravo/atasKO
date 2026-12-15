// Motor de alertas: qué hacer con cada comprobación que el planificador reclama.
// No sabe nada de HTTP ni de la base de datos: recibe esas piezas en `Dependencias`, así se prueba con `node --test`.

import { hayAtasco, textoAviso } from "./alertas.ts";
import type { Coordenadas } from "./cartociudad.ts";
import type { Lugar, Proveedor } from "./proveedores.ts";
import type { MensajePush, ResultadoPush } from "./push.ts";

/** Fila que devuelve la función reclamar_comprobaciones de la base de datos. */
export type Reclamada = {
  id: number;
  viaje_id: string;
  fecha: string;
  salida_en: string;
  intentos: number;
  nombre: string;
  origen: string;
  destino: string;
  paradas: string[];
  maximo: number;
  proveedor: string;
  usuario_id: string | null;
  origen_lat: number | null;
  origen_lon: number | null;
  destino_lat: number | null;
  destino_lon: number | null;
};

export type EstadoFinal = "normal" | "aviso" | "sin_datos" | "descartada";

export type Dependencias = {
  /** Devuelve el proveedor por su nombre («tomtom», «google»). Lanza un error si no está configurado. */
  proveedor(nombre: string): Proveedor;
  tokensDe(usuarioId: string): Promise<string[]>;
  /** Anota la alerta. Devuelve false si ya existía: entonces el aviso ya se envió y no se repite. */
  registrarAlerta(comprobacionId: number): Promise<boolean>;
  enviarPush(mensajes: MensajePush[]): Promise<ResultadoPush[]>;
  terminar(id: number, estado: EstadoFinal, error?: string): Promise<void>;
  /** Cuenta una consulta contra los topes del proveedor. Si no se permite, no se consulta. */
  reservarPeticion(proveedor: string, peticiones: number): Promise<{ permitida: boolean; alarma: string | null }>;
  /** Busca una dirección en CartoCiudad. Null si no la encuentra con seguridad. */
  ubicar(texto: string): Promise<Coordenadas | null>;
  /** Guarda las coordenadas del viaje, solo si su texto no ha cambiado entre tanto. */
  guardarCoordenadas(viajeId: string, extremo: "origen" | "destino", texto: string, coordenadas: Coordenadas): Promise<void>;
  /** Avisa al responsable del servicio (topes cerca del límite, fallos). */
  alarma(texto: string): Promise<void>;
  /** Borra un móvil que ya no puede recibir avisos (app desinstalada). */
  olvidarDispositivo(token: string): Promise<void>;
  ahora(): Date;
};

export async function procesar(c: Reclamada, deps: Dependencias): Promise<EstadoFinal> {
  const salida = new Date(c.salida_en);
  // Sin avisos tardíos: si la salida ya pasó, no se gasta una consulta.
  if (salida.getTime() <= deps.ahora().getTime()) {
    await deps.terminar(c.id, "descartada", "la salida ya había pasado");
    return "descartada";
  }

  // TomTom necesita coordenadas; las suyas no se pueden guardar, las de CartoCiudad sí.
  // Google recibe el texto de la dirección y no las necesita.
  let origen: Lugar = { texto: c.origen };
  let destino: Lugar = { texto: c.destino };
  let peticiones = 1;
  if (c.proveedor === "tomtom") {
    origen = await completarLugar(c, "origen", deps);
    destino = await completarLugar(c, "destino", deps);
    // Cada lugar sin coordenadas cuesta una búsqueda de TomTom además de la ruta.
    peticiones += [origen, destino].filter((l) => l.lat === undefined).length;
  }

  // Topes de peticiones: así la cuota gratuita no se agota por sorpresa.
  const reserva = await deps.reservarPeticion(c.proveedor, peticiones);
  if (reserva.alarma) {
    await deps.alarma(reserva.alarma).catch((e) => console.error(`Alarma no enviada: ${(e as Error).message}`));
  }
  if (!reserva.permitida) {
    await deps.terminar(c.id, "sin_datos", `tope de peticiones de ${c.proveedor} alcanzado`);
    return "sin_datos";
  }

  let minutos: number;
  try {
    minutos = await deps.proveedor(c.proveedor).minutosPrevistos({ origen, destino, salida });
  } catch (error) {
    // Si el proveedor falla: «sin datos», nunca «normal».
    await deps.terminar(c.id, "sin_datos", (error as Error).message);
    return "sin_datos";
  }

  if (!hayAtasco(minutos, c)) {
    await deps.terminar(c.id, "normal");
    return "normal";
  }

  const tokens = c.usuario_id ? await deps.tokensDe(c.usuario_id) : [];
  if (!tokens.length) {
    await deps.terminar(c.id, "aviso", "sin dispositivos para avisar");
    return "aviso";
  }

  // La alerta se anota antes de enviar: si esta comprobación se reintenta, no llega un segundo aviso.
  let error: string | undefined;
  if (await deps.registrarAlerta(c.id)) {
    const texto = textoAviso(c, minutos, salida, deps.ahora());
    // Las condiciones de Google piden citar la fuente de los datos.
    const cuerpo = c.proveedor === "google" ? `${texto.cuerpo} Datos: Google Maps.` : texto.cuerpo;
    const resultados = await deps.enviarPush(tokens.map((to) => ({
      to,
      title: texto.titulo,
      body: cuerpo,
      categoryId: "aviso",
      data: { comprobacion_id: c.id, viaje_id: c.viaje_id },
    })));
    const fallos = resultados.flatMap((r) => (r.ok ? [] : [r.error]));
    // Expo avisa cuando la app se ha desinstalado: ese móvil no volverá a recibir nada.
    for (const [i, r] of resultados.entries()) {
      if (!r.ok && r.error === "DeviceNotRegistered") await deps.olvidarDispositivo(tokens[i]);
    }
    if (fallos.length) error = `push fallido en ${fallos.length} de ${tokens.length}: ${[...new Set(fallos)].join(", ")}`;
  }
  await deps.terminar(c.id, "aviso", error);
  return "aviso";
}

/** Coordenadas del lugar: las guardadas o, si faltan, las de CartoCiudad (que se guardan para la próxima vez). */
async function completarLugar(c: Reclamada, extremo: "origen" | "destino", deps: Dependencias): Promise<Lugar> {
  const texto = c[extremo];
  const lat = c[`${extremo}_lat`];
  const lon = c[`${extremo}_lon`];
  if (lat !== null && lon !== null) return { texto, lat, lon };
  let encontradas: Coordenadas | null = null;
  try {
    encontradas = await deps.ubicar(texto);
  } catch (error) {
    console.error(`Comprobación ${c.id}: ${(error as Error).message}`);
  }
  if (!encontradas) return { texto };
  try {
    await deps.guardarCoordenadas(c.viaje_id, extremo, texto, encontradas);
  } catch (error) {
    console.error(`Comprobación ${c.id}: no se guardaron las coordenadas: ${(error as Error).message}`);
  }
  return { texto, lat: encontradas.lat, lon: encontradas.lon };
}

/**
 * Procesa varias comprobaciones con un límite de consultas simultáneas, para no superar
 * el ritmo que admite el proveedor. Un fallo en una no frena a las demás.
 */
export async function procesarTodas(
  lista: Reclamada[],
  deps: Dependencias,
  simultaneas = 5,
): Promise<(EstadoFinal | "error")[]> {
  const resultados: (EstadoFinal | "error")[] = new Array(lista.length);
  let siguiente = 0;
  async function trabajador() {
    while (siguiente < lista.length) {
      const i = siguiente++;
      try {
        resultados[i] = await procesar(lista[i], deps);
      } catch (error) {
        // La comprobación queda «en curso» y el planificador la retomará pasados 2 minutos.
        console.error(`Comprobación ${lista[i].id}: ${(error as Error).message}`);
        resultados[i] = "error";
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(simultaneas, lista.length) }, trabajador));
  return resultados;
}
