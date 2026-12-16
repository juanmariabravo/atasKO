// Ajustes. De momento: la cuenta y cerrar sesión. Antelación, proveedor y avisos llegarán después.
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Boton } from "@/componentes/Boton";
import { olvidarMovil } from "@/lib/avisos";
import { useSesion } from "@/lib/sesion";
import { supabase } from "@/lib/supabase";
import { tamaños, useColores } from "@/lib/tema";

export default function Ajustes() {
  const c = useColores();
  const { sesion } = useSesion();
  const [saliendo, setSaliendo] = useState(false);

  return (
    <ScrollView contentContainerStyle={estilos.contenido} style={{ backgroundColor: c.fondo }}>
      <View style={estilos.bloque}>
        <Text style={[estilos.etiqueta, { color: c.textoSuave }]}>Cuenta</Text>
        <Text style={[estilos.texto, { color: c.texto }]}>{sesion?.user.email}</Text>
      </View>
      <Boton
        texto="Cerrar sesión"
        secundario
        cargando={saliendo}
        onPress={async () => {
          setSaliendo(true);
          await olvidarMovil().catch(() => {});
          await supabase.auth.signOut();
        }}
      />
      <Text style={[estilos.nota, { color: c.textoSuave }]}>
        Direcciones: CartoCiudad, CC BY 4.0 www.scne.es/productos.html#CartoCiudad
      </Text>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  contenido: { padding: tamaños.espacio, gap: 24 },
  bloque: { gap: 4 },
  etiqueta: { fontSize: tamaños.pequeño, fontWeight: "600", textTransform: "uppercase" },
  texto: { fontSize: tamaños.cuerpo },
  nota: { fontSize: tamaños.pequeño },
});
