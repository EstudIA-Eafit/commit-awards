-- =====================================================================
-- Commit Awards · "Celebramos la mejor versión"
-- Ejecuta TODO este archivo en Supabase > SQL Editor > New query > Run.
-- Se puede volver a ejecutar: no borra datos ni duplica los iniciales.
-- Antes de ejecutarlo, pon tu correo en la sección 8 (al final del archivo).
-- =====================================================================

-- 1. TABLAS -----------------------------------------------------------

create table if not exists public.proyectos (
  id      bigint generated always as identity primary key,
  nombre  text    not null check (char_length(btrim(nombre)) between 1 and 120),
  autores text    not null default '' check (char_length(autores) <= 200),
  enlace  text    check (enlace is null or enlace ~* '^https?://\S+$'),
  orden   integer not null default 0
);

create table if not exists public.categorias (
  id          bigint generated always as identity primary key,
  nombre      text    not null check (char_length(btrim(nombre)) between 1 and 80),
  descripcion text    not null default '' check (char_length(descripcion) <= 240),
  -- Clave de un ícono SVG propio definido en js/iconos.js (nunca SVG en la BD).
  icono       text    not null default 'estrella'
              check (icono in ('check','paleta','bombilla','escudo','libro','corazon','estrella')),
  orden       integer not null default 0
);

create table if not exists public.votos (
  votante      uuid   not null default auth.uid()
               references auth.users (id) on delete cascade,
  categoria_id bigint not null references public.categorias (id) on delete cascade,
  proyecto_id  bigint not null references public.proyectos (id)  on delete cascade,
  creado       timestamptz not null default now(),
  -- Un voto por persona y categoría (llave primaria = restricción única).
  constraint votos_un_voto_por_categoria primary key (votante, categoria_id)
);

create table if not exists public.estado (
  id                  smallint primary key default 1 check (id = 1),  -- una sola fila
  fase                text not null default 'preparando'
                      check (fase in ('preparando','abierta','cerrada','revelando')),
  categoria_revelando bigint references public.categorias (id) on delete set null
);

create table if not exists public.admins (
  correo text primary key check (correo = lower(btrim(correo)))
);

-- 2. FUNCIONES AUXILIARES (usadas por las políticas) -------------------

-- ¿Quien llama inició sesión con correo (no anónimo) y está en admins?
create or replace function public.es_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (select 1 from public.admins a
                 where a.correo = lower(auth.jwt() ->> 'email'));
$$;

create or replace function public.fase_actual()
returns text
language sql stable security definer set search_path = ''
as $$ select fase from public.estado where id = 1; $$;

-- 3. SEGURIDAD A NIVEL DE FILA (RLS) -----------------------------------

alter table public.proyectos  enable row level security;
alter table public.categorias enable row level security;
alter table public.votos      enable row level security;
alter table public.estado     enable row level security;
alter table public.admins     enable row level security;

-- proyectos: todos leen, solo admins escriben
drop policy if exists "proyectos: todos leen" on public.proyectos;
create policy "proyectos: todos leen" on public.proyectos
  for select to anon, authenticated using (true);
drop policy if exists "proyectos: admins escriben" on public.proyectos;
create policy "proyectos: admins escriben" on public.proyectos
  for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- categorias: todos leen, solo admins escriben
drop policy if exists "categorias: todos leen" on public.categorias;
create policy "categorias: todos leen" on public.categorias
  for select to anon, authenticated using (true);
drop policy if exists "categorias: admins escriben" on public.categorias;
create policy "categorias: admins escriben" on public.categorias
  for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- estado: todos leen, solo admins cambian la fila existente
drop policy if exists "estado: todos leen" on public.estado;
create policy "estado: todos leen" on public.estado
  for select to anon, authenticated using (true);
drop policy if exists "estado: admins cambian" on public.estado;
create policy "estado: admins cambian" on public.estado
  for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- votos: cada votante solo ve, crea y cambia LOS SUYOS, y solo con la
-- votación abierta. Nadie (ni los admins) lee votos ajenos. No hay DELETE.
-- (Ver los propios es necesario: el "upsert" de Postgres pasa por la
-- política SELECT, y así el celular confirma lo que quedó guardado.)
drop policy if exists "votos: ver solo los propios" on public.votos;
create policy "votos: ver solo los propios" on public.votos
  for select to authenticated
  using (votante = (select auth.uid()));
drop policy if exists "votos: crear propio si está abierta" on public.votos;
create policy "votos: crear propio si está abierta" on public.votos
  for insert to authenticated
  with check (votante = (select auth.uid()) and public.fase_actual() = 'abierta');
drop policy if exists "votos: cambiar propio si está abierta" on public.votos;
create policy "votos: cambiar propio si está abierta" on public.votos
  for update to authenticated
  using      (votante = (select auth.uid()) and public.fase_actual() = 'abierta')
  with check (votante = (select auth.uid()) and public.fase_actual() = 'abierta');

-- admins: solo lectura, y solo de la propia fila, para sesiones con correo
drop policy if exists "admins: ver la propia fila" on public.admins;
create policy "admins: ver la propia fila" on public.admins
  for select to authenticated
  using (coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
         and correo = lower(auth.jwt() ->> 'email'));

-- 4. PERMISOS EXPLÍCITOS (RLS filtra además de esto) -------------------

revoke all on public.proyectos, public.categorias, public.estado,
              public.votos, public.admins from anon, authenticated;
grant select on public.proyectos, public.categorias, public.estado to anon, authenticated;
grant insert, update, delete on public.proyectos, public.categorias to authenticated;
grant update (fase, categoria_revelando) on public.estado to authenticated;
grant select, insert, update on public.votos to authenticated;
grant select on public.admins to authenticated;

-- 5. FUNCIONES PÚBLICAS SEGURAS ----------------------------------------

-- Avance en vivo: solo totales, nunca quién votó qué.
create or replace function public.avance_votacion()
returns table (votos bigint, votantes bigint)
language sql stable security definer set search_path = ''
as $$
  select count(*)::bigint, count(distinct v.votante)::bigint from public.votos v;
$$;

-- Conteo por categoría y proyecto: solo con fase cerrada/revelando, o para un admin.
create or replace function public.resultados()
returns table (categoria_id bigint, proyecto_id bigint, votos bigint)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  if not (public.es_admin()
          or public.fase_actual() in ('cerrada', 'revelando')) then
    raise exception 'Los resultados aún no están disponibles'
      using errcode = '42501';
  end if;
  return query
    select v.categoria_id, v.proyecto_id, count(*)::bigint
    from public.votos v
    group by v.categoria_id, v.proyecto_id;
end;
$$;

-- Reiniciar (para el ensayo): borra todos los votos y vuelve a "preparando".
create or replace function public.reiniciar_votos()
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo un administrador puede reiniciar los votos'
      using errcode = '42501';
  end if;
  delete from public.votos where true;
  update public.estado set fase = 'preparando', categoria_revelando = null where id = 1;
end;
$$;

revoke execute on function public.es_admin(), public.fase_actual(),
  public.avance_votacion(), public.resultados(), public.reiniciar_votos()
  from public, anon, authenticated;
grant execute on function public.es_admin(), public.fase_actual(),
  public.avance_votacion(), public.resultados() to anon, authenticated;
grant execute on function public.reiniciar_votos() to authenticated;

-- 6. DATOS INICIALES ---------------------------------------------------

insert into public.estado (id, fase) values (1, 'preparando')
on conflict (id) do nothing;

insert into public.categorias (nombre, descripcion, icono, orden)
select v.nombre, v.descripcion, v.icono, v.orden
from (values
  ('Completitud',             'Cumple los requisitos mínimos del trabajo final.',                          'check',    1),
  ('Mejor look & feel',       'Diseño, colores, tipografía y adaptación al celular.',                      'paleta',   2),
  ('Mejor solución',          'Resuelve mejor la necesidad de su persona usuaria.',                        'bombilla', 3),
  ('Mejor manejo de errores', 'Validación y mensajes claros ante entradas vacías, inválidas o repetidas.', 'escudo',   4),
  ('Mejor documentación',     'README y evidencias más útiles.',                                           'libro',    5),
  ('Premio del público',      'El proyecto favorito, sin más criterio.',                                   'corazon',  6)
) as v(nombre, descripcion, icono, orden)
where not exists (select 1 from public.categorias);

-- 7. REALTIME en la tabla estado ----------------------------------------

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime'
                   and schemaname = 'public' and tablename = 'estado') then
    alter publication supabase_realtime add table public.estado;
  end if;
end $$;

-- 8. TU CORREO DE ADMIN (reemplaza el marcador y ejecuta) ----------------

-- Si dejas el marcador sin cambiar, no se inserta nada (no tiene @).
insert into public.admins (correo)
select lower(btrim(v.correo)) from (values ('TU-CORREO-AQUI')) as v(correo)
where v.correo like '%_@_%'
on conflict do nothing;
