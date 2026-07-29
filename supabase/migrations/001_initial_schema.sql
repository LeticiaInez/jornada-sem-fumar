-- ============================================================================
-- Minha Jornada Sem Fumar — Schema Supabase
-- ============================================================================
-- Autenticação: Supabase Auth (e-mail + senha), via auth.users nativo.
-- Nenhuma tabela de senha é criada aqui.
--
-- Execute este arquivo inteiro no SQL Editor do Supabase, de uma vez,
-- em um projeto novo ou como migration.
--
-- Hardening aplicado:
--   1) username opcional (nullable);
--   2) username único sem diferenciar maiúsculas/minúsculas apenas quando
--      estiver preenchido;
--   3) name limitado entre 1 e 100 caracteres;
--   4) username, quando preenchido, limitado entre 3 e 40 caracteres;
--   5) weekly_spend limitado entre 0 e 100000;
--   6) RLS, policies, FKs, cascades e grants preservados.
--
-- Observação: a constraint UNIQUE(user_id) de journeys já cria um índice
-- único em user_id. Portanto, não criamos outro índice redundante.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Mantém updated_at atualizado em UPDATEs.
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ============================================================================
-- TABELA: profiles
-- ============================================================================
create table public.profiles (
  id          uuid primary key default auth.uid()
              references auth.users(id) on delete cascade,

  name        text not null
              check (char_length(trim(name)) between 1 and 100),

  username    text
              check (
                username is null
                or char_length(trim(username)) between 3 and 40
              ),

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Username único sem diferenciar maiúsculas/minúsculas, apenas quando
-- estiver preenchido. NULLs são permitidos.
create unique index profiles_username_lower_unique
  on public.profiles (lower(trim(username)))
  where username is not null;

create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();


-- ============================================================================
-- TABELA: journeys
-- ============================================================================
create table public.journeys (
  id            uuid primary key default gen_random_uuid(),

  user_id       uuid not null default auth.uid()
                references auth.users(id) on delete cascade,

  quit_date     date not null,

  weekly_spend  numeric(10,2) not null
                check (weekly_spend between 0 and 100000),

  cigs_per_day  integer not null default 0
                check (cigs_per_day >= 0),

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint journeys_one_per_user unique (user_id)
);

-- A constraint UNIQUE(user_id) acima já cria um índice único em user_id.

create trigger trg_journeys_updated_at
before update on public.journeys
for each row execute function public.set_updated_at();


-- ============================================================================
-- TABELA: checkins
-- ============================================================================
create table public.checkins (
  id          uuid primary key default gen_random_uuid(),

  user_id     uuid not null default auth.uid()
              references auth.users(id) on delete cascade,

  date        date not null,
  time        timestamptz not null default now(),

  mood        text not null
              check (mood in ('otimo', 'bem', 'neutro', 'dificil', 'vontade')),

  note        text,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index idx_checkins_user_id
  on public.checkins (user_id);

create index idx_checkins_user_date
  on public.checkins (user_id, date);

create trigger trg_checkins_updated_at
before update on public.checkins
for each row execute function public.set_updated_at();


-- ============================================================================
-- TABELA: smoked_days
-- ============================================================================
create table public.smoked_days (
  id          uuid primary key default gen_random_uuid(),

  user_id     uuid not null default auth.uid()
              references auth.users(id) on delete cascade,

  date        date not null,
  note        text,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint smoked_days_unique_per_day unique (user_id, date)
);

create index idx_smoked_days_user_id
  on public.smoked_days (user_id);

create trigger trg_smoked_days_updated_at
before update on public.smoked_days
for each row execute function public.set_updated_at();


-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
alter table public.profiles    enable row level security;
alter table public.journeys    enable row level security;
alter table public.checkins    enable row level security;
alter table public.smoked_days enable row level security;


-- ---------------------------------------------------------------- profiles --
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profiles_delete_own"
  on public.profiles
  for delete
  to authenticated
  using (auth.uid() = id);


-- ---------------------------------------------------------------- journeys --
create policy "journeys_select_own"
  on public.journeys
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "journeys_insert_own"
  on public.journeys
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "journeys_update_own"
  on public.journeys
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "journeys_delete_own"
  on public.journeys
  for delete
  to authenticated
  using (auth.uid() = user_id);


-- ---------------------------------------------------------------- checkins --
create policy "checkins_select_own"
  on public.checkins
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "checkins_insert_own"
  on public.checkins
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "checkins_update_own"
  on public.checkins
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "checkins_delete_own"
  on public.checkins
  for delete
  to authenticated
  using (auth.uid() = user_id);


-- ------------------------------------------------------------- smoked_days --
create policy "smoked_days_select_own"
  on public.smoked_days
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "smoked_days_insert_own"
  on public.smoked_days
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "smoked_days_update_own"
  on public.smoked_days
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "smoked_days_delete_own"
  on public.smoked_days
  for delete
  to authenticated
  using (auth.uid() = user_id);


-- ============================================================================
-- GRANTS EXPLÍCITOS
-- ============================================================================
revoke all
  on public.profiles,
     public.journeys,
     public.checkins,
     public.smoked_days
  from anon;

grant select, insert, update, delete
  on public.profiles,
     public.journeys,
     public.checkins,
     public.smoked_days
  to authenticated;


-- ============================================================================
-- OPCIONAL — criação automática de profile após cadastro
-- ----------------------------------------------------------------------------
-- Não execute este bloco caso o frontend vá criar o profile manualmente.
-- Como username agora é opcional, o trigger abaixo aceita ausência de username.
-- ============================================================================
-- create or replace function public.handle_new_user()
-- returns trigger
-- language plpgsql
-- security definer
-- set search_path = public
-- as $$
-- begin
--   insert into public.profiles (id, name, username)
--   values (
--     new.id,
--     coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), 'Usuário'),
--     nullif(trim(new.raw_user_meta_data->>'username'), '')
--   );
--
--   return new;
-- end;
-- $$;
--
-- create trigger on_auth_user_created
-- after insert on auth.users
-- for each row execute function public.handle_new_user();
