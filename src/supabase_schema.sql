-- ========================================================
-- SEVEN NOTE: ESQUEMA COMPLETO Y ACTUALIZADO PARA SUPABASE
-- Sistema Robusto de Autenticación, Perfiles y Roles (Admin/Miembro/Lector)
-- Control de Acceso por Filas (Row Level Security - RLS) Estricto
-- Sincronización de Tableros, Documentos y Espacios Compartidos
-- ========================================================

-- 1. Extensiones necesarias
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ========================================================
-- 2. TABLA DE PERFILES DE USUARIOS (user_profiles)
-- ========================================================
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  avatar_url text,
  color text not null default '#2563eb',
  role text not null default 'member' check (role in ('admin', 'member', 'viewer')),
  status text not null default 'active' check (status in ('active', 'suspended', 'pending')),
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

-- Migraciones seguras si la tabla ya existía
alter table public.user_profiles add column if not exists role text not null default 'member';
alter table public.user_profiles add column if not exists status text not null default 'active';
alter table public.user_profiles add column if not exists color text not null default '#2563eb';

-- ========================================================
-- 3. TABLA DE INVITACIONES / LISTA BLANCA (team_invitations)
-- ========================================================
create table if not exists public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  role text not null default 'member' check (role in ('admin', 'member', 'viewer')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

-- ========================================================
-- 4. FUNCIONES DE AYUDA DE ROL Y SEGURIDAD
-- ========================================================
create or replace function public.is_admin(user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.user_profiles
    where id = user_id and role = 'admin' and status = 'active'
  );
$$;

create or replace function public.is_user_active(user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.user_profiles
    where id = user_id and status = 'active'
  );
$$;

create or replace function public.get_my_role()
returns text
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (select role from public.user_profiles where id = auth.uid() limit 1),
    'viewer'
  );
$$;

-- ========================================================
-- 5. TRIGGER AUTOMÁTICO AL REGISTRAR UN NUEVO USUARIO
-- ========================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_first_user boolean;
  invited_role text;
  is_authorized_admin boolean;
begin
  -- Si no existe ningún perfil en la tabla, el primer usuario se convierte automáticamente en Administrador
  select not exists(select 1 from public.user_profiles) into is_first_user;

  -- Comprobar si el correo ya tenía una invitación con rol preasignado
  select role into invited_role from public.team_invitations where lower(email) = lower(new.email);

  is_authorized_admin := lower(new.email) in (
    'kevin.rozeh@gmail.com',
    'kevin.rozeh2@gmail.com',
    'badmaik60@gmail.com',
    'lolmark432@gmail.com',
    'marcos@sevennote.local',
    'marcos.sevennote@gmail.com'
  );

  insert into public.user_profiles (id, email, full_name, role, status, color, created_at, updated_at)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    case
      when is_first_user then 'admin'
      when is_authorized_admin then 'admin'
      when invited_role is not null then invited_role
      else 'member'
    end,
    -- Seguridad: usuarios no invitados quedan en 'pending' hasta aprobación de un administrador
    case
      when is_first_user or is_authorized_admin or invited_role is not null then 'active'
      else 'pending'
    end,
    '#2563eb',
    (extract(epoch from now()) * 1000)::bigint,
    (extract(epoch from now()) * 1000)::bigint
  )
  on conflict (id) do update set
    email = excluded.email,
    role = case
      when lower(excluded.email) in ('kevin.rozeh@gmail.com', 'kevin.rozeh2@gmail.com', 'badmaik60@gmail.com', 'lolmark432@gmail.com', 'marcos@sevennote.local', 'marcos.sevennote@gmail.com') then 'admin'
      else user_profiles.role
    end,
    full_name = case when user_profiles.full_name = '' then excluded.full_name else user_profiles.full_name end,
    updated_at = (extract(epoch from now()) * 1000)::bigint;

  -- Eliminar la invitación si existía
  if invited_role is not null then
    delete from public.team_invitations where lower(email) = lower(new.email);
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Sincronizar usuarios existentes en auth.users si no tienen perfil aún
insert into public.user_profiles (id, email, full_name, role, status, color, created_at, updated_at)
select
  id,
  email,
  coalesce(raw_user_meta_data->>'full_name', split_part(email, '@', 1)),
  'admin',
  'active',
  '#2563eb',
  coalesce((extract(epoch from created_at) * 1000)::bigint, (extract(epoch from now()) * 1000)::bigint),
  (extract(epoch from now()) * 1000)::bigint
from auth.users
on conflict (id) do nothing;

-- Asegurar rol 'admin' en perfiles existentes para los correos autorizados (Kevin, Maikol, Marcos)
update public.user_profiles
set role = 'admin'
where lower(email) in (
  'kevin.rozeh@gmail.com',
  'kevin.rozeh2@gmail.com',
  'badmaik60@gmail.com',
  'lolmark432@gmail.com',
  'marcos@sevennote.local',
  'marcos.sevennote@gmail.com'
);

-- Pre-autorizar como Administradores y Trabajadores en la lista blanca de invitaciones
insert into public.team_invitations (email, role)
values
  ('kevin.rozeh@gmail.com', 'admin'),
  ('kevin.rozeh2@gmail.com', 'admin'),
  ('badmaik60@gmail.com', 'admin'),
  ('lolmark432@gmail.com', 'admin'),
  ('marcos@sevennote.local', 'admin'),
  ('marcos.sevennote@gmail.com', 'admin'),
  -- Capa 2: Trabajadores
  ('melgilez@gmail.com', 'member')
on conflict (email) do update set role = excluded.role;

-- Si ya existe un perfil registrado para la trabajadora, asegurar su rol de 'member' (Capa 2)
update public.user_profiles
set role = 'member'
where lower(email) = 'melgilez@gmail.com' and role != 'admin';

-- ========================================================
-- 6. TABLAS DE SEVEN NOTE (Espacios, Documentos, Canvas, etc.)
-- ========================================================

-- Tabla de Espacios (Tenants/Entornos Compartidos del Equipo)
create table if not exists public.seven_spaces (
  id text primary key,
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  name text not null default 'Workspace',
  icon text default '💼',
  color text default '#1e96eb',
  created_at bigint not null,
  updated_at bigint not null,
  is_deleted boolean not null default false,
  is_private boolean not null default false,
  admin_only boolean not null default false,
  sort_order double precision,
  folder_order jsonb,
  folder_colors jsonb,
  owner_member text
);

alter table public.seven_spaces add column if not exists is_private boolean not null default false;
alter table public.seven_spaces add column if not exists admin_only boolean not null default false;
alter table public.seven_spaces add column if not exists sort_order double precision;
alter table public.seven_spaces add column if not exists folder_order jsonb;
alter table public.seven_spaces add column if not exists folder_colors jsonb;
alter table public.seven_spaces add column if not exists owner_member text;
alter table public.seven_spaces add column if not exists viewed_by text[];

-- Tabla de Páginas / Documentos / Tableros
create table if not exists public.seven_workspaces (
  id text primary key,
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  parent_id text,
  space_id text default 'default-workspace',
  folder text,
  title text not null default 'Sin título',
  icon text default '📄',
  color text default '#6366f1',
  view_mode text not null default 'doc',
  doc_content text not null default '',
  created_at bigint not null,
  updated_at bigint not null,
  is_favorite boolean not null default false,
  is_deleted boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,

  -- Modo Privado Estricto por Miembro
  is_private boolean not null default false,
  owner_member text,
  
  -- Compartir con Invitados Externos mediante Enlace Seguro
  is_public_shared boolean not null default false,
  share_token text,
  share_permission text default 'view'
);

alter table public.seven_workspaces add column if not exists is_private boolean not null default false;
alter table public.seven_workspaces add column if not exists owner_member text;
alter table public.seven_workspaces alter column owner_member drop default;
alter table public.seven_workspaces add column if not exists is_public_shared boolean not null default false;
alter table public.seven_workspaces add column if not exists share_token text;
alter table public.seven_workspaces add column if not exists share_permission text default 'view';

-- Tabla de Nodos del Tablero (Notas, Checklists, Imágenes, Shapes, Milanote cards)
create table if not exists public.seven_canvas_nodes (
  id text primary key,
  workspace_id text not null,
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  type text not null default 'note',
  position_x double precision not null default 0,
  position_y double precision not null default 0,
  width double precision,
  height double precision,
  data jsonb not null default '{}'::jsonb,
  created_at bigint not null,
  updated_at bigint not null,
  is_deleted boolean not null default false
);

-- Tabla de Conexiones Visuales entre Nodos (Flechas / Edges)
create table if not exists public.seven_canvas_edges (
  id text primary key,
  workspace_id text not null,
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  source text not null,
  target text not null,
  source_handle text,
  target_handle text,
  label text,
  animated boolean default false,
  color text default '#6366f1',
  edge_type text default 'default',
  marker_end_type text default 'arrow',
  created_at bigint not null,
  updated_at bigint not null,
  is_deleted boolean not null default false
);

-- Tabla de Colecciones
create table if not exists public.seven_collections (
  id text primary key,
  space_id text not null,
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  name text not null,
  icon text default '📁',
  color text default '#1e96eb',
  doc_ids jsonb not null default '[]'::jsonb,
  created_at bigint not null,
  updated_at bigint not null,
  is_deleted boolean not null default false
);

-- Tabla de Tags
create table if not exists public.seven_tags (
  id text primary key,
  space_id text not null,
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  name text not null,
  color text not null default '#1e96eb',
  created_at bigint not null,
  is_deleted boolean not null default false
);

-- ========================================================
-- 7. ÍNDICES DE RENDIMIENTO Y SINCRONIZACIÓN
-- ========================================================
create index if not exists idx_user_profiles_role on public.user_profiles(role);
create index if not exists idx_user_profiles_status on public.user_profiles(status);
create index if not exists idx_seven_workspaces_updated on public.seven_workspaces(updated_at);
create index if not exists idx_seven_workspaces_space on public.seven_workspaces(space_id);
create index if not exists idx_seven_workspaces_private on public.seven_workspaces(is_private, user_id);
create index if not exists idx_seven_workspaces_private_owner on public.seven_workspaces(is_private, owner_member);
create index if not exists idx_seven_workspaces_share on public.seven_workspaces(is_public_shared, share_token);
create index if not exists idx_seven_canvas_nodes_workspace on public.seven_canvas_nodes(workspace_id);
create index if not exists idx_seven_canvas_nodes_updated on public.seven_canvas_nodes(updated_at);
create index if not exists idx_seven_canvas_edges_workspace on public.seven_canvas_edges(workspace_id);
create index if not exists idx_seven_canvas_edges_updated on public.seven_canvas_edges(updated_at);
create index if not exists idx_seven_spaces_updated on public.seven_spaces(updated_at);
create index if not exists idx_seven_spaces_private on public.seven_spaces(is_private, user_id);
create index if not exists idx_seven_spaces_private_owner on public.seven_spaces(is_private, owner_member);
create index if not exists idx_seven_collections_updated on public.seven_collections(updated_at);

-- ========================================================
-- 8. HABILITACIÓN DE ROW LEVEL SECURITY (RLS)
-- ========================================================
alter table public.user_profiles enable row level security;
alter table public.team_invitations enable row level security;
alter table public.seven_spaces enable row level security;
alter table public.seven_workspaces enable row level security;
alter table public.seven_canvas_nodes enable row level security;
alter table public.seven_canvas_edges enable row level security;
alter table public.seven_collections enable row level security;
alter table public.seven_tags enable row level security;

-- ========================================================
-- 9. POLÍTICAS RLS ROBUSTAS
-- ========================================================

-- A) PERFILES DE USUARIO
drop policy if exists "Lectura de perfiles autenticados" on public.user_profiles;
create policy "Lectura de perfiles autenticados" on public.user_profiles
  for select to authenticated
  using (id = auth.uid() or public.is_user_active(auth.uid()));

drop policy if exists "Actualizacion propia de perfil" on public.user_profiles;
create policy "Actualizacion propia de perfil" on public.user_profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Seguridad: impedir auto-escalación de privilegios al insertar perfil propio
drop policy if exists "Insercion propia de perfil" on public.user_profiles;
create policy "Insercion propia de perfil" on public.user_profiles
  for insert to authenticated
  with check (
    auth.uid() = id
    and role = 'member'
    and status = 'pending'
  );

-- Trigger de seguridad para evitar escalación de privilegios en user_profiles
create or replace function public.check_user_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Solo administradores pueden cambiar roles y estados de cuenta
  if not public.is_admin(auth.uid()) then
    if new.role is distinct from old.role then
      raise exception 'No tienes permisos para modificar tu rol de usuario.';
    end if;
    if new.status is distinct from old.status then
      raise exception 'No tienes permisos para modificar el estado de tu cuenta.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tr_check_user_profile_update on public.user_profiles;
create trigger tr_check_user_profile_update
  before update on public.user_profiles
  for each row execute function public.check_user_profile_update();

drop policy if exists "Admin gestion total de perfiles" on public.user_profiles;
create policy "Admin gestion total de perfiles" on public.user_profiles
  for all to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- B) INVITACIONES
drop policy if exists "Admin gestion invitaciones" on public.team_invitations;
create policy "Admin gestion invitaciones" on public.team_invitations
  for all to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- C) ESPACIOS DE TRABAJO (SEVEN_SPACES)
-- Capa 1 (Admins) y Capa 2 (Trabajadores): Acceso a todos los espacios de trabajo del equipo.
-- Cosas privadas: SOLO visibles y editables por su respectivo creador.
drop policy if exists "Acceso total a seven_spaces" on public.seven_spaces;
drop policy if exists "Lectura de seven_spaces" on public.seven_spaces;
create policy "Lectura de seven_spaces" on public.seven_spaces
  for select to authenticated
  using (
    public.is_user_active(auth.uid())
    and (
      (coalesce(is_private, false) = false and (coalesce(admin_only, false) = false or public.is_admin(auth.uid())))
      or user_id = auth.uid()
    )
  );

drop policy if exists "Modificacion de seven_spaces" on public.seven_spaces;
create policy "Modificacion de seven_spaces" on public.seven_spaces
  for insert to authenticated
  with check (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and (coalesce(user_id, auth.uid()) = auth.uid() or public.is_admin(auth.uid()))
    and (coalesce(admin_only, false) = false or public.is_admin(auth.uid()))
  );

drop policy if exists "Actualizacion de seven_spaces" on public.seven_spaces;
create policy "Actualizacion de seven_spaces" on public.seven_spaces
  for update to authenticated
  using (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and (
      -- Capa 1: Admin puede actualizar espacios públicos, solo-admins o propios
      (public.is_admin(auth.uid()) and (coalesce(is_private, false) = false or user_id = auth.uid()))
      -- Capa 2: Trabajador SOLO puede actualizar los espacios que él mismo creó (y nunca espacios solo-admins)
      or (user_id = auth.uid() and coalesce(admin_only, false) = false)
    )
  )
  with check (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and (coalesce(admin_only, false) = false or public.is_admin(auth.uid()))
    and (
      (public.is_admin(auth.uid()) and (coalesce(is_private, false) = false or user_id = auth.uid()))
      or (user_id = auth.uid() and coalesce(admin_only, false) = false)
    )
  );

drop policy if exists "Eliminacion de seven_spaces" on public.seven_spaces;
create policy "Eliminacion de seven_spaces" on public.seven_spaces
  for delete to authenticated
  using (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and (
      -- Capa 1: Admin puede eliminar espacios públicos o propios
      (public.is_admin(auth.uid()) and (coalesce(is_private, false) = false or user_id = auth.uid()))
      -- Capa 2: Trabajador SOLO puede eliminar los espacios que él mismo creó
      or (user_id = auth.uid() and coalesce(admin_only, false) = false)
    )
  );

-- D) DOCUMENTOS Y PÁGINAS (SEVEN_WORKSPACES)
-- SISTEMA DE 3 CAPAS:
-- 1. Capa 1 (Admins: Kevin, Maikol, Marcos): Administran todo lo público, editan todo lo público. Contenido privado de cada cual está protegido.
-- 2. Capa 2 (Trabajadores): Acceso a leer todas las notas y tableros. SOLO pueden editar lo que ellos mismos creen. Sus cosas privadas no las ve nadie más.
-- 3. Capa 3 (Usuarios externos): Solo acceden vía RPC validado por (workspace_id + share_token) de solo lectura, sin exposición masiva en la tabla.

drop policy if exists "Lectura de workspaces" on public.seven_workspaces;
drop policy if exists "Acceso total a seven_workspaces" on public.seven_workspaces;
create policy "Lectura de workspaces" on public.seven_workspaces
  for select to authenticated
  using (
    public.is_user_active(auth.uid())
    and (
      is_private = false
      or user_id = auth.uid()
    )
    and not exists (
      select 1 from public.seven_spaces sp
      where sp.id = space_id
        and coalesce(sp.admin_only, false) = true
        and not public.is_admin(auth.uid())
    )
  );

drop policy if exists "Modificacion de workspaces" on public.seven_workspaces;
create policy "Modificacion de workspaces" on public.seven_workspaces
  for insert to authenticated
  with check (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and (coalesce(user_id, auth.uid()) = auth.uid() or public.is_admin(auth.uid()))
    and not exists (
      select 1 from public.seven_spaces sp
      where sp.id = space_id
        and (
          (coalesce(sp.admin_only, false) = true and not public.is_admin(auth.uid()))
          or (coalesce(sp.is_private, false) = true and (sp.user_id is distinct from auth.uid() or coalesce(seven_workspaces.user_id, auth.uid()) is distinct from auth.uid()))
        )
    )
  );

drop policy if exists "Actualizacion de workspaces" on public.seven_workspaces;
create policy "Actualizacion de workspaces" on public.seven_workspaces
  for update to authenticated
  using (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and (
      -- Capa 1: Administradores pueden editar todo el contenido compartido del equipo y sus notas privadas propias
      (public.is_admin(auth.uid()) and (is_private = false or user_id = auth.uid()))
      -- Capa 2: Trabajadores SOLO pueden editar las notas que ellos mismos crearon
      or (user_id = auth.uid())
    )
  )
  with check (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and (
      (public.is_admin(auth.uid()) and (is_private = false or user_id = auth.uid()))
      or (user_id = auth.uid())
    )
    and not exists (
      select 1 from public.seven_spaces sp
      where sp.id = space_id
        and (
          (coalesce(sp.admin_only, false) = true and not public.is_admin(auth.uid()))
          or (coalesce(sp.is_private, false) = true and (sp.user_id is distinct from auth.uid() or seven_workspaces.user_id is distinct from auth.uid()))
        )
    )
  );

drop policy if exists "Eliminacion de workspaces" on public.seven_workspaces;
create policy "Eliminacion de workspaces" on public.seven_workspaces
  for delete to authenticated
  using (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and (
      -- Capa 1: Administradores pueden eliminar notas compartidas del equipo o propias
      (public.is_admin(auth.uid()) and (is_private = false or user_id = auth.uid()))
      -- Capa 2: Trabajadores SOLO pueden eliminar las notas que ellos mismos crearon
      or (user_id = auth.uid())
    )
  );

-- E) CANVAS NODES & EDGES (Tarjetas y conexiones del lienzo)
-- Siguen estrictamente las reglas de la nota/workspace padre:
-- - Capa 3: Acceso externo mediante RPC validado por token (`get_shared_workspace_bundle`), sin exposición masiva en las tablas.
-- - Capa 1: Admins pueden editar nodos/edges si el tablero es público o propio.
-- - Capa 2: Trabajadores SOLO pueden editar nodos/edges si ellos son los creadores del tablero.

drop policy if exists "Acceso total a seven_canvas_nodes" on public.seven_canvas_nodes;
drop policy if exists "Acceso seguro a seven_canvas_nodes" on public.seven_canvas_nodes;
drop policy if exists "Lectura de seven_canvas_nodes" on public.seven_canvas_nodes;
create policy "Lectura de seven_canvas_nodes" on public.seven_canvas_nodes
  for select to authenticated
  using (
    public.is_user_active(auth.uid())
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_nodes.workspace_id
      and (w.is_private = false or w.user_id = auth.uid())
    )
  );

drop policy if exists "Modificacion de seven_canvas_nodes" on public.seven_canvas_nodes;
create policy "Modificacion de seven_canvas_nodes" on public.seven_canvas_nodes
  for insert to authenticated
  with check (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_nodes.workspace_id
      and (
        (public.is_admin(auth.uid()) and (w.is_private = false or w.user_id = auth.uid()))
        or (w.user_id = auth.uid())
      )
    )
  );

drop policy if exists "Actualizacion de seven_canvas_nodes" on public.seven_canvas_nodes;
create policy "Actualizacion de seven_canvas_nodes" on public.seven_canvas_nodes
  for update to authenticated
  using (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_nodes.workspace_id
      and (
        (public.is_admin(auth.uid()) and (w.is_private = false or w.user_id = auth.uid()))
        or (w.user_id = auth.uid())
      )
    )
  )
  with check (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_nodes.workspace_id
      and (
        (public.is_admin(auth.uid()) and (w.is_private = false or w.user_id = auth.uid()))
        or (w.user_id = auth.uid())
      )
    )
  );

drop policy if exists "Eliminacion de seven_canvas_nodes" on public.seven_canvas_nodes;
create policy "Eliminacion de seven_canvas_nodes" on public.seven_canvas_nodes
  for delete to authenticated
  using (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_nodes.workspace_id
      and (
        (public.is_admin(auth.uid()) and (w.is_private = false or w.user_id = auth.uid()))
        or (w.user_id = auth.uid())
      )
    )
  );

drop policy if exists "Acceso total a seven_canvas_edges" on public.seven_canvas_edges;
drop policy if exists "Acceso seguro a seven_canvas_edges" on public.seven_canvas_edges;
drop policy if exists "Lectura de seven_canvas_edges" on public.seven_canvas_edges;
create policy "Lectura de seven_canvas_edges" on public.seven_canvas_edges
  for select to authenticated
  using (
    public.is_user_active(auth.uid())
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_edges.workspace_id
      and (w.is_private = false or w.user_id = auth.uid())
    )
  );

drop policy if exists "Modificacion de seven_canvas_edges" on public.seven_canvas_edges;
create policy "Modificacion de seven_canvas_edges" on public.seven_canvas_edges
  for insert to authenticated
  with check (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_edges.workspace_id
      and (
        (public.is_admin(auth.uid()) and (w.is_private = false or w.user_id = auth.uid()))
        or (w.user_id = auth.uid())
      )
    )
  );

drop policy if exists "Actualizacion de seven_canvas_edges" on public.seven_canvas_edges;
create policy "Actualizacion de seven_canvas_edges" on public.seven_canvas_edges
  for update to authenticated
  using (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_edges.workspace_id
      and (
        (public.is_admin(auth.uid()) and (w.is_private = false or w.user_id = auth.uid()))
        or (w.user_id = auth.uid())
      )
    )
  )
  with check (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_edges.workspace_id
      and (
        (public.is_admin(auth.uid()) and (w.is_private = false or w.user_id = auth.uid()))
        or (w.user_id = auth.uid())
      )
    )
  );

drop policy if exists "Eliminacion de seven_canvas_edges" on public.seven_canvas_edges;
create policy "Eliminacion de seven_canvas_edges" on public.seven_canvas_edges
  for delete to authenticated
  using (
    public.is_user_active(auth.uid())
    and public.get_my_role() != 'viewer'
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_canvas_edges.workspace_id
      and (
        (public.is_admin(auth.uid()) and (w.is_private = false or w.user_id = auth.uid()))
        or (w.user_id = auth.uid())
      )
    )
  );

-- F) COLECCIONES Y ETIQUETAS
drop policy if exists "Acceso total a seven_collections" on public.seven_collections;
create policy "Acceso total a seven_collections" on public.seven_collections
  for all to authenticated
  using (public.is_user_active(auth.uid()))
  with check (public.is_user_active(auth.uid()) and public.get_my_role() != 'viewer');

drop policy if exists "Acceso total a seven_tags" on public.seven_tags;
create policy "Acceso total a seven_tags" on public.seven_tags
  for all to authenticated
  using (public.is_user_active(auth.uid()))
  with check (public.is_user_active(auth.uid()) and public.get_my_role() != 'viewer');

-- ========================================================
-- 10. BUCKET DE ALMACENAMIENTO PARA ADJUNTOS
-- ========================================================
insert into storage.buckets (id, name, public)
values ('attachments', 'attachments', true)
on conflict (id) do nothing;

drop policy if exists "Permitir subida y lectura pública en attachments" on storage.objects;
drop policy if exists "Lectura pública de attachments" on storage.objects;
create policy "Lectura pública de attachments"
  on storage.objects for select
  using (bucket_id = 'attachments');

drop policy if exists "Subida de attachments para usuarios autenticados" on storage.objects;
create policy "Subida de attachments para usuarios autenticados"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and public.is_user_active(auth.uid()));

drop policy if exists "Actualización de attachments propios" on storage.objects;
create policy "Actualización de attachments propios"
  on storage.objects for update to authenticated
  using (bucket_id = 'attachments' and (owner = auth.uid() or public.is_admin(auth.uid())))
  with check (bucket_id = 'attachments');

drop policy if exists "Eliminación de attachments propios" on storage.objects;
create policy "Eliminación de attachments propios"
  on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (owner = auth.uid() or public.is_admin(auth.uid())));

-- ========================================================
-- 11. HABILITACIÓN DE SUPABASE REALTIME
-- ========================================================
do $$
begin
  alter publication supabase_realtime add table public.seven_workspaces, public.seven_canvas_nodes, public.seven_canvas_edges, public.seven_spaces, public.seven_collections, public.seven_tags, public.user_profiles;
exception
  when others then null;
end $$;

-- ========================================================
-- 12. RPC PÚBLICO VALIDADO POR TOKEN PARA ENLACES EXTERNOS
-- ========================================================
create or replace function public.get_shared_workspace_bundle(
  p_workspace_id text,
  p_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workspace public.seven_workspaces%rowtype;
  v_nodes jsonb;
  v_edges jsonb;
begin
  select *
  into v_workspace
  from public.seven_workspaces w
  where w.id = p_workspace_id
    and w.share_token = p_token
    and w.is_public_shared = true
    and coalesce(w.is_private, false) = false
    and w.is_deleted = false
  limit 1;

  if not found then
    return null;
  end if;

  select coalesce(jsonb_agg(to_jsonb(n) - 'user_id'), '[]'::jsonb)
  into v_nodes
  from public.seven_canvas_nodes n
  where n.workspace_id = v_workspace.id
    and coalesce(n.is_deleted, false) = false;

  select coalesce(jsonb_agg(to_jsonb(e) - 'user_id'), '[]'::jsonb)
  into v_edges
  from public.seven_canvas_edges e
  where e.workspace_id = v_workspace.id
    and coalesce(e.is_deleted, false) = false;

  return jsonb_build_object(
    'workspace', to_jsonb(v_workspace) - 'share_token' - 'user_id',
    'nodes', v_nodes,
    'edges', v_edges
  );
end;
$$;

grant execute on function public.get_shared_workspace_bundle(text, text) to anon, authenticated;

-- ========================================================
-- 13. RELOJ DEL SERVIDOR Y PROTECCIÓN CONTRA MARCAS DE TIEMPO FUTURAS
-- ========================================================
create or replace function public.get_server_time_ms()
returns bigint
language sql
stable
set search_path = public
as $$
  select (extract(epoch from now()) * 1000)::bigint;
$$;

grant execute on function public.get_server_time_ms() to anon, authenticated;

create or replace function public.clamp_future_timestamps()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if new.updated_at is null or new.updated_at > now_ms then
    new.updated_at := now_ms;
  end if;
  if new.created_at is not null and new.created_at > now_ms then
    new.created_at := now_ms;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_clamp_timestamps_spaces on public.seven_spaces;
create trigger trg_clamp_timestamps_spaces
  before insert or update on public.seven_spaces
  for each row execute function public.clamp_future_timestamps();

drop trigger if exists trg_clamp_timestamps_workspaces on public.seven_workspaces;
create trigger trg_clamp_timestamps_workspaces
  before insert or update on public.seven_workspaces
  for each row execute function public.clamp_future_timestamps();

drop trigger if exists trg_clamp_timestamps_canvas_nodes on public.seven_canvas_nodes;
create trigger trg_clamp_timestamps_canvas_nodes
  before insert or update on public.seven_canvas_nodes
  for each row execute function public.clamp_future_timestamps();

drop trigger if exists trg_clamp_timestamps_canvas_edges on public.seven_canvas_edges;
create trigger trg_clamp_timestamps_canvas_edges
  before insert or update on public.seven_canvas_edges
  for each row execute function public.clamp_future_timestamps();

drop trigger if exists trg_clamp_timestamps_collections on public.seven_collections;
create trigger trg_clamp_timestamps_collections
  before insert or update on public.seven_collections
  for each row execute function public.clamp_future_timestamps();

-- ========================================================
-- 14. SISTEMA DE NOTIFICACIONES PERSISTENTES (seven_notifications)
-- ========================================================
create table if not exists public.seven_notifications (
  id text primary key,
  type text not null default 'system',
  severity text not null default 'info',
  title text not null,
  message text not null default '',
  workspace_id text,
  space_id text,
  node_id text,
  actor_id text,
  actor_name text,
  recipient_id text not null default 'all',
  action_label text,
  action_payload jsonb,
  dedupe_key text,
  is_read boolean not null default false,
  is_archived boolean not null default false,
  snoozed_until bigint,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  read_at bigint
);

create index if not exists idx_seven_notifications_recipient on public.seven_notifications (recipient_id, is_archived, created_at desc);
create index if not exists idx_seven_notifications_updated on public.seven_notifications (updated_at);

alter table public.seven_notifications enable row level security;

drop policy if exists "Authenticated users can read relevant notifications" on public.seven_notifications;
create policy "Authenticated users can read relevant notifications"
  on public.seven_notifications for select
  to authenticated
  using (
    public.is_user_active(auth.uid())
    and (
      recipient_id = 'all'
      or recipient_id = auth.uid()::text
      or lower(recipient_id) = lower(coalesce((select email from public.user_profiles where id = auth.uid()), ''))
      or actor_id = auth.uid()::text
    )
  );

drop policy if exists "Active members can insert notifications" on public.seven_notifications;
create policy "Active members can insert notifications"
  on public.seven_notifications for insert
  to authenticated
  with check (
    public.is_user_active(auth.uid())
    and (actor_id is null or actor_id = auth.uid()::text)
  );

drop policy if exists "Users can update their notifications" on public.seven_notifications;
create policy "Users can update their notifications"
  on public.seven_notifications for update
  to authenticated
  using (
    public.is_user_active(auth.uid())
    and (
      recipient_id = auth.uid()::text
      or lower(recipient_id) = lower(coalesce((select email from public.user_profiles where id = auth.uid()), ''))
      or (recipient_id = 'all' and public.is_admin(auth.uid()))
    )
  )
  with check (
    public.is_user_active(auth.uid())
    and (
      recipient_id = auth.uid()::text
      or lower(recipient_id) = lower(coalesce((select email from public.user_profiles where id = auth.uid()), ''))
      or (recipient_id = 'all' and public.is_admin(auth.uid()))
    )
  );

drop trigger if exists trg_clamp_timestamps_notifications on public.seven_notifications;
create trigger trg_clamp_timestamps_notifications
  before insert or update on public.seven_notifications
  for each row execute function public.clamp_future_timestamps();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'seven_notifications'
  ) then
    alter publication supabase_realtime add table public.seven_notifications;
  end if;
exception when others then
  null;
end $$;

-- ========================================================
-- 15. SUSCRIPCIONES WEB PUSH EN SEGUNDO PLANO (seven_push_subscriptions)
-- ========================================================
create table if not exists public.seven_push_subscriptions (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  member_id text,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_seven_push_user on public.seven_push_subscriptions (user_id);

alter table public.seven_push_subscriptions enable row level security;

drop policy if exists "Users manage their own push subscriptions" on public.seven_push_subscriptions;
create policy "Users manage their own push subscriptions"
  on public.seven_push_subscriptions for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ========================================================
-- 16. REGISTRO DE LECTURAS DE DOCUMENTOS (seven_document_reads)
-- Permite a los administradores ver qué personas han leído cada documento.
-- Con solo entrar al documento se registra automáticamente la lectura.
-- ========================================================
create table if not exists public.seven_document_reads (
  workspace_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  user_name text not null default '',
  user_email text,
  user_color text not null default '#2563eb',
  user_avatar_url text,
  first_read_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  last_read_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  read_count integer not null default 1,
  primary key (workspace_id, user_id)
);

create index if not exists idx_seven_document_reads_workspace_last
  on public.seven_document_reads (workspace_id, last_read_at desc);

create index if not exists idx_seven_document_reads_user
  on public.seven_document_reads (user_id);

alter table public.seven_document_reads enable row level security;

drop policy if exists "Admins and self can view document reads" on public.seven_document_reads;
create policy "Admins and self can view document reads"
  on public.seven_document_reads for select
  to authenticated
  using (
    public.is_user_active((select auth.uid()))
    and (
      user_id = (select auth.uid())
      or (
        public.is_admin((select auth.uid()))
        and not exists (
          select 1 from public.seven_workspaces w
          where w.id = seven_document_reads.workspace_id
            and w.is_private = true
            and w.user_id is distinct from (select auth.uid())
        )
      )
    )
  );

drop policy if exists "Users can insert own document reads" on public.seven_document_reads;
create policy "Users can insert own document reads"
  on public.seven_document_reads for insert
  to authenticated
  with check (
    public.is_user_active((select auth.uid()))
    and user_id = (select auth.uid())
  );

drop policy if exists "Users can update own document reads" on public.seven_document_reads;
create policy "Users can update own document reads"
  on public.seven_document_reads for update
  to authenticated
  using (
    public.is_user_active((select auth.uid()))
    and user_id = (select auth.uid())
  )
  with check (
    public.is_user_active((select auth.uid()))
    and user_id = (select auth.uid())
  );

create or replace function public.record_document_read(p_workspace_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  v_name text;
  v_email text;
  v_color text;
  v_avatar text;
begin
  if v_uid is null or p_workspace_id is null or length(trim(p_workspace_id)) = 0 then
    return;
  end if;

  if not public.is_user_active(v_uid) then
    return;
  end if;

  -- Respetar privacidad: no registrar lectura sobre notas privadas ajenas
  if exists (
    select 1 from public.seven_workspaces w
    where w.id = p_workspace_id
      and w.is_private = true
      and w.user_id is distinct from v_uid
  ) then
    return;
  end if;

  select
    coalesce(nullif(trim(up.full_name), ''), split_part(up.email, '@', 1), 'Usuario'),
    up.email,
    coalesce(nullif(trim(up.color), ''), '#2563eb'),
    up.avatar_url
  into v_name, v_email, v_color, v_avatar
  from public.user_profiles up
  where up.id = v_uid
  limit 1;

  if v_name is null then
    v_name := 'Usuario';
    v_color := '#2563eb';
  end if;

  insert into public.seven_document_reads (
    workspace_id,
    user_id,
    user_name,
    user_email,
    user_color,
    user_avatar_url,
    first_read_at,
    last_read_at,
    read_count
  ) values (
    p_workspace_id,
    v_uid,
    v_name,
    v_email,
    v_color,
    v_avatar,
    v_now_ms,
    v_now_ms,
    1
  )
  on conflict (workspace_id, user_id) do update set
    user_name = excluded.user_name,
    user_email = coalesce(excluded.user_email, seven_document_reads.user_email),
    user_color = excluded.user_color,
    user_avatar_url = coalesce(excluded.user_avatar_url, seven_document_reads.user_avatar_url),
    last_read_at = v_now_ms,
    read_count = seven_document_reads.read_count + 1;
end;
$$;

grant execute on function public.record_document_read(text) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'seven_document_reads'
  ) then
    alter publication supabase_realtime add table public.seven_document_reads;
  end if;
exception when others then
  null;
end $$;

-- ========================================================
-- 17. HISTORIAL DE VERSIONES DE DOCUMENTOS (seven_document_versions)
-- Snapshot inmutable de cada cambio (especialmente agentes MCP y puntos de control humanos)
-- ========================================================
create table if not exists public.seven_document_versions (
  id text primary key,
  workspace_id text not null,
  version_number integer not null,
  title text not null default 'Sin título',
  icon text default '📄',
  folder text,
  doc_content text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  author_type text not null default 'user' check (author_type in ('user', 'agent', 'system')),
  author_name text not null default 'Usuario',
  author_id uuid references auth.users(id) on delete set null,
  change_source text not null default 'manual' check (
    change_source in (
      'mcp_create',
      'mcp_update',
      'mcp_pre_update',
      'mcp_restore',
      'manual',
      'autosave',
      'restore'
    )
  ),
  change_summary text,
  content_hash text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create unique index if not exists idx_seven_doc_versions_ws_num
  on public.seven_document_versions (workspace_id, version_number);

create index if not exists idx_seven_doc_versions_ws_created
  on public.seven_document_versions (workspace_id, created_at desc);

create index if not exists idx_seven_doc_versions_ws_author_type
  on public.seven_document_versions (workspace_id, author_type, created_at desc);

alter table public.seven_document_versions enable row level security;

drop policy if exists "Lectura de historial de versiones" on public.seven_document_versions;
create policy "Lectura de historial de versiones"
  on public.seven_document_versions for select
  to authenticated
  using (
    public.is_user_active((select auth.uid()))
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_document_versions.workspace_id
        and (w.is_private = false or w.user_id = (select auth.uid()))
        and not exists (
          select 1 from public.seven_spaces sp
          where sp.id = w.space_id
            and coalesce(sp.admin_only, false) = true
            and not public.is_admin((select auth.uid()))
        )
    )
  );

drop policy if exists "Insercion de historial de versiones" on public.seven_document_versions;
create policy "Insercion de historial de versiones"
  on public.seven_document_versions for insert
  to authenticated
  with check (
    public.is_user_active((select auth.uid()))
    and public.get_my_role() != 'viewer'
    and exists (
      select 1 from public.seven_workspaces w
      where w.id = seven_document_versions.workspace_id
        and (
          (public.is_admin((select auth.uid())) and (w.is_private = false or w.user_id = (select auth.uid())))
          or w.user_id = (select auth.uid())
        )
    )
  );

drop policy if exists "Eliminacion de historial de versiones" on public.seven_document_versions;
create policy "Eliminacion de historial de versiones"
  on public.seven_document_versions for delete
  to authenticated
  using (
    public.is_user_active((select auth.uid()))
    and (
      public.is_admin((select auth.uid()))
      or exists (
        select 1 from public.seven_workspaces w
        where w.id = seven_document_versions.workspace_id
          and w.is_private = true
          and w.user_id = (select auth.uid())
      )
    )
  );

create or replace function public.create_document_version(
  p_id text,
  p_workspace_id text,
  p_title text,
  p_icon text,
  p_folder text,
  p_doc_content text,
  p_metadata jsonb,
  p_author_type text,
  p_author_name text,
  p_change_source text,
  p_change_summary text,
  p_content_hash text,
  p_created_at bigint default null
)
returns public.seven_document_versions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_now_ms bigint := coalesce(p_created_at, (extract(epoch from now()) * 1000)::bigint);
  v_next_num integer;
  v_row public.seven_document_versions;
begin
  if v_uid is not null then
    if not public.is_user_active(v_uid) or public.get_my_role() = 'viewer' then
      raise exception 'No tienes permisos para guardar versiones de este documento.';
    end if;

    if not exists (
      select 1 from public.seven_workspaces w
      where w.id = p_workspace_id
        and (
          (public.is_admin(v_uid) and (w.is_private = false or w.user_id = v_uid))
          or w.user_id = v_uid
        )
    ) then
      raise exception 'No tienes permisos sobre el documento indicado.';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('seven_doc_ver:' || p_workspace_id));

  select coalesce(max(version_number), 0) + 1
  into v_next_num
  from public.seven_document_versions
  where workspace_id = p_workspace_id;

  insert into public.seven_document_versions (
    id,
    workspace_id,
    version_number,
    title,
    icon,
    folder,
    doc_content,
    metadata,
    author_type,
    author_name,
    author_id,
    change_source,
    change_summary,
    content_hash,
    created_at
  ) values (
    coalesce(nullif(trim(p_id), ''), gen_random_uuid()::text),
    p_workspace_id,
    v_next_num,
    coalesce(p_title, 'Sin título'),
    coalesce(p_icon, '📄'),
    p_folder,
    coalesce(p_doc_content, ''),
    coalesce(p_metadata, '{}'::jsonb),
    coalesce(p_author_type, 'user'),
    coalesce(nullif(trim(p_author_name), ''), 'Usuario'),
    v_uid,
    coalesce(p_change_source, 'manual'),
    p_change_summary,
    p_content_hash,
    v_now_ms
  )
  on conflict (id) do update set
    change_summary = coalesce(excluded.change_summary, seven_document_versions.change_summary)
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.create_document_version(
  text, text, text, text, text, text, jsonb, text, text, text, text, text, bigint
) to authenticated, service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'seven_document_versions'
  ) then
    alter publication supabase_realtime add table public.seven_document_versions;
  end if;
exception when others then
  null;
end $$;

-- ========================================================
-- CAMPAÑAS DE MARKETING (public.marketing_campaigns)
-- Públicas para todo el equipo activo; edición exclusiva para Admins y MCP
-- ========================================================
create table if not exists public.marketing_campaigns (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_marketing_campaigns_updated_at
  on public.marketing_campaigns (updated_at desc);

alter table public.marketing_campaigns enable row level security;

drop policy if exists "marketing_campaigns_select_team" on public.marketing_campaigns;
create policy "marketing_campaigns_select_team"
  on public.marketing_campaigns
  for select
  to authenticated
  using (public.is_user_active(auth.uid()));

drop policy if exists "marketing_campaigns_insert_admin" on public.marketing_campaigns;
create policy "marketing_campaigns_insert_admin"
  on public.marketing_campaigns
  for insert
  to authenticated
  with check (public.is_admin(auth.uid()));

drop policy if exists "marketing_campaigns_update_admin" on public.marketing_campaigns;
create policy "marketing_campaigns_update_admin"
  on public.marketing_campaigns
  for update
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

drop policy if exists "marketing_campaigns_delete_admin" on public.marketing_campaigns;
create policy "marketing_campaigns_delete_admin"
  on public.marketing_campaigns
  for delete
  to authenticated
  using (public.is_admin(auth.uid()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'marketing_campaigns'
  ) then
    alter publication supabase_realtime add table public.marketing_campaigns;
  end if;
exception when others then
  null;
end $$;

-- ========================================================
-- HUB DE AGENTES: SKILLS Y CONTEXTOS PÚBLICOS (public.agent_artifacts)
-- Lectura abierta para todo el público y equipo; escritura para usuarios activos y MCP
-- ========================================================
create table if not exists public.agent_artifacts (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_agent_artifacts_updated_at
  on public.agent_artifacts (updated_at desc);

alter table public.agent_artifacts enable row level security;

drop policy if exists "agent_artifacts_select_public" on public.agent_artifacts;
create policy "agent_artifacts_select_public"
  on public.agent_artifacts
  for select
  to anon, authenticated
  using (true);

drop policy if exists "agent_artifacts_insert_active" on public.agent_artifacts;
create policy "agent_artifacts_insert_active"
  on public.agent_artifacts
  for insert
  to authenticated
  with check (public.is_user_active(auth.uid()));

drop policy if exists "agent_artifacts_update_active" on public.agent_artifacts;
create policy "agent_artifacts_update_active"
  on public.agent_artifacts
  for update
  to authenticated
  using (public.is_user_active(auth.uid()))
  with check (public.is_user_active(auth.uid()));

drop policy if exists "agent_artifacts_delete_active" on public.agent_artifacts;
create policy "agent_artifacts_delete_active"
  on public.agent_artifacts
  for delete
  to authenticated
  using (public.is_user_active(auth.uid()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'agent_artifacts'
  ) then
    alter publication supabase_realtime add table public.agent_artifacts;
  end if;
exception when others then
  null;
end $$;

-- ========================================================
-- ESTUDIO DE MERCADO AIRBNB / AIRDNA (public.airbnb_market_studies)
-- Sincronizado en tiempo real entre la app y el bot vía MCP
-- ========================================================
create table if not exists public.airbnb_market_studies (
  id text primary key,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_airbnb_market_studies_updated_at
  on public.airbnb_market_studies (updated_at desc);

alter table public.airbnb_market_studies enable row level security;

drop policy if exists "airbnb_market_studies_select_team" on public.airbnb_market_studies;
create policy "airbnb_market_studies_select_team"
  on public.airbnb_market_studies
  for select
  using (public.is_user_active(auth.uid()));

drop policy if exists "airbnb_market_studies_insert_team" on public.airbnb_market_studies;
create policy "airbnb_market_studies_insert_team"
  on public.airbnb_market_studies
  for insert
  with check (public.is_user_active(auth.uid()));

drop policy if exists "airbnb_market_studies_update_team" on public.airbnb_market_studies;
create policy "airbnb_market_studies_update_team"
  on public.airbnb_market_studies
  for update
  using (public.is_user_active(auth.uid()))
  with check (public.is_user_active(auth.uid()));

drop policy if exists "airbnb_market_studies_delete_admin" on public.airbnb_market_studies;
create policy "airbnb_market_studies_delete_admin"
  on public.airbnb_market_studies
  for delete
  using (public.is_admin(auth.uid()));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'airbnb_market_studies'
  ) then
    alter publication supabase_realtime add table public.airbnb_market_studies;
  end if;
exception when others then
  null;
end $$;

-- ========================================================
-- 18. BANDEJA DE IDEAS PRIVADA POR USUARIO (public.seven_quick_inbox)
-- Sincronizada en IndexedDB + Supabase con RLS estricto por usuario
-- ========================================================
create table if not exists public.seven_quick_inbox (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  user_key text not null default '',
  content text not null default '',
  kind text not null default 'idea' check (kind in ('idea', 'link', 'todo')),
  color text not null default 'yellow',
  pinned boolean not null default false,
  completed boolean not null default false,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  is_deleted boolean not null default false
);

create index if not exists idx_seven_quick_inbox_user_updated
  on public.seven_quick_inbox (user_id, updated_at desc);

alter table public.seven_quick_inbox enable row level security;

drop policy if exists "seven_quick_inbox_own_select" on public.seven_quick_inbox;
create policy "seven_quick_inbox_own_select"
  on public.seven_quick_inbox for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "seven_quick_inbox_own_insert" on public.seven_quick_inbox;
create policy "seven_quick_inbox_own_insert"
  on public.seven_quick_inbox for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "seven_quick_inbox_own_update" on public.seven_quick_inbox;
create policy "seven_quick_inbox_own_update"
  on public.seven_quick_inbox for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "seven_quick_inbox_own_delete" on public.seven_quick_inbox;
create policy "seven_quick_inbox_own_delete"
  on public.seven_quick_inbox for delete
  to authenticated
  using (user_id = (select auth.uid()));

drop trigger if exists trg_clamp_timestamps_quick_inbox on public.seven_quick_inbox;
create trigger trg_clamp_timestamps_quick_inbox
  before insert or update on public.seven_quick_inbox
  for each row execute function public.clamp_future_timestamps();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'seven_quick_inbox'
  ) then
    alter publication supabase_realtime add table public.seven_quick_inbox;
  end if;
exception when others then
  null;
end $$;

-- ========================================================
-- 19. CALENDARIO OPERATIVO UNIFICADO (public.seven_calendar_events)
-- Eventos del equipo conectados a campañas, notas y Google Calendar
-- ========================================================
create table if not exists public.seven_calendar_events (
  id text primary key,
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  title text not null,
  description text not null default '',
  location text not null default '',
  start_iso text not null,
  end_iso text not null,
  is_all_day boolean not null default false,
  category text not null default 'operacion',
  color text not null default '#7c3aed',
  workspace_id text,
  campaign_id text,
  google_event_id text,
  created_by text,
  created_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  is_deleted boolean not null default false
);

create index if not exists idx_seven_calendar_events_start
  on public.seven_calendar_events (start_iso);

create index if not exists idx_seven_calendar_events_updated
  on public.seven_calendar_events (updated_at desc);

alter table public.seven_calendar_events enable row level security;

drop policy if exists "seven_calendar_events_select_team" on public.seven_calendar_events;
create policy "seven_calendar_events_select_team"
  on public.seven_calendar_events for select
  to authenticated
  using (public.is_user_active((select auth.uid())));

drop policy if exists "seven_calendar_events_insert_team" on public.seven_calendar_events;
create policy "seven_calendar_events_insert_team"
  on public.seven_calendar_events for insert
  to authenticated
  with check (
    public.is_user_active((select auth.uid()))
    and public.get_my_role() != 'viewer'
  );

drop policy if exists "seven_calendar_events_update_team" on public.seven_calendar_events;
create policy "seven_calendar_events_update_team"
  on public.seven_calendar_events for update
  to authenticated
  using (
    public.is_user_active((select auth.uid()))
    and public.get_my_role() != 'viewer'
  )
  with check (
    public.is_user_active((select auth.uid()))
    and public.get_my_role() != 'viewer'
  );

drop policy if exists "seven_calendar_events_delete_team" on public.seven_calendar_events;
create policy "seven_calendar_events_delete_team"
  on public.seven_calendar_events for delete
  to authenticated
  using (
    public.is_user_active((select auth.uid()))
    and (public.is_admin((select auth.uid())) or user_id = (select auth.uid()))
  );

drop trigger if exists trg_clamp_timestamps_calendar_events on public.seven_calendar_events;
create trigger trg_clamp_timestamps_calendar_events
  before insert or update on public.seven_calendar_events
  for each row execute function public.clamp_future_timestamps();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'seven_calendar_events'
  ) then
    alter publication supabase_realtime add table public.seven_calendar_events;
  end if;
exception when others then
  null;
end $$;

-- ========================================================
-- 20. MEMORIA SEMÁNTICA UNIFICADA ("CEREBRO SEVEN" — pgvector + FTS Híbrido)
-- Indexa documentos, canvas, campañas de marketing, skills/contextos y estudio Airbnb/ONEI
-- ========================================================
create extension if not exists vector;

create table if not exists public.seven_knowledge_chunks (
  id text primary key,
  source_type text not null check (
    source_type in ('document', 'canvas', 'campaign', 'agent_artifact', 'airbnb_market', 'onei')
  ),
  source_id text not null,
  chunk_index integer not null default 0,
  space_id text,
  title text not null default '',
  content text not null default '',
  tags text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  is_private boolean not null default false,
  admin_only boolean not null default false,
  owner_user_id uuid references auth.users(id) on delete set null,
  content_hash text,
  embedding vector(768),
  search_vector tsvector generated always as (
    setweight(to_tsvector('spanish', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('spanish', coalesce(content, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(content, '')), 'C')
  ) stored,
  updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint
);

create index if not exists idx_seven_knowledge_chunks_source
  on public.seven_knowledge_chunks (source_type, source_id);

create index if not exists idx_seven_knowledge_chunks_space
  on public.seven_knowledge_chunks (space_id)
  where space_id is not null;

create index if not exists idx_seven_knowledge_chunks_privacy
  on public.seven_knowledge_chunks (is_private, admin_only, owner_user_id);

create index if not exists idx_seven_knowledge_chunks_fts
  on public.seven_knowledge_chunks using gin (search_vector);

create index if not exists idx_seven_knowledge_chunks_embedding_hnsw
  on public.seven_knowledge_chunks using hnsw (embedding vector_cosine_ops);

alter table public.seven_knowledge_chunks enable row level security;

drop policy if exists "seven_knowledge_chunks_select_team" on public.seven_knowledge_chunks;
create policy "seven_knowledge_chunks_select_team"
  on public.seven_knowledge_chunks for select
  to authenticated
  using (
    public.is_user_active((select auth.uid()))
    and (
      coalesce(is_private, false) = false
      or owner_user_id = (select auth.uid())
    )
    and (
      coalesce(admin_only, false) = false
      or public.is_admin((select auth.uid()))
    )
  );

drop policy if exists "seven_knowledge_chunks_manage_active" on public.seven_knowledge_chunks;
create policy "seven_knowledge_chunks_manage_active"
  on public.seven_knowledge_chunks for all
  to authenticated
  using (
    public.is_user_active((select auth.uid()))
    and public.get_my_role() != 'viewer'
    and (
      public.is_admin((select auth.uid()))
      or owner_user_id = (select auth.uid())
      or coalesce(is_private, false) = false
    )
  )
  with check (
    public.is_user_active((select auth.uid()))
    and public.get_my_role() != 'viewer'
  );

-- Búsqueda híbrida (RRF: Postgres FTS + pgvector cosine similarity)
-- Funciona también sin embedding (p_query_embedding = null) usando solo FTS rankeado
create or replace function public.hybrid_search_knowledge(
  p_query_text text,
  p_query_embedding vector(768) default null,
  p_match_count integer default 12,
  p_source_types text[] default null,
  p_space_id text default null,
  p_include_private boolean default false,
  p_rrf_k integer default 50
)
returns table (
  id text,
  source_type text,
  source_id text,
  chunk_index integer,
  space_id text,
  title text,
  content text,
  tags text[],
  metadata jsonb,
  updated_at bigint,
  fts_rank double precision,
  semantic_similarity double precision,
  combined_score double precision
)
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_clean_query text := trim(coalesce(p_query_text, ''));
  v_ts_es tsquery;
  v_ts_simple tsquery;
  v_limit integer := greatest(1, least(coalesce(p_match_count, 12), 50));
  v_k integer := greatest(1, coalesce(p_rrf_k, 50));
begin
  if v_clean_query <> '' then
    v_ts_es := websearch_to_tsquery('spanish', v_clean_query);
    v_ts_simple := websearch_to_tsquery('simple', v_clean_query);
  end if;

  return query
  with filtered as (
    select c.*
    from public.seven_knowledge_chunks c
    where (p_include_private or coalesce(c.is_private, false) = false)
      and (p_source_types is null or c.source_type = any(p_source_types))
      and (p_space_id is null or c.space_id = p_space_id)
  ),
  fts_hits as (
    select
      f.id,
      (
        coalesce(ts_rank_cd(f.search_vector, v_ts_es), 0) +
        coalesce(ts_rank_cd(f.search_vector, v_ts_simple), 0) * 0.65
      )::double precision as fts_score,
      row_number() over (
        order by (
          coalesce(ts_rank_cd(f.search_vector, v_ts_es), 0) +
          coalesce(ts_rank_cd(f.search_vector, v_ts_simple), 0) * 0.65
        ) desc, f.updated_at desc
      ) as fts_pos
    from filtered f
    where v_clean_query <> ''
      and (
        f.search_vector @@ v_ts_es
        or f.search_vector @@ v_ts_simple
        or f.title ilike '%' || v_clean_query || '%'
      )
    limit v_limit * 3
  ),
  vec_hits as (
    select
      f.id,
      (1 - (f.embedding <=> p_query_embedding))::double precision as sim_score,
      row_number() over (order by f.embedding <=> p_query_embedding asc) as vec_pos
    from filtered f
    where p_query_embedding is not null
      and f.embedding is not null
    order by f.embedding <=> p_query_embedding asc
    limit v_limit * 3
  ),
  merged as (
    select
      coalesce(fh.id, vh.id) as chunk_id,
      coalesce(fh.fts_score, 0)::double precision as fts_rank,
      coalesce(vh.sim_score, 0)::double precision as semantic_similarity,
      (
        coalesce(1.0 / (v_k + fh.fts_pos), 0.0) +
        coalesce(1.25 / (v_k + vh.vec_pos), 0.0)
      )::double precision as combined_score
    from fts_hits fh
    full outer join vec_hits vh on fh.id = vh.id
  )
  select
    c.id,
    c.source_type,
    c.source_id,
    c.chunk_index,
    c.space_id,
    c.title,
    c.content,
    c.tags,
    c.metadata,
    c.updated_at,
    m.fts_rank,
    m.semantic_similarity,
    m.combined_score
  from merged m
  join public.seven_knowledge_chunks c on c.id = m.chunk_id
  order by m.combined_score desc, c.updated_at desc
  limit v_limit;
end;
$$;

grant execute on function public.hybrid_search_knowledge(
  text, vector, integer, text[], text, boolean, integer
) to authenticated, service_role;
