-- Esquema inicial: cuentas, perfiles, dispositivos, viajes, comprobaciones y alertas.
-- Cada viaje pertenece a una cuenta: hoy, la personal de cada usuario; mañana, la de un equipo.

create table public.cuentas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  tipo text not null default 'personal' check (tipo in ('personal', 'equipo')),
  plan text not null default 'gratis' check (plan in ('gratis', 'pago')),
  creada_en timestamptz not null default now()
);

create table public.miembros (
  cuenta_id uuid not null references public.cuentas on delete cascade,
  usuario_id uuid not null references auth.users on delete cascade,
  rol text not null default 'propietario' check (rol in ('propietario', 'miembro')),
  primary key (cuenta_id, usuario_id)
);
create index on public.miembros (usuario_id);

create table public.perfiles (
  id uuid primary key references auth.users on delete cascade,
  idioma text not null default 'es',
  proveedor text not null default 'tomtom' check (proveedor in ('tomtom', 'google')),
  antelacion smallint not null default 5 check (antelacion between 1 and 120),
  avisos_activos boolean not null default true,
  -- Horas de silencio, en hora local del usuario. Ambas o ninguna.
  silencio_inicio time,
  silencio_fin time,
  creado_en timestamptz not null default now(),
  check ((silencio_inicio is null) = (silencio_fin is null))
);

create table public.dispositivos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references auth.users on delete cascade,
  token_push text not null unique,
  plataforma text not null check (plataforma in ('android', 'ios')),
  ultima_actividad timestamptz not null default now()
);
create index on public.dispositivos (usuario_id);

create table public.viajes (
  id uuid primary key default gen_random_uuid(),
  cuenta_id uuid not null references public.cuentas on delete cascade,
  creado_por uuid default auth.uid() references auth.users on delete set null,
  nombre text not null check (char_length(nombre) between 1 and 60),
  origen text not null check (char_length(origen) > 0),
  destino text not null check (char_length(destino) > 0),
  paradas text[] not null default '{}' check (cardinality(paradas) <= 2),
  minimo smallint not null check (minimo > 0),
  maximo smallint not null,
  activo boolean not null default true,
  -- Sin antelación propia, se usa la general del usuario.
  antelacion smallint check (antelacion between 1 and 120),
  -- Zona horaria en la que se interpretan las horas de sus horarios.
  zona text not null default 'Europe/Madrid',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  check (maximo >= minimo)
);
create index on public.viajes (cuenta_id);
create index on public.viajes (creado_por);

-- Horarios de un viaje: cada día de la semana con su propia hora de salida, o fechas concretas.
-- Un viaje repetido tiene filas con «dia» (1 = lunes ... 7 = domingo); uno puntual, filas con «fecha».
-- Si una fecha coincide con un día de la semana del mismo viaje, manda la fecha.
create table public.horarios (
  id uuid primary key default gen_random_uuid(),
  viaje_id uuid not null references public.viajes on delete cascade,
  dia smallint check (dia between 1 and 7),
  fecha date,
  hora time not null,
  check ((dia is null) <> (fecha is null)),
  unique (viaje_id, dia),
  unique (viaje_id, fecha)
);

-- Una fila por viaje y fecha local de salida: la clave única impide comprobar o avisar dos veces el mismo día.
-- No se guardan los minutos previstos: las condiciones de Google no lo permiten.
create table public.comprobaciones (
  id bigint generated always as identity primary key,
  viaje_id uuid not null references public.viajes on delete cascade,
  fecha date not null,
  salida_en timestamptz not null,
  comprobar_en timestamptz not null,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'en_curso', 'normal', 'aviso', 'sin_datos', 'descartada')),
  intentos smallint not null default 0,
  reclamada_en timestamptz,
  terminada_en timestamptz,
  error text,
  unique (viaje_id, fecha)
);
create index on public.comprobaciones (comprobar_en) where estado in ('pendiente', 'en_curso');

create table public.alertas (
  id bigint generated always as identity primary key,
  comprobacion_id bigint not null unique references public.comprobaciones on delete cascade,
  enviada_en timestamptz not null default now(),
  -- Respuesta a «¿Te ha servido?»: null mientras no conteste.
  util boolean
);

-- Usuario nuevo: perfil y cuenta personal.
create function public.al_crear_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  nueva uuid;
begin
  insert into public.perfiles (id) values (new.id);
  insert into public.cuentas (nombre) values ('Personal') returning id into nueva;
  insert into public.miembros (cuenta_id, usuario_id) values (nueva, new.id);
  return new;
end;
$$;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.al_crear_usuario();

-- Una cuenta sin miembros se borra, y con ella sus viajes.
create function public.al_quitar_miembro() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.cuentas c
  where c.id = old.cuenta_id
    and not exists (select 1 from public.miembros m where m.cuenta_id = old.cuenta_id);
  return null;
end;
$$;
create trigger al_quitar_miembro after delete on public.miembros
  for each row execute function public.al_quitar_miembro();

-- Seguridad: la app solo ve y cambia lo de las cuentas a las que pertenece el usuario.
create function public.es_miembro(p_cuenta uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.miembros m where m.cuenta_id = p_cuenta and m.usuario_id = (select auth.uid())
  );
$$;

alter table public.cuentas enable row level security;
alter table public.miembros enable row level security;
alter table public.perfiles enable row level security;
alter table public.dispositivos enable row level security;
alter table public.viajes enable row level security;
alter table public.horarios enable row level security;
alter table public.comprobaciones enable row level security;
alter table public.alertas enable row level security;

revoke all on public.cuentas, public.miembros, public.perfiles, public.dispositivos,
  public.viajes, public.horarios, public.comprobaciones, public.alertas from anon;

create policy "ver sus cuentas" on public.cuentas for select to authenticated
  using (public.es_miembro(id));
create policy "ver sus membresías" on public.miembros for select to authenticated
  using (usuario_id = (select auth.uid()));

create policy "ver su perfil" on public.perfiles for select to authenticated
  using (id = (select auth.uid()));
create policy "cambiar su perfil" on public.perfiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "gestionar sus dispositivos" on public.dispositivos for all to authenticated
  using (usuario_id = (select auth.uid())) with check (usuario_id = (select auth.uid()));

create policy "ver viajes de sus cuentas" on public.viajes for select to authenticated
  using (public.es_miembro(cuenta_id));
create policy "crear viajes en sus cuentas" on public.viajes for insert to authenticated
  with check (public.es_miembro(cuenta_id) and creado_por = (select auth.uid()));
create policy "cambiar viajes de sus cuentas" on public.viajes for update to authenticated
  using (public.es_miembro(cuenta_id)) with check (public.es_miembro(cuenta_id));
create policy "borrar viajes de sus cuentas" on public.viajes for delete to authenticated
  using (public.es_miembro(cuenta_id));

create policy "gestionar horarios de sus viajes" on public.horarios for all to authenticated
  using (exists (select 1 from public.viajes v where v.id = viaje_id and public.es_miembro(v.cuenta_id)))
  with check (exists (select 1 from public.viajes v where v.id = viaje_id and public.es_miembro(v.cuenta_id)));

-- Comprobaciones y alertas las escribe solo el servidor; la app las lee.
revoke insert, update, delete on public.comprobaciones, public.alertas from authenticated;
create policy "ver comprobaciones de sus viajes" on public.comprobaciones for select to authenticated
  using (exists (select 1 from public.viajes v where v.id = viaje_id and public.es_miembro(v.cuenta_id)));
create policy "ver alertas de sus viajes" on public.alertas for select to authenticated
  using (exists (
    select 1 from public.comprobaciones c join public.viajes v on v.id = c.viaje_id
    where c.id = comprobacion_id and public.es_miembro(v.cuenta_id)
  ));
-- La única columna que puede cambiar la app es la valoración.
grant update (util) on public.alertas to authenticated;
create policy "valorar alertas de sus viajes" on public.alertas for update to authenticated
  using (exists (
    select 1 from public.comprobaciones c join public.viajes v on v.id = c.viaje_id
    where c.id = comprobacion_id and public.es_miembro(v.cuenta_id)
  ));

revoke execute on function public.al_crear_usuario(), public.al_quitar_miembro() from public, anon, authenticated;
revoke execute on function public.es_miembro(uuid) from public, anon;
