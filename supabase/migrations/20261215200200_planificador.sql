-- Planificador: cada 15 segundos, si hay comprobaciones que vencen, llama a la Edge Function «comprobar».
-- Cada 15 segundos y no cada minuto para que el desfase de cada viaje (0 a 59 s) reparta de verdad el pico.
-- La dirección de las funciones y el secreto se guardan en Vault, distintos en local y en la nube:
--   select vault.create_secret('https://<proyecto>.supabase.co/functions/v1', 'url_funciones');
--   select vault.create_secret('<secreto largo>', 'cron_secreto');
-- El mismo secreto va en la variable CRON_SECRETO de las funciones.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create function public.lanzar_comprobaciones() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  url text;
  secreto text;
begin
  if not exists (
    select 1 from public.comprobaciones c
    where (c.estado = 'pendiente' and c.comprobar_en <= now())
       or (c.estado = 'en_curso' and c.reclamada_en < now() - interval '2 minutes')
  ) then
    return null;
  end if;

  select decrypted_secret into url from vault.decrypted_secrets where name = 'url_funciones';
  select decrypted_secret into secreto from vault.decrypted_secrets where name = 'cron_secreto';
  if url is null or secreto is null then
    raise warning 'Faltan los secretos url_funciones o cron_secreto en Vault: no se comprueba nada';
    return null;
  end if;

  return net.http_post(
    url := url || '/comprobar',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secreto', secreto),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end;
$$;

revoke execute on function public.lanzar_comprobaciones() from public, anon, authenticated;

select cron.schedule('comprobar-viajes', '15 seconds', 'select public.lanzar_comprobaciones()');

-- El historial de ejecuciones del cron crece unas 6.000 filas al día: se guardan 3 días.
select cron.schedule('limpiar-historial-cron', '0 3 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);

/** Para la vigilancia externa: si hay comprobaciones atrasadas o el cron no se ejecuta, algo falla. */
create function public.estado_planificador() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'atrasadas', (
      select count(*) from public.comprobaciones c
      where c.estado = 'pendiente' and c.comprobar_en < now() - interval '3 minutes'
    ),
    'cron_activo', coalesce((select j.active from cron.job j where j.jobname = 'comprobar-viajes'), false),
    'ultima_ejecucion', (
      select max(d.end_time) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
      where j.jobname = 'comprobar-viajes' and d.status = 'succeeded'
    )
  );
$$;
revoke execute on function public.estado_planificador() from public, anon, authenticated;
