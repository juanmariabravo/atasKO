-- Planificador: cada minuto, si hay comprobaciones que vencen, llama a la Edge Function «comprobar».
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

select cron.schedule('comprobar-viajes', '* * * * *', 'select public.lanzar_comprobaciones()');
