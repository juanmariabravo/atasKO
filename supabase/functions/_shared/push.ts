// Envío de avisos con Expo Push, que entrega en Android (FCM) y en iPhone (APNs) con una sola llamada.

export type MensajePush = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** Categoría que la app registra con sus botones («aviso»: abrir la ruta, silenciar por hoy). */
  categoryId?: string;
};
export type ResultadoPush = { ok: true } | { ok: false; error: string };

export interface Push {
  enviar(mensajes: MensajePush[]): Promise<ResultadoPush[]>;
}

export function crearExpoPush(): Push {
  return {
    async enviar(mensajes) {
      if (!mensajes.length) return [];
      const fallo = (error: string): ResultadoPush[] => mensajes.map(() => ({ ok: false, error }));
      let respuesta: Response;
      try {
        respuesta = await fetch("https://exp.host/--/api/v2/push/send", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          // Prioridad alta: el aviso tiene que llegar antes de salir. El canal «alertas» lo crea la app.
          body: JSON.stringify(mensajes.map((m) => ({ ...m, priority: "high", sound: "default", channelId: "alertas" }))),
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        return fallo("Expo Push: sin conexión o sin respuesta en 10 segundos");
      }
      if (!respuesta.ok) return fallo(`Expo Push: error HTTP ${respuesta.status}`);
      const { data } = await respuesta.json();
      return mensajes.map((_, i): ResultadoPush => {
        const ticket = data?.[i];
        if (ticket?.status === "ok") return { ok: true };
        return { ok: false, error: ticket?.details?.error ?? ticket?.message ?? "respuesta desconocida" };
      });
    },
  };
}
