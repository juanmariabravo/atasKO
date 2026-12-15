-- guardar_viaje: la app crea o edita un viaje y sus horarios en una sola operación,
-- para que nunca quede un viaje sin horarios a medias. Se ejecuta con los permisos del usuario (RLS).

create function public.guardar_viaje(
  p_nombre text,
  p_origen text,
  p_destino text,
  p_minimo int,
  p_maximo int,
  -- [{"dia": 1, "hora": "08:00"}, ...] o [{"fecha": "2027-01-15", "hora": "10:30"}]
  p_horarios jsonb,
  p_id uuid default null,
  p_origen_lat double precision default null,
  p_origen_lon double precision default null,
  p_origen_encontrado text default null,
  p_destino_lat double precision default null,
  p_destino_lon double precision default null,
  p_destino_encontrado text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  viaje uuid := p_id;
  cuenta uuid;
begin
  if jsonb_typeof(p_horarios) <> 'array' or jsonb_array_length(p_horarios) = 0 then
    raise exception 'Un viaje necesita al menos un horario' using errcode = '22023';
  end if;

  if viaje is null then
    -- Hoy cada usuario tiene una cuenta personal; con equipos, la app indicará la cuenta.
    select m.cuenta_id into cuenta
    from public.miembros m join public.cuentas c on c.id = m.cuenta_id
    where m.usuario_id = (select auth.uid()) and c.tipo = 'personal'
    limit 1;
    if cuenta is null then
      raise exception 'El usuario no tiene cuenta personal' using errcode = 'P0002';
    end if;
    insert into public.viajes (cuenta_id, nombre, origen, destino, minimo, maximo,
      origen_lat, origen_lon, origen_encontrado, destino_lat, destino_lon, destino_encontrado)
    values (cuenta, p_nombre, p_origen, p_destino, p_minimo, p_maximo,
      p_origen_lat, p_origen_lon, p_origen_encontrado, p_destino_lat, p_destino_lon, p_destino_encontrado)
    returning id into viaje;
  else
    update public.viajes set
      nombre = p_nombre, origen = p_origen, destino = p_destino, minimo = p_minimo, maximo = p_maximo,
      origen_lat = p_origen_lat, origen_lon = p_origen_lon, origen_encontrado = p_origen_encontrado,
      destino_lat = p_destino_lat, destino_lon = p_destino_lon, destino_encontrado = p_destino_encontrado
    where id = viaje;
    -- RLS oculta los viajes ajenos: para el usuario, simplemente no existen.
    if not found then
      raise exception 'Viaje no encontrado' using errcode = 'P0002';
    end if;
    delete from public.horarios where viaje_id = viaje;
  end if;

  insert into public.horarios (viaje_id, dia, fecha, hora)
  select viaje, h.dia, h.fecha, h.hora
  from jsonb_to_recordset(p_horarios) as h (dia smallint, fecha date, hora time);

  return viaje;
end;
$$;

revoke execute on function public.guardar_viaje(text, text, text, int, int, jsonb, uuid,
  double precision, double precision, text, double precision, double precision, text) from public, anon;
grant execute on function public.guardar_viaje(text, text, text, int, int, jsonb, uuid,
  double precision, double precision, text, double precision, double precision, text) to authenticated;
