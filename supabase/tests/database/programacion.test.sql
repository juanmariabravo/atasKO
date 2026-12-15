-- Cálculo de salidas, programación de comprobaciones y planificador.
begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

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
insert into public.viajes (id, cuenta_id, creado_por, nombre, origen, destino, minimo, maximo, activo)
select ('c0000000-0000-0000-0000-00000000000' || n)::uuid, current_setting('prueba.cuenta')::uuid,
  'a0000000-0000-0000-0000-000000000001', nombre, 'A', 'B', 25, 35, false
from (values (1, 'Laborables'), (2, 'Diario'), (3, 'De madrugada'), (4, 'Jueves a medianoche'),
             (5, 'Puntual'), (6, 'Cada día a su hora')) as v (n, nombre);

-- Horarios: un día de la semana (1 = lunes ... 7 = domingo) o una fecha concreta, cada uno con su hora.
insert into public.horarios (viaje_id, dia, fecha, hora)
select 'c0000000-0000-0000-0000-000000000001'::uuid, d, null::date, '08:00'::time from generate_series(1, 5) d
union all select 'c0000000-0000-0000-0000-000000000002', d, null, '08:00' from generate_series(1, 7) d
union all select 'c0000000-0000-0000-0000-000000000003', d, null, '02:30' from generate_series(1, 7) d
union all select 'c0000000-0000-0000-0000-000000000004', 4, null, '00:02'
union all select 'c0000000-0000-0000-0000-000000000005', null, '2026-12-20', '10:00'
union all select 'c0000000-0000-0000-0000-000000000005', null, '2027-02-01', '09:00'
union all select 'c0000000-0000-0000-0000-000000000006', 1, null, '08:00'
union all select 'c0000000-0000-0000-0000-000000000006', 3, null, '09:30'
union all select 'c0000000-0000-0000-0000-000000000006', 5, null, '07:00'
union all select 'c0000000-0000-0000-0000-000000000006', null, '2026-12-23', '11:00';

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
select is_empty($$ select * from public.proxima_salida('c0000000-0000-0000-0000-000000000005', '2027-02-02 00:00Z') $$,
  'pasada su última fecha, un viaje puntual no vuelve a salir');

select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000005', '2026-12-21 00:00Z')),
  '2027-02-01 08:00Z'::timestamptz, 'un viaje puntual con varias fechas pasa a la siguiente, aunque falten semanas');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000006', '2026-12-14 06:00Z')),
  '2026-12-14 07:00Z'::timestamptz, 'cada día tiene su hora: el lunes a las 8:00');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000006', '2026-12-14 08:00Z')),
  '2026-12-16 08:30Z'::timestamptz, 'el miércoles a las 9:30');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000006', '2026-12-16 09:00Z')),
  '2026-12-18 06:00Z'::timestamptz, 'y el viernes a las 7:00');
select is((select salida_en from public.proxima_salida('c0000000-0000-0000-0000-000000000006', '2026-12-21 08:00Z')),
  '2026-12-23 10:00Z'::timestamptz, 'una fecha concreta manda sobre la hora habitual de ese día');
select throws_ok($$ insert into public.horarios (viaje_id, dia, hora) values ('c0000000-0000-0000-0000-000000000006', 1, '09:00') $$,
  '23505', null, 'un día de la semana solo tiene una hora por viaje');
select throws_ok($$ insert into public.horarios (viaje_id, dia, fecha, hora) values ('c0000000-0000-0000-0000-000000000006', 2, '2026-12-22', '09:00') $$,
  '23514', null, 'un horario es o un día de la semana o una fecha, no las dos cosas');

insert into public.comprobaciones (viaje_id, fecha, salida_en, comprobar_en, estado)
  values ('c0000000-0000-0000-0000-000000000001', '2026-12-16', '2026-12-16 07:00Z', '2026-12-16 06:55Z', 'normal');
select is((select fecha from public.proxima_salida('c0000000-0000-0000-0000-000000000001', '2026-12-16 06:00Z')),
  '2026-12-17'::date, 'un día ya comprobado no se repite: como mucho un aviso por viaje y día');

-- Programación automática al crear o cambiar un viaje
insert into public.viajes (id, cuenta_id, creado_por, nombre, origen, destino, minimo, maximo) values
  ('c0000000-0000-0000-0000-000000000010', current_setting('prueba.cuenta')::uuid, 'a0000000-0000-0000-0000-000000000001',
    'Pasado mañana', 'A', 'B', 25, 35);
insert into public.horarios (viaje_id, fecha, hora) values ('c0000000-0000-0000-0000-000000000010', current_date + 2, '08:00');
create temp view pendiente as
  select * from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000010' and estado = 'pendiente';

select is((select comprobar_en from pendiente),
  ((current_date + 2) + '08:00'::time) at time zone 'Europe/Madrid' - interval '5 minutes'
    - public.desfase('c0000000-0000-0000-0000-000000000010'),
  'al crear un viaje se programa su comprobación 5 minutos antes de salir');
update public.viajes set antelacion = 30 where id = 'c0000000-0000-0000-0000-000000000010';
select is((select comprobar_en from pendiente),
  ((current_date + 2) + '08:00'::time) at time zone 'Europe/Madrid' - interval '30 minutes'
    - public.desfase('c0000000-0000-0000-0000-000000000010'),
  'al cambiar la antelación del viaje se reprograma');
update public.viajes set antelacion = null where id = 'c0000000-0000-0000-0000-000000000010';
update public.perfiles set antelacion = 15 where id = 'a0000000-0000-0000-0000-000000000001';
select is((select comprobar_en from pendiente),
  ((current_date + 2) + '08:00'::time) at time zone 'Europe/Madrid' - interval '15 minutes'
    - public.desfase('c0000000-0000-0000-0000-000000000010'),
  'sin antelación propia, el viaje usa la general del usuario');
update public.viajes set activo = false where id = 'c0000000-0000-0000-0000-000000000010';
select is_empty('select * from pendiente', 'un viaje en pausa no se comprueba');
update public.viajes set activo = true where id = 'c0000000-0000-0000-0000-000000000010';
update public.perfiles set avisos_activos = false where id = 'a0000000-0000-0000-0000-000000000001';
select is_empty('select * from pendiente', 'con los avisos generales apagados no se comprueba nada');
update public.perfiles set avisos_activos = true where id = 'a0000000-0000-0000-0000-000000000001';
select isnt_empty('select * from pendiente', 'al volver a encenderlos se reprograma');
update public.horarios set hora = '09:00' where viaje_id = 'c0000000-0000-0000-0000-000000000010';
select is((select salida_en from pendiente), ((current_date + 2) + '09:00'::time) at time zone 'Europe/Madrid',
  'al cambiar la hora de un día se reprograma');
delete from public.horarios where viaje_id = 'c0000000-0000-0000-0000-000000000010';
select is_empty('select * from pendiente', 'un viaje sin horarios no se comprueba');

-- Reparto del pico: cada viaje adelanta su comprobación unos segundos fijos, distintos de otros viajes.
select ok(public.desfase('c0000000-0000-0000-0000-000000000010') between interval '0 seconds' and interval '59 seconds',
  'el adelanto de cada viaje está entre 0 y 59 segundos');
select isnt(public.desfase('c0000000-0000-0000-0000-000000000001'), public.desfase('c0000000-0000-0000-0000-000000000002'),
  'viajes distintos se reparten en segundos distintos');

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

select public.reclamar_comprobaciones(50, '2026-12-18 06:56Z');
select public.terminar_comprobacion(
  (select id from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000002' and fecha = '2026-12-18'),
  'descartada', 'la salida ya había pasado', '2026-12-18 07:00:30Z');
select is(
  (select fecha from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000002' and estado = 'pendiente'),
  '2026-12-19'::date, 'si la función la descarta por llegar tarde, también se programa la siguiente');

-- Vigilancia: una comprobación que debería haberse hecho hace rato indica que el planificador no funciona.
-- Solo cuentan las de esta prueba, sea cual sea el estado de la base de datos (se deshace al final).
delete from public.comprobaciones where viaje_id::text not like 'c0000000-%';
insert into public.comprobaciones (viaje_id, fecha, salida_en, comprobar_en)
  values ('c0000000-0000-0000-0000-000000000003', '2030-01-01', now() + interval '1 hour', now() - interval '10 minutes');
select is((public.estado_planificador() ->> 'atrasadas')::int, 1, 'el estado del planificador cuenta las comprobaciones atrasadas');

select * from finish();
rollback;
