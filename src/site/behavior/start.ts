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
  // #members처럼 부분의 주소로 간다. 이때의 스크롤은 다음 장면에서야 알려지는데, 처음에는 그 장면이 늦어 follow가 읽는 사람의 스크롤로 본다.
  // 그래서 그 장면에서 자리와 초점이 그대로이면 한 번 더 간다. follow가 메뉴를 읽기 전이도록 먼저 걸어 둔다
  const enter = (url: string) => {
    const id = new URL(url).hash.slice(1);
    if (!parts.includes(id)) return;
    next(() => {
      next(() => { if (view.scrollY === y && doc.activeElement?.id === id) walk.go(id, true); });
      walk.go(id, true);
      const y = view.scrollY;
    });
  };
  // 열어 둔 채 주소의 # 뒤만 바꿨을 때. 뒤로, 앞으로 가기에서는 브라우저가 되돌린 자리에 두고(put이 옮기는 거리는 0) 메뉴 표시만 그 자리에 맞춘다
  const turn = (e: NavigateEvent) => {
    if (!e.hashChange) return;
    if (e.navigationType !== 'traverse') enter(e.destination.url);
    else next(() => walk.put(page, page.getBoundingClientRect().top));
  };

  // 가려 두는 시간이 지나 이미 보인 글은 다시 감추지 않는다: follow가 떠오르게 하려는 것을 바로 끝낸다
  const seen = all('[data-in]').filter((e) => view.getComputedStyle(e).opacity !== '0');
  const walk = follow(page, tell);
  try {
    seen.flatMap((e) => e.getAnimations()).forEach((move) => move.finish());
    const stop = themes(page);
    const [visit] = view.performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    button.addEventListener('click', toggle);
    page.addEventListener('click', press);
    view.navigation?.addEventListener('navigate', turn); // 없는 브라우저에서는 브라우저가 하는 대로 둔다
    const state = doc.documentElement.dataset;
    state.wait = 'ready'; // 여기까지 와야 시작한 것이다. 그 전에 다른 오류로 붙은 동작이 없는 모습은 뗀다
    delete state.plain;
    if (visit?.type !== 'reload' && visit?.type !== 'back_forward') enter(view.location.href); // 새로 고침과 뒤로 가기에서는 브라우저가 되돌린 자리에 둔다
    next(() => { delete state.wait; }); // enter가 옮긴 뒤라 메뉴 표시가 미끄러지지 않는다
    return () => {
      on = false;
      delete state.wait;
      walk.stop(); stop();
      button.removeEventListener('click', toggle); page.removeEventListener('click', press); view.navigation?.removeEventListener('navigate', turn);
    };
  } catch (e) { // 시작하지 못했으면 메뉴 표시를 처음대로 두고, 나머지는 layouts/Page.astro가 동작이 없는 모습으로 돌린다
    walk.stop();
    tell({ part: 0, loose: false });
    throw e;
  }
};
