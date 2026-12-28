-- 수정 화면의 표, 권한, 사진 저장소. 수정 권한은 private.editor() 한 곳에서 정한다.
-- public은 API에 드러나므로 표만 두고, 함수는 드러나지 않는 private에 둔다.
create schema private;
grant usage on schema private to authenticated, supabase_auth_admin;

create table public.editors (
  email text primary key check (email = lower(email) and email ~ '^[^\s@]+@[^\s@]+$'),
  name text not null default '',
  added_at timestamptz not null default now()
);

-- 로그인한 사람이 바꿀 수 있는 것(토큰의 이메일, auth.users)은 보지 않는다. Google이 확인해 준 이메일만 본다
create function private.editor() returns text
language sql stable security definer set search_path = '' as $$
  select e.email
  from auth.identities i join public.editors e on e.email = lower(i.identity_data ->> 'email')
  where i.user_id = (select auth.uid()) and i.provider = 'google' and i.identity_data ->> 'email_verified' = 'true'
  limit 1
$$;

-- 지운 항목은 줄을 지우지 않고 data를 비운다: 지운 것도 정책을 거쳐 알려지고, 언제 지웠는지 남는다
create table public.drafts (
  path text primary key check (path ~ '^(site/(main|professor|about|recruitment|contact)|(topics|papers|members)/[a-z0-9-]{1,40})$'),
  data jsonb,
  updated_at timestamptz not null default now(),
  constraint drafts_data_check check (case when data is null then path not like 'site/%' else jsonb_typeof(data) = 'object' end),
  constraint drafts_id_check check (path like 'site/%' or data is null or data -> 'id' is not distinct from to_jsonb(split_part(path, '/', 2))),
  constraint drafts_size_check check (octet_length(data::text) <= 200000)
);

-- 자리(path)를 바꾸면 있던 자리에 지운 것이 남지 않으므로 받지 않는다. 열의 권한으로 막으면 upsert까지 막힌다
create function private.touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.path <> old.path then
    raise exception '항목의 자리(path)는 바꿀 수 없습니다.' using errcode = 'check_violation';
  end if;
  -- now()는 트랜잭션이 시작한 때라, 줄의 잠금을 기다리다 나중에 적은 것이 더 이르게 남을 수 있다
  new.updated_at := clock_timestamp();
  return new;
end
$$;
create trigger touch before insert or update on public.drafts for each row execute function private.touch();

create table public.versions (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by text not null default private.editor(),
  note text not null default '',
  content jsonb not null check (jsonb_typeof(content) = 'object')
);

-- 새 표에 저절로 붙는 권한은 프로젝트마다 다르고, TRUNCATE는 RLS가 막지 않는다. 모두 거두고 필요한 것만 준다
revoke all on public.editors, public.drafts, public.versions from public, anon, authenticated, service_role;
revoke all on sequence public.versions_id_seq from public, anon, authenticated, service_role;
revoke all on all functions in schema private from public;
grant select on public.editors to authenticated;
grant select, insert, update on public.drafts to authenticated;
grant select, insert (note, content) on public.versions to authenticated;
grant execute on function private.editor() to authenticated;

alter table public.editors enable row level security;
alter table public.drafts enable row level security;
alter table public.versions enable row level security;
create policy "editors: read" on public.editors for select to authenticated using ((select private.editor()) is not null);
create policy "drafts: read" on public.drafts for select to authenticated using ((select private.editor()) is not null);
create policy "drafts: add" on public.drafts for insert to authenticated with check ((select private.editor()) is not null);
create policy "drafts: change" on public.drafts for update to authenticated using ((select private.editor()) is not null) with check ((select private.editor()) is not null);
create policy "versions: read" on public.versions for select to authenticated using ((select private.editor()) is not null);
create policy "versions: add" on public.versions for insert to authenticated with check ((select private.editor()) is not null);

-- 바로 알리기. 줄을 지운 것은 정책을 거치지 않고 알려지므로 알리지 않는다. 비공개 채널에는 권한이 있는 사람만 들어온다. 공개 채널은 프로젝트의 설정에서 끈다(README.md)
alter publication supabase_realtime add table public.drafts, public.versions;
alter publication supabase_realtime set (publish = 'insert, update');
create policy "editors: listen" on realtime.messages for select to authenticated using ((select private.editor()) is not null);

-- 올린 사진은 고치거나 지우지 않는다: 예전 내용이 예전 사진을 쓴다
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']);
create policy "photos: read" on storage.objects for select to authenticated using (bucket_id = 'photos' and (select private.editor()) is not null);
create policy "photos: add" on storage.objects for insert to authenticated with check (bucket_id = 'photos' and (select private.editor()) is not null);

-- Supabase Auth의 Before User Created hook이 부른다. 돌려주는 글은 주소에 남으므로 이메일을 넣지 않는다
create function private.only_editors(event jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when exists (select from public.editors where email = lower(event #>> '{user,email}')) then '{}'::jsonb
    else '{"error": {"http_code": 403, "message": "not an editor"}}'::jsonb end
$$;
revoke all on function private.only_editors(jsonb) from public;
grant execute on function private.only_editors(jsonb) to supabase_auth_admin;

comment on table public.editors is '수정 권한이 있는 사람. 여기에서 더하고 뺍니다.';
comment on column public.editors.email is 'Google 계정의 이메일. 소문자로 적습니다.';
comment on column public.editors.name is '이름';
comment on column public.editors.added_at is '더한 때';
comment on table public.drafts is '고치고 있는 내용. 항목마다 한 줄입니다. 수정 화면에서 고칩니다.';
comment on column public.drafts.path is '항목의 자리. site/main, topics/<id>, papers/<id>, members/<id> 등';
comment on column public.drafts.data is '항목의 내용. 비어 있으면(NULL) 지운 항목입니다.';
comment on column public.drafts.updated_at is '마지막으로 고친 때. 저절로 적힙니다.';
comment on table public.versions is '사이트에 반영한 내용의 기록. 가장 최근 것이 방문자 화면입니다.';
comment on column public.versions.id is '번호. 클수록 최근';
comment on column public.versions.at is '반영한 때. 저절로 적힙니다.';
comment on column public.versions.by is '반영한 사람의 이메일. 저절로 적힙니다.';
comment on column public.versions.note is '달라진 곳';
comment on column public.versions.content is '반영한 내용 전체';
