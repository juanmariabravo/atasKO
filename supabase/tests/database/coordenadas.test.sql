-- Coordenadas de los viajes: solo de CartoCiudad o elegidas por el usuario, nunca de TomTom ni Google.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email, aud, role, instance_id) values
  ('a0000000-0000-0000-0000-000000000001', 'ana@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
insert into public.viajes (id, cuenta_id, creado_por, nombre, origen, destino, minimo, maximo,
    origen_lat, origen_lon, origen_encontrado, destino_lat, destino_lon, destino_encontrado)
  select 'c0000000-0000-0000-0000-000000000001', cuenta_id, usuario_id, 'Trabajo',
    'Calle Mayor 10, Alcalá de Henares', 'Puerta del Sol, Madrid', 25, 35,
    40.483, -3.365, 'CALLE MAYOR 10, 28801 Alcalá de Henares', 40.417, -3.703, 'PUERTA DEL SOL, Madrid'
  from public.miembros where usuario_id = 'a0000000-0000-0000-0000-000000000001';

select throws_ok($$ update public.viajes set origen_lon = null where id = 'c0000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'latitud y longitud van juntas');
select throws_ok($$ update public.viajes set destino_lat = 51.5, destino_lon = -0.12 where id = 'c0000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'las coordenadas deben estar en España');

update public.viajes set nombre = 'Oficina' where id = 'c0000000-0000-0000-0000-000000000001';
select is((select origen_lat from public.viajes where id = 'c0000000-0000-0000-0000-000000000001'), 40.483::float8,
  'cambiar el nombre no toca las coordenadas');

update public.viajes set origen = 'Calle Mayor 20, Alcalá de Henares' where id = 'c0000000-0000-0000-0000-000000000001';
select ok((select origen_lat is null and origen_lon is null and origen_encontrado is null
  from public.viajes where id = 'c0000000-0000-0000-0000-000000000001'),
  'al cambiar la dirección de origen se olvidan sus coordenadas');
select is((select destino_lat from public.viajes where id = 'c0000000-0000-0000-0000-000000000001'), 40.417::float8,
  'las del destino se mantienen');

update public.viajes set origen = 'Calle Mayor 30, Alcalá de Henares', origen_lat = 40.484, origen_lon = -3.366,
  origen_encontrado = 'CALLE MAYOR 30, 28801 Alcalá de Henares'
  where id = 'c0000000-0000-0000-0000-000000000001';
select is((select origen_lat from public.viajes where id = 'c0000000-0000-0000-0000-000000000001'), 40.484::float8,
  'si la app envía la dirección nueva con sus coordenadas, se guardan');

insert into public.horarios (viaje_id, dia, hora)
  select 'c0000000-0000-0000-0000-000000000001', d, '08:00' from generate_series(1, 7) d;
select public.programar_viaje('c0000000-0000-0000-0000-000000000001', '2026-12-16 06:00Z');
create temp table reclamada as select * from public.reclamar_comprobaciones(50, '2026-12-16 06:59Z');
select is((select origen_lat from reclamada), 40.484::float8, 'el planificador entrega las coordenadas del origen');
select is((select destino_lon from reclamada), -3.703::float8, 'y las del destino');

select * from finish();
rollback;
