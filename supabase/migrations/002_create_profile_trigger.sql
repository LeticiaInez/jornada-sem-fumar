-- ============================================================================
-- Migration 002 — Criação automática de profile após cadastro no Supabase Auth
-- Aplicativo: Minha Jornada Sem Fumar
-- ============================================================================

-- Remove o trigger anterior, caso esta migration seja reaplicada em
-- desenvolvimento.
drop trigger if exists on_auth_user_created on auth.users;

-- Cria ou atualiza o profile correspondente sempre que um usuário é criado
-- em auth.users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
  profile_username text;
begin
  -- Nome obrigatório, com fallback seguro.
  profile_name :=
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      'Usuário'
    );

  -- Username opcional: string vazia vira NULL.
  profile_username :=
    nullif(trim(new.raw_user_meta_data ->> 'username'), '');

  begin
    insert into public.profiles (
      id,
      name,
      username
    )
    values (
      new.id,
      profile_name,
      profile_username
    )
    on conflict (id) do update
    set
      name = excluded.name,
      username = excluded.username,
      updated_at = now();

  exception
    when unique_violation then
      -- Se o username já estiver em uso, o cadastro do usuário não deve falhar.
      -- O profile é criado sem username, pois esse campo é opcional.
      insert into public.profiles (
        id,
        name,
        username
      )
      values (
        new.id,
        profile_name,
        null
      )
      on conflict (id) do update
      set
        name = excluded.name,
        username = null,
        updated_at = now();
  end;

  return new;
end;
$$;

-- Garante que somente o trigger interno execute a função diretamente.
revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;

-- Executa a criação do profile depois que o usuário for criado em auth.users.
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();
