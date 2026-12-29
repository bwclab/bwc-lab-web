// 고치는 칸이 어디에서 보이는지 정한다. 화면은 다루지 않는다.
import { pagesOf, peopleOf, type Page } from '../../lab/pages.ts';
import { listOf } from '../../lab/prepare.ts';
import { papersOf } from '../../lab/topics.ts';
import type { Lab, RawContent } from '../../lab/types.ts';
import { library, START, type Chosen } from '../../site/behavior/library.js';
import { KINDS } from '../../site/copy.ts';
import { LINE } from '../edit.ts';

/** 고치는 칸. topic: 논문을 보여 줄 주제의 id */
export interface Want { path: string; topic: string | null }
/** 보이는 곳. page: 팝업 아래의 페이지, who: 팝업에 나온 사람의 id(없으면 ''), list: 연구 실적에서 고른 것 */
export interface Place { page: Page; who: string; list?: Partial<Chosen> }

export const HOME: Page = { view: 'home' };
export const samePage = (a: Page, b: Page) => a.view === b.view && ('id' in a ? a.id : '') === ('id' in b ? b.id : '');
export const hasPage = (lab: Lab, page: Page) => pagesOf(lab).some((p) => samePage(p, page));

/** 그 논문이 나오게 고른 것: 지금 고른 것, 처음 모습, 모두 펼친 것의 차례 */
export const reach = (now: Partial<Chosen>, lab: Lab, id: string): Partial<Chosen> => {
  const look = library(lab.papers, KINDS, lab.topics.filter((t) => papersOf(lab, t.id).length).map((t) => t.id));
  const seen = (at: Partial<Chosen>) => look({ ...START, ...at }, () => {}, true).years.some((y) => y.papers.some((p) => p.id === id));
  return seen(now) ? now : seen({}) ? {} : { all: true };
};

const OWN = ['education', 'career', 'activities']; // 지도교수의 것 가운데 세부 페이지에만 나오는 것
/**
 * 그 칸이 보이는 곳. 이미 보이거나 어디에도 없으면 null. topic은 논문을 연 주제이거나 방금 고른 주제여서 먼저 본다.
 * found(): 지금 페이지에 그 칸의 자리가 있다. fresh: 방금 고르기 시작했다. 아니면 고치는 동안 내용이 바뀌었다
 */
export const wayTo = ({ path, topic }: Want, content: RawContent, lab: Lab, here: Place, found: () => boolean, fresh: boolean): Place | null => {
  const [kind, id = '', part] = path.split('/'), { page, who } = here, there = page.view === 'home';
  const to = (next: Page): Place | null => (samePage(page, next) ? null : { page: next, who: '' }), has = (t: string) => hasPage(lab, { view: 'topic', id: t }), open = (t: string) => to({ view: 'topic', id: t });
  // 구성원은 팝업을 연 채로 고친다. 사람이 닫은 뒤에는 명단에 나오지 않는 칸을 고칠 때만 다시 연다
  if (kind === 'member') {
    const next = part && peopleOf(lab).some((m) => m.id === id) && (fresh || who === id || part === 'links') ? id : '';
    return there && next === who ? null : { page: HOME, who: next };
  }
  if (kind === 'professor') return page.view === 'professor' || found() ? null : to(OWN.includes(id) && hasPage(lab, { view: 'professor' }) ? { view: 'professor' } : HOME);
  if (kind === 'topic') {
    if (!has(id) || part === 'line') return to(HOME);
    if (part === 'name' || part === 'parts') return found() ? null : part === 'name' ? to(HOME) : open(id);
    return open(id);
  }
  if (kind !== 'paper') return found() ? null : to(HOME);
  const paper = content.papers.find((p) => p.id === id), on = (paper?.topics ?? []).filter(has);
  if (topic && on.includes(topic)) return open(topic);
  if (paper?.kind === 'code') return on[0] && !(page.view === 'topic' && on.includes(page.id)) ? open(on[0]) : null;
  if (found() || !lab.papers.some((p) => p.id === id)) return null;
  return { page: { view: 'publications' }, who: '', list: reach(here.list ?? {}, lab, id) };
};

/** 그 칸을 보여 주는 자리(data-edit)의 차례. 자기 자리가 없는 칸은 그것이 든 항목이나 목록에 두른다 */
export const placesOf = (path: string, content: RawContent): string[] => {
  const [kind, id = ''] = path.split('/');
  const own = path.startsWith('site/logo/') ? 'site/logo' : /^recruitment\/.+\/url$/.test(path) ? path.replace(/url$/, 'link') : path;
  const item = (LINE.exec(path) ?? /^(?:paper|member)\/[^/]+/.exec(path) ?? [path])[0];
  const list = kind === 'member' ? 'members/' + listOf(content.members?.find((m) => m.id === id) ?? { id }) : /^(professor|about|recruitment|contact)$/.test(kind!) ? `${kind}/${id}` : path;
  return [...new Set([own, item, list])];
};
