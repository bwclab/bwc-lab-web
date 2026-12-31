-- 새 논문인지 볼 때 논문끼리 하나씩 견주지 않고, 목록에 있던 논문의 이름을 한 번만 모은다. 반영한 기록이 쌓여도 느려지지 않게 한다.

-- 견줄 이름들: DOI와, 앞에 종류를 붙인 제목. 하나라도 같으면 같은 논문이다. 제목은 글 하나이거나 언어마다 하나이고, 글자와 숫자만 본다.
-- 종류는 저널인지 학술대회인지만 본다. 학술대회에서 발표한 것을 같은 제목으로 저널에 실으면 다른 논문이다
create function private.names(paper jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array_agg(name)
  from (
    select lower(paper ->> 'doi')
    union all
    select split_part(paper ->> 'kind', '-', 2) || ' ' || bare
    from unnest(array[case jsonb_typeof(paper -> 'title') when 'string' then paper ->> 'title' end, paper #>> '{title,en}', paper #>> '{title,ko}']) title,
      regexp_replace(lower(title), '[^a-z0-9가-힣]+', '', 'g') bare
    where bare <> ''
  ) its (name)
  where name <> ''
$$;
revoke all on function private.names(jsonb) from public, anon, authenticated, service_role;

create or replace function public.report(token text, papers jsonb) returns bigint
language plpgsql security definer set search_path = '' set statement_timeout = '30s' as $$
declare
  most constant integer := 10; -- 반영을 기다리는 것이 이보다 많으면 이상한 것이다. 사람이 보고 반영한다
  known text[]; -- 목록에 한 번이라도 있던 논문의 이름들
  news jsonb := '{}'; -- id마다 찾은 논문
  paper jsonb;
  key text;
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

  -- 사람이 지운 논문은 초안에 이름이 남지 않는다. 한 번이라도 반영했던 것까지 본다
  known := array(
    select distinct unnest(private.names(its))
    from (select data from public.drafts where path like 'papers/%' union select x from public.versions, jsonb_array_elements(content -> 'papers') x) listed (its)
  );
  for paper in
    select jsonb_object_agg(k, v)
    from jsonb_array_elements(papers) with ordinality its (x, n), jsonb_each(x) cols (k, v)
    where k in ('kind', 'year', 'title', 'authors', 'venue', 'volume', 'issue', 'pages', 'doi', 'topics')
    group by n order by n
  loop
    key := private.paper_id(paper ->> 'doi');
    news := news || jsonb_build_object(key, paper);
    if exists (select from public.drafts where path = 'papers/' || key) then
      update public.drafts set data = private.filled(data, paper) where path = 'papers/' || key and data <> private.filled(data, paper);
    elsif not private.names(paper) && known then
      insert into public.drafts (path, data)
      select 'papers/' || key, paper || jsonb_build_object(
        'id', key, 'order', coalesce(max((data ->> 'order')::numeric), 0) + 1, 'auto', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
      from public.drafts where path like 'papers/%';
      known := known || private.names(paper);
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
    lateral (select case when x ? 'auto' then private.filled(x, news -> (x ->> 'id')) else x end) new (its);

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

drop function private.is_same(jsonb, jsonb), private.titles(jsonb);
