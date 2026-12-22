-- The few Supabase pieces the SQL files need, for scripts/check-sql.mjs only. Never run this on a real project.
create role anon nologin; create role authenticated nologin; create role supabase_auth_admin nologin;
create schema extensions; create extension pgcrypto schema extensions;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
insert into auth.users select gen_random_uuid(), 'u'||g||'@x.invalid', now()+g*interval '1 s' from generate_series(1,3) g;
