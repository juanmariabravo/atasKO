import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import { tamaños, useColores } from "@/lib/tema";

type Props = {
  texto: string;
  onPress: () => void;
  cargando?: boolean;
  desactivado?: boolean;
  secundario?: boolean;
};

export function Boton({ texto, onPress, cargando = false, desactivado = false, secundario = false }: Props) {
  const c = useColores();
  const inactivo = desactivado || cargando;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={texto}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      disabled={inactivo}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.boton,
        secundario
          ? { backgroundColor: "transparent", borderColor: c.borde, borderWidth: 1 }
          : { backgroundColor: c.primario },
        { opacity: inactivo ? 0.5 : pressed ? 0.8 : 1 },
      ]}
    >
      {cargando ? (
        <ActivityIndicator color={secundario ? c.texto : c.sobrePrimario} />
      ) : (
        <Text style={[estilos.texto, { color: secundario ? c.texto : c.sobrePrimario }]}>{texto}</Text>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: {
    minHeight: tamaños.alturaBoton,
    borderRadius: tamaños.radio,
    paddingHorizontal: tamaños.espacio,
    alignItems: "center",
    justifyContent: "center",
  },
  texto: { fontSize: tamaños.cuerpo, fontWeight: "600" },
});
