// Sesión del usuario disponible en toda la app.
import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "./supabase";

type EstadoSesion = { sesion: Session | null; cargando: boolean };

const Contexto = createContext<EstadoSesion>({ sesion: null, cargando: true });

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoSesion>({ sesion: null, cargando: true });

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setEstado({ sesion: data.session, cargando: false });
      if (data.session) await comprobarUsuario();
    });
    const { data } = supabase.auth.onAuthStateChange((_evento, sesion) => setEstado({ sesion, cargando: false }));
    return () => data.subscription.unsubscribe();
  }, []);

  return <Contexto.Provider value={estado}>{children}</Contexto.Provider>;
}

/**
 * La sesión guardada en el móvil puede ser de un usuario que ya no existe (cuenta borrada).
 * Si el servidor lo confirma, se cierra la sesión; sin conexión no se hace nada.
 */
export async function comprobarUsuario(): Promise<void> {
  const { error } = await supabase.auth.getUser();
  if (error && [401, 403, 404].includes(error.status ?? 0)) {
    await supabase.auth.signOut({ scope: "local" });
  }
}

export const useSesion = () => useContext(Contexto);
