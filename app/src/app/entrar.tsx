// Bienvenida y acceso: explica el beneficio y entra con un código de 6 dígitos enviado al correo.
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Boton } from "@/componentes/Boton";
import { Campo } from "@/componentes/Campo";
import { supabase } from "@/lib/supabase";
import { tamaños, useColores } from "@/lib/tema";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Traduce los errores de Supabase a algo que el usuario pueda resolver. */
function mensajeDeError(error: { status?: number; message: string }): string {
  if (error.status === 429) return "Has pedido varios códigos seguidos. Espera un minuto y vuelve a intentarlo.";
  if (/expired|invalid/i.test(error.message)) return "El código no es correcto o ha caducado. Revísalo o pide otro.";
  return "No se ha podido conectar. Comprueba tu conexión y vuelve a intentarlo.";
}

export default function Entrar() {
  const c = useColores();
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [paso, setPaso] = useState<"email" | "codigo">("email");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pedirCodigo() {
    const limpio = email.trim().toLowerCase();
    if (!EMAIL.test(limpio)) {
      setError("Escribe un correo válido, por ejemplo nombre@gmail.com");
      return;
    }
    setCargando(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ email: limpio });
    setCargando(false);
    if (error) setError(mensajeDeError(error));
    else {
      setEmail(limpio);
      setPaso("codigo");
    }
  }

  async function comprobarCodigo() {
    setCargando(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email, token: codigo, type: "email" });
    setCargando(false);
    // Si va bien, la sesión cambia y la navegación lleva sola a «Mis viajes».
    if (error) setError(mensajeDeError(error));
  }

  return (
    <SafeAreaView style={[estilos.pantalla, { backgroundColor: c.fondo }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
          <View style={estilos.cabecera}>
            <Text accessibilityRole="header" style={[estilos.titulo, { color: c.texto }]}>
              atasKO
            </Text>
            <Text style={[estilos.texto, { color: c.textoSuave }]}>
              Te avisamos antes de salir si tu viaje va a tardar más de lo normal. Sin tener que acordarte de mirar.
            </Text>
          </View>

          {paso === "email" ? (
            <View style={estilos.formulario}>
              <Campo
                etiqueta="Tu correo"
                value={email}
                onChangeText={setEmail}
                placeholder="nombre@gmail.com"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                returnKeyType="send"
                onSubmitEditing={pedirCodigo}
                error={error}
              />
              <Boton texto="Recibir código" onPress={pedirCodigo} cargando={cargando} />
              <Text style={[estilos.nota, { color: c.textoSuave }]}>
                Te enviaremos un código de 6 dígitos. No hace falta contraseña.
              </Text>
            </View>
          ) : (
            <View style={estilos.formulario}>
              <Text style={[estilos.texto, { color: c.texto }]}>
                Hemos enviado un código a <Text style={{ fontWeight: "700" }}>{email}</Text>.
              </Text>
              <Campo
                etiqueta="Código de 6 dígitos"
                value={codigo}
                onChangeText={(t) => setCodigo(t.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                maxLength={6}
                style={estilos.codigo}
                error={error}
              />
              <Boton texto="Entrar" onPress={comprobarCodigo} cargando={cargando} desactivado={codigo.length !== 6} />
              <Boton
                texto="Usar otro correo"
                secundario
                onPress={() => {
                  setPaso("email");
                  setCodigo("");
                  setError(null);
                }}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { flexGrow: 1, justifyContent: "center", padding: tamaños.espacio * 1.5, gap: 32 },
  cabecera: { gap: 12 },
  titulo: { fontSize: 36, fontWeight: "800" },
  texto: { fontSize: tamaños.cuerpo, lineHeight: 26 },
  formulario: { gap: tamaños.espacio },
  nota: { fontSize: tamaños.pequeño },
  codigo: { fontSize: 28, letterSpacing: 8, textAlign: "center" },
});
