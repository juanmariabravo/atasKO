import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { tamaños, useColores } from "@/lib/tema";

type Props = TextInputProps & { etiqueta: string; error?: string | null };

/** Campo de texto con etiqueta visible y error leído por el lector de pantalla. */
export function Campo({ etiqueta, error, style, ...props }: Props) {
  const c = useColores();
  return (
    <View style={estilos.contenedor}>
      <Text style={[estilos.etiqueta, { color: c.texto }]}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        placeholderTextColor={c.textoSuave}
        style={[
          estilos.entrada,
          { color: c.texto, backgroundColor: c.superficie, borderColor: error ? c.retraso : c.borde },
          style,
        ]}
        {...props}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[estilos.error, { color: c.retraso }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: 6 },
  etiqueta: { fontSize: tamaños.pequeño, fontWeight: "600" },
  entrada: {
    minHeight: tamaños.alturaBoton,
    borderWidth: 1,
    borderRadius: tamaños.radio,
    paddingHorizontal: tamaños.espacio,
    fontSize: tamaños.cuerpo,
  },
  error: { fontSize: tamaños.pequeño },
});
