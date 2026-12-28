// 파란 테두리: 고치는 곳(spot)과 마우스가 있는 곳(over). 칸의 글이 화면의 어디인지 찾고, 고치는 곳이 보이게 스크롤한다. 모양은 style.css에 있다.
// 테두리는 .floor와 .pop의 끝에 있는 빈 상자(.frames, stage.tsx가 넣는다)에 들어간다: 메뉴 줄 아래에 깔리고, 페이지나 팝업과 함께 스크롤된다.
import type { Page } from '../../lab/pages.ts';
import type { RawContent } from '../../lab/types.ts';
import type { follow } from '../../site/behavior/follow.js';
import { HOME, placesOf, samePage, type Want } from './way.ts';

/** 페이지나 팝업 안에서의 자리. r: 모서리의 둥글기, up: 팝업 안에 있다 */
interface Box { x: number; y: number; w: number; h: number; r: number; up: boolean }
/** 지금의 것. page: 팝업 아래의 페이지, want: 고치는 칸 */
interface Now { page: Page; content: RawContent; editing: boolean; want: Want | null; walk: ReturnType<typeof follow> }

const PAD = 24; // 메뉴 줄과 창의 끝에서 적어도 이만큼 떨어진 곳에 보인다
const FAR = 900; // 이보다 먼 곳으로는 미끄러져 가지 않는다
const one = (q: string) => document.querySelector<HTMLElement>(q);

/** now(): 지금의 것. 아직 그리지 않았으면 null. name(path): 그 칸의 이름 */
export const frames = (now: () => Now | null, name: (path: string) => string | undefined) => {
  const make = (kind: string) => Object.assign(document.createElement('div'), { className: 'frame ' + kind });
  const spot = make('spot'), over = make('over'), label = over.appendChild(document.createElement('span'));
  let last: Box | null = null; // 고치는 곳의 테두리가 있는 자리
  let pressed: Element | null = null, under: HTMLElement | null = null; // 마지막으로 누른 곳, 마우스가 있는 곳
  let owed = false, quick = false; // 보이게 하는 일이 남았다. quick: 움직임 없이
  let y = 0, high = 0, page = HOME; // 고치는 곳의 높이, 창의 높이, 테두리를 맞춘 페이지
  let ends: { y: number; until: number } | null = null; // 부드럽게 가고 있는 스크롤의 끝
  let stay: { e: Element; y: number; until: number } | null = null; // 창의 모습이 바뀌는 동안 제자리에 둘 것
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** 메뉴 줄이 창의 위에 붙어 있을 때 그 아래 끝 */
  const edge = () => { const bar = one('.top')!; return bar.offsetHeight + parseFloat(getComputedStyle(bar).top); };
  /** 그 칸을 보여 주는 요소: 팝업이 떠 있으면 그 안의 것 먼저. 여럿이면 누른 것, 창에 보이는 것, 첫째의 차례 */
  const find = (path: string, content: RawContent) => {
    for (const at of placesOf(path, content)) {
      const drawn = [...document.querySelectorAll<HTMLElement>(at === 'members' ? '.roster' : `[data-edit="${CSS.escape(at)}"]`)].filter((e) => e.getClientRects().length);
      const up = drawn.filter((e) => e.closest('.pop')), all = up.length ? up : drawn;
      if (all.length) return all.find((e) => e === pressed) ?? all.find((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }) ?? all[0]!;
    }
    return null;
  };
  /** 움직이는 중이어도 다 움직인 뒤의 자리 */
  const place = (its: HTMLElement): Box => {
    const above = its.closest('.pop'), root = above ?? one('.floor');
    let x = 0, y = 0;
    for (let e: HTMLElement | null = its; e && e !== root; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y, w: its.offsetWidth, h: its.offsetHeight, r: parseFloat(getComputedStyle(its).borderRadius) || 0, up: Boolean(above) };
  };

  /** WebKit은 바쁘면 부드러운 스크롤을 도중에 그만둔다. 멈췄는데 아직 끝이 아니면 바로 간다 */
  const arrive = (way: typeof ends, was = -1) => { setTimeout(() => {
    if (!way || ends !== way) return;
    if (scrollY !== was) arrive(way, scrollY); else if (Math.abs(was - way.y) > 1) scrollTo({ top: way.y, behavior: 'instant' });
  }, 150); };
  const reveal = (at: Box) => {
    const slow = !quick && !calm(), behavior = slow ? 'smooth' : 'instant';
    if (at.up) {
      const box = one('.pop')!, high = box.clientHeight, top = at.y - box.scrollTop;
      if (top < PAD || top + at.h > high - PAD) box.scrollTo({ top: at.y - Math.max(PAD, (high - at.h) / 2), behavior });
      return;
    }
    const low = edge(), t = performance.now(), from = ends && t < ends.until ? ends.y : scrollY; // 가는 도중이면 그 끝에서부터 잰다
    const top = one('.floor')!.getBoundingClientRect().top + scrollY + at.y - from;
    if (top >= low + PAD && top + at.h <= innerHeight - PAD) return;
    const to = Math.max(0, Math.min(from + top - low - Math.max(PAD, (innerHeight - low - at.h) / 2), document.scrollingElement!.scrollHeight - innerHeight));
    ends = slow ? { y: to, until: t + 900 } : null;
    scrollTo({ top: to, behavior });
    arrive(ends);
  };
  const lay = (e: HTMLElement, at: Box | null, was: Box | null) => {
    const box = at && one(at.up ? '.pop > .frames' : '.floor > .frames');
    if (!box) { e.remove(); return; }
    const glides = was?.up === at.up;
    if (glides && e.parentNode !== box) { box.append(e); void e.offsetWidth; } // 페이지가 바뀌었어도 있던 자리에서 미끄러져 간다
    e.style.transition = glides && Math.abs(at.y - was.y) > FAR ? 'none' : '';
    e.style.transform = `translate(${at.x}px, ${at.y}px)`;
    e.style.width = at.w + 'px';
    e.style.height = at.h + 'px';
    e.style.setProperty('--r', at.r + 'px');
    if (e.parentNode !== box) box.append(e);
  };

  const watched = new WeakSet<Element>(), sizes = new ResizeObserver(() => measure());
  /** 테두리를 지금 자리에 맞추고, 고치는 곳이 옮겨 갔으면 보이게 한다 */
  const measure = () => {
    const its = now(), floor = one('.floor');
    if (!its || !floor) return;
    for (const e of [floor, one('.panel')]) if (e && !watched.has(e)) { watched.add(e); sizes.observe(e); }
    if (stay?.e.isConnected && performance.now() < stay.until) {
      // 낮은 데 있던 것은 메뉴 줄 아래로 올린다. 새 창에는 페이지가 덜 보일 수 있다
      const low = edge();
      its.walk.put(stay.e, stay.y > low + Math.min(180, (innerHeight - low) * .35) ? low + 8 : stay.y);
    }
    const part = its.editing && its.want ? find(its.want.path, its.content) : null, hover = its.editing && under?.isConnected && under !== part ? under : null, at = part && place(part);
    if (at) {
      // 사람이 다른 페이지로 옮겨 갔으면 간 자리에 둔다
      if (owed || (samePage(page, its.page) && Math.abs(at.y - y) > 1)) { reveal(at); owed = quick = false; }
      y = at.y;
    }
    if (!samePage(page, its.page)) ends = null;
    page = its.page;
    lay(over, hover && place(hover), null);
    if (hover) {
      const its = name(hover.dataset.edit!) ?? '';
      if (label.textContent !== its) label.textContent = its; // 같은 글을 다시 적어도 페이지가 바뀐 것이 되어(stage.tsx의 관찰자) 여기로 끝없이 돌아온다
      label.hidden = !its;
    }
    lay(spot, at, last);
    last = at;
  };
  return {
    measure, edge, find,
    /** 다음에 맞출 때 보이게 한다 */
    owe(now = false) { owed = true; quick ||= now; },
    /** 가고 있던 스크롤은 잊는다 */
    halt() { ends = null; },
    press(e: Element | null) { pressed = e; },
    point(e: HTMLElement | null) { if (e !== under) { under = e; measure(); } },
    /** 창의 높이가 바뀌었다. 낮아졌으면 고치는 곳이 가리지 않게 한다 */
    room(now: number) { if (now < high) { owed = quick = true; } high = now; },
    /** 창의 모습이 바뀌는 0.6초 동안 읽던 것을 제자리에 둔다 */
    keep(at: { e: Element; y: number } | null) { stay = at && { ...at, until: performance.now() + 600 }; },
  };
};
