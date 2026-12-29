// 연구 실적의 전체 목록에서 종류, 주제, 찾는 말로 논문을 고른다. 무엇이 어떤 글로 보일지는 library.js가 정하고, 여기서는 이미 있는 요소를 그대로 맞춘다.
// 고르지 않은 논문은 가리지 않고 문서에서 빼 둔다: 첫 줄에 선이 없는 것 같은 규칙이 보이는 줄만으로 맞는다.
import { publications } from '../paths.ts';
import { library, START, type Chosen, type Look } from './library.js';
import type { Picked } from './place.ts';

const text = (e: Element | null) => e?.textContent ?? '';
/** 논문을 HTML의 줄에서 읽는다. id는 HTML에 놓인 순서. 다른 언어의 글은 이 언어와 다를 때만 줄에 적혀 있다(data-also) */
export const read = (root: HTMLElement) => {
  const all = (q: string) => [...root.querySelectorAll<HTMLElement>(q)], rows = all('.entry'), tabs = all('.sub'), chips = all('.chip');
  const papers = rows.map((e, id) => ({
    id, kind: e.dataset.kind, year: Number(text(e.closest('.year')!.querySelector('h2'))) || 0, topics: e.dataset.topics?.split(' ') ?? [],
    title: text(e.querySelector('.name')), authors: [text(e.querySelector('.authors')), e.dataset.also ?? ''] as [string, string], venue: text(e.querySelector('.where span')),
    label: text(e.querySelector('.doi')), code: text(e.querySelector('.code')), video: text(e.querySelector('.watch')),
  }));
  /** 줄 옆의 종류 이름 */
  const signs = rows.map((e) => (e.dataset.kind ? e.querySelector('.side')!.firstElementChild : null));
  const kinds = tabs.slice(1).map((e) => { const id = e.id.replace('kind-', ''); return { id, one: text(signs[papers.findIndex((p) => p.kind === id)] ?? null) }; });
  return { rows, tabs, chips, signs, papers, kinds, topics: chips.slice(1).map((e) => e.dataset.topic!) };
};

const write = (e: Element, s: string | number) => { if (e.textContent !== String(s)) e.textContent = String(s); };
/** 안에 이것만 이 순서로 남긴다. 있던 것은 움직이지 않는다: 뺐다 넣으면 떠오르는 움직임이 처음부터 다시 시작된다 */
const arrange = (e: Element, inside: Element[]) => {
  const keep = new Set(inside);
  for (const c of [...e.children]) if (!keep.has(c)) c.remove();
  inside.forEach((c, i) => { if (e.children[i] !== c) e.insertBefore(c, e.children[i] ?? null); });
};

/** changed: 목록이 달라질 때마다 부른다. say(kind): 고른 종류를 주소에 적는다. kind: 처음에 고른 종류. kept: 떼거나 떠나기 전에 고른 것 그대로 다시 붙인다. picked(): 종류 말고 고른 것이 있으면 그것. stop()은 붙인 것을 떼고 논문과 언어 버튼을 되돌려 놓고, 고른 것을 돌려준다 */
export const choose = (page: HTMLElement, changed: () => void, say: (kind: string) => void, kind: string, kept?: Partial<Chosen>) => {
  const root = page.querySelector<HTMLElement>('.kinds');
  if (!root) return null;
  const doc = page.ownerDocument, view = doc.defaultView!, lang = page.lang === 'ko' ? 'ko' : 'en', swap = page.querySelector<HTMLAnchorElement>('.swap')!;
  const { rows, tabs, chips, signs, papers, kinds, topics } = read(root), look = library(papers, kinds, topics);
  const one = (q: string) => root.querySelector<HTMLElement>(q)!;
  const [bar, panel, list, nothing, more, result] = ['.subs', '#papers', '.list', '.nothing', 'button.wide', '[role="status"]'].map(one) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  const input = root.querySelector('input')!, years = rows.map((e) => e.closest<HTMLElement>('.year')!);
  // 늦게 시작해서 논문이 모두 보이는 동안(data-plain) 이미 읽고 있었으면 전체를 펼친 채로 둔다
  const late = 'plain' in doc.documentElement.dataset, reading = late && !kept && (doc.scrollingElement!.scrollTop > 0 || list.contains(doc.activeElement));
  const wanted = reading ? '' : kind;
  let now: Chosen = { ...START, kind: kinds.some((k) => k.id === wanted) ? wanted : '', query: input.value, all: reading, ...kept }, at: Look<(typeof papers)[number]>;
  if (!topics.includes(now.topic)) now.topic = ''; // 그사이에 없어진 주제
  if (late || kept || now.query) now.turn = ''; // 이미 보이는 글은 떠오르게 하지 않는다

  const draw = () => {
    at = look(now, set, lang === 'en');
    tabs.forEach((e, i) => { e.setAttribute('aria-selected', at[`s${i}`]!); e.tabIndex = at[`f${i}`]!; write(e.querySelector('.sum-of')!, at[`n${i}`]!); });
    chips.forEach((e, i) => e.setAttribute('aria-pressed', at[`c${i}`]!));
    if (input.value !== now.query) input.value = now.query; // 치고 있는 동안에는 늘 같다
    panel.setAttribute('aria-labelledby', at.tabId);
    write(result, at.result);
    write(more, at.rest);
    list.dataset.turn = at.turn;
    const open = at.years.map((y) => {
      const year = years[y.papers[0]!.id]!, when = year.querySelector<HTMLElement>('.when')!;
      when.style.animationDelay = y.wait;
      write(when.querySelector('p')!, y.count);
      for (const p of y.papers) {
        const row = rows[p.id]!, sign = signs[p.id];
        row.style.animationDelay = p.wait;
        if (!p.kind) sign?.remove();
        else if (sign && !sign.parentElement) row.querySelector('.side')!.prepend(sign);
      }
      arrange(year.querySelector('ul')!, y.papers.map((p) => rows[p.id]!));
      return year;
    });
    arrange(list, [...open, ...(at.none ? [nothing] : []), ...(at.shown ? [more] : [])]);
  };
  // 언어 버튼은 고른 종류를 갖고 간다
  const lead = () => { swap.href = publications(swap.hreflang === 'ko' ? 'ko' : 'en', now.kind); };
  const tell = () => { lead(); say(now.kind); };
  const set = (next: Partial<Chosen>) => {
    now = { ...now, ...next };
    draw();
    changed();
    if (next.kind !== undefined) tell();
  };

  const ear = new view.AbortController();
  const on = <K extends keyof HTMLElementEventMap>(e: HTMLElement, kind: K, act: (e: HTMLElementEventMap[K]) => void) => e.addEventListener(kind, act, { signal: ear.signal });
  const stop = () => {
    const kept = now;
    ear.abort();
    now = { ...START, all: true, turn: '' };
    draw();
    lead();
    nothing.hidden = more.hidden = true;
    list.append(nothing, more);
    return kept;
  };
  try {
    tabs.forEach((e, i) => on(e, 'click', () => at[`pick${i}`]!()));
    chips.forEach((e, i) => on(e, 'click', () => at[`choose${i}`]!()));
    on(bar, 'keydown', (e) => at.keys(e));
    on(input, 'input', () => { if (input.value !== now.query) at.find({ target: input }); }); // 글이 그대로인 신호도 온다
    on(more, 'click', (e) => at.more(e));
    on(nothing.querySelector('button')!, 'click', () => at.clear());
    for (const e of years) delete e.dataset.rest;
    nothing.hidden = more.hidden = false;
    if (now.kind) list.replaceChildren(); // 가려 둔 동안 지나간 움직임을 처음부터 다시 한다
    draw();
    if (reading) tell(); else lead();
  } catch (e) { stop(); throw e; }
  return { stop, picked: (): Picked | undefined => (now.topic || now.query || now.all ? { topic: now.topic, query: now.query, all: now.all } : undefined) };
};
