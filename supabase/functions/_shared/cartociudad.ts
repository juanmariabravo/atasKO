// Búsqueda de direcciones con CartoCiudad (IGN/CNIG), el callejero oficial de España.
// Datos abiertos: uso libre, también comercial, citando la fuente (CC BY 4.0
// www.scne.es/productos.html#CartoCiudad). Por eso sus coordenadas sí se pueden guardar,
// a diferencia de las de TomTom o Google.

export type Coordenadas = { lat: number; lon: number; encontrada: string };

const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Solo da por buena una respuesta sin ambigüedad: un portal (calle y número) de un municipio
 * que aparece en el texto del usuario. Con otro tipo de resultado, CartoCiudad puede devolver
 * un sitio con el mismo nombre en otro pueblo (p. ej. «Hospital Universitario de Toledo» →
 * una calle «Hospital» de Almonacid de Toledo).
 */
export function interpretar(texto: string, respuesta: any): Coordenadas | null {
  if (respuesta?.type !== "portal") return null;
  if (!Number.isFinite(respuesta.lat) || !Number.isFinite(respuesta.lng)) return null;
  const consulta = normalizar(texto);
  const lugares = [respuesta.muni, respuesta.poblacion].filter((l) => typeof l === "string" && l).map(normalizar);
  if (!lugares.some((lugar) => consulta.includes(lugar))) return null;
  const via = [respuesta.tip_via, respuesta.address, respuesta.portalNumber].filter((p) => p !== null && p !== undefined && p !== "");
  const localidad = [respuesta.postalCode, respuesta.poblacion ?? respuesta.muni].filter(Boolean);
  return { lat: respuesta.lat, lon: respuesta.lng, encontrada: `${via.join(" ")}, ${localidad.join(" ")}` };
}

/** Busca una dirección. Devuelve null si no la encuentra o si el resultado no es fiable. */
export async function buscarEnCartoCiudad(texto: string): Promise<Coordenadas | null> {
  const url = `https://www.cartociudad.es/geocoder/api/geocoder/find?${new URLSearchParams({ q: texto })}`;
  let respuesta: Response;
  try {
    respuesta = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new Error("CartoCiudad: sin conexión o sin respuesta en 10 segundos");
  }
  if (respuesta.status === 204) return null;
  if (!respuesta.ok) throw new Error(`CartoCiudad: error HTTP ${respuesta.status}`);
  return interpretar(texto, await respuesta.json());
}
