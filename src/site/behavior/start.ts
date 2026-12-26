// 완성된 HTML에 동작을 붙인다: 스크롤을 따라가는 메뉴 표시, 메뉴를 누르면 그 부분으로 가는 것, 휴대폰의 메뉴 버튼, 테마.
// 상태는 속성으로만 바꾸고 모양은 styles/가 정한다. 자바스크립트가 없으면 링크는 브라우저가 하는 대로 움직인다.
import { follow } from './follow.js';
import { themes } from './theme.ts';

/** page: 가장 바깥 요소(.bwc). 돌려주는 함수는 붙인 것을 모두 뗀다 */
export const start = (page: HTMLElement) => {
  const doc = page.ownerDocument, view = doc.defaultView!;
  const all = (q: string) => [...page.querySelectorAll<HTMLElement>(q)];
  const parts = all('[data-part]').map((e) => e.id);
  const button = page.querySelector<HTMLElement>('button.menu')!, menu = page.querySelector<HTMLElement>('nav.menu')!;

  const tell = ({ part, loose }: { part: number; loose: boolean }) => {
    all('.top, main').forEach((e) => { e.dataset.loose = loose ? 'yes' : 'no'; });
    all('.tabs').forEach((e) => { e.dataset.now = String(part); });
    all('.tab, nav.menu a').forEach((e) => e.setAttribute('aria-current', String(e.getAttribute('href') === '#' + parts[part])));
  };
  const open = (yes: boolean) => {
    menu.hidden = !yes;
    button.setAttribute('aria-expanded', String(yes));
    button.setAttribute('aria-label', (yes ? button.dataset.closeLabel : button.dataset.openLabel) ?? '');
  };
  const toggle = () => open(Boolean(menu.hidden));
  const press = (e: MouseEvent) => {
    const link = (e.target as Element).closest<HTMLElement>('.tab, nav.menu a'), id = link?.getAttribute('href')?.slice(1);
    if (!id || !parts.includes(id) || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // 새 탭으로 여는 것은 브라우저에 맡긴다
    e.preventDefault();
    open(false);
    walk.go(id);
  };
  let on = true; // 떼고 나면 예약해 둔 것도 하지 않는다
  const next = (act: () => void) => { view.requestAnimationFrame(() => { if (on) act(); }); };
  const asked = (url: string) => { const id = new URL(url).hash.slice(1); return parts.includes(id) ? doc.getElementById(id) : null; };
  const whole = doc.scrollingElement!, end = () => whole.scrollHeight - whole.clientHeight;
  // 그 부분으로 갔을 때의 자리에 있는지: 제목이 메뉴 줄 아래에 있거나, 거기까지 갈 수 없어 페이지의 맨 위나 맨 끝이다
  const placed = (e: HTMLElement) => {
    const y = whole.scrollTop + e.getBoundingClientRect().top - parseFloat(view.getComputedStyle(e).scrollMarginTop);
    return Math.abs(whole.scrollTop - Math.max(0, Math.min(y, end()))) < 2;
  };
  // #members처럼 부분의 주소로 간다. 다음 장면과, 글꼴이 와서 글의 높이가 달라진 뒤에, 방문자가 움직이지 않았으면(초점과 자리가 그대로) 다시 맞춘다.
  // 스크롤은 다음 장면에서야 알려지는데 처음에는 그 장면이 늦어 follow가 읽는 사람의 스크롤로 본다. follow가 메뉴를 읽기 전이도록 먼저 걸어 둔다
  const enter = (e: HTMLElement) => next(() => {
    let y = 0;
    const go = () => { walk.go(e.id, true); y = whole.scrollTop; };
    const again = () => { if (doc.activeElement === e && (placed(e) || Math.abs(whole.scrollTop - Math.min(y, end())) < 2)) go(); };
    next(again);
    go();
    doc.fonts.ready.then(() => next(again));
  });
  // 열어 둔 채 주소의 # 뒤만 바꿨을 때. 뒤로, 앞으로 가기에서는 브라우저가 되돌린 자리에 둔다. 그곳이 그 부분의 자리이면 그 부분을,
  // 아니면 그 자리에서 읽는 부분을 메뉴에 표시한다(put이 옮기는 거리는 0)
  const turn = (e: NavigateEvent) => {
    if (!e.hashChange) return;
    const to = asked(e.destination.url);
    if (e.navigationType !== 'traverse') { if (to) enter(to); return; }
    next(() => { if (to && doc.activeElement === to && placed(to)) walk.go(to.id, true); else walk.put(page, page.getBoundingClientRect().top); });
  };

  // 이미 보이는 글은 떠오르게 하지 않는다: 늦게 시작하면 보이던 것이 다시 사라진다
  all('[data-in]').filter((e) => view.getComputedStyle(e).opacity !== '0').forEach((e) => e.removeAttribute('data-in'));
  const walk = follow(page, tell);
  let stop = () => {};
  const off = () => {
    on = false;
    walk.stop(); stop();
    button.removeEventListener('click', toggle); page.removeEventListener('click', press); view.navigation?.removeEventListener('navigate', turn);
  };
  try {
    stop = themes(page);
    button.addEventListener('click', toggle);
    page.addEventListener('click', press);
    view.navigation?.addEventListener('navigate', turn); // 없는 브라우저에서는 브라우저가 하는 대로 둔다
    const state = doc.documentElement.dataset, to = asked(view.location.href), mark = state.wait ?? state.plain, active = doc.activeElement as HTMLElement, at = 'plain' in state && walk.reading();
    state.wait = 'ready'; // 여기까지 와야 시작한 것이다. 동작이 없는 모습은 이제 뗀다. 메뉴가 접혀도 읽던 글은 제자리에 둔다
    delete state.plain;
    if (at) walk.put(at.e, at.y);
    if (to && (mark === 'part' || mark === 'link')) enter(to); // 그 부분의 주소로 열었거나, 글이 보이는 동안 그 부분의 링크를 눌렀다
    else if (mark === 'used') { // 브라우저는 HTML을 다 받은 뒤에야 주소의 부분으로 옮기고 초점을 준다. 방문자가 쓰던 자리와 초점으로 되돌린다
      const y = whole.scrollTop, was = menu.contains(active) ? button : active;
      next(() => {
        if (to && placed(to)) whole.scrollTo({ top: y, behavior: 'instant' });
        if (doc.activeElement !== was) { (doc.activeElement as HTMLElement).blur(); was.focus({ preventScroll: true }); }
      });
    }
    // enter가 옮기거나 브라우저가 자리를 되돌린 장면에서 메뉴 표시를 맞추고, follow가 떠오르게 할 것을 안 뒤에 뗀다. 먼저 떼면 글이 다 보였다가 사라진 뒤에 떠오른다
    next(() => {
      walk.read();
      try { // 이 관찰자는 follow의 것과 같은 때에 그다음으로 불린다
        const seen = new view.IntersectionObserver(() => { seen.disconnect(); delete state.wait; });
        seen.observe(page);
      } catch { delete state.wait; } // 관찰자가 없는 브라우저
    });
    return () => { off(); delete state.wait; };
  } catch (e) { // 시작하지 못했으면 걸어 둔 것을 떼고 메뉴 표시를 처음대로 둔다. 나머지는 layouts/Page.astro가 동작이 없는 모습으로 돌린다
    off();
    tell({ part: 0, loose: false });
    throw e;
  }
};
