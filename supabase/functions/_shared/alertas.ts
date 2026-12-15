// Regla de alerta y texto del aviso. Sin llamadas ni archivos.

/** La única regla de alerta: la previsión supera el máximo del usuario. */
export function hayAtasco(minutos: number, viaje: { maximo: number }): boolean {
  return minutos > viaje.maximo;
}

export function textoAviso(viaje: { nombre: string; maximo: number }, minutos: number, salida: Date, ahora: Date) {
  const falta = Math.max(0, Math.round((salida.getTime() - ahora.getTime()) / 60_000));
  return {
    titulo: `${viaje.nombre}: ${minutos} min, ${minutos - viaje.maximo} más que tu máximo`,
    cuerpo: `Sales en ${falta} min. Puedes esperar o mirar otra ruta.`,
  };
}
