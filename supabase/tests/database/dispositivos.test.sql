-- registrar_dispositivo: el móvil guarda su token de push para el usuario con sesión.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, aud, role, instance_id) values
  ('a0000000-0000-0000-0000-000000000001', 'ana@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('b0000000-0000-0000-0000-000000000002', 'beto@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select lives_ok($$ select public.registrar_dispositivo('ExponentPushToken[movil-1]', 'android') $$, 'Ana registra su móvil');
select lives_ok($$ select public.registrar_dispositivo('ExponentPushToken[movil-1]', 'android') $$, 'registrarlo otra vez no falla');
select is((select count(*)::int from public.dispositivos), 1, 'y no lo duplica');

-- Beto entra en el mismo móvil: los avisos pasan a ser suyos.
select set_config('request.jwt.claims', '{"sub": "b0000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select lives_ok($$ select public.registrar_dispositivo('ExponentPushToken[movil-1]', 'android') $$, 'Beto entra en el mismo móvil');
reset role;
select is((select usuario_id from public.dispositivos where token_push = 'ExponentPushToken[movil-1]'),
  'b0000000-0000-0000-0000-000000000002'::uuid, 'el móvil pasa a Beto y Ana deja de recibir avisos en él');

set local role authenticated;
select throws_ok($$ select public.registrar_dispositivo('ExponentPushToken[movil-2]', 'windows') $$,
  '23514', null, 'solo Android o iOS');
set local role anon;
select throws_ok($$ select public.registrar_dispositivo('ExponentPushToken[movil-3]', 'android') $$,
  '42501', null, 'sin sesión no se puede registrar');

select * from finish();
rollback;
