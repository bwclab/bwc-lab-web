-- 새 논문 자동 추가. 하루에 한 번 api/papers.ts가 교수님의 최근 논문을 public.report()에 알리면, 모르는 논문만 초안에 넣는다.
-- 켜져 있으면 사이트에 반영할 버전까지 남긴다. 꺼져 있으면 초안에만 있다가 사람이 반영할 때 나온다.
create table public.auto (
  id integer primary key default 1 check (id = 1),
  enabled boolean not null default false,
  checked_at timestamptz
);
insert into public.auto default values;

-- 알릴 수 있는 비밀값(Vercel의 CRON_SECRET)의 SHA-256. 비밀값은 여기에도 저장소에도 적지 않는다. 줄이 없으면 아무도 알릴 수 없다(README.md)
create table private.reporters (
  hash text primary key check (hash ~ '^[0-9a-f]{64}$')
);

revoke all on public.auto, private.reporters from public, anon, authenticated, service_role;
grant select, update (enabled) on public.auto to authenticated;
alter table public.auto enable row level security;
alter table private.reporters enable row level security;
create policy "auto: read" on public.auto for select to authenticated using ((select private.editor()) is not null);
create policy "auto: turn" on public.auto for update to authenticated using ((select private.editor()) is not null) with check ((select private.editor()) is not null);

-- 자동으로 넣는 논문의 id. DOI에서 나오므로 두 번 알려도 한 번만 들어가고, 지운 것은 빈 줄(data가 NULL)이 남아 있어 다시 들어오지 않는다
create function private.paper_id(doi text) returns text
language sql stable set search_path = '' as $$
  select 'doi-' || left(encode(sha256(convert_to(lower(doi), 'UTF8')), 'hex'), 12)
$$;

-- 견줄 제목들. 제목은 글 하나이거나 언어마다 하나다. 글자와 숫자만 본다
create function private.titles(paper jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array_agg(bare)
  from unnest(array[case jsonb_typeof(paper -> 'title') when 'string' then paper ->> 'title' end, paper #>> '{title,en}', paper #>> '{title,ko}']) title,
    regexp_replace(lower(title), '[^a-z0-9가-힣]+', '', 'g') bare
  where bare <> ''
$$;

-- 같은 논문인지: DOI가 같거나, 제목이 같고 둘 다 저널이거나 둘 다 학술대회이다. 학술대회에서 발표한 것을 같은 제목으로 저널에 실으면 다른 논문이다
create function private.is_same(a jsonb, b jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select lower(a ->> 'doi') = lower(b ->> 'doi')
    or (split_part(a ->> 'kind', '-', 2) = split_part(b ->> 'kind', '-', 2) and private.titles(a) && private.titles(b))
$$;

-- 비어 있던 권, 호, 쪽을 채운다: 온라인에 먼저 나온 논문은 나중에 정해진다. 권이 정해지면 연도도 그 권의 것이 된다. 이미 적힌 권, 호, 쪽은 두고, 더 알게 된 것이 없으면 그대로다
create function private.filled(paper jsonb, news jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select paper || coalesce(jsonb_object_agg(k, news -> k), '{}')
  from unnest(array['volume', 'issue', 'pages', 'year']) k
  where (news ->> k <> '' and coalesce(paper ->> k, '') = '')
    or (k = 'year' and news ->> 'volume' <> '' and coalesce(paper ->> 'volume', '') = '')
$$;

-- papers: 찾은 논문 모두. 켜져 있으면 사이트에 나와야 하는 버전의 번호를, 꺼져 있으면 NULL을 돌려준다.
-- 비밀값을 아는 사람이 할 수 있는 일은 논문을 더하는 것뿐이고, 아래에 적은 칸만 받는다(링크는 받지 않는다)
create function public.report(token text, papers jsonb) returns bigint
language plpgsql security definer set search_path = '' set statement_timeout = '30s' as $$
declare
  most constant integer := 10; -- 반영을 기다리는 것이 이보다 많으면 이상한 것이다. 사람이 보고 반영한다
  paper jsonb;
  here text;
  is_on boolean;
  latest public.versions;
  adds jsonb[];
  edits jsonb[];
  shown jsonb;
  notes text[];
begin
  if not exists (select from private.reporters where hash = encode(sha256(convert_to(token, 'UTF8')), 'hex')) then
    raise exception '비밀값이 다릅니다.' using errcode = 'insufficient_privilege';
  end if;
  -- 끝날 때까지 다른 버전이 남지 않게 한다: 가장 최근 버전을 읽은 다음에 누가 반영하면, 그 위에 남기는 새 버전에서 그것이 빠진다
  lock table public.versions in share row exclusive mode;

  for paper in
    select jsonb_object_agg(k, v)
    from jsonb_array_elements(papers) with ordinality its (x, n), jsonb_each(x) cols (k, v)
    where k in ('kind', 'year', 'title', 'authors', 'venue', 'volume', 'issue', 'pages', 'doi', 'topics')
    group by n order by n
  loop
    here := 'papers/' || private.paper_id(paper ->> 'doi');
    if exists (select from public.drafts where path = here) then
      update public.drafts set data = private.filled(data, paper) where path = here and data <> private.filled(data, paper);
    elsif not exists (select from public.drafts where path like 'papers/%' and private.is_same(data, paper))
      -- 사람이 지운 논문은 초안에 이름이 남지 않는다. 한 번이라도 반영했던 것인지 본다
      and not exists (select from public.versions, jsonb_array_elements(content -> 'papers') x where private.is_same(x, paper)) then
      insert into public.drafts (path, data)
      select here, paper || jsonb_build_object(
        'id', private.paper_id(paper ->> 'doi'), 'order', coalesce(max((data ->> 'order')::numeric), 0) + 1, 'auto', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
      from public.drafts where path like 'papers/%';
    end if;
  end loop;

  update public.auto set checked_at = now() where id = 1 returning enabled into is_on;
  select * into latest from public.versions order by id desc limit 1;
  if not is_on or latest.id is null then
    return null;
  end if;

  -- 초안에서는 아직 나오지 않은 자동 논문만 가져온다. 사이트에 나온 논문은 초안을 보지 않고 빈칸만 채운다: 고치다 만 글이 나가지 않는다
  adds := array(
    select data from public.drafts
    where path like 'papers/%' and data ? 'auto' and not exists (select from jsonb_array_elements(latest.content -> 'papers') x where x -> 'id' = data -> 'id')
    order by (data ->> 'order')::numeric
  );
  if cardinality(adds) > most then
    adds := '{}';
  end if;
  select coalesce(jsonb_agg(its order by n), '[]'), array_agg(its order by n) filter (where its <> x)
  into shown, edits
  from jsonb_array_elements(latest.content -> 'papers') with ordinality old (x, n),
    lateral (select private.filled(x, (select y from jsonb_array_elements(papers) y where x ? 'auto' and private.paper_id(y ->> 'doi') = x ->> 'id' limit 1))) new (its);

  -- 글은 수정 화면에서 반영할 때와 같다(edit.ts의 changes, summary)
  notes := array(
    select word || coalesce(nullif(its #>> '{title,ko}', ''), nullif(its #>> '{title,en}', ''), its ->> 'title')
    from (select '논문 추가: ', x from unnest(adds) x union all select '논문 수정: ', x from unnest(edits) x) changes (word, its)
  );
  if cardinality(notes) > 0 then
    insert into public.versions (by, note, content)
    values ('자동', notes[1] || case when cardinality(notes) > 1 then format(' 외 %s건', cardinality(notes) - 1) else '' end, jsonb_set(latest.content, '{papers}', shown || to_jsonb(adds)))
    returning id into latest.id;
  end if;
  return latest.id;
end
$$;

revoke all on function private.paper_id(text), private.titles(jsonb), private.is_same(jsonb, jsonb), private.filled(jsonb, jsonb), public.report(text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.report(text, jsonb) to anon;

comment on table public.auto is '새 논문 자동 추가의 설정. 한 줄뿐입니다. 수정 화면에서 켜고 끕니다.';
comment on column public.auto.enabled is '켜져 있으면 찾은 논문을 바로 사이트에 반영합니다. 꺼져 있으면 초안에만 넣습니다.';
comment on column public.auto.checked_at is '마지막으로 찾아본 때. 저절로 적힙니다.';
comment on table private.reporters is '찾은 논문을 알릴 수 있는 비밀값의 SHA-256(16진수)';
comment on function public.report(text, jsonb) is '찾은 논문을 알립니다. 비밀값을 아는 곳(api/papers.ts)만 부를 수 있습니다.';
