// Sugerencias de direcciones con CartoCiudad (IGN, CC BY 4.0). El usuario elige la suya:
// así las coordenadas que se guardan son de CartoCiudad y confirmadas por él.
// Sin dependencias de React Native: se prueba con `node --test`.

const BASE = "https://www.cartociudad.es/geocoder/api/geocoder";

export type Sugerencia = { id: string; tipo: string; texto: string; lat: number | null; lon: number | null };
export type Direccion = { texto: string; lat: number; lon: number };

/** Dentro de España (península, Baleares, Canarias, Ceuta y Melilla), como exige la base de datos. */
const enEspaña = (lat: number, lon: number) => lat >= 27 && lat <= 44.5 && lon >= -18.5 && lon <= 4.6;

async function pedir(ruta: string, parametros: Record<string, string>, signal?: AbortSignal): Promise<any> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`${BASE}/${ruta}?${new URLSearchParams(parametros)}`, { signal });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new Error("No se pueden buscar direcciones ahora. Comprueba tu conexión.");
  }
  if (respuesta.status === 204) return null;
  if (!respuesta.ok) throw new Error("No se pueden buscar direcciones ahora. Inténtalo en unos minutos.");
  return respuesta.json();
}

/** Sugerencias mientras el usuario escribe. Con menos de 3 letras no busca. */
export async function sugerir(consulta: string, signal?: AbortSignal): Promise<Sugerencia[]> {
  const texto = consulta.trim();
  if (texto.length < 3) return [];
  const lista: any[] = (await pedir("candidates", { q: texto, limit: "6" }, signal)) ?? [];
  return lista.flatMap((c): Sugerencia[] => {
    const tieneCoordenadas = Number.isFinite(c.lat) && Number.isFinite(c.lng) && !(c.lat === 0 && c.lng === 0);
    if (tieneCoordenadas && !enEspaña(c.lat, c.lng)) return [];
    return [{
      id: String(c.id),
      tipo: String(c.type),
      texto: String(c.address),
      lat: tieneCoordenadas ? c.lat : null,
      lon: tieneCoordenadas ? c.lng : null,
    }];
  });
}

/** Coordenadas de la sugerencia elegida. Las calles sin número llegan sin ellas y se piden aparte. */
export async function ubicar(s: Sugerencia): Promise<Direccion> {
  if (s.lat !== null && s.lon !== null) return { texto: s.texto, lat: s.lat, lon: s.lon };
  const r = await pedir("find", { id: s.id, type: s.tipo });
  if (!r || !Number.isFinite(r.lat) || !Number.isFinite(r.lng) || !enEspaña(r.lat, r.lng)) {
    throw new Error("No se ha podido situar esa dirección. Prueba con otra sugerencia.");
  }
  return { texto: s.texto, lat: r.lat, lon: r.lng };
}
