-- Retención: las comprobaciones terminadas (y sus alertas) se borran a los 90 días.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- La prueba no depende de los datos locales: se quitan dentro de la transacción (se deshace al final).
delete from public.alertas;
delete from public.comprobaciones;

insert into auth.users (id, email, aud, role, instance_id) values
  ('a0000000-0000-0000-0000-000000000001', 'ana@prueba.es', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
insert into public.viajes (id, cuenta_id, creado_por, nombre, origen, destino, minimo, maximo, activo)
  select 'c0000000-0000-0000-0000-000000000001', cuenta_id, usuario_id, 'Trabajo', 'A', 'B', 25, 35, false
  from public.miembros where usuario_id = 'a0000000-0000-0000-0000-000000000001';

insert into public.comprobaciones (viaje_id, fecha, salida_en, comprobar_en, estado) values
  ('c0000000-0000-0000-0000-000000000001', '2026-09-15', '2026-09-15 06:00Z', '2026-09-15 05:55Z', 'aviso'),
  ('c0000000-0000-0000-0000-000000000001', '2026-09-17', '2026-09-17 06:00Z', '2026-09-17 05:55Z', 'normal'),
  ('c0000000-0000-0000-0000-000000000001', '2026-09-14', '2026-09-14 06:00Z', '2026-09-14 05:55Z', 'pendiente');
insert into public.alertas (comprobacion_id)
  select id from public.comprobaciones where fecha = '2026-09-15';

-- El 15 de diciembre de 2026, 90 días atrás es el 16 de septiembre.
select is(public.limpiar_datos_antiguos('2026-12-15 12:00Z'), 1, 'borra las comprobaciones terminadas de hace más de 90 días');
select is((select count(*)::int from public.comprobaciones where fecha = '2026-09-15'), 0, 'la del 15 de septiembre ya no está');
select is((select count(*)::int from public.alertas), 0, 'y su alerta tampoco');
select is((select count(*)::int from public.comprobaciones where fecha = '2026-09-17'), 1, 'las de los últimos 90 días se conservan');
select is((select count(*)::int from public.comprobaciones where estado = 'pendiente'), 1, 'una pendiente nunca se borra');

select * from finish();
rollback;
