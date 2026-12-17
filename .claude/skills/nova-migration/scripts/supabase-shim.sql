-- O mínimo do Supabase para testar uma migration num Postgres local:
-- os papéis da API, o schema auth com auth.uid()/auth.jwt() e auth.users.
-- Simular uma pessoa logada, dentro de uma transação:
--   set local role authenticated;
--   select set_config('request.jwt.claim.sub', '<uuid>', true);
\set ON_ERROR_STOP 1
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant anon, authenticated, service_role to postgres;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
grant execute on function auth.uid(), auth.jwt() to public;

grant usage on schema public to anon, authenticated, service_role;
-- Como no Supabase: tabelas e funções novas em public já nascem acessíveis
-- aos papéis da API (o RLS e os REVOKEs da migration é que fecham).
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
