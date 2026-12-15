// Colores y tamaños. Modo claro y oscuro según el sistema; texto grande porque se mira antes de conducir.
// Los estados nunca se comunican solo con color: siempre van con texto (y con icono cuando lo haya).
import { useColorScheme } from "react-native";

const claro = {
  fondo: "#FFFFFF",
  superficie: "#F2F4F7",
  texto: "#101828",
  textoSuave: "#475467",
  borde: "#D0D5DD",
  primario: "#1D4ED8",
  sobrePrimario: "#FFFFFF",
  normal: "#067647",
  lento: "#B54708",
  retraso: "#B42318",
};

const oscuro: typeof claro = {
  fondo: "#0C111D",
  superficie: "#1F242F",
  texto: "#F5F5F6",
  textoSuave: "#CECFD2",
  borde: "#333741",
  primario: "#84ADFF",
  sobrePrimario: "#0C111D",
  normal: "#75E0A7",
  lento: "#FDB022",
  retraso: "#FDA29B",
};

export type Colores = typeof claro;

export function useColores(): Colores {
  return useColorScheme() === "dark" ? oscuro : claro;
}

export const tamaños = {
  titulo: 28,
  subtitulo: 20,
  cuerpo: 18,
  pequeño: 15,
  espacio: 16,
  radio: 12,
  // Mínimo recomendado para que un botón se pulse sin errores.
  alturaBoton: 52,
};
