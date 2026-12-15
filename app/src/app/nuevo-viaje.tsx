// Crear viaje en tres pasos: dónde, cuándo (una hora por día) y cuánto sueles tardar.
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { hoyEnEspaña } from "@/lib/formato";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Boton } from "@/componentes/Boton";
import { Campo } from "@/componentes/Campo";
import { CampoDireccion } from "@/componentes/CampoDireccion";
import { SelectorHora } from "@/componentes/SelectorHora";
import { comprobarUsuario } from "@/lib/sesion";
import { supabase } from "@/lib/supabase";
import { tamaños, useColores } from "@/lib/tema";
import {
  aBorrador,
  aParametros,
  borradorVacio,
  DIAS,
  validarCuando,
  validarCuanto,
  validarDonde,
  type Borrador,
  type Errores,
} from "@/lib/viaje";

const PASOS = ["Dónde", "Cuándo", "Cuánto tardas"] as const;

export default function NuevoViaje() {
  const c = useColores();
  // Con id se edita un viaje existente; sin él, se crea uno nuevo.
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [paso, setPaso] = useState(0);
  const [b, setB] = useState<Borrador>(borradorVacio);
  const [errores, setErrores] = useState<Errores>({});
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);

  const [cargando, setCargando] = useState(!!id);
  const cambiar = (cambios: Partial<Borrador>) => setB((actual) => ({ ...actual, ...cambios }));

  useEffect(() => {
    if (!id) return;
    supabase
      .from("viajes")
      .select("nombre, origen, origen_lat, origen_lon, destino, destino_lat, destino_lon, minimo, maximo, horarios(dia, fecha, hora)")
      .eq("id", id)
      .single()
      .then(({ data, error }) => {
        if (error || !data) setErrorGuardar("No se ha podido cargar el viaje. Comprueba tu conexión.");
        else setB(aBorrador(data, data.horarios));
        setCargando(false);
      });
  }, [id]);

  async function siguiente() {
    const e = paso === 0 ? validarDonde(b) : paso === 1 ? validarCuando(b, hoyEnEspaña()) : validarCuanto(b);
    setErrores(e);
    if (Object.keys(e).length) return;
    if (paso < PASOS.length - 1) {
      setPaso(paso + 1);
      return;
    }
    setGuardando(true);
    setErrorGuardar(null);
    const { error } = await supabase.rpc("guardar_viaje", { ...aParametros(b), ...(id ? { p_id: id } : {}) });
    setGuardando(false);
    if (!error) {
      router.back();
      return;
    }
    if (/network request failed|fetch/i.test(error.message)) {
      setErrorGuardar("No hay conexión. Comprueba tu conexión y vuelve a intentarlo.");
    } else if (error.code === "P0002") {
      // La cuenta ya no existe: se cierra la sesión y la app vuelve a la pantalla de entrada.
      await comprobarUsuario();
      setErrorGuardar("Tu sesión ha caducado. Vuelve a entrar.");
    } else {
      setErrorGuardar("No se ha podido guardar el viaje. Inténtalo de nuevo en unos minutos.");
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: c.fondo }}>
      <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: id ? "Editar viaje" : "Nuevo viaje" }} />
        <Text accessibilityRole="header" style={[estilos.paso, { color: c.textoSuave }]}>
          Paso {paso + 1} de {PASOS.length}: {PASOS[paso]}
        </Text>

        {paso === 0 ? (
          <>
            <Campo
              etiqueta="Nombre del viaje"
              value={b.nombre}
              onChangeText={(nombre) => cambiar({ nombre })}
              placeholder="Trabajo"
              maxLength={60}
              error={errores.nombre}
            />
            <CampoDireccion etiqueta="Origen" valor={b.origen} onCambio={(origen) => cambiar({ origen })} error={errores.origen} />
            <CampoDireccion etiqueta="Destino" valor={b.destino} onCambio={(destino) => cambiar({ destino })} error={errores.destino} />
          </>
        ) : null}

        {paso === 1 ? (
          <>
            <View style={estilos.fila} accessibilityRole="radiogroup">
              {(["semanal", "puntual"] as const).map((modo) => (
                <Pressable
                  key={modo}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: b.modo === modo }}
                  onPress={() => cambiar({ modo })}
                  style={[
                    estilos.opcion,
                    { borderColor: b.modo === modo ? c.primario : c.borde, backgroundColor: b.modo === modo ? c.superficie : c.fondo },
                  ]}
                >
                  <Text style={[estilos.texto, { color: c.texto, fontWeight: b.modo === modo ? "700" : "400" }]}>
                    {modo === "semanal" ? "Se repite" : "Un día concreto"}
                  </Text>
                </Pressable>
              ))}
            </View>

            {b.modo === "semanal" ? (
              <View style={estilos.dias}>
                <Text style={[estilos.nota, { color: c.textoSuave }]}>
                  Marca los días que haces el viaje y la hora a la que sales cada uno.
                </Text>
                {DIAS.map(({ dia, largo }) => {
                  const hora = b.dias[dia];
                  const marcado = hora !== undefined;
                  return (
                    <View key={dia} style={estilos.dia}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: marcado }}
                        accessibilityLabel={largo}
                        onPress={() => {
                          const dias = { ...b.dias };
                          if (marcado) delete dias[dia];
                          // Al marcar un día se propone la hora del último día marcado.
                          else dias[dia] = Object.values(b.dias).at(-1) ?? "08:00";
                          cambiar({ dias });
                        }}
                        style={estilos.casilla}
                      >
                        <View style={[estilos.cuadro, { borderColor: marcado ? c.primario : c.borde, backgroundColor: marcado ? c.primario : "transparent" }]}>
                          {marcado ? <Text style={{ color: c.sobrePrimario, fontWeight: "800" }}>✓</Text> : null}
                        </View>
                        <Text style={[estilos.texto, { color: c.texto }]}>{largo}</Text>
                      </Pressable>
                      {marcado ? (
                        <SelectorHora
                          modo="hora"
                          etiqueta={`Hora de salida del ${largo.toLowerCase()}`}
                          valor={hora}
                          onCambio={(h) => cambiar({ dias: { ...b.dias, [dia]: h } })}
                        />
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={estilos.dias}>
                <View style={estilos.dia}>
                  <Text style={[estilos.texto, { color: c.texto }]}>Fecha</Text>
                  <SelectorHora modo="fecha" etiqueta="Fecha del viaje" valor={b.fecha} minimo={new Date()} onCambio={(fecha) => cambiar({ fecha })} />
                </View>
                <View style={estilos.dia}>
                  <Text style={[estilos.texto, { color: c.texto }]}>Hora de salida</Text>
                  <SelectorHora modo="hora" etiqueta="Hora de salida" valor={b.horaPuntual} onCambio={(horaPuntual) => cambiar({ horaPuntual })} />
                </View>
              </View>
            )}
            {errores.horario ? (
              <Text accessibilityLiveRegion="polite" style={[estilos.nota, { color: c.retraso }]}>
                {errores.horario}
              </Text>
            ) : null}
          </>
        ) : null}

        {paso === 2 ? (
          <>
            <Campo
              etiqueta="En un día normal tardas (minutos)"
              value={b.minimo}
              onChangeText={(minimo) => cambiar({ minimo: minimo.replace(/\D/g, "") })}
              placeholder="30"
              keyboardType="number-pad"
              maxLength={3}
              error={errores.minimo}
            />
            <Campo
              etiqueta="Avísame si va a tardar más de (minutos)"
              value={b.maximo}
              onChangeText={(maximo) => cambiar({ maximo: maximo.replace(/\D/g, "") })}
              placeholder="40"
              keyboardType="number-pad"
              maxLength={3}
              error={errores.maximo}
            />
            <Text style={[estilos.nota, { color: c.textoSuave }]}>
              Te avisaremos antes de salir si la previsión supera ese máximo. Como mucho, un aviso por viaje y día.
            </Text>
          </>
        ) : null}

        {errorGuardar ? (
          <Text accessibilityLiveRegion="polite" style={[estilos.nota, { color: c.retraso }]}>
            {errorGuardar}
          </Text>
        ) : null}

        <View style={estilos.botones}>
          <Boton
            texto={paso < PASOS.length - 1 ? "Siguiente" : "Guardar viaje"}
            onPress={siguiente}
            cargando={guardando}
            desactivado={cargando}
          />
          {paso > 0 ? (
            <Boton
              texto="Atrás"
              secundario
              onPress={() => {
                setErrores({});
                setPaso(paso - 1);
              }}
            />
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  contenido: { padding: tamaños.espacio, gap: 20 },
  paso: { fontSize: tamaños.pequeño, fontWeight: "600" },
  texto: { fontSize: tamaños.cuerpo },
  nota: { fontSize: tamaños.pequeño, lineHeight: 22 },
  fila: { flexDirection: "row", gap: 12 },
  opcion: { flex: 1, minHeight: tamaños.alturaBoton, borderWidth: 2, borderRadius: tamaños.radio, alignItems: "center", justifyContent: "center", padding: 8 },
  dias: { gap: 12 },
  dia: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: tamaños.alturaBoton },
  casilla: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: tamaños.alturaBoton, flex: 1 },
  cuadro: { width: 28, height: 28, borderWidth: 2, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  botones: { gap: 12, marginTop: 8 },
});
