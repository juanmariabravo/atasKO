// Avisos push: permisos, registro del móvil en el servidor y respuesta a los botones del aviso.
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { Linking, Platform } from "react-native";
import { urlRuta } from "./ruta";
import { supabase } from "./supabase";

// Mismos identificadores que envía el servidor (supabase/functions/_shared/push.ts y motor.ts).
const CANAL = "alertas";
const CATEGORIA = "aviso";

let tokenActual: string | null = null;

/** Se llama una vez al arrancar: cómo se muestran los avisos, el canal de Android y sus botones. */
export async function configurarAvisos(): Promise<void> {
  Notifications.setNotificationHandler({
    // Con la app abierta, el aviso también se muestra.
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CANAL, {
      name: "Avisos de tráfico",
      description: "Cuando un viaje va a tardar más que tu máximo",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORIA, [
    { identifier: "ruta", buttonTitle: "Abrir ruta", options: { opensAppToForeground: true } },
    { identifier: "silenciar", buttonTitle: "Silenciar por hoy", options: { opensAppToForeground: true } },
  ]);
}

export type ResultadoRegistro =
  | { ok: true }
  | { ok: false; motivo: "expo-go" | "sin-proyecto" | "sin-permiso" | "error" };

/** Pide permiso y guarda el token del móvil para el usuario con sesión. */
export async function registrarMovil(): Promise<ResultadoRegistro> {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return { ok: false, motivo: "error" };
  // En Expo Go para Android no hay push remoto: hace falta la app compilada.
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return { ok: false, motivo: "expo-go" };
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return { ok: false, motivo: "sin-proyecto" };

  let { granted } = await Notifications.getPermissionsAsync();
  if (!granted) ({ granted } = await Notifications.requestPermissionsAsync());
  if (!granted) return { ok: false, motivo: "sin-permiso" };

  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc("registrar_dispositivo", { p_token: token, p_plataforma: Platform.OS });
    if (error) return { ok: false, motivo: "error" };
    tokenActual = token;
    return { ok: true };
  } catch {
    return { ok: false, motivo: "error" };
  }
}

/** Al cerrar sesión, el móvil deja de recibir los avisos de ese usuario. */
export async function olvidarMovil(): Promise<void> {
  if (!tokenActual) return;
  await supabase.from("dispositivos").delete().eq("token_push", tokenActual);
  tokenActual = null;
}

/** Reacciona al tocar un aviso o uno de sus botones, también si la app estaba cerrada. */
export function useRespuestasAvisos(activo: boolean): void {
  const respuesta = Notifications.useLastNotificationResponse();
  const atendida = useRef<string | null>(null);

  useEffect(() => {
    if (!activo || !respuesta) return;
    const clave = `${respuesta.notification.request.identifier}:${respuesta.actionIdentifier}`;
    if (atendida.current === clave) return;
    atendida.current = clave;
    Notifications.clearLastNotificationResponse();

    const viajeId = respuesta.notification.request.content.data?.viaje_id;
    if (typeof viajeId !== "string") return;

    if (respuesta.actionIdentifier === "silenciar") {
      // Desde el aviso se silencian todos los viajes del usuario hasta mañana.
      supabase.rpc("silenciar_hoy", {}).then(() => router.navigate("/"));
    } else if (respuesta.actionIdentifier === "ruta") {
      supabase
        .from("viajes")
        .select("origen, origen_lat, origen_lon, destino, destino_lat, destino_lon")
        .eq("id", viajeId)
        .single()
        .then(({ data }) => {
          if (data) Linking.openURL(urlRuta(data));
        });
    } else {
      router.push({ pathname: "/viaje/[id]", params: { id: viajeId } });
    }
  }, [activo, respuesta]);
}
