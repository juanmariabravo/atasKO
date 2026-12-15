# App de alertas de tráfico para viajes: definición del proyecto

Dec 15, 2026 · @Juan María

## Decisiones clave

La app avisa a particulares en España cuando un viaje programado en coche va a tardar más de lo que ellos consideran normal. La desarrolla una persona con ayuda de Claude Code y arranca sin coste.

1. **Antelación configurable.** Por defecto, 5 minutos antes de salir: margen para decidir si salir, esperar o cambiar de ruta. Se ajusta en general y por viaje.
2. **Rango usual manual.** El usuario escribe su mínimo y su máximo. La app solo avisa si la previsión supera el máximo.
3. **Google o TomTom, a elegir.** Un adaptador común permite cambiar de proveedor desde los ajustes. TomTom es el valor inicial porque no pide tarjeta.
4. **Android primero.** Los avisos push en iPhone exigen la cuenta de pago de Apple (99 $ al año), incluso para probar.
5. **Comprobación desde el servidor.** iOS y Android no garantizan que una tarea en segundo plano se ejecute a una hora exacta.
6. **Preparada para empresas.** Cada viaje pertenece a una cuenta, que hoy es una persona y mañana puede ser un equipo.

## Alcance

El MVP hace una sola cosa bien: avisar a tiempo de que un viaje programado en coche va a tardar más de lo normal.

| Área | MVP (versión 1) | Versión 2 | Fuera de alcance por ahora |
| --- | --- | --- | --- |
| Viajes | Crear, editar, pausar y borrar; puntual o repetido por días de la semana, con una hora de salida propia para cada día | Excepciones por festivos, importar del calendario | Viajes compartidos entre usuarios |
| Rutas | Origen, destino y hasta 2 paradas; ruta más rápida | Ruta fija elegida en el mapa, alternativas | Navegación giro a giro |
| Horario | Hora de salida, que puede ser distinta cada día | Hora de llegada opcional, además del aviso de atasco | Horarios de flotas y conductores |
| Alertas | Aviso push de retraso, antelación configurable | Aviso anticipado, «ya se ha despejado», Live Activity | SMS, llamadas |
| Ajustes | Interruptor global y por viaje, antelación, proveedor de tráfico, «silenciar por hoy» | Sugerencia para ajustar el rango | Reglas programables |
| Cuenta | Google o email; borrar la cuenta desde la app | Plan de pago | Panel para empresas |
| Transporte | Coche | Moto | Transporte público, bici |

La métrica que decide si funciona es la **precisión de las alertas**: qué porcentaje de avisos le resultó útil al usuario. Se mide con un botón «¿Te ha servido?» en cada aviso, con un objetivo inicial del 70 %.

## Lógica de alertas

La regla es una sola: si la duración prevista supera el máximo que fijó el usuario, se envía el aviso de atasco.

1. El usuario crea el viaje con su hora de salida y su rango usual, por ejemplo de 25 a 35 min. Mientras lo escribe, la app le muestra la estimación actual como referencia.
2. El servidor calcula la próxima comprobación: hora de salida menos la antelación. La guarda en UTC junto con la zona horaria del viaje, para que los cambios de hora no la desplacen.
3. Llegado el momento, `obtenerDatosRuta` pide al proveedor elegido la duración prevista para la hora de salida. Es una sola petición.
4. Si supera el máximo, envía el push. Si no, no molesta.
5. Se programa la siguiente fecha del viaje.

Con un máximo de 35 min y una previsión de 43, el usuario recibe «8 min más que tu máximo».

| Ajuste | Valor inicial | Dónde se cambia |
| --- | --- | --- |
| Antelación | 5 min, entre 0 y 120 | General y por viaje |
| Rango usual | Lo escribe el usuario | Por viaje |
| Avisos | Activados | General y por viaje |
| Proveedor | TomTom | General |
| Silenciar por hoy | — | En el aviso (todos los viajes) y en cada viaje |

Un rango mal estimado produce avisos inútiles. Si el usuario marca varios como «no me ha servido», la app le propondrá subir el máximo.

Si el proveedor falla, se reintenta dos veces y se registra el error. La app muestra «sin datos» en lugar de dar a entender que todo va bien.

## Arquitectura

Todo el servidor vive en un único proyecto de Supabase: base de datos, acceso de usuarios, tareas programadas y funciones.

*Diagram: El servidor vigila los viajes y el móvil solo recibe el aviso (Arquitectura del sistema · 7 componentes)*

El proceso `obtenerDatosRuta` no se programa con un temporizador por viaje. Cada viaje guarda la hora de su próxima comprobación y el planificador recoge cada minuto las que vencen, así que un reinicio no pierde ninguna.

Tres reglas evitan los fallos típicos:

- **Sin duplicados:** cada comprobación tiene una clave única (viaje y fecha).
- **Sin atropellos:** varios planificadores pueden trabajar a la vez porque cada uno bloquea las filas que toma (`FOR UPDATE SKIP LOCKED`).
- **Sin avisos tardíos:** si una comprobación se retrasa hasta después de la salida, se descarta.

| Entidad | Datos principales |
| --- | --- |
| Usuario | Cuenta, idioma, proveedor, antelación general, interruptor global de avisos |
| Dispositivo | Token push, plataforma, última actividad |
| Viaje | Cuenta, nombre, origen, destino, paradas, rango mínimo y máximo, avisos activos, antelación, zona horaria |
| Horario | Viaje, día de la semana o fecha concreta, hora local de salida de ese día (la zona horaria va en el viaje) |
| Comprobación | Viaje, fecha, hora UTC, estado, clave única |
| Alerta | Comprobación, hora de envío, valoración del usuario |

## Tecnologías

TypeScript en todo el proyecto y servicios gestionados con plan gratuito: menos piezas que mantener para una sola persona y un terreno que Claude Code maneja bien.

| Pieza | Elección | Por qué | Plan gratuito |
| --- | --- | --- | --- |
| App móvil | React Native con Expo | Un solo código para Android y, después, iPhone | [15 compilaciones al mes por plataforma](https://expo.dev/pricing) |
| Base de datos | PostgreSQL en Supabase, región de la UE | Estándar: se puede mover a otro alojamiento | [500 MB](https://supabase.com/pricing) |
| Acceso de usuarios | Supabase Auth | Google y email sin programar seguridad propia | [50.000 usuarios activos al mes](https://supabase.com/pricing) |
| Planificador | Supabase Cron | Se ejecuta cada minuto junto a los datos | Incluido |
| `obtenerDatosRuta` | Supabase Edge Functions | Sin servidor que administrar | [500.000 ejecuciones al mes](https://supabase.com/pricing) |
| Push | Expo Push sobre Firebase Cloud Messaging | Un solo envío para Android y iPhone | Sin coste |
| Errores | Sentry | Avisa cuando algo falla en la app o en el servidor | Plan gratuito para una persona |
| Código | GitHub y GitHub Actions | Historial y pruebas en cada cambio | Plan gratuito |

Dos límites del plan gratuito de Supabase importan: pausa los proyectos tras una semana sin actividad y no hace copias de seguridad automáticas. Se cubre con una exportación semanal desde GitHub Actions y una alarma si el planificador se detiene.

Para trabajar con Claude Code conviene un único repositorio con un `CLAUDE.md` que recoja estas decisiones, tareas pequeñas y pruebas escritas antes que el motor de alertas.

## Proveedor de tráfico y costes

Con el rango manual basta una petición por viaje. Una persona que va y vuelve del trabajo gasta unas 44 al mes, así que la cuota gratuita cubre unos 450 usuarios con TomTom o unos 110 con Google.

| Criterio | TomTom | Google |
| --- | --- | --- |
| Gratis al mes | 20.000 peticiones, sin tarjeta ([precios](https://docs.tomtom.com/pricing)) | 5.000 con tráfico; exige cuenta de facturación ([precios](https://developers.google.com/maps/billing-and-pricing/pricing)) |
| Precio después | Por confirmar: la página consultada no mostraba importes | 10 $ por 1.000, con descuento por volumen |
| Guardar resultados | No: ni coordenadas ni búsquedas (`Cache-Control: no-cache`) | Los tiempos de ruta, no ([políticas](https://developers.google.com/maps/documentation/routes/policies)) |
| Presentación | Por confirmar | Atribución a Google Maps; si hay mapa, debe ser de Google |

El proveedor se elige en dos niveles: un valor general que se cambia en el servidor sin publicar una versión nueva y, en los ajustes del usuario, «TomTom» o «Google». Ambos cumplen el mismo contrato: reciben origen, destino y hora de salida, y devuelven minutos.

El MVP no incrusta mapas. Así evita mezclar datos de un proveedor con el mapa de otro; el aviso abre la ruta en Google Maps o Waze.

Las direcciones se convierten en coordenadas con [CartoCiudad](https://www.cartociudad.es/web/portal/faq), el callejero oficial del IGN: es gratuito, admite uso comercial citando la fuente (CC BY 4.0) y sus coordenadas sí se pueden guardar. Así TomTom solo calcula la ruta: 1 petición por consulta en lugar de 3. Si CartoCiudad no encuentra una dirección con seguridad, TomTom la busca en cada consulta, sin guardarla. Pendiente de confirmar con CNIG (consulta@cnig.es) que guardar sus coordenadas está permitido de forma expresa.

Para no pagar por sorpresa, el servidor corta al llegar a un tope diario y a uno mensual, con alarma al 80 %: 160 al día y 4.800 al mes con Google; 900 al día y 19.000 al mes con TomTom. Los topes se cambian en el servidor sin publicar una versión nueva.

Coste mensual con Google al crecer, una comprobación por viaje:

| Usuarios activos | Peticiones | Coste |
| --- | --- | --- |
| 100 | 4.400 | 0 $ |
| 1.000 | 44.000 | 390 $ |
| 10.000 | 440.000 | 3.670 $ |

Pagos previstos, en el orden en que llegarán:

| Pago | Importe | Cuándo |
| --- | --- | --- |
| [Cuenta de Google Play](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) | 25 $, una vez | Antes de la prueba cerrada |
| [Supabase Pro](https://supabase.com/pricing) | Desde 25 $ al mes | Con usuarios reales que dependan del servicio |
| [Programa de Apple](https://developer.apple.com/programs/whats-included/?product=WM) | 99 $ al año | Al empezar la versión de iPhone |
| Tráfico | Según uso | Al superar la cuota gratuita |

Propuesta de negocio, por validar: gratis con un viaje activo; de pago, unos 2,99 € al mes, con viajes ilimitados y hora de llegada.

## Diseño y experiencia

La mejor versión de esta app casi no se abre: se configura en un minuto y habla solo cuando hace falta.

| Pantalla | Qué resuelve |
| --- | --- |
| Bienvenida | Explica el beneficio y lleva a crear el primer viaje; el permiso de avisos se pide después, cuando ya se entiende para qué sirve |
| Inicio | Próximo viaje en grande, con hora y estado; debajo, el resto |
| Crear viaje | Tres pasos: dónde, cuándo y cuánto sueles tardar; la antelación ya viene puesta en 5 min |
| Detalle del viaje | Duración prevista frente a tu rango, antelación, interruptor de avisos |
| Alertas | Historial de avisos y botón «¿Te ha servido?» |
| Ajustes | Interruptor global, antelación, proveedor de tráfico, cuenta y privacidad |

El texto del aviso debe bastar por sí solo:

> **Trabajo: 43 min, 8 más que tu máximo**\
Sales en 5 min. Puedes esperar o mirar otra ruta.

- **Estado con texto e icono, no solo color:** «Normal», «Más lento» y «Retraso».
- **Cifras concretas:** «8 min más», nunca «posible atasco».
- **Acciones en el propio aviso:** abrir la ruta en Google Maps o Waze, y silenciar por hoy, que calla el resto de avisos del día. No hay horas de silencio: callarían el aviso de un viaje que el usuario programó a propósito.
- **Uso antes de conducir:** texto grande, modo oscuro y ninguna interacción pensada para el volante.
- **Componentes nativos de cada plataforma**, con letra escalable y lector de pantalla desde la primera versión.

## Nuevas funciones

La que más valor añade es la **hora de llegada**: un segundo aviso, opcional, que dice a qué hora salir. Se suma al aviso de atasco, que se mantiene siempre.

| Función | Valor | Esfuerzo | Cuándo |
| --- | --- | --- | --- |
| «Llegar a las 9:00» y aviso de cuándo salir | Alto | Medio | Versión 2, primera |
| Excepciones: festivos, vacaciones, «hoy no voy» | Alto | Bajo | Versión 2 |
| Importar viajes del calendario | Alto | Medio | Versión 2 |
| Widget y Live Activity con la cuenta atrás | Medio | Medio | Versión 2 |
| Causa del retraso (accidente, obras) | Medio | Medio | Versión 2, según proveedor |
| Ruta alternativa si ahorra 5 minutos o más | Alto | Medio | Versión 3 |
| Resumen semanal: tiempo perdido y mejor hora de salida | Medio | Medio | Versión 3, con datos propios |
| Avisar a otra persona: «llego 15 min tarde» | Medio | Bajo | Versión 3 |
| Versión para empresas con equipos en ruta | Alto | Alto | Solo si hay demanda |

El resumen semanal exige medir viajes reales con el GPS y permiso explícito. A cambio, esos datos son propios y permiten proponer un rango más ajustado.

## Proceso de desarrollo

Unas 13 semanas hasta publicar en Android, con 15 horas semanales de una persona y Claude Code: hacia mediados de marzo de 2027 si se empieza ya. Hay un móvil Android y un iPhone para probar. Es una estimación para revisar al terminar la fase 3.

| Fase | Semanas | Resultado | Criterio de salida | Coste |
| --- | --- | --- | --- | --- |
| 1. Validación | 1 | Script que consulta varias rutas reales con TomTom y Google | Las previsiones coinciden con atascos reales | 0 |
| 2. Diseño | 1 | Pantallas del MVP | 3 a 5 personas entienden cómo crear un viaje | 0 |
| 3. Motor de alertas | 3 | Base de datos, planificador, `obtenerDatosRuta` y push | 7 días sin avisos duplicados ni perdidos | 0 |
| 4. App Android | 4 | MVP completo en tu móvil | Una semana de uso propio a diario | 0 |
| 5. Prueba cerrada | 3 | Al menos 12 personas durante 14 días seguidos | 70 % de alertas útiles | 25 $ |
| 6. Publicación | 1 | Ficha de Google Play y textos legales | Aprobada por Google | 0 |
| 7. iPhone | 2 a 3 | La misma app en la App Store | Aprobada por Apple | 99 $ al año |

Google [exige esa prueba cerrada](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) a las cuentas personales nuevas. Conviene reunir a unas 20 personas por si alguna se da de baja.

Las pruebas automáticas se concentran en horarios, cambios de hora y reglas de alerta, donde un error pasa más desapercibido.

## Escalado

El reto no es el número de usuarios, sino el **pico**: casi todos salen a horas redondas entre las 7:00 y las 9:00. Con 100.000 comprobaciones en una mañana, si el 10 % cae en el mismo minuto, son unas 170 por segundo.

| Usuarios activos | Infraestructura | Qué cambia |
| --- | --- | --- |
| Hasta 100 | Todo en planes gratuitos | Nada: aprender de los usuarios |
| 100 a 1.000 | Supabase Pro | Copias automáticas y primeras peticiones de pago |
| 1.000 a 10.000 | Cola de trabajo y más funciones en paralelo | Los ingresos deben cubrir el tráfico; alarmas de coste |
| Más de 10.000 | `obtenerDatosRuta` en un servicio propio | Contrato por volumen con el proveedor |

- **Repartir el pico:** cada viaje adelanta su comprobación entre 0 y 59 segundos, siempre los mismos, y el planificador se ejecuta cada 15 segundos para que ese reparto sea efectivo.
- **Gastar menos:** no consultar viajes en pausa, festivos ni usuarios inactivos durante 30 días, avisándoles antes.
- **Cortar a tiempo:** tope diario de gasto por usuario y global, con alarma al 80 %.

## Riesgos y decisiones pendientes

El mayor riesgo es comercial: Google Maps y Waze ya informan del tráfico gratis. La diferencia tiene que ser que aquí no hay que acordarse de mirar.

| Riesgo | Respuesta |
| --- | --- |
| Demasiados avisos y el usuario los desactiva | Un aviso por viaje y día, valoración de cada alerta y sugerencia de subir el máximo |
| El push no llega o llega tarde | Prioridad alta, registro de envíos y estado visible en la app; la entrega nunca está garantizada |
| El coste de consultas supera los ingresos | Límites en el plan gratuito, topes de gasto y proveedor intercambiable |
| Casa, trabajo y horarios son datos personales delicados | Datos en la UE, cifrado, retención corta (comprobaciones y alertas: 90 días), borrado desde la app y valoración de una evaluación de impacto (RGPD) |
| Las condiciones del proveedor limitan el uso | Revisión legal antes de la fase 3, incluidas las condiciones de Google para el Espacio Económico Europeo |

Pendiente de decidir:

- [ ] ¿Precio y límites del plan gratuito?
- [ ] ¿Permite TomTom usar su cuota gratuita en una app comercial?
- [ ] Confirmar con CNIG que se pueden guardar las coordenadas de CartoCiudad
- [ ] ¿Qué trámites fiscales exige empezar a cobrar? Consultarlo con una gestoría
- [ ] Nombre y marca
