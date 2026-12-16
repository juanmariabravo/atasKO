-- registrar_dispositivo: el móvil guarda su token de push para el usuario con sesión.
-- Si el token ya estaba a nombre de otro usuario (otra persona entró antes en ese móvil),
-- pasa al usuario actual: los avisos van a quien tiene la sesión abierta.

create function public.registrar_dispositivo(p_token text, p_plataforma text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  usuario uuid := (select auth.uid());
begin
  if usuario is null then
    raise exception 'Hace falta una sesión' using errcode = '42501';
  end if;
  insert into public.dispositivos (usuario_id, token_push, plataforma)
  values (usuario, p_token, p_plataforma)
  on conflict (token_push) do update
    set usuario_id = excluded.usuario_id, plataforma = excluded.plataforma, ultima_actividad = now();
end;
$$;

revoke execute on function public.registrar_dispositivo(text, text) from public, anon;
grant execute on function public.registrar_dispositivo(text, text) to authenticated;
