# Validación de alertas de tráfico

Consulta tus rutas reales con TomTom y Google, te avisa en el móvil cuando superan tu máximo y mide cuántas veces acierta cada uno.

## Preparación

1. Instala [Node.js](https://nodejs.org) 22.18 o posterior.
2. Crea una clave gratuita en [TomTom](https://developer.tomtom.com). La de Google es opcional: necesita una cuenta de facturación y tener activada la Routes API.
3. Copia `env.ejemplo` como `.env` y pon las claves.
4. Copia `rutas.ejemplo.json` como `rutas.json` y pon tus rutas.
5. Para recibir los avisos, instala la app gratuita [ntfy](https://ntfy.sh) en tus móviles. Suscríbete al mismo nombre que pongas en `NTFY_TEMA`.

Si usas Google, fija en Google Cloud una cuota diaria de 160 peticiones para la Routes API. Así no superas las 5.000 gratuitas al mes.

## Uso

| Orden | Qué hace |
| --- | --- |
| `node validar.ts ahora` | Consulta todas las rutas en este momento |
| `node validar.ts prueba-aviso` | Envía una notificación de prueba |
| `node validar.ts vigilar` | Comprueba cada ruta antes de su hora y avisa |
| `node validar.ts anotar "Trabajo" 43` | Guarda lo que has tardado de verdad hoy |
| `node validar.ts resumen` | Compara los avisos con tus tiempos reales |
| `node --test` | Ejecuta las pruebas |

`anotar` admite una fecha al final: `node validar.ts anotar "Trabajo" 43 2026-12-16`.

## Ten en cuenta

- La primera vez que usa una dirección, el script muestra cómo la ha entendido TomTom. Si no es la tuya, añade número, código postal y ciudad en `rutas.json`.
- Mientras `vigilar` está en marcha, el ordenador debe estar encendido y sin suspenderse.
- Anota también los días normales: sirven para detectar atascos que no se avisaron.
- Si pruebas los dos proveedores y ambos avisan, recibirás dos notificaciones.
- Quien conozca tu `NTFY_TEMA` puede leer los avisos. Usa un nombre largo y no pongas direcciones en el nombre de la ruta.
- `avisos.csv` guarda si hubo aviso, no los minutos, porque Google no permite almacenarlos.
