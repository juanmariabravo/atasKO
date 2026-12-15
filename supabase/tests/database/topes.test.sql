-- Topes de peticiones por proveedor: diario y mensual, con alarma al 80 % y al alcanzarlos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- Topes pequeños para la prueba: 5 al día y 8 al mes. El 80 % es la 4.ª del día y la 7.ª del mes.
-- Empieza sin consumo previo, sea cual sea el estado de la base de datos (se deshace al final).
delete from public.consumo;
update public.limites set diario = 5, mensual = 8 where proveedor = 'tomtom';
create temp table r (n int, permitida boolean, alarma text);
create function pg_temp.reservar(n int, momento timestamptz) returns void language sql as $$
  insert into r select n, permitida, alarma from public.reservar_peticion('tomtom', p_ahora => momento);
$$;

select pg_temp.reservar(n, '2026-12-16 08:00Z') from generate_series(1, 7) n;
select results_eq('select permitida from r where n <= 3 order by n', $$ values (true), (true), (true) $$,
  'por debajo del tope se permite consultar');
select ok((select alarma is null from r where n = 3), 'sin alarma antes del 80 %');
select matches((select alarma from r where n = 4), '80 %.*diario', 'la petición que alcanza el 80 % del tope diario avisa');
select ok((select permitida and alarma is null from r where n = 5), 'la última permitida del día no repite la alarma');
select ok((select not permitida from r where n = 6), 'superado el tope diario, no se consulta');
select matches((select alarma from r where n = 6), 'diario alcanzado', 'y se avisa una vez');
select ok((select not permitida and alarma is null from r where n = 7), 'sin repetir la alarma en cada rechazo');

truncate r;
select pg_temp.reservar(n, '2026-12-17 08:00Z') from generate_series(1, 4) n;
select ok((select permitida from r where n = 1), 'al día siguiente se vuelve a consultar');
select matches((select alarma from r where n = 2), '80 %.*mensual', 'la 7.ª del mes alcanza el 80 % del tope mensual');
select ok((select permitida from r where n = 3), 'la 8.ª del mes todavía se permite');
select ok((select not permitida from r where n = 4), 'superado el tope mensual, no se consulta');
select matches((select alarma from r where n = 4), 'mensual alcanzado', 'y se avisa');

truncate r;
select pg_temp.reservar(1, '2027-01-01 08:00Z');
select ok((select permitida from r), 'el mes siguiente empieza de cero');
select is((select count(*)::int from public.reservar_peticion('google', p_ahora => '2026-12-16 08:00Z') where permitida), 1,
  'cada proveedor tiene su propio tope');

-- Una consulta puede gastar varias peticiones (TomTom: ruta y búsquedas de dirección).
update public.limites set diario = 10, mensual = 100 where proveedor = 'tomtom';
select public.reservar_peticion('tomtom', 1, '2026-12-20 08:00Z') from generate_series(1, 7);
select matches((select alarma from public.reservar_peticion('tomtom', 3, '2026-12-20 08:00Z')), '80 %.*diario',
  'tres peticiones de golpe que cruzan el 80 % también avisan');
select ok((select not permitida from public.reservar_peticion('tomtom', 1, '2026-12-20 08:00Z')),
  'y cuentan las tres contra el tope');
select public.reservar_peticion('tomtom', 1, '2026-12-21 08:00Z') from generate_series(1, 9);
select ok((select not permitida from public.reservar_peticion('tomtom', 3, '2026-12-21 08:00Z')),
  'si quedan menos peticiones de las que hacen falta, no se consulta');

select * from finish();
rollback;
