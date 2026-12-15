// Dirección con sugerencias de CartoCiudad: el usuario escribe y elige la suya de la lista.
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Campo } from "@/componentes/Campo";
import { sugerir, ubicar, type Direccion, type Sugerencia } from "@/lib/direcciones";
import { tamaños, useColores } from "@/lib/tema";

type Props = {
  etiqueta: string;
  valor: Direccion | null;
  onCambio: (d: Direccion | null) => void;
  error?: string | null;
};

export function CampoDireccion({ etiqueta, valor, onCambio, error }: Props) {
  const c = useColores();
  const [texto, setTexto] = useState("");
  const [sugerencias, setSugerencias] = useState<Sugerencia[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const ultima = useRef<AbortController | null>(null);

  // Busca 300 ms después de la última tecla, y cancela la búsqueda anterior.
  useEffect(() => {
    if (valor) return;
    const espera = setTimeout(async () => {
      ultima.current?.abort();
      const control = new AbortController();
      ultima.current = control;
      setBuscando(texto.trim().length >= 3);
      try {
        setSugerencias(await sugerir(texto, control.signal));
        setAviso(null);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setAviso((e as Error).message);
      } finally {
        if (ultima.current === control) setBuscando(false);
      }
    }, 300);
    return () => clearTimeout(espera);
  }, [texto, valor]);

  async function elegir(s: Sugerencia) {
    try {
      onCambio(await ubicar(s));
      setSugerencias([]);
      setAviso(null);
    } catch (e) {
      setAviso((e as Error).message);
    }
  }

  if (valor) {
    return (
      <View style={estilos.contenedor}>
        <Text style={[estilos.etiqueta, { color: c.texto }]}>{etiqueta}</Text>
        <View style={[estilos.elegida, { backgroundColor: c.superficie, borderColor: c.borde }]}>
          <Text style={[estilos.texto, { color: c.texto, flex: 1 }]}>{valor.texto}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Cambiar ${etiqueta.toLowerCase()}`}
            onPress={() => {
              setTexto(valor.texto);
              onCambio(null);
            }}
            hitSlop={12}
          >
            <Text style={[estilos.texto, { color: c.primario, fontWeight: "600" }]}>Cambiar</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={estilos.contenedor}>
      <Campo
        etiqueta={etiqueta}
        value={texto}
        onChangeText={setTexto}
        placeholder="Calle, número y localidad"
        autoCorrect={false}
        error={aviso ?? error}
      />
      {buscando ? <ActivityIndicator color={c.textoSuave} accessibilityLabel="Buscando direcciones" /> : null}
      {sugerencias.length > 0 ? (
        <View style={[estilos.lista, { borderColor: c.borde }]} accessibilityRole="list">
          {sugerencias.map((s) => (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityLabel={s.texto}
              onPress={() => elegir(s)}
              style={({ pressed }) => [estilos.sugerencia, { backgroundColor: pressed ? c.superficie : c.fondo }]}
            >
              <Text style={[estilos.texto, { color: c.texto }]}>{s.texto}</Text>
            </Pressable>
          ))}
        </View>
      ) : texto.trim().length >= 3 && !buscando && !aviso ? (
        <Text style={[estilos.nota, { color: c.textoSuave }]}>
          Sin sugerencias. Prueba con calle, número y localidad.
        </Text>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: 6 },
  etiqueta: { fontSize: tamaños.pequeño, fontWeight: "600" },
  texto: { fontSize: tamaños.cuerpo },
  nota: { fontSize: tamaños.pequeño },
  elegida: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: tamaños.radio,
    padding: tamaños.espacio,
  },
  lista: { borderWidth: 1, borderRadius: tamaños.radio, overflow: "hidden" },
  sugerencia: { minHeight: tamaños.alturaBoton, justifyContent: "center", paddingHorizontal: tamaños.espacio, paddingVertical: 10 },
});
