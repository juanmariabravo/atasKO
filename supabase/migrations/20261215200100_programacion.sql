-- Programación de comprobaciones. Cada viaje activo tiene como mucho una comprobación pendiente:
-- la de su próxima salida. El planificador recoge cada minuto las que vencen.
-- Postgres convierte la hora local a UTC con la zona del viaje, cambios de hora incluidos.

/**
 * Próxima salida del viaje posterior a p_desde, saltando los días que ya tienen comprobación.
 * Cada día de la semana usa su propia hora; una fecha concreta manda sobre el día de la semana.
 */
create function public.proxima_salida(p_viaje_id uuid, p_desde timestamptz)
returns table (fecha date, salida_en timestamptz)
language sql stable security definer set search_path = '' as $$
  with viaje as (
    select v.id, v.zona, (p_desde at time zone v.zona)::date as hoy
    from public.viajes v where v.id = p_viaje_id
  ),
  candidatos as (
    -- Fechas concretas, aunque falten semanas.
    select h.fecha as dia, h.hora
    from viaje, public.horarios h
    where h.viaje_id = viaje.id and h.fecha >= viaje.hoy
    union all
    -- Días de la semana: dos semanas bastan aunque el de esta semana ya esté comprobado.
    select d::date, h.hora
    from viaje
    cross join generate_series(viaje.hoy::timestamp, (viaje.hoy + 14)::timestamp, interval '1 day') d
    join public.horarios h on h.viaje_id = viaje.id and h.dia = extract(isodow from d)
    where not exists (
      select 1 from public.horarios f where f.viaje_id = viaje.id and f.fecha = d::date
    )
  )
  select c.dia, (c.dia + c.hora) at time zone viaje.zona as salida
  from candidatos c, viaje
  where (c.dia + c.hora) at time zone viaje.zona > p_desde
    and not exists (
      select 1 from public.comprobaciones x where x.viaje_id = viaje.id and x.fecha = c.dia
    )
  order by salida
  limit 1;
$$;

/**
 * Reparto del pico: casi todos salen a horas en punto. Cada viaje adelanta su comprobación
 * entre 0 y 59 segundos, siempre los mismos, para que no coincidan todas en el mismo instante.
 */
create function public.desfase(p_viaje_id uuid) returns interval
language sql immutable set search_path = '' as $$
  select make_interval(secs => ((hashtext(p_viaje_id::text) % 60) + 60) % 60);
$$;

/** Sustituye la comprobación pendiente del viaje por la de su próxima salida, si debe tenerla. */
create function public.programar_viaje(p_viaje_id uuid, p_desde timestamptz default now())
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.viajes;
  antelacion_general smallint;
  avisos boolean;
  proxima record;
begin
  delete from public.comprobaciones where viaje_id = p_viaje_id and estado = 'pendiente';

  select * into v from public.viajes where id = p_viaje_id;
  if not found or not v.activo then
    return;
  end if;

  select p.antelacion, p.avisos_activos into antelacion_general, avisos
  from public.perfiles p where p.id = v.creado_por;
  if avisos is false then
    return;
  end if;

  select * into proxima from public.proxima_salida(p_viaje_id, p_desde);
  if proxima.fecha is null then
    return;
  end if;

  insert into public.comprobaciones (viaje_id, fecha, salida_en, comprobar_en)
  values (
    p_viaje_id,
    proxima.fecha,
    proxima.salida_en,
    -- Si ya pasó la hora de comprobar pero no la de salir, se comprueba en el acto.
    greatest(
      proxima.salida_en - make_interval(mins => coalesce(v.antelacion, antelacion_general, 5)) - public.desfase(p_viaje_id),
      p_desde
    )
  );
end;
$$;

/** Toma las comprobaciones que vencen. Varios planificadores pueden trabajar a la vez sin pisarse. */
create function public.reclamar_comprobaciones(p_limite int default 50, p_ahora timestamptz default now())
returns table (
  id bigint, viaje_id uuid, fecha date, salida_en timestamptz, intentos smallint,
  nombre text, origen text, destino text, paradas text[], maximo smallint,
  proveedor text, usuario_id uuid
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
         coalesce(p.proveedor, 'tomtom'), v.creado_por
  from reclamadas r
  join public.viajes v on v.id = r.viaje_id
  left join public.perfiles p on p.id = v.creado_por;
end;
$$;

/** Cierra una comprobación en curso y programa la siguiente salida del viaje. */
create function public.terminar_comprobacion(
  p_id bigint, p_estado text, p_error text default null, p_ahora timestamptz default now()
)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  viaje uuid;
begin
  if p_estado not in ('normal', 'aviso', 'sin_datos', 'descartada') then
    raise exception 'Estado final no válido: %', p_estado;
  end if;
  update public.comprobaciones
  set estado = p_estado, error = p_error, terminada_en = p_ahora
  where id = p_id and estado = 'en_curso'
  returning viaje_id into viaje;
  if not found then
    raise exception 'La comprobación % no está en curso', p_id;
  end if;
  perform public.programar_viaje(viaje, p_ahora);
end;
$$;

-- Al crear o cambiar un viaje: validar la zona horaria y reprogramar.
create function public.antes_de_guardar_viaje() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.zona) then
    raise exception 'Zona horaria desconocida: %', new.zona using errcode = '22023';
  end if;
  new.actualizado_en := now();
  return new;
end;
$$;
create trigger antes_de_guardar_viaje before insert or update on public.viajes
  for each row execute function public.antes_de_guardar_viaje();

create function public.despues_de_guardar_viaje() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.programar_viaje(new.id);
  return null;
end;
$$;
create trigger despues_de_guardar_viaje
  after insert or update of activo, antelacion, zona on public.viajes
  for each row execute function public.despues_de_guardar_viaje();

-- Al añadir, cambiar o quitar un horario, se reprograma su viaje.
create function public.despues_de_cambiar_horario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    perform public.programar_viaje(old.viaje_id);
  end if;
  if tg_op <> 'DELETE' and (tg_op = 'INSERT' or new.viaje_id <> old.viaje_id) then
    perform public.programar_viaje(new.viaje_id);
  end if;
  return null;
end;
$$;
create trigger despues_de_cambiar_horario after insert or update or delete on public.horarios
  for each row execute function public.despues_de_cambiar_horario();

-- Al cambiar la antelación general o el interruptor de avisos, se reprograman los viajes del usuario.
create function public.despues_de_cambiar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  viaje uuid;
begin
  for viaje in select id from public.viajes where creado_por = new.id loop
    perform public.programar_viaje(viaje);
  end loop;
  return null;
end;
$$;
create trigger despues_de_cambiar_perfil
  after update of antelacion, avisos_activos on public.perfiles
  for each row
  when (old.antelacion is distinct from new.antelacion or old.avisos_activos is distinct from new.avisos_activos)
  execute function public.despues_de_cambiar_perfil();

-- Solo el servidor (service_role) programa y reclama comprobaciones.
revoke execute on function
  public.proxima_salida(uuid, timestamptz),
  public.desfase(uuid),
  public.programar_viaje(uuid, timestamptz),
  public.reclamar_comprobaciones(int, timestamptz),
  public.terminar_comprobacion(bigint, text, text, timestamptz),
  public.antes_de_guardar_viaje(),
  public.despues_de_guardar_viaje(),
  public.despues_de_cambiar_horario(),
  public.despues_de_cambiar_perfil()
from public, anon, authenticated;
