-- 한 브라우저가 잇달아 보낸 것이 거꾸로 닿아도 나중에 보낸 것이 남게 한다. 앞의 것이 늦는 동안 창을 닫거나 다시 열면 바로잡을 창이 없다
alter table public.drafts add column sender uuid, add column turn bigint;
comment on column public.drafts.sender is '마지막으로 저장한 브라우저. 수정 화면이 적습니다.';
comment on column public.drafts.turn is '그 브라우저가 보낸 차례(보낸 때, ms). 이보다 앞의 것이 늦게 오면 받지 않습니다.';

create or replace function private.touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.path <> old.path then
      raise exception '항목의 자리(path)는 바꿀 수 없습니다.' using errcode = 'check_violation';
    end if;
    -- 다른 브라우저의 것은 나중에 닿은 것이 남는다. 두 열이 비어 있으면 견주지 않는다
    if old.sender = new.sender and old.turn > new.turn then
      return null;
    end if;
  end if;
  -- now()는 트랜잭션이 시작한 때라, 줄의 잠금을 기다리다 나중에 적은 것이 더 이르게 남을 수 있다
  new.updated_at := clock_timestamp();
  return new;
end
$$;
