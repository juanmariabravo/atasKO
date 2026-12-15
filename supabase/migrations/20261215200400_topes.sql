-- Topes de peticiones por proveedor, para no agotar la cuota gratuita ni pagar por sorpresa.
-- Se cambian en la tabla «limites» sin publicar una versión nueva.

create table public.limites (
  proveedor text primary key check (proveedor in ('tomtom', 'google')),
  diario int not null check (diario > 0),
  mensual int not null check (mensual > 0)
);

-- TomTom: 20.000 peticiones gratis al mes, pero cada consulta puede gastar hasta 3
-- (2 búsquedas de dirección y la ruta) mientras no se guarden las coordenadas.
-- Google: 5.000 al mes con tráfico; 160 al día como dice la definición del proyecto.
insert into public.limites (proveedor, diario, mensual) values
  ('tomtom', 300, 6500),
  ('google', 160, 4800);

-- Consultas hechas por proveedor y día (hora de España).
create table public.consumo (
  proveedor text not null references public.limites,
  fecha date not null,
  peticiones int not null default 0,
  rechazadas int not null default 0,
  primary key (proveedor, fecha)
);

alter table public.limites enable row level security;
alter table public.consumo enable row level security;
revoke all on public.limites, public.consumo from anon, authenticated;

/**
 * Cuenta una consulta si cabe en los topes. Devuelve si se permite y, como mucho una vez,
 * el texto de la alarma: al llegar al 80 % del tope diario o mensual, y al primer rechazo de cada día.
 */
create function public.reservar_peticion(p_proveedor text, p_ahora timestamptz default now())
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

  if del_dia >= lim.diario or del_mes >= lim.mensual then
    update public.consumo c set rechazadas = c.rechazadas + 1
    where c.proveedor = p_proveedor and c.fecha = hoy
    returning c.rechazadas into rechazos;
    permitida := false;
    alarma := case when rechazos = 1 then
      case when del_mes >= lim.mensual
        then format('%s: tope mensual alcanzado (%s). Las comprobaciones quedan sin datos hasta el mes que viene.', nombre, lim.mensual)
        else format('%s: tope diario alcanzado (%s). Las comprobaciones quedan sin datos hasta mañana.', nombre, lim.diario)
      end
    end;
    return next;
    return;
  end if;

  update public.consumo c set peticiones = c.peticiones + 1 where c.proveedor = p_proveedor and c.fecha = hoy;
  del_dia := del_dia + 1;
  del_mes := del_mes + 1;
  permitida := true;
  alarma := case
    when del_dia = ceil(lim.diario * 0.8) then format('%s: 80 %% del tope diario (%s de %s)', nombre, del_dia, lim.diario)
    when del_mes = ceil(lim.mensual * 0.8) then format('%s: 80 %% del tope mensual (%s de %s)', nombre, del_mes, lim.mensual)
  end;
  return next;
end;
$$;

revoke execute on function public.reservar_peticion(text, timestamptz) from public, anon, authenticated;
