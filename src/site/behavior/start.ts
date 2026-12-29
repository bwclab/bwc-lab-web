// 완성된 HTML에 동작을 붙인다: 스크롤을 따라가는 메뉴 표시, 휴대폰의 메뉴 버튼, 테마, 사이트 안의 링크(ways.ts), 구성원의 팝업, 논문 고르기.
// 상태는 속성으로만 바꾸고 모양은 styles/가 정한다. 자바스크립트가 없으면 링크는 브라우저가 하는 대로 움직인다.
import { kindIn } from '../paths.ts';
import { follow } from './follow.js';
import { themes } from './theme.ts';
import { places, type Spot } from './place.ts';
import { travel } from './travel.js';
import { keep, ways } from './ways.ts';

/** 수정 화면이 주는 것. store: 다른 페이지의 HTML을 받는 대신 그 자리에서 그린다. soft(): 지금은 팝업이 초점을 가져가지 않는다 */
export interface Own { store: ReturnType<typeof keep>; soft(): boolean }
const RING = 5; // 초점선이 요소의 밖으로 나가는 만큼(base.css의 :focus-visible)
/** page: 가장 바깥 요소(.bwc). 돌려주는 것의 stop은 붙인 것을 모두 뗀다. 나머지는 수정 화면이 쓴다 */
export const start = (page: HTMLElement, own?: Own) => {
  const doc = page.ownerDocument, view = doc.defaultView!;
  const all = (q: string) => [...page.querySelectorAll<HTMLElement>(q)];
  const store = own?.store ?? (page.querySelector('.lost') ? null : keep(page)); // 없는 주소의 화면(LostPage.tsx)에서는 모든 링크를 브라우저가 연다. 주소는 있는 페이지의 것처럼 생겼을 수 있어 문서를 본다
  const button = page.querySelector<HTMLElement>('button.menu')!, menu = page.querySelector<HTMLElement>('nav.menu')!;

  const fresh = { part: 0, loose: false };
  let told = fresh; // follow가 마지막으로 알려 준 것
  /** 메뉴의 순서와 부분([data-part])의 순서가 같다. 세부 페이지에는 부분이 없고, 그 페이지가 속한 메뉴가 HTML에 표시되어 있다 */
  const mark = () => {
    if (!page.querySelector('[data-part]')) return;
    all('.tabs').forEach((e) => { e.dataset.now = String(told.part); });
    for (const q of ['.tab', 'nav.menu a']) all(q).forEach((e, i) => e.setAttribute('aria-current', String(i === told.part)));
  };
  const tell = (now: typeof fresh) => {
    told = now;
    all('.top, main').forEach((e) => { e.dataset.loose = now.loose ? 'yes' : 'no'; });
    mark();
  };
  const open = (yes: boolean) => {
    menu.hidden = !yes;
    button.setAttribute('aria-expanded', String(yes));
    button.setAttribute('aria-label', (yes ? button.dataset.closeLabel : button.dataset.openLabel) ?? '');
  };
  const toggle = () => open(Boolean(menu.hidden));
  let on = true; // 떼고 나면 예약해 둔 것도 하지 않는다
  const next = (act: () => void) => { view.requestAnimationFrame(() => { if (on) act(); }); };
  // 키보드로 옮긴 초점이 펼친 메뉴나 메뉴 줄에 가리지 않게 한다. 다음 장면은 브라우저가 초점을 옮기고 스크롤한 뒤이고 아직 그리기 전이다
  const keyed = ({ key }: KeyboardEvent) => {
    const was = doc.activeElement;
    if (key === 'Escape' && !menu.hidden) {
      open(false);
      if (menu.contains(was)) button.focus({ preventScroll: true });
    }
    if (/^(Tab|Arrow(Left|Right)|Home|End)$/.test(key)) next(() => {
      const now = doc.activeElement as HTMLElement | null, bar = page.querySelector('.top')!;
      if (!now || now === was || bar.contains(now)) return;
      open(false);
      const low = bar.getBoundingClientRect().bottom;
      // 팝업은 메뉴 줄보다 위에 뜬다. tabIndex가 -1인 것(메뉴의 부분, 제목)에는 그사이에 누른 링크가 초점을 두었고 자리도 정했다
      if (top(now) >= low || now.tabIndex < 0 || now.closest('dialog')) return;
      const card = now.matches('.into') && now.offsetParent; // 초점선이 카드를 두른다. 창에 다 들어오지 않는 카드이면 링크만 보인다
      const e = card && low + card.clientHeight + 2 * RING < view.innerHeight ? card : now;
      walk.put(e, low + RING + spots.lift(e));
    });
  };
  // 주소의 # 뒤가 가리키는 곳: 메뉴의 부분, 영상, 주제의 카드
  const asked = (url: string) => { const e = doc.getElementById(new URL(url).hash.slice(1)); return e?.matches('[data-part], #videos, .door') ? e : null; };
  const whole = doc.scrollingElement as HTMLElement, end = () => whole.scrollHeight - whole.clientHeight;
  const top = (e: Element) => e.getBoundingClientRect().top - spots.lift(e); // 떠오르기 전이어서 제자리보다 아래에 있는 만큼은 뺀다
  const room = (e: Element) => parseFloat(view.getComputedStyle(e).scrollMarginTop); // 그곳의 주소로 갔을 때 창의 위에서 떨어질 거리
  // 그 높이에 있는지. 거기까지 갈 수 없으면 페이지의 맨 위나 맨 끝이다
  const placed = (e: Element, y: number) => Math.abs(whole.scrollTop - Math.max(0, Math.min(whole.scrollTop + top(e) - y, end()))) < 2;
  const put = ({ e, y, part }: Spot) => {
    walk.put(e, y + spots.lift(e));
    // 메뉴를 눌러 간 부분은 창의 위까지 오지 못해도 표시되어 있었다
    const to = part && all('[data-part]')[told.part]?.id !== part && doc.getElementById(part);
    if (to && placed(to, room(to))) walk.go(to.id, true);
  };
  // 그 자리에 선다. 다음 장면과, 글꼴이 와서 글의 높이가 달라진 뒤와, HTML을 다 받은 뒤에, 방문자가 움직이지 않았으면(초점과 자리가 그대로) 다시 맞춘다.
  // 스크롤은 다음 장면에서야 알려지는데 처음에는 그 장면이 늦어 follow가 읽는 사람의 스크롤로 본다. follow가 메뉴를 읽기 전이도록 먼저 걸어 둔다
  const settle = (spot: Spot, move = () => put(spot)) => {
    let y = 0, held: Element | null = null;
    const go = () => { move(); y = whole.scrollTop; held = doc.activeElement; };
    const again = () => { if (spot.e.isConnected && doc.activeElement === held && (placed(spot.e, spot.y) || Math.abs(whole.scrollTop - Math.min(y, end())) < 2)) go(); };
    whole.style.overflowAnchor = 'none'; // 글의 높이가 달라질 때 브라우저가 스스로 옮기면 방문자가 움직인 것과 가릴 수 없다
    next(again);
    go();
    doc.fonts.ready.then(() => { if (on) again(); whole.style.overflowAnchor = ''; });
    if (doc.readyState !== 'complete') view.addEventListener('load', () => next(again), { once: true });
  };
  // #members나 #topic-otfs처럼 그곳의 주소로 간다. 영상과 카드는 메뉴의 부분이 아니므로 자리만 옮긴다
  const enter = (e: HTMLElement) => next(() => settle({ e, y: room(e) }, e.matches('[data-part]') ? () => walk.go(e.id, true) : undefined));
  // 열어 둔 채 다른 항목으로 갔다: 그 항목을 떠날 때의 자리, 없으면 주소의 # 뒤가 가리키는 곳. 둘 다 없으면, 보던 적이 있는 항목은 맨 위이고 방금 쓴 주소는 그대로 둔다
  const stand = (popup = false) => {
    const spot = spots.aim(popup), to = asked(view.location.href);
    if (spot) settle(spot); else if (to) enter(to); else if (view.history.state?.spot) walk.rise();
  };

  // 옮겨 다니지 않는 화면의 travel: 테마의 움직임만 남는다. 주소의 # 뒤만 바뀌었을 때 travel이 페이지를 옮기지 않게 먼저 받는다
  const stay = () => {
    const ear = new view.AbortController();
    view.addEventListener('popstate', (e) => e.stopImmediatePropagation(), { signal: ear.signal });
    const trip = travel(page, walk, () => {}, () => ({ view: '', door: '', who: '' }));
    return { ...trip, stop() { ear.abort(); trip.stop(); } };
  };

  const state = doc.documentElement.dataset, was = state.wait ?? state.plain;
  let way: ReturnType<typeof ways> | undefined;
  const spots = places(page, () => way?.body.picked());
  // 글이 보이는 동안 이미 쓰고 있었으면 그 자리를 지킨다. 구성원의 주소는 늘 팝업이 뜨고, 처음이면 뒤의 페이지가 구성원 부분에 선다
  const popup = Boolean(page.querySelector('.pop[open]')), kept = was === 'used' ? null : spots.kept(), spot = kept === '' || (was === 'used' && !popup) ? null : spots.aim(popup);
  if (spot && (kept || !popup)) { // 떠날 때의 자리로 돌아왔다. follow는 만들어질 때 창 안의 것을 떠오르게 하므로 그 전에 선다
    view.scrollBy({ top: top(spot.e) - spot.y, behavior: 'instant' });
    spots.still();
  }
  // 이미 보이는 글은 떠오르게 하지 않는다: 늦게 시작하면 보이던 것이 다시 사라진다
  all('[data-in]').filter((e) => view.getComputedStyle(e).opacity !== '0').forEach((e) => e.removeAttribute('data-in'));
  tell(fresh); // follow는 메뉴가 처음 모습이라고 본다. 뗐다가 다시 붙일 때는 아닐 수 있다
  const walk = follow(page, tell);
  const ends = [spots.stop]; // 아래에서 붙인 것을 떼는 함수들
  let seen: IntersectionObserver | undefined;
  const off = () => {
    on = false;
    ends.forEach((end) => end());
    walk.stop(); seen?.disconnect();
    button.removeEventListener('click', toggle);
    doc.removeEventListener('keydown', keyed, true);
  };
  try {
    way = store ? ways(page, walk, store, () => open(false), mark, spots, stand, own?.soft) : undefined;
    const trip = way?.trip ?? stay();
    ends.push(way?.stop ?? trip.stop);
    ends.push(themes(page, trip));
    button.addEventListener('click', toggle);
    doc.addEventListener('keydown', keyed, true); // 방향키는 받는 쪽이 그 자리에서 초점을 옮기므로 그보다 먼저 받는다
    spots.here(); // 아래에서 주소를 고칠 수 있으므로 먼저 한다
    way?.begin(kept ? kept.inner : 0); // 팝업이 열린 채로 시작하면 초점이 정해진다. 아래에서 그것을 읽으므로 먼저 한다
    const to = asked(view.location.href), active = doc.activeElement as HTMLElement;
    // 늦게 시작할 때 제자리에 둘 것: 내용에서 초점을 두고 온전히 보고 있던 것, 없으면 읽던 곳. 팝업은 창에 붙어 있어 기준이 되지 못한다
    const { top: y, bottom } = active.getBoundingClientRect(), held = page.querySelector('main')!.contains(active) && !active.closest('.pop') && y >= Math.max(0, page.querySelector('.top')!.getBoundingClientRect().bottom) && bottom <= view.innerHeight;
    const at = 'plain' in state && (held ? { e: active, y } : walk.reading());
    way?.body.choose(kindIn(view.location.search), kept ? kept.picked ?? {} : undefined); // 연구 실적의 전체 목록
    state.wait = 'ready'; // 여기까지 와야 시작한 것이다. 동작이 없는 모습은 이제 뗀다. 메뉴가 접혀도 읽던 글은 제자리에 둔다
    delete state.plain;
    if (spot) settle(spots.aim(popup)!); // 논문을 고르기 전에 찾은 것은 다른 논문일 수 있다
    else if (at) walk.put(at.e, at.y);
    if (to && !spot && (was === 'part' || was === 'link')) enter(to); // 그 부분의 주소로 열었거나, 글이 보이는 동안 그 부분의 링크를 눌렀다
    else if (was === 'used') { // 브라우저는 HTML을 다 받은 뒤에야 주소의 부분으로 옮기고 초점을 준다. 방문자가 쓰던 자리와 초점으로 되돌린다
      const y = whole.scrollTop, before = menu.contains(active) ? button : active;
      next(() => {
        if (to && placed(to, room(to))) whole.scrollTo({ top: y, behavior: 'instant' });
        if (doc.activeElement !== before) { (doc.activeElement as HTMLElement).blur(); before.focus({ preventScroll: true }); }
      });
    }
    // enter가 옮긴 장면에서 메뉴 표시를 맞추고, follow가 떠오르게 할 것을 안 뒤에 뗀다. 먼저 떼면 글이 다 보였다가 사라진 뒤에 떠오른다
    next(() => {
      walk.read();
      try { // 이 관찰자는 follow의 것과 같은 때에 그다음으로 불린다
        seen = new view.IntersectionObserver(() => { seen!.disconnect(); if (on) delete state.wait; });
        seen.observe(page);
      } catch { delete state.wait; } // 관찰자가 없는 브라우저
    });
    return { stop() { if (on) { off(); delete state.wait; } }, walk, body: way?.body, save: spots.save };
  } catch (e) { // 시작하지 못했으면 걸어 둔 것을 떼고 메뉴 표시를 처음대로 둔다. 나머지는 layouts/Page.astro가 동작이 없는 모습으로 돌린다
    off();
    tell(fresh);
    if (state.wait === 'ready') state.wait = was ?? ''; // 시작했다고 표시한 뒤이면 되돌린다. 그대로 두면 Page.astro가 지나친다
    throw e;
  }
};
