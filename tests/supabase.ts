// 빈 DB(PGlite)에 migration을 그대로 돌린다. Supabase가 미리 갖고 있는 것은 실제와 같은 이름과 모양으로, 쓰는 것만 만든다.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const BEFORE = `
create role anon; create role authenticated; create role service_role bypassrls; create role supabase_auth_admin;
grant usage on schema public to anon, authenticated, service_role;
create schema auth; grant usage on schema auth to anon, authenticated, service_role, supabase_auth_admin;
create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid not null, provider text not null, provider_id text not null default gen_random_uuid(), identity_data jsonb not null);
create schema storage; grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text);
alter table storage.buckets enable row level security; alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.buckets, storage.objects to anon, authenticated, service_role;
create schema realtime; grant usage on schema realtime to anon, authenticated, service_role;
create table realtime.messages (id uuid primary key default gen_random_uuid(), topic text);
alter table realtime.messages enable row level security;
grant select, insert, update on realtime.messages to anon, authenticated, service_role;
create publication supabase_realtime;`;
/** 새 표를 자동으로 드러내는 프로젝트 */
const EXPOSED = ['tables', 'sequences', 'functions'].map((what) => `alter default privileges in schema public grant all on ${what} to anon, authenticated, service_role;`).join('\n');

export const open = async (exposed = true) => {
  const db = await PGlite.create();
  await db.exec(BEFORE + (exposed ? EXPOSED : ''));
  for (const file of fs.readdirSync('supabase/migrations').sort()) await db.exec(fs.readFileSync(`supabase/migrations/${file}`, 'utf8'));
  return db;
};
