# Validación de alertas de tráfico

Fase 1 de una app móvil que avisa al usuario cuando un viaje programado en coche va a tardar más que el máximo que él fijó. Este proyecto comprueba si TomTom y Google aciertan, antes de construir la app.

## Decisiones tomadas

- El usuario escribe su rango usual (mínimo y máximo). No se calcula con un histórico.
- Única regla de alerta: previsión > máximo. Un aviso por viaje y día como mucho.
- Antelación de 5 minutos por defecto, configurable por viaje.
- El proveedor es intercambiable. Todo proveedor cumple la interfaz `Proveedor` de `supabase/functions/_shared/proveedores.ts`, compartido con el servidor.
- TomTom se usa solo con Orbis Maps (Geocoding v2, Routing v3). No mezclar con las API de «TomTom Maps», la generación anterior.
- Sus condiciones no permiten guardar ni reutilizar búsquedas de direcciones: el script las repite en cada consulta.
- No guardar los minutos que devuelve Google: sus condiciones no lo permiten. Solo se registra si hubo aviso.
- Si un proveedor falla, se muestra «sin datos». Nunca se da por normal.
- Coste cero: no añadir servicios de pago ni dependencias sin consultarlo.

## Trabajo

- TypeScript ejecutado directamente por Node, sin dependencias ni compilación. Evitar sintaxis que Node no pueda borrar (`enum`, `namespace`, propiedades en el constructor).
- `reglas.ts` no hace llamadas ni lee archivos. La lógica nueva va ahí, con su prueba.
- Antes de dar algo por terminado: `node --test`.
- Las claves están en `.env`. No leerlas, mostrarlas ni subirlas a git.
