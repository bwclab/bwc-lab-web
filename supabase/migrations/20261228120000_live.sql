-- 사이트를 만드는 빌드는 로그인하지 않고 읽는다. 사이트에 이미 나오는 것만 준다: 가장 최근 버전의 번호와 내용, 그 내용이 쓰는 사진.
-- 누가 언제 무엇을 바꾸어 반영했는지(by, at, note)는 주지 않는다
create function public.live() returns table (id bigint, content jsonb)
language sql stable security definer set search_path = '' as $$
  select v.id, v.content from public.versions v order by v.id desc limit 1
$$;

-- 그 내용이 쓰는 사진의 이름. 그림을 적는 칸(src, dark)만 본다. lab/load.ts와 같다
create function private.live_photos() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(substr(src, 8)), '{}')
  from public.live(), jsonb_path_query(content, 'strict $.** ? (@.type() == "object")') item, lateral (values (item ->> 'src'), (item ->> 'dark')) its (src)
  where src like 'photos/%'
$$;

revoke all on function public.live(), private.live_photos() from public, anon, authenticated, service_role;
grant execute on function public.live(), private.live_photos() to anon;

-- select로 감싸면 줄마다가 아니라 SQL 한 문장마다 한 번만 계산한다(Storage의 목록은 안에서 몇 문장을 돌린다)
create policy "photos: live" on storage.objects for select to anon using (bucket_id = 'photos' and name = any ((select private.live_photos())::text[]));

comment on function public.live() is '사이트에 반영된 내용. 가장 최근 버전의 번호와 내용만 줍니다. 로그인하지 않아도 부를 수 있습니다.';
