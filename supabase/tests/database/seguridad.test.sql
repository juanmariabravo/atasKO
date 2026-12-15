-- Acceso de usuarios: cada uno ve y cambia solo lo de sus cuentas.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email, aud, role, instance_id) values
  ('a0000000-0000-0000-0000-000000000001', 'ana@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('b0000000-0000-0000-0000-000000000002', 'beto@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
select set_config('prueba.cuenta_ana', (select cuenta_id::text from public.miembros
  where usuario_id = 'a0000000-0000-0000-0000-000000000001'), true);
select set_config('prueba.cuenta_beto', (select cuenta_id::text from public.miembros
  where usuario_id = 'b0000000-0000-0000-0000-000000000002'), true);

insert into public.viajes (cuenta_id, creado_por, nombre, origen, destino, minimo, maximo, dias, hora) values
  (current_setting('prueba.cuenta_beto')::uuid, 'b0000000-0000-0000-0000-000000000002', 'Trabajo de Beto', 'A', 'B', 20, 30, '{1,2,3,4,5}', '08:00');

-- A partir de aquí, las consultas se hacen como Ana desde la app.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);

select lives_ok($$
  insert into public.viajes (cuenta_id, nombre, origen, destino, minimo, maximo, dias, hora)
  values (current_setting('prueba.cuenta_ana')::uuid, 'Trabajo de Ana', 'C', 'D', 25, 35, '{1,2,3,4,5}', '07:30')
$$, 'Ana crea un viaje en su cuenta');
select is((select creado_por from public.viajes where nombre = 'Trabajo de Ana'),
  'a0000000-0000-0000-0000-000000000001'::uuid, 'el viaje queda a su nombre sin indicarlo');
select results_eq('select nombre from public.viajes', $$ values ('Trabajo de Ana') $$,
  'Ana solo ve sus viajes');
select is((select count(*)::int from public.comprobaciones), 1, 'y solo las comprobaciones de sus viajes');
select throws_ok($$
  insert into public.viajes (cuenta_id, nombre, origen, destino, minimo, maximo, dias, hora)
  values (current_setting('prueba.cuenta_beto')::uuid, 'Intruso', 'C', 'D', 25, 35, '{1}', '07:30')
$$, '42501', null, 'Ana no puede crear viajes en la cuenta de Beto');
update public.viajes set nombre = 'Cambiado' where cuenta_id = current_setting('prueba.cuenta_beto')::uuid;
select is((select count(*)::int from public.viajes where nombre = 'Cambiado'), 0,
  'ni cambiar los de Beto');
select throws_ok($$ insert into public.comprobaciones (viaje_id, fecha, salida_en, comprobar_en)
  select id, current_date, now(), now() from public.viajes $$,
  '42501', null, 'la app no puede crear comprobaciones');
select throws_ok($$ select * from public.reclamar_comprobaciones() $$,
  '42501', null, 'ni usar el planificador');
select is((select count(*)::int from public.perfiles), 1, 'Ana solo ve su perfil');

-- Borrar la cuenta desde la app borra también sus datos.
reset role;
delete from auth.users where id = 'a0000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.cuentas where id = current_setting('prueba.cuenta_ana')::uuid), 0,
  'al borrar a Ana desaparece su cuenta personal');
select is((select count(*)::int from public.viajes where nombre = 'Trabajo de Ana'), 0, 'y sus viajes');

select * from finish();
rollback;
