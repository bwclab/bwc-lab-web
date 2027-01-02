// 사이트 안의 링크를 누르면 일어나는 일. 그 주소의 HTML(pages.ts)로 <main>의 안을 바꾸고 주소를 고친다. 움직임과 방문 기록은 travel.js가 맡고, 여기서는 그 앞뒤를 맞춘다.
// 무엇을 보여 줄지는 늘 주소에서 읽는다. 기록의 상태(history.state.bwc)에서 읽는 것은 주소로 알 수 없는 것뿐이다: 누를 때 보던 자리(left), 연 부분(from), 간 부분(part), 눌러서 연 팝업인지(who). 보던 자리와 목록에서 고른 것은 place.ts가 따로 적는다.
import type { Page } from '../../lab/pages.ts';
import { kindIn, pageAt, paths } from '../paths.ts';
import { choose } from './choose.ts';
import { counter, viewOf } from './count.ts';
import type { follow } from './follow.js';
import { heading } from './heading.ts';
import { watch } from './held.ts';
import type { Chosen } from './library.js';
import { chart, type Seen } from './map.ts';
import { members } from './members.ts';
import { pages } from './pages.ts';
import type { places } from './place.ts';
import { travel } from './travel.js';
import { words } from './words.ts';

const PATIENCE = 1000; // HTML이 이보다 늦으면 브라우저에 맡긴다

/** 보여 줄 것. view: 세부 페이지, 스크롤 페이지는 ''. door: 스크롤 페이지에서 그 페이지로 가는 것의 id. from: 주제를 연 부분의 id. left: 이 페이지를 열 때 누른 것의 id와 그 창의 높이. who: 팝업에 나온 사람의 id */
interface Sight { view: string; door: string; id?: string; kind?: string; from?: string; left?: { id: string; y: number }; who?: string }

/** 주소가 가리키는 것. 이 사이트의 페이지가 아니면 null */
const sightOf = ({ pathname, search }: { pathname: string; search: string }) => {
  const found = pageAt(pathname);
  if (!found) return null;
  const { lang, page } = found, kind = page.view === 'publications' ? kindIn(search) : '';
  const sight: Sight = page.view === 'member' ? { view: '', door: '', who: page.id } : page.view === 'home' ? { view: '', door: '' }
    : page.view === 'topic' ? { view: 'topic', id: page.id, door: 'topic-' + page.id } : { view: page.view, kind, door: 'to-' + (page.view === 'professor' ? 'professor' : kind || 'all') };
  return { lang, page, sight, path: paths.of(lang, page.view === 'member' ? { view: 'home' } : page) }; // path: 받을 HTML. 팝업은 스크롤 페이지에 있다
};

/** 받은 HTML을 두는 곳. 지금 문서의 HTML도 넣으므로 동작을 붙이기 전에 부른다 */
export const keep = (page: HTMLElement) => pages(page, sightOf(page.ownerDocument.defaultView!.location)?.path ?? '');
/**
 * page: 가장 바깥 요소(.bwc). walk: follow가 돌려준 것. store: keep이 돌려준 것. menu(): 펼친 메뉴를 닫는다. mark(): 스크롤 페이지의 메뉴에 지금 부분을 표시한다.
 * spots: places가 돌려준 것. stand(): 지금 항목의 자리에 선다. 본문의 동작은 부르는 쪽이 body로 붙인다. soft: members에 넘긴다. 돌려준 것의 stop은 모두 뗀다
 */
export const ways = (page: HTMLElement, walk: ReturnType<typeof follow>, store: ReturnType<typeof keep>, menu: () => void, mark: () => void, spots: ReturnType<typeof places>, stand: (popup?: boolean) => void, soft?: () => boolean) => {
  const doc = page.ownerDocument, view = doc.defaultView!, { history, location } = view, lang = () => (page.lang === 'ko' ? 'ko' : 'en');
  const main = page.querySelector<HTMLElement>('main')!, all = (q: string) => [...page.querySelectorAll<HTMLElement>(q)];

  // ---- 지금 보이는 것 ----
  let here: Sight = sightOf(location)?.sight ?? { view: 'other', door: '' };
  let crew: ReturnType<typeof members> = null, list: ReturnType<typeof choose> = null, map: ReturnType<typeof chart> = null, seen: Seen | null = null; // seen: 지도에서 보던 곳
  const who = () => crew?.who() ?? '';
  // 연구 실적의 종류는 목록에서 바꿀 수 있으므로 표시된 탭에서 읽는다
  const door = () => (here.view === 'publications' && page.querySelector('.sub[aria-selected="true"]')?.id.replace('kind-', 'to-')) || here.door;

  // ---- 본문 ----
  // 종류는 주소에 바꿔 적기만 해서 뒤로 가기 한 번이면 앞의 페이지다
  const say = (kind: string) => { if (!spots.behind() && kindIn(location.search) !== kind) address(paths.publications(lang(), kind)); };
  /** 본문에 붙는 동작. 메뉴 줄의 것과 달리 본문을 바꿀 때마다 떼고 새로 붙인다 */
  const body = {
    /** 연락처의 지도와 구성원의 팝업. 돌려주는 것은 팝업이 없으면 null */
    meet() { body.map(); return (crew = members(page, away, soft)); },
    /** 지도를 다시 그린다. anew: 보던 곳을 잊는다 */
    map(anew?: boolean) { const last = map?.stop() ?? seen; map = chart(page, seen = anew ? null : last); },
    /** 움직임 없이 팝업을 바꾼다(수정 화면). 주소는 부르는 쪽이 고친다 */
    who(id: string) { crew?.show(id); },
    /** 연구 실적의 전체 목록. kind: 처음에 고른 종류. kept: off나 picked가 돌려준 것 */
    choose(kind = '', kept?: Partial<Chosen>) { list = choose(page, walk.read, say, kind, kept); },
    picked: () => list?.picked(),
    off() { const kept = list?.stop(); crew?.stop(); seen = map?.stop() ?? seen; crew = list = map = null; return kept; },
  };
  const copy = (to: Element, from: Element, ...names: string[]) => names.forEach((n) => { const v = from.getAttribute(n); if (v === null) to.removeAttribute(n); else to.setAttribute(n, v); });
  /** 메뉴 줄을 그 페이지의 HTML에 맞춘다 */
  const bar = (html: Document) => {
    for (const [q, ...names] of [['.tab, nav.menu a', 'href', 'aria-current'], ['.tabs', 'data-now'], ['.swap', 'href']] as const) {
      const its = html.querySelectorAll(q);
      all(q).forEach((e, i) => copy(e, its[i]!, ...names));
    }
    mark();
  };
  /** 주제를 연 부분으로 돌아가는 링크만 보인다 */
  const backs = () => {
    const links = all('.back[data-from]'), own = links.find((e) => e.dataset.from === here.from) ?? links[0];
    links.forEach((e) => { e.hidden = e !== own; });
  };
  const draw = (next: Sight, html: Document) => {
    const fresh = doc.importNode(html.querySelector('main')!, true), topics = here.view === 'topic' && next.view === 'topic';
    body.off();
    if (topics) { // 카드와 탭은 그대로 두어야 탭의 흰 면이 미끄러지고 색이 이어서 변한다
      for (const q of ['.head', '#topic', '.ways']) { const e = fresh.querySelector(q); if (e) main.querySelector(q)?.replaceWith(e); }
      const links = fresh.querySelectorAll('.sub, .back');
      all('.sub, .back').forEach((e, i) => copy(e, links[i]!, 'href', 'aria-current'));
    } else main.replaceChildren(...fresh.childNodes);
    here = next;
    backs();
    bar(html);
    body.meet();
    body.choose(next.kind);
  };

  // ---- 탭의 제목과 <head>의 주소. 화면이 바뀌는 두 곳(페이지와 팝업의 show, 언어의 swap)과 화면은 그대로인 채 항목만 바뀌는 곳(arrived)이 부르고, 무엇인지는 보이는 것에서 읽는다 ----
  const head = () => {
    const id = who();
    heading(doc, lang(), id ? { view: 'member', id } : pageOf(here), page.querySelector(id ? '.pop .whose' : '.page h1')?.textContent ?? '');
  };
  // ---- 방문 통계. 새 화면이 나온 것이 분명할 때 부른다. 수정 화면에는 va가 없다 ----
  const counts = counter(), first = sightOf(location);
  if (first) counts(paths.of(first.lang, first.page), first.path); // 처음 연 것은 이미 센다
  const count = () => {
    const id = who(), under = id ? paths.home(lang()) : pathOf(here), path = id ? paths.member(lang(), id) : under;
    if (!counts(path, under)) return;
    try { view.va?.('pageview', viewOf(path)); } catch { /* 통계를 막거나 바꿔 놓은 브라우저. 여기서 끊기면 주소가 고쳐지지 않는다 */ }
  };

  // ---- travel.js가 부르는 것 ----
  let busy = false, late = false; // busy: 새 페이지가 아직 나오지 않았다(다음 장면에서 나온다). late: 그사이에 뒤로 갔다
  let turned = false; // 이번에 누른 것으로 화면이 바뀌었다
  let also = ''; // 돌아온 스크롤 페이지에 함께 열려 있을 팝업
  const now = () => ({ view: here.view, who: who(), door: also ? '' : door() });
  const show = (next: Partial<Sight>, done: () => void) => {
    menu();
    if (next.view === undefined) crew?.show(next.who!);
    else {
      const path = next.view ? pathOf(next as Sight) : paths.home(lang());
      draw({ door: '', ...next } as Sight, store.at(path)!);
      if (also) { stand(true); crew?.show(also); also = ''; }
    }
    page.querySelector('#home')?.setAttribute('data-still', 'yes'); // 다시 떠오르지 않는다
    if (!late) head(); // 이미 뒤로 갔으면 지금 항목은 다른 페이지의 것이다. 뒤이어 arrived가 그 페이지를 보이며 적는다
    walk.read();
    done();
    busy = leaving = false; turned = true;
    spots.here(!late);
    if (late) view.setTimeout(() => arrived()); else count();
  };
  const pageOf = (s: Sight) => (!s.view ? { view: 'home' } : s.view === 'topic' ? { view: 'topic', id: s.id! } : { view: s.view }) as Page;
  const pathOf = (s: Sight) => paths.of(lang(), pageOf(s));

  // ---- 주소. travel.js가 기록에 상태를 적은 바로 뒤에 부른다 ----
  let written = Boolean(history.state?.bwc); // 지금 항목의 상태를 travel.js가 적었다
  const address = (url: string) => {
    try { history.replaceState(history.state, '', url); } catch { /* 짧은 동안 너무 자주 바꾸면 거절하는 브라우저. 페이지는 바뀐다 */ }
    written = Boolean(history.state?.bwc);
  };
  // unseen: 기다리는 동안 누른 것이라 아직 나오지 않았다(나오면 place.ts의 here가 뗀다). 이어 누르면 쌓지 않고 갈아 쓴다: 마지막에 누른 것만 남는다
  const push = (bwc: object, unseen = false) => { try { history[history.state?.unseen ? 'replaceState' : 'pushState']({ bwc, unseen }, ''); } catch { /* 같다 */ } };
  /** 지금 항목의 주소를 보이는 언어의 것으로 고친다. 페이지가 나오기 전에 떠날 수 있으므로 제목도 함께 고친다. 이름은 아직 몰라 스크롤 페이지의 제목을 적고, 페이지가 나오면 head가 다시 적는다 */
  const localize = () => {
    const to = sightOf(location);
    if (!to || to.lang === lang()) return;
    address(paths.of(lang(), to.page) + location.search + location.hash);
    heading(doc, lang(), to.page, '');
  };

  // ---- 받을 때까지 기다리기. 그동안 페이지는 그대로 쓸 수 있고, 다른 것을 누르거나 뒤로 가면 앞의 것은 잊는다 ----
  let round = 0, waiting: unknown = null, handed = false, rest = 0; // handed: 브라우저가 열고 있다. rest: 누르고 있던 방향키가 멈추기를 기다린다
  const forget = () => {
    round++; waiting = null; view.clearTimeout(rest);
    if (handed) { handed = false; view.stop(); }
  };
  const reach = (path: string, what: unknown, go: () => void, give: () => void) => {
    forget();
    if (store.at(path)) return go();
    const mine = round;
    waiting = what;
    Promise.race([store.load(path), new Promise<boolean>((done) => { view.setTimeout(done, PATIENCE, false); })]).then((has) => {
      if (mine !== round) return;
      waiting = null;
      if (has) go(); else { handed = true; give(); }
    });
  };

  /** 언어 버튼을 브라우저에 맡길 때 열 주소. 스크롤 페이지는 지금 메뉴에 표시된 부분에서 열린다 */
  const spoken = (link: HTMLAnchorElement) => (here.view ? link.href : paths.part(link.hreflang === 'ko' ? 'ko' : 'en', spots.part() ?? 'home'));

  // ---- 누르기. 보통의 누름과 Enter만 받고, 새 탭으로 여는 것과 이 사이트의 페이지가 아닌 것은 브라우저에 맡긴다 ----
  const linkOf = (e: Event) => {
    // 주소가 아니라 화면에 보이는 페이지를 기준으로 푼다: 뒤로 가서 기다리는 동안에는 둘이 다르다
    const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]'), url = link && new URL(link.getAttribute('href')!, here.view === 'other' ? location.href : location.origin + pathOf(here)), to = url?.origin === location.origin ? sightOf(url) : null;
    return { link, url, to: to?.lang === lang() || (link?.matches('.swap') && here.view !== 'other') ? to : null };
  };
  const press = (e: MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const { link, url, to } = linkOf(e);
    if (!link || !url) return;
    const part = link.closest('.top') ? link.hash.slice(1) || 'home' : undefined;
    // 스크롤 페이지로 돌아가는 항목을 쌓는다. trip.close와 같지만, 새로 고친 뒤에도 이 페이지를 열 때 누른 것으로 돌아간다
    const close = (unseen = false) => { const at = { view: '', left: here.left ?? null, part }; push(at, unseen); return at; };
    if (!busy && spots.behind()) { // 뒤로 가서 기다리는 동안에는 브라우저가 연다. 팝업은 화면에서만 닫는다
      if (!to) return;
      e.preventDefault();
      if (link.matches('.away')) return away();
      // 기다리는 페이지의 링크이면 그 항목을 그대로 기다린다: 브라우저는 같은 주소를 열 때 항목을 갈아 써서 적어 둔 것이 없어진다.
      // 스크롤 페이지로 가는 것도 우리가 한다: 주소가 이미 스크롤 페이지이면 브라우저는 # 뒤만 바꾸고 새로 열지 않는다. 쌓은 항목으로 온 것처럼 기다린다
      if (to.sight.view ? url.href === location.href : here.view && !to.sight.who) {
        if (waiting === link) return;
        if (!to.sight.view) { close(true); address(url.href); }
        slid = false;
        return arrived(false, link);
      }
      forget();
      handed = true;
      return location[history.state?.unseen ? 'replace' : 'assign'](link.matches('.swap') ? spoken(link) : url);
    }
    if (!to || (to.sight.who && !crew)) return forget();
    e.preventDefault();
    if (link.matches('.swap')) return swap(link, to.path);
    if (busy || waiting === link) return;
    const { href } = url; // 움직임이 없으면 누른 자리에서 페이지가 바뀌고, 메뉴의 링크는 그때 새 페이지의 주소가 된다
    const { sight, path } = to, act = { preventDefault() {}, currentTarget: link }, topic = here.view === 'topic' && sight.view === 'topic';
    const go = (move: () => void) => { spots.save(); busy = true; move(); address(href); };
    if (link.matches('.away')) return away();
    if (sight.who) { const id = sight.who; forget(); if (id !== who()) go(() => trip.meet(act, id)); return; }
    if (!sight.view && !here.view) { forget(); menu(); return walk.go(part ?? 'home'); }
    if (topic && sight.id === here.id) return forget();
    reach(path, link, () => {
      if (!sight.view) return go(() => hand(close()));
      if (!here.view) { const door = link.closest('[id]')!; return go(() => trip.open(act, { ...sight, from: link.closest('[data-part]')?.id, left: { id: door.id, y: door.getBoundingClientRect().top - spots.lift(door) } })); }
      const next = { ...sight, from: here.from, left: here.left };
      go(() => { if (link.matches('.sub')) trip.swap(next); else trip.beside(act, next); });
    }, () => location.assign(href));
  };
  // 주제의 탭 줄에서 방향키, Home, End: 초점을 옮기고 그 링크를 누른다. 연구 실적의 종류는 library.js가 받는다
  const keys = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const its = all('a.sub'), at = its.indexOf(e.target as HTMLElement), n = its.length;
    const link = at < 0 ? undefined : its[({ ArrowRight: (at + 1) % n, ArrowLeft: (at - 1 + n) % n, Home: 0, End: n - 1 } as Record<string, number>)[e.key] ?? -1];
    if (!link) return;
    e.preventDefault();
    if (busy) return; // 누름도 듣지 않는 동안이다. 초점만 가면 나온 주제와 어긋난다
    link.focus();
    if (!e.repeat) return link.click();
    // 누르고 있는 동안에는 초점만 옮긴다. 그때마다 주소를 고치면 브라우저가 너무 잦다고 거절해서 멈춘 뒤의 주소가 틀린다
    forget();
    rest = view.setTimeout(() => { if (doc.activeElement === link) link.click(); }, 100);
  };
  // ---- 언어 버튼. 방문 기록에 새 항목을 쌓지 않는다 ----
  let speaking = false, twice = false; // speaking: 다른 언어가 아직 나오지 않았다. twice: 그사이에 또 눌렀다
  const swap = (link: HTMLAnchorElement, path: string) => {
    if (speaking) { twice = !twice; return; }
    if (busy || waiting === link) return;
    const open = () => location.assign(spoken(link));
    reach(path, link, () => {
      busy = speaking = true;
      translated(store.at(pathOf(here))!, store.at(path)!, (ok) => { if (ok) { localize(); if (!late) head(); } else open(); }, () => {
        const more = twice;
        busy = speaking = twice = false;
        if (late) arrived(); else if (more) link.click(); else count();
      });
    }, open);
  };
  let leaving = false; // 뒤로 가서 닫는 중에 또 닫으면 더 뒤로 가 버린다
  const away = () => {
    if (!who() || leaving) return;
    if (spots.behind()) { crew!.show(''); return count(); }
    const pressed = history.state?.bwc?.who === who(); // 아니면 구성원의 주소로 바로 연 것이라 앞의 항목이 없다
    leaving = true;
    view.setTimeout(() => { leaving = false; }, PATIENCE);
    if (pressed) return history.back(); // trip.away도 뒤로 가지만, 0.5초 안에 같은 사람을 다시 열면 그것까지 닫는다
    trip.away();
    address(paths.home(lang()));
  };
  // 두 번 누른 것의 두 번째는 방금 바뀐 화면을 누르려던 것이 아니다. 초점도 옮기지 않는다
  const again = (e: MouseEvent) => { if (turned && e.detail > 1) { e.preventDefault(); e.stopPropagation(); } else turned = false; };
  // 누를 것 같은 링크의 HTML을 미리 받는다
  const soon = (e: Event) => { const { to } = linkOf(e); if (to) store.load(to.path); };

  // ---- 뒤로, 앞으로 가기. travel.js보다 먼저 받아서 주소에서 읽은 것으로 바꿔 넘긴다 ----
  let handing = false, slid = false; // slid: 화면 가장자리를 밀어 뒤로 가서 브라우저가 이미 움직여 보여 주었다. 우리 움직임까지 나오면 두 번 움직인다
  /** still: 움직임 없이 바로 바꾼다. travel.js가 시작하는 전환을 그 자리에서 건너뛴다. 돌고 있던 전환은 새 전환이 끝낸다 */
  const hand = (bwc: object, still = false) => {
    if (still && doc.startViewTransition) doc.startViewTransition = (make) => { const move = Document.prototype.startViewTransition.call(doc, make); move.skipTransition(); return move; };
    handing = true;
    view.dispatchEvent(new view.PopStateEvent('popstate', { state: { bwc } }));
    handing = false;
    if (still) Reflect.deleteProperty(doc, 'startViewTransition');
  };
  /** revived: 다른 사이트에 갔다가 되살아났다. 보이는 것이 주소와 같으면 그대로 둔다. what: 기다리는 동안 또 눌러도 지나칠 링크 */
  const arrived = (revived = false, what: unknown = null) => {
    late = busy;
    if (busy) return; // 새 페이지가 나온 뒤에 다시 부른다
    forget();
    spots.save(); // 화면은 아직 떠나는 항목의 것이다
    const state = history.state?.bwc, was = written, to = sightOf(location);
    written = Boolean(state);
    if (!to) return location.reload();
    localize();
    const { sight } = to, same = sight.view === here.view && sight.door === door() && (sight.who ?? '') === who();
    if (same && (revived || !sight.view || !was || !state)) { // 주소의 # 뒤만 바뀌었다
      head();
      count();
      if (!revived && !sight.who) stand();
      return spots.here();
    }
    reach(pathOf(sight), what, () => {
      also = here.view ? sight.who ?? '' : '';
      busy = !same || Boolean(sight.view);
      hand({ ...sight, who: sight.who ?? '', from: state?.from, left: (!also && state?.left) || null, part: also ? undefined : state?.part }, slid);
    }, () => location.reload());
  };
  const back = (e: PopStateEvent) => { if (!handing) { e.stopImmediatePropagation(); slid = e.hasUAVisualTransition; arrived(); } };
  const revive = (e: PageTransitionEvent) => { if (e.persisted) { slid = false; arrived(true); } }; // 떠날 때와 다른 항목으로 되살아날 수 있다

  const ear = new view.AbortController(), { signal } = ear;
  view.addEventListener('popstate', back, { signal });
  watch(view as Window & typeof globalThis);
  const trip = travel(page, walk, show, now), translated = words(page, walk, trip, body);
  const stop = () => { forget(); ear.abort(); body.off(); trip.stop(); };
  try {
    for (const kind of ['mousedown', 'click'] as const) page.addEventListener(kind, again, { capture: true, signal });
    page.addEventListener('click', press, { signal });
    page.addEventListener('keydown', keys, { signal });
    for (const kind of ['pointerover', 'pointerdown', 'focusin']) page.addEventListener(kind, soon, { passive: true, signal });
    view.addEventListener('pageshow', revive, { signal });
  } catch (e) { stop(); throw e; }
  /** 처음 연 페이지: 돌아가는 링크를 기록에 맞추고, 구성원의 주소이면 팝업을 띄운다. inner: 팝업 안에서 내려가 있던 만큼 */
  const begin = (inner?: number) => {
    ({ from: here.from, left: here.left } = history.state?.bwc ?? {});
    backs();
    const id = sightOf(location)?.sight.who, crew = body.meet();
    if (id) crew?.begin(id, inner);
  };
  return { trip, body, begin, stop };
};
