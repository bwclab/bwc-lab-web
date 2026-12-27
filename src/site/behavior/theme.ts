// 밝은 테마와 다크 테마. 지금 테마는 <html data-theme>에 있고, 고른 것은 브라우저에 기억한다.
// 화면이 그려지기 전에 테마를 붙이는 것은 layouts/Page.astro의 짧은 스크립트다.
import type { travel } from './travel.js';

const KEY = 'bwc-theme';
type Theme = 'light' | 'dark';

const remember = (theme: Theme) => { try { localStorage.setItem(KEY, theme); } catch { /* 저장소를 쓸 수 없는 브라우저 */ } };
const remembered = (): Theme | null => { try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch { return null; } };

/** trip: travel이 돌려준 것. 새 색이 한꺼번에 떠오르게 한다(motion.css). 움직임을 줄인 설정과 그것을 그리지 못하는 브라우저에서는 바로 바뀐다 */
export const themes = (page: HTMLElement, trip: ReturnType<typeof travel>) => {
  const root = page.ownerDocument.documentElement, view = page.ownerDocument.defaultView!, lamp = page.querySelector<HTMLElement>('.lamp')!;
  const now = (): Theme => (root.dataset.theme === 'dark' ? 'dark' : 'light');
  const other = (): Theme => (now() === 'dark' ? 'light' : 'dark');
  const say = () => lamp.setAttribute('aria-checked', String(now() === 'dark'));
  const show = (theme: Theme) => {
    if (theme === now()) return;
    root.dataset.going = 'now'; // 토글만 움직이고 색은 바로 바뀐다(base.css)
    root.dataset.theme = theme;
    say();
    void root.offsetHeight; // 새 색이 자리 잡은 뒤에 표시를 뗀다
    delete root.dataset.going;
  };
  // 무엇으로 바꿀지는 바꾸는 순간에 정한다: 연달아 세 번 누르면 세 번 바뀐다
  const press = () => {
    if (!trip.moves) { show(other()); remember(now()); return; }
    trip.fade((done: () => void) => { root.dataset.theme = other(); say(); remember(now()); done(); });
  };
  // 뒤로 가기로 되살아난 페이지는 떠날 때의 테마를 갖고 있다
  const back = (e: PageTransitionEvent) => { const theme = e.persisted && remembered(); if (theme) show(theme); };

  const stop = () => { lamp.removeEventListener('click', press); view.removeEventListener('pageshow', back); };

  say();
  try {
    lamp.addEventListener('click', press);
    view.addEventListener('pageshow', back);
  } catch (e) { stop(); throw e; }
  return stop;
};
