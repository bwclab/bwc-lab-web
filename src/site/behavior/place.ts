// 방문 기록의 항목마다 보던 자리와 고른 것. 떠날 때 적어 두고, 새로 고치거나 새로 받은 문서로 돌아오면 되돌린다.
// 항목에 짧은 표를 붙이고(history.state.spot) sessionStorage에 그 표로 적는다. 새로 온 방문의 항목에는 표가 없다. layouts/Page.astro도 화면을 그리기 전에 같은 기록을 본다.
import type { Chosen } from './library.js';

/** 연구 실적의 목록에서 고른 것. 종류는 주소에 있다 */
export type Picked = Pick<Chosen, 'topic' | 'query' | 'all'>;
/** at, y: 읽던 것과 그것이 있던 창의 높이. 없으면 맨 위. part: 메뉴에 표시된 부분. inner: 팝업 안에서 내려간 만큼 */
interface Kept { at?: (string | number)[]; y?: number; part?: string; picked?: Picked; inner?: number }
/** 설 자리: 요소와 그것이 있을 창의 높이 */
export interface Spot { e: Element; y: number; part?: string }

const KEY = 'bwc-', RISES = '[data-in], .rise, .in';
const TOP = 70; // 구성원의 주소로 바로 열면 뒤의 페이지는 구성원 부분이 창의 이 높이에 있는 자리에 선다

/** page: 가장 바깥 요소(.bwc). picked(): 지금 목록에서 고른 것. 고른 것이 없으면 undefined */
export const places = (page: HTMLElement, picked: () => Picked | undefined) => {
  const doc = page.ownerDocument, view = doc.defaultView!, { history } = view, whole = doc.scrollingElement!, main = page.querySelector('main')!;
  const all = (q: string) => [...page.querySelectorAll<HTMLElement>(q)], top = (e: Element) => e.getBoundingClientRect().top;
  let mine: string | null = ''; // 지금 보이는 것이 속한 항목의 표. 주소가 먼저 바뀌고 화면이 아직이면 앞 항목의 것이다. 표를 붙이지 못했으면 '', 지금 항목의 것이 아니면 null

  // ---- 적기 ----
  /** 떠오르기 전이거나 떠오르는 중이어서 제자리보다 아래에 있는 만큼 */
  const lift = (e: Element | null | undefined): number => { const up = e?.closest(RISES); return up ? new view.DOMMatrixReadOnly(view.getComputedStyle(up).transform).m42 + lift(up.parentElement) : 0; };
  const sticks = (e: Element | null): boolean => !!e && e !== page && (view.getComputedStyle(e).position === 'sticky' || sticks(e.parentElement));
  /** 메뉴 줄 아래에서 온전히 보이는 첫 글의 요소 */
  const reading = () => {
    const low = page.querySelector('.top')!.getBoundingClientRect().bottom;
    let e: Element = main, y = Infinity;
    for (const x of main.querySelectorAll('*')) {
      if (![...x.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim()) || !x.getClientRects().length || x.closest('.pop, .live')) continue; // 지도 안의 이름은 새로 연 문서에 없다
      const at = top(x) - lift(x);
      if (at >= low && at < y && !sticks(x)) { e = x; y = at; }
    }
    return { e, y: e === main ? top(main) : y };
  };
  /** 다른 문서에서도 찾을 수 있게: 가장 가까운 id와 거기서부터의 순서 */
  const way = (e: Element) => {
    const steps: (string | number)[] = [];
    for (; !e.id && e !== main; e = e.parentElement!) steps.unshift([...e.parentElement!.children].indexOf(e));
    return [e.id, ...steps];
  };
  const find = ([id, ...steps]: (string | number)[]) => steps.reduce<Element>((e, i) => e.children[i as number] ?? e, (id && doc.getElementById(String(id))) || main);
  /** 스크롤 페이지의 메뉴에 표시된 부분의 id */
  const part = () => all('[data-part]')[Number(page.querySelector<HTMLElement>('.tabs')!.dataset.now)]?.id;
  /** 지금 보이는 것을 그 항목에 적는다. 맨 위이고 고른 것도 없으면 빈 글을 적는다: 기록이 없는 것과 달리 주소의 # 부분으로 가지 않는다 */
  const save = () => {
    if (!mine) return;
    const inner = page.querySelector('.pop')?.scrollTop || undefined, choice = picked(), kept: Kept = { inner, picked: choice };
    if (whole.scrollTop > 0) {
      const { e, y } = reading();
      Object.assign(kept, { at: way(e), y, part: part() });
    }
    try {
      view.sessionStorage.removeItem(KEY + mine); // 꽉 차서 적지 못하면 예전 것이 남지 않는다
      view.sessionStorage.setItem(KEY + mine, kept.at || inner || choice ? JSON.stringify(kept) : '');
    } catch { /* 저장소가 막혔거나 꽉 찼다 */ }
  };

  // ---- 되돌리기 ----
  /** 지금 항목의 기록. 맨 위였으면 '', 기록이 없으면 null */
  const kept = (): Kept | '' | null => {
    try { const text = view.sessionStorage.getItem(KEY + history.state?.spot); return text ? JSON.parse(text) as Kept : text as '' | null; } catch { return null; }
  };
  /** 지금 항목의 자리. 기록이 없으면 누른 카드가 있던 자리(travel.js의 left), 그것도 없으면 null. popup: 구성원의 주소이다 */
  const aim = (popup = false): Spot | null => {
    const now = kept(), left = history.state?.bwc?.left as { id: string; y: number } | null | undefined, card = left && !history.state.bwc.part && doc.getElementById(left.id);
    if (now && now.at) return { e: find(now.at), y: now.y!, part: now.part };
    if (now !== null) return { e: page, y: top(page) + whole.scrollTop };
    return popup ? { e: doc.getElementById('members')!, y: TOP } : card ? { e: card, y: left!.y } : null;
  };
  /** 창 안에 있는 것은 떠오르지 않고 바로 있다. 그 아래의 것은 그대로 두어 내려가면 떠오른다. follow보다 먼저 부른다 */
  const still = () => {
    all('[data-in]').forEach((e) => { if (top(e) < view.innerHeight) e.removeAttribute('data-in'); });
    all('.rise').forEach((e) => { e.style.animation = 'none'; });
    all('[data-turn]').forEach((e) => { e.dataset.turn = ''; });
  };
  /** 지금 항목의 것이 화면에 나왔다. 표가 없으면 붙인다: travel.js는 상태를 통째로 갈아 쓴다. ok: 아니면(그사이에 다른 항목으로 갔다) 적지 않는다 */
  const here = (ok = true) => {
    try { if (!history.state?.spot) history.replaceState({ bwc: history.state?.bwc, spot: Math.random().toString(36).slice(2, 10) }, ''); } catch { /* 짧은 동안 너무 자주 바꾸면 거절하는 브라우저 */ }
    mine = ok ? history.state?.spot ?? '' : null;
  };

  /** 화면이 주소보다 뒤처졌다: 뒤로 갔는데 그 페이지가 아직 나오지 않았다. 그동안에는 주소와 상태를 고치지 않는다(ways.ts) */
  const behind = () => (history.state?.spot ?? '') !== mine;

  const hidden = () => { if (doc.visibilityState === 'hidden') save(); }; // 휴대폰은 뒤에 둔 탭을 알리지 않고 버린다
  // 탭을 복제하면 떠난다는 신호 없이 지금까지의 기록만 넘어간다. 그래서 스크롤이 멈출 때에도 적는다(팝업 안에서도). 메뉴의 표시는 다음 장면에 바뀐다
  const rested = () => { view.requestAnimationFrame(save); };
  const ends = [[view, 'pagehide', save], [doc, 'visibilitychange', hidden], [view, 'scrollend', rested]] as const;
  for (const [on, kind, act] of ends) on.addEventListener(kind, act, true);
  return { save, lift, part, kept, aim, still, here, behind, stop() { for (const [on, kind, act] of ends) on.removeEventListener(kind, act, true); } };
};
