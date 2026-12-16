import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { configurarAvisos, registrarMovil, useRespuestasAvisos } from "@/lib/avisos";
import { ProveedorSesion, useSesion } from "@/lib/sesion";
import { useColores } from "@/lib/tema";

export default function Raiz() {
  return (
    <ProveedorSesion>
      <Navegacion />
    </ProveedorSesion>
  );
}

function Navegacion() {
  const { sesion, cargando } = useSesion();
  const c = useColores();
  const usuario = sesion?.user.id;

  useEffect(() => {
    configurarAvisos().catch(() => {});
  }, []);
  // Cada vez que alguien entra, este móvil pasa a recibir sus avisos.
  useEffect(() => {
    if (usuario) registrarMovil().catch(() => {});
  }, [usuario]);
  useRespuestasAvisos(!!sesion);

  // Mientras se lee la sesión guardada se mantiene la pantalla de inicio del sistema.
  if (cargando) return null;
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.fondo },
          headerTintColor: c.texto,
          headerTitleStyle: { fontSize: 20 },
          contentStyle: { backgroundColor: c.fondo },
        }}
      >
        <Stack.Protected guard={!!sesion}>
          <Stack.Screen name="index" options={{ title: "Mis viajes" }} />
          <Stack.Screen name="ajustes" options={{ title: "Ajustes" }} />
          <Stack.Screen name="nuevo-viaje" options={{ title: "Nuevo viaje" }} />
          <Stack.Screen name="viaje/[id]" options={{ title: "Viaje" }} />
        </Stack.Protected>
        <Stack.Protected guard={!sesion}>
          <Stack.Screen name="entrar" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
