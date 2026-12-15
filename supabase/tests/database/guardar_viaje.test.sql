-- guardar_viaje: la app crea o edita un viaje y sus horarios en una sola operación.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into auth.users (id, email, aud, role, instance_id) values
  ('a0000000-0000-0000-0000-000000000001', 'ana@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('b0000000-0000-0000-0000-000000000002', 'beto@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
insert into public.viajes (id, cuenta_id, creado_por, nombre, origen, destino, minimo, maximo)
  select 'd0000000-0000-0000-0000-000000000002', cuenta_id, usuario_id, 'Trabajo de Beto', 'A', 'B', 20, 30
  from public.miembros where usuario_id = 'b0000000-0000-0000-0000-000000000002';

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);

create temp table creado as select public.guardar_viaje(
  p_nombre => 'Trabajo',
  p_origen => 'CALLE MAYOR 10, Alcalá de Henares', p_origen_lat => 40.483, p_origen_lon => -3.365,
  p_destino => 'CALLE ALCALA 50, Madrid', p_destino_lat => 40.419, p_destino_lon => -3.697,
  p_minimo => 30, p_maximo => 40,
  p_horarios => '[{"dia": 1, "hora": "08:00"}, {"dia": 5, "hora": "07:00"}]'
) as id;

select isnt((select id from creado), null, 'Ana crea un viaje y recibe su identificador');
select is((select c.tipo from public.viajes v join public.cuentas c on c.id = v.cuenta_id where v.id = (select id from creado)),
  'personal', 'el viaje va a su cuenta personal');
select results_eq(
  $$ select dia, hora from public.horarios where viaje_id = (select id from creado) order by dia $$,
  $$ values (1::smallint, '08:00'::time), (5::smallint, '07:00'::time) $$,
  'con una hora distinta para cada día');
select is((select origen_lat from public.viajes where id = (select id from creado)), 40.483::float8,
  'guarda las coordenadas que eligió');
select is((select count(*)::int from public.comprobaciones where viaje_id = (select id from creado) and estado = 'pendiente'), 1,
  'y queda programada su próxima comprobación');

select lives_ok($$ select public.guardar_viaje(
  p_id => (select id from creado), p_nombre => 'Oficina',
  p_origen => 'CALLE MAYOR 10, Alcalá de Henares', p_origen_lat => 40.483, p_origen_lon => -3.365,
  p_destino => 'CALLE ALCALA 50, Madrid', p_destino_lat => 40.419, p_destino_lon => -3.697,
  p_minimo => 30, p_maximo => 45,
  p_horarios => '[{"dia": 2, "hora": "09:00"}]') $$, 'Ana edita su viaje');
select results_eq($$ select nombre, maximo from public.viajes where id = (select id from creado) $$,
  $$ values ('Oficina', 45::smallint) $$, 'se guardan los cambios');
select results_eq($$ select dia, hora from public.horarios where viaje_id = (select id from creado) $$,
  $$ values (2::smallint, '09:00'::time) $$, 'y los horarios nuevos sustituyen a los anteriores');

select lives_ok($$ select public.guardar_viaje(
  p_nombre => 'Médico', p_origen => 'Calle Inventada 1, Madrid', p_destino => 'Hospital, Madrid',
  p_minimo => 20, p_maximo => 30, p_horarios => '[{"fecha": "2027-01-15", "hora": "10:30"}]') $$,
  'un viaje puntual con fecha, y sin coordenadas, también se guarda');

select throws_ok($$ select public.guardar_viaje(p_nombre => 'Sin horario', p_origen => 'A', p_destino => 'B',
  p_minimo => 20, p_maximo => 30, p_horarios => '[]') $$,
  '22023', null, 'un viaje necesita al menos un horario');
select throws_ok($$ select public.guardar_viaje(p_id => 'd0000000-0000-0000-0000-000000000002', p_nombre => 'Robado',
  p_origen => 'A', p_destino => 'B', p_minimo => 20, p_maximo => 30, p_horarios => '[{"dia": 1, "hora": "08:00"}]') $$,
  'P0002', null, 'Ana no puede editar el viaje de Beto');
reset role;
select is((select nombre from public.viajes where id = 'd0000000-0000-0000-0000-000000000002'), 'Trabajo de Beto',
  'y el viaje de Beto sigue igual');

select * from finish();
rollback;
