// 로그인한 사람의 저장소를 하나만 열어 둔다. 언제 열고 닫는지는 모두 여기에서 정하고, 화면(Admin.tsx)은 보여 주기만 한다.
import type { createLogin, State } from './login.ts';
import type { createStore } from './store.ts';
import type { Store } from './types.ts';

type Login = Pick<ReturnType<typeof createLogin>, 'get' | 'subscribe' | 'leave'>;
type Opened = ReturnType<typeof createStore>;
/** in은 내용까지 온 것이다. 그 전에는 loading이나 late. leaving: 로그아웃하고 있어 고칠 수 없다 */
export type Shown = Exclude<State, { at: 'in' }> | { at: 'in'; email: string; store: Store; leaving: boolean };

const ASK = '저장하지 못한 변경이 있습니다. 그래도 로그아웃하시겠습니까?', LOST = '저장하지 못한 변경이 사라졌습니다.', STAYED = '로그아웃하지 못했습니다. 잠시 후 다시 시도하세요.';
/** 바뀐 화면이 나온 뒤에 알린다 */
export const say = (text: string) => setTimeout(() => alert(text), 0);

/** make: 새 저장소를 만든다. 여는 것과 닫는 것은 여기에서 한다 */
export const createDesk = (login: Login, make: () => Opened) => {
  let shown: Shown = { at: 'loading' };
  /** away: 로그인이 풀렸는데 저장하지 못한 것이 있어 두었다, moving: 다른 사람이 되어 남은 것을 저장하고 있다, leaving: 로그아웃하고 있다, given: 사람이 남은 것을 버리기로 했다 */
  let mine: { email: string; store: Opened; away?: boolean; moving?: boolean; leaving?: boolean; given?: boolean } | null = null;
  const heard = new Set<() => void>();

  const tell = () => {
    const its = login.get(), state = its.at === 'in' && mine?.email === its.email ? mine.store.get() : null;
    const next: Shown = its.at !== 'in' ? its : mine && state?.content ? { at: 'in', email: its.email, store: mine.store, leaving: Boolean(mine.leaving) } : { at: state?.status === 'late' ? 'late' : 'loading' };
    if (next.at === shown.at && (next.at !== 'in' || (shown.at === 'in' && next.store === shown.store && next.leaving === shown.leaving))) return;
    shown = next;
    heard.forEach((f) => f());
  };
  /** 앞의 저장소를 닫고 다음 사람의 것을 연다. 화면이 먼저 손을 뗀다. lost: 앞의 저장소에 저장하지 못한 것이 있다 */
  const turn = (email: string | null, lost = false) => {
    const old = mine;
    mine = email === null ? null : { email, store: make() };
    tell();
    old?.store.close();
    mine?.store.subscribe(look);
    mine?.store.open();
    if (lost) say(LOST);
  };
  const isOther = (its: NonNullable<typeof mine>) => { const now = login.get(); return now.at === 'in' && now.email !== its.email; };
  /** 다른 사람이 되었다. 초안은 함께 고치는 것이라 새 로그인으로 남은 것을 저장한다 */
  const move = async (its: NonNullable<typeof mine>) => {
    its.moving = true;
    const done = await its.store.settle();
    its.moving = false;
    const now = login.get();
    if (mine === its && now.at === 'in' && isOther(its)) turn(now.email, !done); else look();
  };
  /** 로그인이나 저장소가 달라질 때마다 부른다 */
  const look = () => {
    const now = login.get();
    if (!mine) { if (now.at === 'in') return turn(now.email); return tell(); }
    // left: 기다릴 것이 있다. 반영하고 있는 것도 든다
    const left = /^(saving|error|long)$/.test(mine.store.get().status);
    if (now.at === 'no') return turn(null, left && mine.store.isLeft() && !mine.given);
    if (now.at === 'out' || now.at === 'failed') {
      if (!left || mine.given) return turn(null);
      mine.away = true;
    }
    if (now.at === 'in' && isOther(mine)) {
      if (!left) return turn(now.email);
      if (!mine.moving) void move(mine);
    } else if (now.at === 'in' && mine.away) {
      mine.away = false;
      mine.store.wake();
    }
    tell();
  };
  login.subscribe(look);
  look();

  return {
    get: () => shown,
    subscribe: (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; },
    /** 남은 것을 저장하고 로그아웃한다. 저장하지 못한 것이 있으면 묻는다 */
    async leave() {
      const its = mine;
      if (!its || its.leaving) return;
      its.leaving = true;
      tell();
      try {
        const done = await its.store.settle();
        if (mine !== its || isOther(its) || (!done && !confirm(ASK))) return;
        its.given = !done;
        await login.leave().catch(() => {}); // 나갔는지는 로그인의 상태로 안다
        look();
        if (mine === its && login.get().at === 'in' && !isOther(its)) say(STAYED);
      } finally {
        its.leaving = its.given = false;
        tell();
      }
    },
  };
};
