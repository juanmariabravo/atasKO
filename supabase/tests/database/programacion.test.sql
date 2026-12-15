-- Cálculo de salidas, programación de comprobaciones y planificador.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- Usuarios de prueba: al crearlos, cada uno recibe perfil y cuenta personal.
insert into auth.users (id, email, aud, role, instance_id) values
  ('a0000000-0000-0000-0000-000000000001', 'ana@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');

select is((select count(*)::int from public.perfiles where id = 'a0000000-0000-0000-0000-000000000001'), 1,
  'un usuario nuevo tiene perfil');
select is(
  (select count(*)::int from public.miembros m join public.cuentas c on c.id = m.cuenta_id
    where m.usuario_id = 'a0000000-0000-0000-0000-000000000001' and c.tipo = 'personal' and m.rol = 'propietario'),
  1, 'y una cuenta personal de la que es propietario');

select set_config('prueba.cuenta', (select cuenta_id::text from public.miembros
  where usuario_id = 'a0000000-0000-0000-0000-000000000001'), true);

-- Viajes inactivos: sirven para probar el cálculo sin que se programen solos.
insert into public.viajes (id, cuenta_id, creado_por, nombre, origen, destino, minimo, maximo, dias, fecha, hora, activo) values
  ('c0000000-0000-0000-0000-000000000001', current_setting('prueba.cuenta')::uuid, 'a0000000-0000-0000-0000-000000000001',
    'Laborables', 'A', 'B', 25, 35, '{1,2,3,4,5}', null, '08:00', false),
  ('c0000000-0000-0000-0000-000000000002', current_setting('prueba.cuenta')::uuid, 'a0000000-0000-0000-0000-000000000001',
    'Diario', 'A', 'B', 25, 35, '{1,2,3,4,5,6,7}', null, '08:00', false),
  ('c0000000-0000-0000-0000-000000000003', current_setting('prueba.cuenta')::uuid, 'a0000000-0000-0000-0000-000000000001',
    'De madrugada', 'A', 'B', 25, 35, '{1,2,3,4,5,6,7}', null, '02:30', false),
  ('c0000000-0000-0000-0000-000000000004', current_setting('prueba.cuenta')::uuid, 'a0000000-0000-0000-0000-000000000001',
    'Jueves a medianoche', 'A', 'B', 25, 35, '{4}', null, '00:02', false),
  ('c0000000-0000-0000-0000-000000000005', current_setting('prueba.cuenta')::uuid, 'a0000000-0000-0000-0000-000000000001',
    'Puntual', 'A', 'B', 25, 35, null, '2026-12-20', '10:00', false);

-- proxima_salida: hora local → instante real
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000001', '2026-12-16 06:00Z')),
  '2026-12-16 07:00Z'::timestamptz, 'miércoles a las 8:00 en invierno es a las 7:00 UTC');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000001', '2026-12-16 07:00Z')),
  '2026-12-17 07:00Z'::timestamptz, 'si ya ha salido, toca el día siguiente');
select is((select fecha from public.proxima_salida('c0000000-0000-0000-0000-000000000001', '2026-12-18 08:00Z')),
  '2026-12-21'::date, 'del viernes salta al lunes');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000002', '2027-03-27 12:00Z')),
  '2027-03-28 06:00Z'::timestamptz, 'el día que se adelanta la hora, las 8:00 son a las 6:00 UTC');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000002', '2027-10-30 12:00Z')),
  '2027-10-31 07:00Z'::timestamptz, 'el día que se atrasa la hora, las 8:00 son a las 7:00 UTC');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000003', '2027-03-27 12:00Z')),
  '2027-03-28 01:30Z'::timestamptz, 'las 2:30 no existen al adelantar la hora: se sale a las 3:30');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000004', '2026-12-16 22:58Z')),
  '2026-12-16 23:02Z'::timestamptz, 'una salida a las 00:02 del jueves se calcula desde el miércoles por la noche');
select is((select fecha from public.proxima_salida('c0000000-0000-0000-0000-000000000004', '2026-12-16 22:58Z')),
  '2026-12-17'::date, 'y su fecha local es el jueves');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000005', '2026-12-16 00:00Z')),
  '2026-12-20 09:00Z'::timestamptz, 'un viaje puntual sale en su fecha');
select is_empty($$ select * from public.proxima_salida('c0000000-0000-0000-0000-000000000005', '2026-12-21 00:00Z') $$,
  'un viaje puntual ya pasado no vuelve a salir');

insert into public.comprobaciones (viaje_id, fecha, salida_en, comprobar_en, estado)
  values ('c0000000-0000-0000-0000-000000000001', '2026-12-16', '2026-12-16 07:00Z', '2026-12-16 06:55Z', 'normal');
select is((select fecha from public.proxima_salida('c0000000-0000-0000-0000-000000000001', '2026-12-16 06:00Z')),
  '2026-12-17'::date, 'un día ya comprobado no se repite: como mucho un aviso por viaje y día');

-- Programación automática al crear o cambiar un viaje
insert into public.viajes (id, cuenta_id, creado_por, nombre, origen, destino, minimo, maximo, fecha, hora) values
  ('c0000000-0000-0000-0000-000000000010', current_setting('prueba.cuenta')::uuid, 'a0000000-0000-0000-0000-000000000001',
    'Pasado mañana', 'A', 'B', 25, 35, current_date + 2, '08:00');
create temp view pendiente as
  select * from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000010' and estado = 'pendiente';

select is((select comprobar_en from pendiente),
  ((current_date + 2) + '08:00'::time) at time zone 'Europe/Madrid' - interval '5 minutes',
  'al crear un viaje se programa su comprobación 5 minutos antes de salir');
update public.viajes set antelacion = 30 where id = 'c0000000-0000-0000-0000-000000000010';
select is((select comprobar_en from pendiente),
  ((current_date + 2) + '08:00'::time) at time zone 'Europe/Madrid' - interval '30 minutes',
  'al cambiar la antelación del viaje se reprograma');
update public.viajes set antelacion = null where id = 'c0000000-0000-0000-0000-000000000010';
update public.perfiles set antelacion = 15 where id = 'a0000000-0000-0000-0000-000000000001';
select is((select comprobar_en from pendiente),
  ((current_date + 2) + '08:00'::time) at time zone 'Europe/Madrid' - interval '15 minutes',
  'sin antelación propia, el viaje usa la general del usuario');
update public.viajes set activo = false where id = 'c0000000-0000-0000-0000-000000000010';
select is_empty('select * from pendiente', 'un viaje en pausa no se comprueba');
update public.viajes set activo = true where id = 'c0000000-0000-0000-0000-000000000010';
update public.perfiles set avisos_activos = false where id = 'a0000000-0000-0000-0000-000000000001';
select is_empty('select * from pendiente', 'con los avisos generales apagados no se comprueba nada');
update public.perfiles set avisos_activos = true where id = 'a0000000-0000-0000-0000-000000000001';
select isnt_empty('select * from pendiente', 'al volver a encenderlos se reprograma');

-- Planificador: reclamar, terminar y descartar
update public.viajes set activo = true where id = 'c0000000-0000-0000-0000-000000000002';
select public.programar_viaje('c0000000-0000-0000-0000-000000000002', '2026-12-16 06:58Z');
select is(
  (select comprobar_en from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000002' and estado = 'pendiente'),
  '2026-12-16 06:58Z'::timestamptz, 'si ya ha pasado la hora de comprobar pero no la de salir, se comprueba en el acto');
select is_empty($$ select * from public.reclamar_comprobaciones(50, '2026-12-16 06:57Z') $$,
  'no se reclama nada antes de su hora');
select is((select count(*)::int from public.reclamar_comprobaciones(50, '2026-12-16 06:59Z')), 1,
  'llegada la hora, el planificador la reclama');
select is_empty($$ select * from public.reclamar_comprobaciones(50, '2026-12-16 06:59:30Z') $$,
  'una comprobación en curso no la toma otro planificador');

select public.terminar_comprobacion(
  (select id from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000002' and fecha = '2026-12-16'),
  'normal', null, '2026-12-16 06:59:40Z');
select is(
  (select fecha from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000002' and estado = 'pendiente'),
  '2026-12-17'::date, 'al terminar una comprobación se programa la del día siguiente');

select is_empty($$ select * from public.reclamar_comprobaciones(50, '2026-12-17 07:01Z') $$,
  'una comprobación que llega después de la salida no se hace');
select is(
  (select estado from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000002' and fecha = '2026-12-17'),
  'descartada', 'se marca como descartada');
select is(
  (select fecha from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000002' and estado = 'pendiente'),
  '2026-12-18'::date, 'y se programa la siguiente para no romper la cadena');

select * from finish();
rollback;
