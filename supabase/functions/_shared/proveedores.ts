// Adaptadores de tráfico. Todos cumplen el mismo contrato:
// reciben origen, destino y hora de salida, y devuelven minutos.

/** Un lugar: el texto que escribió el usuario y, si se conocen (de CartoCiudad), sus coordenadas. */
export type Lugar = { texto: string; lat?: number | null; lon?: number | null };
export type Consulta = { origen: Lugar; destino: Lugar; salida: Date };

export interface Proveedor {
  nombre: string;
  minutosPrevistos(consulta: Consulta): Promise<number>;
}

async function pedirJson(nombre: string, url: string, opciones: RequestInit = {}): Promise<any> {
  let ultimoError = "";
  // Un intento y dos reintentos, solo si el fallo puede ser pasajero.
  for (let intento = 0; intento < 3; intento++) {
    if (intento > 0) await new Promise((r) => setTimeout(r, 500 * intento));
    let respuesta: Response;
    try {
      respuesta = await fetch(url, { ...opciones, signal: AbortSignal.timeout(10_000) });
    } catch {
      ultimoError = "sin conexión o sin respuesta en 10 segundos";
      continue;
    }
    if (respuesta.ok) return respuesta.json();
    ultimoError = `error HTTP ${respuesta.status}`;
    if (respuesta.status === 401 || respuesta.status === 403) ultimoError += " (revisa la clave y sus permisos)";
    if (respuesta.status === 429) ultimoError += " (límite de peticiones alcanzado)";
    if (respuesta.status < 500) break;
  }
  throw new Error(`${nombre}: ${ultimoError}`);
}

function aMinutos(nombre: string, segundos: number): number {
  if (!Number.isFinite(segundos) || segundos <= 0) {
    throw new Error(`${nombre}: no ha devuelto una duración válida`);
  }
  return Math.round(segundos / 60);
}

/** Las API rechazan horas pasadas: si la salida es inminente, se omite y usan "ahora". */
function salidaFutura(salida: Date): string | undefined {
  return salida.getTime() > Date.now() + 30_000 ? salida.toISOString() : undefined;
}

type Punto = { type: "Point"; coordinates: [longitud: number, latitud: number] };

/**
 * TomTom Orbis Maps: Geocoding API v2 y Routing API v3.
 * Todos los servicios de TomTom deben ser de Orbis: no se mezclan con los de "TomTom Maps".
 * Sus condiciones no permiten guardar ni reutilizar búsquedas (Cache-Control: no-cache):
 * si un lugar no trae coordenadas, se busca en cada consulta.
 */
export function crearTomTom(
  clave: string,
  alLocalizar?: (direccion: string, encontrada: string) => void,
): Proveedor {
  // La cabecera Attributes es obligatoria: indica qué campos debe devolver.
  const cabeceras = (version: string, campos: string) => ({
    "TomTom-Api-Key": clave,
    "TomTom-Api-Version": version,
    Attributes: campos,
  });

  async function localizar({ texto: direccion, lat, lon }: Lugar): Promise<Punto> {
    if (Number.isFinite(lat) && Number.isFinite(lon)) return { type: "Point", coordinates: [lon!, lat!] };
    const parametros = new URLSearchParams({ query: direccion, countryCodesIso2: "ES", maxResults: "1" });
    const datos = await pedirJson("TomTom", `https://api.tomtom.com/maps/orbis/places/geocode?${parametros}`, {
      headers: cabeceras("2", "results(title,position)"),
    });
    const resultado = datos.results?.[0];
    const [longitud, latitud] = resultado?.position?.coordinates ?? [];
    if (!Number.isFinite(longitud) || !Number.isFinite(latitud)) {
      throw new Error(`TomTom: no encuentra la dirección "${direccion}"`);
    }
    alLocalizar?.(direccion, resultado.title ?? "sin nombre");
    return { type: "Point", coordinates: [longitud, latitud] };
  }

  return {
    nombre: "TomTom",
    async minutosPrevistos({ origen, destino, salida }) {
      const origin = await localizar(origen);
      const destination = await localizar(destino);
      // Sin más opciones, Orbis calcula la ruta más rápida en coche con tráfico en vivo.
      const datos = await pedirJson("TomTom", "https://api.tomtom.com/maps/orbis/routing/routes/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cabeceras("3", "routes.summary") },
        body: JSON.stringify({
          routePlanningLocations: { origin, destination },
          departureDateTime: salidaFutura(salida),
        }),
      });
      return aMinutos("TomTom", datos.routes?.[0]?.summary?.travelDurationInSeconds);
    },
  };
}

export function crearGoogle(clave: string): Proveedor {
  return {
    nombre: "Google",
    async minutosPrevistos({ origen, destino, salida }) {
      const datos = await pedirJson("Google", "https://routes.googleapis.com/directions/v2:computeRoutes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": clave,
          "X-Goog-FieldMask": "routes.duration",
        },
        body: JSON.stringify({
          // Google recibe el texto: así no se mezclan coordenadas de otro proveedor con sus datos.
          origin: { address: origen.texto },
          destination: { address: destino.texto },
          travelMode: "DRIVE",
          routingPreference: "TRAFFIC_AWARE",
          departureTime: salidaFutura(salida),
          regionCode: "ES",
        }),
      });
      return aMinutos("Google", Number.parseFloat(datos.routes?.[0]?.duration));
    },
  };
}
