-- Retención corta (RGPD): las comprobaciones terminadas y sus alertas se guardan 90 días.

/** Borra las comprobaciones terminadas de hace más de 90 días. Devuelve cuántas borró. */
create function public.limpiar_datos_antiguos(p_ahora timestamptz default now()) returns int
language sql security definer set search_path = '' as $$
  with borradas as (
    delete from public.comprobaciones c
    where c.fecha < ((p_ahora at time zone 'Europe/Madrid')::date - 90)
      and c.estado not in ('pendiente', 'en_curso')
    returning 1
  )
  select count(*)::int from borradas;
$$;
revoke execute on function public.limpiar_datos_antiguos(timestamptz) from public, anon, authenticated;

select cron.schedule('limpiar-datos-antiguos', '30 3 * * *', 'select public.limpiar_datos_antiguos()');
