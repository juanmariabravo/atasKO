# App de alertas de tráfico para viajes

App móvil que avisa a particulares en España cuando un viaje programado en coche va a tardar más que el máximo que fijó el usuario. La definición completa está en `App de alertas de tráfico para viajes definición del proyecto.md`: léela antes de tomar decisiones de producto.

## Estructura

| Carpeta | Qué contiene |
| --- | --- |
| `validacion-trafico/` | Fase 1: script de Node que consulta TomTom y Google. Tiene su propio `CLAUDE.md` |
| `compartido/` | Reglas y proveedores comunes a servidor y app (pendiente: se moverán desde `validacion-trafico/`) |
| `supabase/` | Migraciones, Edge Functions y cron (pendiente) |
| `app/` | App con Expo y React Native (pendiente, fase 4) |

## Decisiones

- Orden de trabajo: motor de alertas (fase 3) antes que el diseño de pantallas. La fase 1 se da por cerrada con que las API respondan bien, sin recoger semanas de datos.
- Supabase se desarrolla en local con Docker y la CLI; el proyecto en la nube se usa solo para desplegar.
- Única regla de alerta: previsión > máximo del usuario. Un aviso por viaje y día como mucho.
- El servidor comprueba; el móvil solo recibe el push. Cada viaje guarda su próxima comprobación en UTC y su zona horaria.
- Comprobaciones con clave única (viaje y fecha), `FOR UPDATE SKIP LOCKED` y descarte si ya pasó la hora de salida.
- Proveedor intercambiable con el contrato `Proveedor` (origen, destino, salida → minutos). TomTom solo con Orbis Maps.
- No guardar los minutos que devuelve Google. Si un proveedor falla: «sin datos», nunca «normal».
- Coste cero: no añadir servicios de pago ni dependencias sin consultarlo.

## Trabajo

- TypeScript en todo el proyecto. Pruebas escritas antes que la lógica, sobre todo en horarios, cambios de hora y reglas de alerta.
- Textos de la app y del código en español.
- Nunca leer, mostrar ni subir claves (`.env`).
