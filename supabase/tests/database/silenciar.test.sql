-- «Silenciar por hoy»: sin indicar viaje, todos los del usuario; indicando uno, solo ese. Mañana vuelven.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, aud, role, instance_id) values
  ('a0000000-0000-0000-0000-000000000001', 'ana@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('b0000000-0000-0000-0000-000000000002', 'beto@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');

insert into public.viajes (id, cuenta_id, creado_por, nombre, origen, destino, minimo, maximo)
select v.id::uuid, m.cuenta_id, m.usuario_id, v.nombre, 'A', 'B', 25, 35
from (values
  ('c0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Ida'),
  ('c0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Vuelta'),
  ('c0000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 'Ida de Beto')
) as v (id, usuario, nombre)
join public.miembros m on m.usuario_id = v.usuario::uuid;

insert into public.horarios (viaje_id, dia, hora)
select v.id::uuid, d, v.hora::time
from (values
  ('c0000000-0000-0000-0000-000000000001', '08:00'),
  ('c0000000-0000-0000-0000-000000000002', '15:20'),
  ('c0000000-0000-0000-0000-000000000003', '08:00')
) as v (id, hora), generate_series(1, 7) d;

-- Todas las comprobaciones pendientes para el miércoles 16 de diciembre.
select public.programar_viaje(id, '2026-12-16 05:00Z') from public.viajes;
create temp view estado_16 as
  select v.nombre, c.estado from public.comprobaciones c join public.viajes v on v.id = c.viaje_id
  where c.fecha = '2026-12-16';

select is(public.silenciar('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '2026-12-16 06:00Z'),
  1, 'Ana silencia un viaje para hoy');
select is((select estado from estado_16 where nombre = 'Ida'), 'silenciada', 'su comprobación de hoy queda silenciada');
select is(
  (select fecha from public.comprobaciones where viaje_id = 'c0000000-0000-0000-0000-000000000001' and estado = 'pendiente'),
  '2026-12-17'::date, 'mañana vuelve a comprobarse');
select is((select estado from estado_16 where nombre = 'Vuelta'), 'pendiente', 'sus otros viajes siguen igual');

select is(public.silenciar('a0000000-0000-0000-0000-000000000001', null, '2026-12-16 08:30Z'),
  1, 'sin indicar viaje, silencia lo que le queda de hoy');
select is((select estado from estado_16 where nombre = 'Vuelta'), 'silenciada', 'también la vuelta');

select is(public.silenciar('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000003', '2026-12-16 06:00Z'),
  0, 'Ana no puede silenciar los viajes de Beto');
select is((select estado from estado_16 where nombre = 'Ida de Beto'), 'pendiente', 'Beto sigue recibiendo su aviso');

-- Desde la app se usa silenciar_hoy, que toma el usuario de la sesión.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select lives_ok('select public.silenciar_hoy()', 'la app puede silenciar por hoy');
select throws_ok($$ select public.silenciar('b0000000-0000-0000-0000-000000000002', null) $$,
  '42501', null, 'pero no puede hacerse pasar por otro usuario');
set local role anon;
select throws_ok('select public.silenciar_hoy()', '42501', null, 'sin sesión no se puede silenciar');

select * from finish();
rollback;
