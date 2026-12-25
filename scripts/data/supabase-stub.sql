-- The few Supabase pieces the SQL files need, for scripts/check-sql.mjs only. Never run this on a real project.
create role anon nologin; create role authenticated nologin; create role supabase_auth_admin nologin;
create schema extensions; create extension pgcrypto schema extensions;
-- Supabase opens every new table and function in public to these two; the files must take that back themselves.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now(), last_sign_in_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb, is_anonymous boolean not null default false,
  instance_id uuid, aud text, role text, encrypted_password text, email_confirmed_at timestamptz, updated_at timestamptz, confirmation_token text, recovery_token text, email_change_token_new text, email_change text);
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
insert into auth.users select gen_random_uuid(), 'u'||g||'@x.invalid', now()+g*interval '1 s' from generate_series(1,3) g;
