# App de alertas de tráfico para viajes

App móvil que avisa a particulares en España cuando un viaje programado en coche va a tardar más que el máximo que fijó el usuario. La definición completa está en `App de alertas de tráfico para viajes definición del proyecto.md`: léela antes de tomar decisiones de producto.

## Estructura

| Carpeta | Qué contiene |
| --- | --- |
| `validacion-trafico/` | Fase 1: script de Node que consulta TomTom y Google. Tiene su propio `CLAUDE.md` |
| `supabase/functions/_shared/` | Código común sin dependencias: proveedores de tráfico, horarios, regla de alerta. Lo importan las Edge Functions (Deno) y el script de validación (Node) |
| `supabase/` | Configuración local (`config.jsonc`), migraciones y Edge Functions |
| `supabase/functions/comprobar/` | Edge Function que llama el cron cada 15 s si algo vence (`lanzar_comprobaciones`). Protegida con `CRON_SECRETO`, no con sesión de usuario |
| `supabase/functions/salud/` | Estado del planificador. La consulta cada hora `.github/workflows/vigilancia.yml`; si falla, GitHub manda un correo |
| `app/` | App con Expo SDK 58, Expo Router (`app/src/app/`) y TypeScript. Lee `app/AGENTS.md`: consultar la documentación de la SDK 58, no la memoria. Instalar con `npx expo install`. Variables en `app/.env` (copia de `env.ejemplo`) |

## Decisiones

- Orden de trabajo: motor de alertas (fase 3) antes que el diseño de pantallas. La fase 1 se da por cerrada con que las API respondan bien, sin recoger semanas de datos.
- Supabase se desarrolla en local con Docker y la CLI; el proyecto en la nube se usa solo para desplegar.
- Horarios por día: un viaje repetido tiene una hora de salida propia para cada día de la semana (tabla `horarios`). Una fecha concreta manda sobre el día de la semana.
- Sin horas de silencio: callarían avisos de viajes programados a propósito. En su lugar, «silenciar por hoy» (`silenciar_hoy`): de un viaje o de todos los del usuario, hasta el día siguiente.
- Única regla de alerta: previsión > máximo del usuario. Un aviso por viaje y día como mucho.
- El servidor comprueba; el móvil solo recibe el push. Cada viaje guarda su próxima comprobación en UTC y su zona horaria.
- Comprobaciones con clave única (viaje y fecha), `FOR UPDATE SKIP LOCKED` y descarte si ya pasó la hora de salida.
- Proveedor intercambiable con el contrato `Proveedor` (lugares de origen y destino, salida → minutos). TomTom solo con Orbis Maps.
- Direcciones: las coordenadas se guardan solo si vienen de CartoCiudad (IGN, CC BY 4.0) o las eligió el usuario. Nunca guardar ni cachear resultados de TomTom (`Cache-Control: no-cache`) ni de Google. El servidor solo acepta de CartoCiudad portales del municipio escrito (`interpretar`); en la app, el usuario confirmará la dirección. La app debe citar «CC BY 4.0 www.scne.es/productos.html#CartoCiudad» en sus créditos.
- Retención: las comprobaciones terminadas y sus alertas se borran a los 90 días (`limpiar_datos_antiguos`, cron diario).
- No guardar los minutos que devuelve Google. Si un proveedor falla: «sin datos», nunca «normal».
- Coste cero: no añadir servicios de pago ni dependencias sin consultarlo.
- Topes de peticiones por proveedor (diario y mensual) en la tabla `limites`; cada consulta pasa por `reservar_peticion`. Alarmas del servidor por ntfy (`ALARMA_NTFY_TEMA`).

## Trabajo

- TypeScript en todo el proyecto. El código de `_shared/` debe funcionar en Node y en Deno: sin `enum`, `namespace` ni dependencias, imports con extensión `.ts`.
- Pruebas: `npm test` (TypeScript, `node --test`) y `npm run test:db` (base de datos, pgTAP en `supabase/tests/database/`). Tras cambiar migraciones: `npx supabase db reset`. Supabase local: `npx supabase start` con Docker Desktop abierto. Pruebas escritas antes que la lógica, sobre todo en horarios, cambios de hora y reglas de alerta.
- Textos de la app y del código en español.
- Android: el proyecto debe estar en una ruta sin tildes ni espacios (`C:\proyectos\atasko`) y Gradle con `GRADLE_USER_HOME=C:\proyectos\.gradle`; con «Juan María» en la ruta fallan `expo prebuild` y el codegen. Compilar con `npx expo run:android` (en `app/`).
- Push: `app/google-services.json` (Firebase, fuera de git) y el projectId de expo.dev en `app.json` (`extra.eas.projectId`). En Expo Go no hay push remoto: hace falta compilar (`npx expo run:android`).
- Para aplicar una migración nueva en local sin borrar los datos: `npx supabase migration up` (`db reset` borra usuarios y viajes).
- App: comprobar con `npx tsc --noEmit` (en `app/`); la lógica sin React Native va en `app/src/lib/` con pruebas `*.test.ts` (se ejecutan con `npm test` desde la raíz). Tipos de la base de datos: `npm run tipos`.
- Si `npx supabase start` falla al descargar una imagen tras `supabase link`, borrar `supabase/.temp/rest-version` (versión de la nube que no existe como imagen).
- La lógica del motor va en `_shared/motor.ts` con dependencias inyectadas, probada con `node --test`. `comprobar/index.ts` solo une piezas.
- Variables de las funciones en local: `supabase/functions/.env` (copia de `env.ejemplo`). Secretos del cron en Vault (`supabase/seed.sql` en local).
- Nunca leer, mostrar ni subir claves (`.env`).
