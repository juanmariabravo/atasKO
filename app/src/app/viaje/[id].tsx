// Detalle de un viaje: cuándo sale, su rango y las acciones (editar, pausar, silenciar hoy, borrar).
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { Boton } from "@/componentes/Boton";
import { cuandoSale, hoyEnEspaña } from "@/lib/formato";
import { supabase } from "@/lib/supabase";
import { tamaños, useColores } from "@/lib/tema";
import { aBorrador, resumenHorario, type Borrador } from "@/lib/viaje";

type Detalle = {
  borrador: Borrador;
  activo: boolean;
  proxima: string | null;
  silenciadoHoy: boolean;
};

async function cargar(id: string): Promise<Detalle | null> {
  const hoy = hoyEnEspaña();
  const { data, error } = await supabase
    .from("viajes")
    .select(
      "nombre, origen, origen_lat, origen_lon, destino, destino_lat, destino_lon, minimo, maximo, activo, " +
        "horarios(dia, fecha, hora), comprobaciones(fecha, estado, salida_en)",
    )
    .eq("id", id)
    .in("comprobaciones.estado", ["pendiente", "silenciada"])
    .gte("comprobaciones.fecha", hoy)
    .maybeSingle<any>();
  if (error) throw error;
  if (!data) return null;
  const comprobaciones: { fecha: string; estado: string; salida_en: string }[] = data.comprobaciones;
  return {
    borrador: aBorrador(data, data.horarios),
    activo: data.activo,
    proxima: comprobaciones.find((c) => c.estado === "pendiente")?.salida_en ?? null,
    silenciadoHoy: comprobaciones.some((c) => c.estado === "silenciada" && c.fecha === hoy),
  };
}

export default function DetalleViaje() {
  const c = useColores();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detalle, setDetalle] = useState<Detalle | null | undefined>(undefined);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<"pausar" | "silenciar" | "borrar" | null>(null);

  const recargar = useCallback(async () => {
    try {
      setDetalle(await cargar(id));
    } catch {
      setMensaje("No se ha podido cargar el viaje. Comprueba tu conexión.");
    }
  }, [id]);

  useFocusEffect(useCallback(() => { recargar(); }, [recargar]));

  if (detalle === undefined) {
    return <ActivityIndicator style={{ flex: 1, backgroundColor: c.fondo }} color={c.textoSuave} accessibilityLabel="Cargando viaje" />;
  }
  if (detalle === null) {
    return (
      <View style={[estilos.contenido, { flex: 1, backgroundColor: c.fondo }]}>
        <Text style={[estilos.texto, { color: c.texto }]}>Este viaje ya no existe.</Text>
      </View>
    );
  }

  const { borrador: b, activo, proxima, silenciadoHoy } = detalle;
  const estado = !activo
    ? "Avisos en pausa"
    : proxima
      ? `Próxima salida: ${cuandoSale(proxima)}`
      : "Sin próximas salidas";

  async function pausar() {
    setOcupado("pausar");
    setMensaje(null);
    const { error } = await supabase.from("viajes").update({ activo: !activo }).eq("id", id);
    setOcupado(null);
    if (error) setMensaje("No se ha podido cambiar. Inténtalo de nuevo.");
    else await recargar();
  }

  async function silenciar() {
    setOcupado("silenciar");
    setMensaje(null);
    const { data, error } = await supabase.rpc("silenciar_hoy", { p_viaje_id: id });
    setOcupado(null);
    if (error) setMensaje("No se ha podido silenciar. Inténtalo de nuevo.");
    else if (data === 0) setMensaje("Hoy no queda ninguna salida de este viaje por comprobar.");
    else {
      setMensaje("Hoy no recibirás avisos de este viaje. Mañana se vuelve a comprobar.");
      await recargar();
    }
  }

  function borrar() {
    Alert.alert("¿Borrar este viaje?", `«${b.nombre}» y su historial de avisos se borrarán. No se puede deshacer.`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Borrar",
        style: "destructive",
        onPress: async () => {
          setOcupado("borrar");
          const { error } = await supabase.from("viajes").delete().eq("id", id);
          setOcupado(null);
          if (error) setMensaje("No se ha podido borrar. Inténtalo de nuevo.");
          else router.back();
        },
      },
    ]);
  }

  return (
    <ScrollView style={{ backgroundColor: c.fondo }} contentContainerStyle={estilos.contenido}>
      <Stack.Screen options={{ title: b.nombre }} />

      <View style={[estilos.tarjeta, { backgroundColor: c.superficie, borderColor: c.borde }]}>
        <Text style={[estilos.estado, { color: c.texto }]}>{estado}</Text>
        {silenciadoHoy ? <Text style={[estilos.texto, { color: c.lento }]}>Silenciado por hoy</Text> : null}
      </View>

      <Dato etiqueta="Ruta" valor={`${b.origen?.texto ?? "Origen sin confirmar"}\n→ ${b.destino?.texto ?? "Destino sin confirmar"}`} />
      <Dato etiqueta="Cuándo" valor={resumenHorario(b)} />
      <Dato etiqueta="Duración" valor={`Normalmente ${b.minimo} min. Te avisamos si va a tardar más de ${b.maximo} min.`} />

      {mensaje ? (
        <Text accessibilityLiveRegion="polite" style={[estilos.texto, { color: c.texto }]}>
          {mensaje}
        </Text>
      ) : null}

      <View style={estilos.botones}>
        <Boton texto="Editar" onPress={() => router.push({ pathname: "/nuevo-viaje", params: { id } })} />
        {activo && !silenciadoHoy ? (
          <Boton texto="Silenciar por hoy" secundario onPress={silenciar} cargando={ocupado === "silenciar"} />
        ) : null}
        <Boton texto={activo ? "Pausar avisos" : "Reanudar avisos"} secundario onPress={pausar} cargando={ocupado === "pausar"} />
        <Boton texto="Borrar viaje" secundario onPress={borrar} cargando={ocupado === "borrar"} />
      </View>
    </ScrollView>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const c = useColores();
  return (
    <View style={estilos.dato}>
      <Text style={[estilos.etiqueta, { color: c.textoSuave }]}>{etiqueta}</Text>
      <Text style={[estilos.texto, { color: c.texto }]}>{valor}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenido: { padding: tamaños.espacio, gap: 20 },
  tarjeta: { borderWidth: 1, borderRadius: tamaños.radio, padding: tamaños.espacio, gap: 6 },
  estado: { fontSize: tamaños.subtitulo, fontWeight: "700" },
  dato: { gap: 4 },
  etiqueta: { fontSize: tamaños.pequeño, fontWeight: "600", textTransform: "uppercase" },
  texto: { fontSize: tamaños.cuerpo, lineHeight: 26 },
  botones: { gap: 12, marginTop: 8 },
});
