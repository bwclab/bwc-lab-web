// 수정 화면의 왼쪽에 놓이는 틀(pages/admin/page.astro)의 안: 고치고 있는 내용으로 그린 실제 페이지. 바깥(Page.tsx)은 내용과 시키는 일을 넘겨주기만 한다.
// 틀의 주소를 방문자의 주소(/ko/…)로 바꾸고 방문자의 동작(site/behavior/)을 그대로 붙인다. 그 동작이 다른 페이지의 HTML을 찾으면 서버에서 받는 대신 여기에서 그려 준다.
import { renderToStaticMarkup } from 'react-dom/server';
import { peopleOf } from '../../lab/pages.ts';
import { prepare } from '../../lab/prepare.ts';
import type { Lab, Lang, RawContent } from '../../lab/types.ts';
import { START, type Chosen } from '../../site/behavior/library.js';
import { start, type Own } from '../../site/behavior/start.ts';
import { same } from '../../site/behavior/translate.ts';
import { pageAt, paths } from '../../site/paths.ts';
import { SitePage } from '../../site/SitePage.tsx';
import type { Hand, PageProps } from '../types.ts';
import { frames } from './frames.ts';
import { patch } from './patch.ts';
import { hasPage, HOME, samePage, wayTo, type Place, type Want } from './way.ts';

/** 바깥에 알리는 것 */
export type Told = Pick<PageProps, 'name' | 'pick' | 'keys'>;
/** 창의 모습. scale: 줄여 보이는 비율, high: 바깥에서 본 높이 */
export interface Room { phone: boolean; scale: number; high: number }
export interface Stage extends Hand {
  /** 다른 일보다 먼저 한 번 부른다 */
  meet(told: Told): void;
  /** 그 내용으로 그린다. 처음이 아니면 달라진 곳만 고친다 */
  draw(content: RawContent, editing: boolean, room: Room): void;
}

const root = document.documentElement, one = (q: string) => document.querySelector<HTMLElement>(q);
let told: Told | undefined, content: RawContent | undefined, lab: Lab, editing = false;
let want: Want | null = null, fresh = false; // 고치는 칸. fresh: 방금 골랐다
let site: ReturnType<typeof start> | undefined;

// ---- 그리기 ----
let made = new Map<string, Document>(); // 주소의 경로마다 지금 내용으로 그린 HTML
const make = (path: string) => {
  const to = pageAt(path);
  if (!to || !hasPage(lab, to.page)) return;
  const html = new DOMParser().parseFromString(`<!doctype html><html lang="${to.lang}"><body>${renderToStaticMarkup(<SitePage lab={lab} lang={to.lang} page={to.page} edit={editing} />)}</body></html>`, 'text/html');
  if (editing) for (const e of html.querySelectorAll('.floor, .pop')) e.append(Object.assign(html.createElement('div'), { className: 'frames' }));
  made.set(path, html);
  return html;
};
const store: Own['store'] = { at: (path) => made.get(path) ?? make(path), load: async (path) => Boolean(store.at(path)) };

/** 지금 주소가 가리키는 것. path: 팝업 아래의 페이지의 경로 */
const here = () => {
  const { lang, page } = pageAt(location.pathname)!, who = page.view === 'member' ? page.id : '', under = who ? HOME : page;
  return { lang, page: under, who, path: paths.of(lang, under) };
};
/** 사람이 옮겨 간 것이 아니면 떠오르지 않고 바로 있다 */
const still = <T extends Node>(n: T): T => {
  const e = n as unknown as HTMLElement, all = (q: string) => (n.nodeType === 1 ? [...(e.matches(q) ? [e] : []), ...e.querySelectorAll<HTMLElement>(q)] : []);
  for (const x of all('[data-in]')) x.removeAttribute('data-in');
  for (const x of all('[data-turn]')) x.dataset.turn = '';
  for (const x of all('.rise')) x.style.animation = 'none';
  for (const x of all('#home')) x.dataset.still = 'yes';
  return n;
};
/** 그 주소의 페이지를 처음부터 띄운다. 방문 기록은 지금 항목을 갈아 쓴다. path가 없으면 새로 고친 것처럼 보던 자리에. rise: 사이트가 열릴 때의 움직임 */
const mount = (path?: string, rise = false) => {
  if (path === undefined) site?.save();
  site?.stop();
  if (path !== undefined) {
    history.replaceState(null, '', path);
    scrollTo({ top: 0, behavior: 'instant' });
  }
  const { path: under, who } = here(), html = store.at(under)!, page = document.importNode(html.querySelector<HTMLElement>('.bwc')!, true), old = one('.bwc');
  if (rise) root.dataset.wait = ''; else still(page);
  root.lang = html.documentElement.lang;
  if (old) old.replaceWith(page); else document.body.prepend(page);
  if (begin) Document.prototype.startViewTransition = turn; // 동작이 붙을 때마다 겹쳐 감싸지 않게 한다(held.ts)
  site = start(page, { store, soft: () => editing });
  site.body!.who(who);
};

/** 앞의 HTML과 지금 HTML에서 다른 곳만 고친다 */
const update = (was: Document) => {
  const { path } = here(), now = store.at(path)!, [old, next] = [was, now].map((d) => d.querySelector('.bwc')!) as [Element, Element];
  if (same(old, next)) return;
  if (!peopleOf(lab).some((m) => m.id === here().who)) meet('');
  const { who } = here(), body = site!.body!, chosen = one('.kinds') ? body.off() : undefined, pop = one('.pop'), map = one('.live'), profile = one('.pop .profile');
  const menu = (e: Element) => e.querySelectorAll('.tab').length;
  const edits = menu(old) === menu(next) ? patch(one('.bwc')!, old, next, (n) => still(document.importNode(n, true))) : null; // 메뉴가 늘거나 줄면 읽는 부분의 차례가 달라지므로 다시 띄운다
  if (edits) for (const edit of edits) edit();
  if (chosen) body.choose('', chosen);
  if (!edits) return mount();
  if (who && profile?.isConnected) { // 닫힌 팝업에는 앞사람의 것이 남아 있다
    const [from, to] = [was, now].map((d) => [...d.querySelectorAll('template')].find((t) => t.dataset.who === who)!.content.firstElementChild!) as [Element, Element];
    for (const edit of patch(profile, from, to, (n) => document.importNode(n, true)) ?? [again]) edit();
  }
  if (one('.pop') !== pop) { body.off(); body.meet(); }
  const [a, b] = [old, next].map((e) => e.querySelector<HTMLElement>('.live')?.dataset), moved = a?.lat !== b?.lat || a?.lng !== b?.lng;
  if (one('.live') !== map || moved || a?.name !== b?.name) body.map(moved); // 그 자리에서 그리므로 깜빡이지 않는다
  else if (b?.label) one('.live .ground')?.setAttribute('aria-label', b.label);
  site!.walk.read();
};

// ---- 옮겨 가기. 사람이 페이지 안에서 누른 것은 방문자의 동작이 한다. 여기의 것은 움직임도 방문 기록도 없다 ----
/** 팝업을 그 사람의 것으로 바꾼다. ''이면 닫는다 */
const meet = (id: string) => {
  const { lang, who } = here(), { state } = history;
  if (id === who) return;
  history.replaceState({ ...state, bwc: state?.bwc && { ...state.bwc, who: '' } }, '', paths.of(lang, id ? { view: 'member', id } : HOME));
  site!.body!.who(id);
};
/** 떠 있는 팝업을 다시 띄운다: 수정하는 동안에는 초점을 가져가지 않고, 방문자 화면에서는 가져간다 */
const again = () => { const { who } = here(); if (who) { site!.body!.who(''); site!.body!.who(who); } };
/** 연구 실적에서 고른 것을 바꾼다 */
const pickList = (chosen: Partial<Chosen> = {}) => {
  const body = site!.body!;
  body.off();
  body.choose('', { ...START, ...chosen, turn: '' });
  history.replaceState(history.state, '', paths.publications(here().lang, chosen.kind));
  site!.walk.read();
};
const picked = (): Partial<Chosen> => ({ kind: one('.sub[aria-selected="true"]')?.id.replace(/^kind-(all)?/, '') ?? '', ...site!.body!.picked() });

const go = ({ page, who, list }: Place) => {
  const { lang, page: now } = here();
  outline.owe(true);
  if (samePage(now, page)) { outline.measure(); outline.owe(true); } // 팝업이 뜨기 전에 명단의 그 칸부터 보이게 한다
  else { mount(paths.of(lang, page)); outline.halt(); }
  if (page.view === 'publications') pickList(list);
  meet(who);
  const card = who && document.getElementById('who-' + who);
  if (card) { // 명단의 그 사람도 창에 다 들어오게 한다
    const { top, bottom, height } = card.getBoundingClientRect(), low = outline.edge() + 24;
    if (top < low || bottom > innerHeight - 24) { site!.walk.put(card, Math.max(low, (innerHeight - height) / 2)); outline.halt(); }
  }
  outline.measure();
};
/** 고치는 칸이 보이는 곳으로 간다. 고치는 칸이 없으면 팝업이 닫힌다 */
const aim = () => {
  if (!editing || !content) return;
  const { page, who } = here(), its = content, field = want;
  const to = field ? wayTo(field, its, lab, { page, who, list: page.view === 'publications' ? picked() : undefined }, () => Boolean(outline.find(field.path, its)), fresh) : who ? { page, who: '' } : null;
  fresh = false;
  if (to) go(to); else outline.measure();
};
const outline = frames(() => (content && site ? { page: here().page, content, editing, want, walk: site.walk } : null), (path) => told?.name(path));

// ---- 화면 전환이 도는 동안에는 페이지를 고치지 않는다: 도는 것을 끊고, 새 페이지가 나온 뒤에 한다 ----
let move: ViewTransition | null = null, waiting: (() => void)[] = [];
const begin = Document.prototype.startViewTransition as ((make?: () => unknown) => ViewTransition) | undefined;
const turn = function (this: Document, make?: () => unknown) {
  const mine = move = begin!.call(this, make), over = () => { if (move === mine) move = null; };
  mine.finished.then(over, over);
  return mine;
} as Document['startViewTransition'];
const flush = () => {
  const its = move;
  if (!its) { const all = waiting; waiting = []; for (const act of all) act(); return; }
  const next = () => { setTimeout(() => { if (move === its) move = null; flush(); }); }; // 동작이 뒤이어 예약한 것(ways.ts)이 먼저다
  its.skipTransition();
  its.updateCallbackDone.finally(next).catch(() => {});
};
const settled = (act: () => void) => { if (waiting.push(act) === 1) flush(); };

// ---- 누르기 ----
/** 링크가 가리키는 것. lost: 지금 내용에는 없는 이 사이트의 페이지, web: 새 탭으로 열 수 있는 주소 */
const aims = ({ href }: HTMLAnchorElement) => {
  const { origin, pathname, protocol } = new URL(href), to = origin === location.origin ? pageAt(pathname) : null, lost = Boolean(to && !hasPage(lab, to.page));
  return { to, lost, web: !lost && /^https?:/.test(protocol), out() { open(href, '_blank', 'noopener'); } };
};
let through = false; // 카드의 나머지 자리를 눌러서 여기서 대신 누르는 중
document.addEventListener('click', (e) => {
  const its = e.target as Element, part = !through && editing && its.closest<HTMLElement>('[data-edit]'), link = its.closest<HTMLAnchorElement>('a[href]'), card = editing && !link && its.closest('.gate');
  const stop = () => { e.preventDefault(); e.stopPropagation(); };
  if (editing && here().who && !its.closest('.pop')) return stop(); // 팝업 아래의 페이지에 키보드로 닿은 것
  if (part) { stop(); outline.press(part); told?.pick(part.dataset.edit!); return; }
  outline.halt();
  if (card) { through = true; card.querySelector<HTMLElement>('.into')?.click(); through = false; return; }
  if (!link) return;
  const { to, lost, web, out } = aims(link), away = web && !to;
  if (lost || away) stop();
  if (away) out();
}, true);
// 가운데 단추로 누른 링크는 새 탭에서만 열린다. 브라우저에 맡기면 WebKit은 틀을 그 주소로 옮긴다
document.addEventListener('auxclick', (e) => {
  const link = e.button === 1 && (e.target as Element).closest<HTMLAnchorElement>('a[href]');
  if (!link) return;
  e.preventDefault();
  const { web, out } = aims(link);
  if (web) out();
}, true);
const partOf = (e: Event) => (editing ? (e.target as Element).closest<HTMLElement>('[data-edit]') : null);
document.addEventListener('pointerover', (e) => outline.point(e.pointerType === 'mouse' ? partOf(e) : null));
root.addEventListener('pointerleave', () => outline.point(null));
addEventListener('keydown', (e) => told?.keys(e));
for (const kind of ['wheel', 'touchmove']) addEventListener(kind, outline.halt, { passive: true });

// ---- 뒤로 가기와, 저절로 바뀌는 것 ----
history.scrollRestoration = 'manual';
// 방문 기록에 있는 페이지가 그사이에 없어졌으면 스크롤 페이지로 간다. 방문자의 동작보다 먼저 받는다
addEventListener('popstate', (e) => {
  const to = pageAt(location.pathname);
  if (to && hasPage(lab, to.page)) return;
  e.stopImmediatePropagation();
  settled(() => { mount(paths.home(to?.lang ?? 'ko')); outline.measure(); });
}, true);
addEventListener('resize', () => outline.measure());
new MutationObserver(() => outline.measure()).observe(document.body, { childList: true, characterData: true, subtree: true });

const stage: Stage = {
  meet(its) { told = its; },
  draw(raw, edit, { phone, scale, high }) {
    root.toggleAttribute('data-small', phone);
    root.style.setProperty('--one', String(1 / scale));
    outline.room(high);
    if (raw === content && edit === editing && !waiting.length) return outline.measure(); // 기다리는 것이 있으면 그것이 바꾼 뒤에 다시 본다
    settled(() => {
      if (raw === content && edit === editing) return outline.measure();
      const was = content && store.at(here().path), turned = edit !== editing;
      content = raw; lab = prepare(raw); editing = edit; made = new Map();
      root.toggleAttribute('data-editing', editing);
      if (!was) mount(paths.home('ko'), true);
      else if (hasPage(lab, here().page)) update(was);
      else go({ page: HOME, who: '' });
      aim();
      if (turned) again();
      outline.measure();
    });
  },
  lang: (): Lang => (one('.bwc')?.lang === 'en' ? 'en' : 'ko'),
  show(path, topic = null) {
    want = path ? { path, topic } : null;
    fresh = true;
    if (!path) outline.press(null);
    outline.owe();
    if (content) settled(aim);
  },
  keep(change) {
    outline.keep(site?.walk.reading() ?? null);
    change();
  },
  papers() { settled(() => { if (content && here().page.view !== 'publications' && hasPage(lab, { view: 'publications' })) go({ page: { view: 'publications' }, who: '' }); }); },
};
Object.assign(window, { stage });
