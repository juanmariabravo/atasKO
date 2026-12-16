// Dirección web que abre la ruta en coche en Google Maps (app o web). Sin dependencias de React Native.

type Extremos = {
  origen: string;
  origen_lat: number | null;
  origen_lon: number | null;
  destino: string;
  destino_lat: number | null;
  destino_lon: number | null;
};

const punto = (texto: string, lat: number | null, lon: number | null) =>
  lat !== null && lon !== null ? `${lat},${lon}` : texto;

export function urlRuta(v: Extremos): string {
  const p = new URLSearchParams({
    api: "1",
    origin: punto(v.origen, v.origen_lat, v.origen_lon),
    destination: punto(v.destino, v.destino_lat, v.destino_lon),
    travelmode: "driving",
  });
  return `https://www.google.com/maps/dir/?${p}`;
}
