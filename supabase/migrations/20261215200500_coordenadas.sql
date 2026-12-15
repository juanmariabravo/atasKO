-- Coordenadas de origen y destino, para que TomTom gaste una sola petición por consulta.
-- Solo se guardan coordenadas de CartoCiudad (datos abiertos del IGN, CC BY 4.0) o elegidas por el usuario.
-- Nunca las de TomTom ni Google: sus condiciones no permiten guardarlas.

alter table public.viajes
  add column origen_lat double precision,
  add column origen_lon double precision,
  -- Cómo entendió CartoCiudad la dirección, para enseñárselo al usuario.
  add column origen_encontrado text,
  add column destino_lat double precision,
  add column destino_lon double precision,
  add column destino_encontrado text,
  -- Latitud y longitud van juntas y dentro de España (península, Baleares, Canarias, Ceuta y Melilla).
  add constraint origen_coordenadas check (
    (origen_lat is null) = (origen_lon is null)
    and (origen_lat is null or (origen_lat between 27 and 44.5 and origen_lon between -18.5 and 4.6))
  ),
  add constraint destino_coordenadas check (
    (destino_lat is null) = (destino_lon is null)
    and (destino_lat is null or (destino_lat between 27 and 44.5 and destino_lon between -18.5 and 4.6))
  );

-- Si cambia el texto de una dirección sin coordenadas nuevas, las anteriores ya no valen.
create or replace function public.antes_de_guardar_viaje() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.zona) then
    raise exception 'Zona horaria desconocida: %', new.zona using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    if new.origen is distinct from old.origen
       and new.origen_lat is not distinct from old.origen_lat and new.origen_lon is not distinct from old.origen_lon then
      new.origen_lat := null;
      new.origen_lon := null;
      new.origen_encontrado := null;
    end if;
    if new.destino is distinct from old.destino
       and new.destino_lat is not distinct from old.destino_lat and new.destino_lon is not distinct from old.destino_lon then
      new.destino_lat := null;
      new.destino_lon := null;
      new.destino_encontrado := null;
    end if;
  end if;
  new.actualizado_en := now();
  return new;
end;
$$;

-- El planificador entrega también las coordenadas. Cambia el tipo devuelto: hay que recrearla.
drop function public.reclamar_comprobaciones(int, timestamptz);
create function public.reclamar_comprobaciones(p_limite int default 50, p_ahora timestamptz default now())
returns table (
  id bigint, viaje_id uuid, fecha date, salida_en timestamptz, intentos smallint,
  nombre text, origen text, destino text, paradas text[], maximo smallint,
  proveedor text, usuario_id uuid,
  origen_lat double precision, origen_lon double precision, destino_lat double precision, destino_lon double precision
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  descartada record;
begin
  -- Sin avisos tardíos: lo que no se comprobó antes de la salida se descarta y se programa el siguiente día.
  -- Una comprobación en curso desde hace más de 2 minutos se da por abandonada.
  for descartada in
    update public.comprobaciones c
    set estado = 'descartada', terminada_en = p_ahora
    where c.salida_en <= p_ahora
      and (c.estado = 'pendiente' or (c.estado = 'en_curso' and c.reclamada_en < p_ahora - interval '2 minutes'))
    returning c.viaje_id
  loop
    perform public.programar_viaje(descartada.viaje_id, p_ahora);
  end loop;

  return query
  with tomadas as (
    select c.id from public.comprobaciones c
    where (c.estado = 'pendiente' and c.comprobar_en <= p_ahora)
       or (c.estado = 'en_curso' and c.reclamada_en < p_ahora - interval '2 minutes')
    order by c.comprobar_en
    limit p_limite
    for update skip locked
  ), reclamadas as (
    update public.comprobaciones c
    set estado = 'en_curso', reclamada_en = p_ahora, intentos = c.intentos + 1
    from tomadas t
    where c.id = t.id
    returning c.*
  )
  select r.id, r.viaje_id, r.fecha, r.salida_en, r.intentos,
         v.nombre, v.origen, v.destino, v.paradas, v.maximo,
         coalesce(p.proveedor, 'tomtom'), v.creado_por,
         v.origen_lat, v.origen_lon, v.destino_lat, v.destino_lon
  from reclamadas r
  join public.viajes v on v.id = r.viaje_id
  left join public.perfiles p on p.id = v.creado_por;
end;
$$;
revoke execute on function public.reclamar_comprobaciones(int, timestamptz) from public, anon, authenticated;

-- Una consulta puede gastar varias peticiones: con TomTom, la ruta y una búsqueda por cada lugar sin coordenadas.
drop function public.reservar_peticion(text, timestamptz);
create function public.reservar_peticion(p_proveedor text, p_peticiones int default 1, p_ahora timestamptz default now())
returns table (permitida boolean, alarma text)
language plpgsql security definer set search_path = '' as $$
declare
  hoy date := (p_ahora at time zone 'Europe/Madrid')::date;
  inicio_mes date := date_trunc('month', (p_ahora at time zone 'Europe/Madrid'))::date;
  lim public.limites;
  del_dia int;
  del_mes int;
  rechazos int;
  nombre text := case p_proveedor when 'tomtom' then 'TomTom' when 'google' then 'Google' else p_proveedor end;
begin
  if p_peticiones is null or p_peticiones < 1 then
    raise exception 'Número de peticiones no válido: %', p_peticiones;
  end if;
  select * into lim from public.limites l where l.proveedor = p_proveedor;
  if not found then
    raise exception 'El proveedor % no tiene topes', p_proveedor;
  end if;

  -- La fila del día se bloquea: dos funciones a la vez no pueden pasarse del tope.
  insert into public.consumo (proveedor, fecha) values (p_proveedor, hoy) on conflict do nothing;
  select c.peticiones into del_dia from public.consumo c
  where c.proveedor = p_proveedor and c.fecha = hoy for update;
  select coalesce(sum(c.peticiones), 0) into del_mes from public.consumo c
  where c.proveedor = p_proveedor and c.fecha >= inicio_mes and c.fecha < (inicio_mes + interval '1 month')::date;

  if del_dia + p_peticiones > lim.diario or del_mes + p_peticiones > lim.mensual then
    update public.consumo c set rechazadas = c.rechazadas + 1
    where c.proveedor = p_proveedor and c.fecha = hoy
    returning c.rechazadas into rechazos;
    permitida := false;
    alarma := case when rechazos = 1 then
      case when del_mes + p_peticiones > lim.mensual
        then format('%s: tope mensual alcanzado (%s). Las comprobaciones quedan sin datos hasta el mes que viene.', nombre, lim.mensual)
        else format('%s: tope diario alcanzado (%s). Las comprobaciones quedan sin datos hasta mañana.', nombre, lim.diario)
      end
    end;
    return next;
    return;
  end if;

  update public.consumo c set peticiones = c.peticiones + p_peticiones where c.proveedor = p_proveedor and c.fecha = hoy;
  permitida := true;
  -- La alarma salta con la consulta que cruza el 80 %, aunque gaste varias peticiones de golpe.
  alarma := case
    when del_dia < ceil(lim.diario * 0.8) and del_dia + p_peticiones >= ceil(lim.diario * 0.8)
      then format('%s: 80 %% del tope diario (%s de %s)', nombre, del_dia + p_peticiones, lim.diario)
    when del_mes < ceil(lim.mensual * 0.8) and del_mes + p_peticiones >= ceil(lim.mensual * 0.8)
      then format('%s: 80 %% del tope mensual (%s de %s)', nombre, del_mes + p_peticiones, lim.mensual)
  end;
  return next;
end;
$$;
revoke execute on function public.reservar_peticion(text, int, timestamptz) from public, anon, authenticated;

-- Con coordenadas guardadas, cada consulta de TomTom gasta 1 petición en vez de 3:
-- los topes vuelven a aprovechar la cuota gratuita (20.000 al mes), con margen.
update public.limites set diario = 900, mensual = 19000 where proveedor = 'tomtom';
