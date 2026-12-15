-- «Silenciar por hoy»: el usuario no quiere más avisos hoy, de un viaje o de todos los suyos.
-- Las comprobaciones de hoy que siguen pendientes se marcan como silenciadas y no se consultan.
-- Al día siguiente vuelven a comprobarse con normalidad.

/** Uso interno y en pruebas: silencia lo que queda de hoy para p_usuario. Devuelve cuántas comprobaciones silenció. */
create function public.silenciar(p_usuario uuid, p_viaje_id uuid default null, p_ahora timestamptz default now())
returns int
language plpgsql security definer set search_path = '' as $$
declare
  fila record;
  total int := 0;
begin
  for fila in
    update public.comprobaciones c
    set estado = 'silenciada', terminada_en = p_ahora
    from public.viajes v
    where v.id = c.viaje_id
      and c.estado = 'pendiente'
      and c.fecha = (p_ahora at time zone v.zona)::date
      and case
        -- Sin viaje: todos los que creó el usuario.
        when p_viaje_id is null then v.creado_por = p_usuario
        -- Con viaje: solo si pertenece a una de sus cuentas.
        else v.id = p_viaje_id and exists (
          select 1 from public.miembros m where m.cuenta_id = v.cuenta_id and m.usuario_id = p_usuario
        )
      end
    returning c.viaje_id
  loop
    -- La próxima salida salta el día de hoy, porque ya tiene su fila.
    perform public.programar_viaje(fila.viaje_id, p_ahora);
    total := total + 1;
  end loop;
  return total;
end;
$$;

/** Para la app: silencia por hoy un viaje o, sin indicarlo, todos los del usuario con sesión. */
create function public.silenciar_hoy(p_viaje_id uuid default null)
returns int
language sql security definer set search_path = '' as $$
  select public.silenciar((select auth.uid()), p_viaje_id);
$$;

revoke execute on function public.silenciar(uuid, uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.silenciar_hoy(uuid) from public, anon;
grant execute on function public.silenciar_hoy(uuid) to authenticated;
