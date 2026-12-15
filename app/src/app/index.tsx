// Inicio: el próximo viaje en grande y debajo el resto.
import { Link, router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Boton } from "@/componentes/Boton";
import { cuandoSale } from "@/lib/formato";
import { supabase } from "@/lib/supabase";
import { tamaños, useColores } from "@/lib/tema";

type Viaje = {
  id: string;
  nombre: string;
  origen: string;
  destino: string;
  activo: boolean;
  proxima: string | null; // salida_en de la comprobación pendiente
};

async function cargarViajes(): Promise<Viaje[]> {
  const { data, error } = await supabase
    .from("viajes")
    .select("id, nombre, origen, destino, activo, comprobaciones(salida_en, estado)")
    .eq("comprobaciones.estado", "pendiente")
    .order("nombre");
  if (error) throw error;
  const viajes = data.map((v) => ({
    id: v.id,
    nombre: v.nombre,
    origen: v.origen,
    destino: v.destino,
    activo: v.activo,
    proxima: v.comprobaciones[0]?.salida_en ?? null,
  }));
  // Primero el que sale antes; los que no tienen salida programada, al final.
  return viajes.sort((a, b) => (a.proxima ?? "9999").localeCompare(b.proxima ?? "9999"));
}

export default function Inicio() {
  const c = useColores();
  const [viajes, setViajes] = useState<Viaje[] | null>(null);
  const [error, setError] = useState(false);
  const [recargando, setRecargando] = useState(false);

  const recargar = useCallback(async () => {
    try {
      setViajes(await cargarViajes());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  // Al volver a esta pantalla (por ejemplo, tras crear un viaje) se recarga.
  useFocusEffect(useCallback(() => { recargar(); }, [recargar]));

  return (
    <View style={[estilos.pantalla, { backgroundColor: c.fondo }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Link href="/ajustes" accessibilityLabel="Ajustes" style={[estilos.enlace, { color: c.primario }]}>
              Ajustes
            </Link>
          ),
        }}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[estilos.aviso, { color: c.retraso }]}>
          No se han podido cargar tus viajes. Desliza hacia abajo para reintentar.
        </Text>
      ) : null}
      <FlatList
        data={viajes ?? []}
        keyExtractor={(v) => v.id}
        contentContainerStyle={estilos.lista}
        refreshControl={
          <RefreshControl
            refreshing={recargando}
            onRefresh={async () => {
              setRecargando(true);
              await recargar();
              setRecargando(false);
            }}
          />
        }
        ListEmptyComponent={
          viajes ? (
            <View style={estilos.vacio}>
              <Text style={[estilos.titulo, { color: c.texto }]}>Aún no tienes viajes</Text>
              <Text style={[estilos.texto, { color: c.textoSuave }]}>
                Crea el viaje que haces a menudo, por ejemplo de casa al trabajo, y te avisaremos si va a tardar más de lo
                normal.
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item, index }) => <TarjetaViaje viaje={item} destacada={index === 0} />}
      />
      <View style={estilos.pie}>
        <Boton texto="Añadir viaje" onPress={() => router.push("/nuevo-viaje")} />
      </View>
    </View>
  );
}

function TarjetaViaje({ viaje, destacada }: { viaje: Viaje; destacada: boolean }) {
  const c = useColores();
  const estado = !viaje.activo
    ? "Avisos en pausa"
    : viaje.proxima
      ? cuandoSale(viaje.proxima)
      : "Sin próximas salidas";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${viaje.nombre}. ${estado}`}
      accessibilityHint="Abre el detalle del viaje"
      onPress={() => router.push({ pathname: "/viaje/[id]", params: { id: viaje.id } })}
      style={[estilos.tarjeta, { backgroundColor: c.superficie, borderColor: c.borde }]}
    >
      <Text style={[destacada ? estilos.titulo : estilos.subtitulo, { color: c.texto }]}>{viaje.nombre}</Text>
      <Text style={[estilos.texto, { color: c.textoSuave }]} numberOfLines={1}>
        {viaje.origen} → {viaje.destino}
      </Text>
      <Text style={[estilos.texto, { color: c.texto, fontWeight: "600" }]}>{estado}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  lista: { padding: tamaños.espacio, gap: 12, flexGrow: 1 },
  tarjeta: { borderRadius: tamaños.radio, borderWidth: 1, padding: tamaños.espacio, gap: 6 },
  titulo: { fontSize: tamaños.titulo, fontWeight: "700" },
  subtitulo: { fontSize: tamaños.subtitulo, fontWeight: "700" },
  texto: { fontSize: tamaños.cuerpo, lineHeight: 26 },
  vacio: { flex: 1, justifyContent: "center", gap: 12, paddingHorizontal: 8 },
  aviso: { fontSize: tamaños.pequeño, padding: tamaños.espacio },
  enlace: { fontSize: tamaños.cuerpo, fontWeight: "600" },
  pie: { padding: tamaños.espacio, paddingBottom: tamaños.espacio * 2 },
});
