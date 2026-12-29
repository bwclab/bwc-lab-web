// 내용을 바꾸는 함수. 모두 새 내용을 돌려주고, 바뀌지 않은 항목은 같은 객체 그대로 둔다: 무엇을 저장하고 다시 그릴지 이것으로 안다.
// path는 한 칸의 자리다: site/name, professor/career/1/what, topic/otfs/background, paper/p07/title, member/m03/department
import { listOf } from '../lab/prepare.ts';
import type { RawContent, RawText } from '../lab/types.ts';
import { ABOUT, CONTACT, PARTS, PROFESSOR, RECRUITMENT, SITE, VIDEOS } from './names.ts';
import type { Change, Content, Listed } from './types.ts';

const LIST = { topic: 'topics', paper: 'papers', member: 'members' } as const;
const LISTS = Object.values(LIST);
/** 하나뿐인 부분과 그것이 저장되는 자리(drafts.path) */
const ONE = { site: 'site/main', professor: 'site/professor', about: 'site/about', recruitment: 'site/recruitment', contact: 'site/contact' } as const;
export type Kind = keyof typeof LIST;
type Part = keyof typeof ONE;
export type Item<K extends Kind> = Content[(typeof LIST)[K]][number];
/** 하나뿐인 부분의 목록에 있는 한 줄 */
export const LINE = /^(?:professor|about|recruitment|contact)\/\w+\/\d+/;

type Any = Record<string, unknown>;
const isPart = (kind: string): kind is Part => kind in ONE;
const isKind = (kind: string): kind is Kind => kind in LIST;

export const byId = <K extends Kind>(content: Content, kind: K, id: string) => (content[LIST[kind]] as Item<K>[]).find((x) => x.id === id);
/** 그 칸에 적힌 것 */
export const get = (content: Content, path: string): unknown => {
  const [kind = '', id = '', field = ''] = path.split('/');
  if (isPart(kind)) return path.split('/').reduce<unknown>((v, k) => (v as Any | null | undefined)?.[k], content);
  return isKind(kind) ? (byId(content, kind, id) as Any | undefined)?.[field] : undefined;
};

const into = (v: unknown, [k = '', ...rest]: string[], value: unknown): unknown => {
  if (/^\d+$/.test(k) && !Array.isArray(v)) return v; // 그 줄이 있던 목록이 그사이 비었다
  const x = rest.length ? into((v as Any | null | undefined)?.[k], rest, value) : value;
  return Array.isArray(v) ? v.map((old, i) => (i === Number(k) ? x : old)) : { ...(v as Any | null), [k]: x };
};
/** 한 칸에 적는다. 그 항목이 없으면 그대로다 */
export const put = (content: Content, path: string, value: unknown): Content => {
  const [kind = '', id = '', field = ''] = path.split('/');
  if (isPart(kind)) return into(content, path.split('/'), value) as Content;
  if (!isKind(kind) || !byId(content, kind, id)) return content;
  return { ...content, [LIST[kind]]: content[LIST[kind]].map((x) => (x.id === id ? { ...x, [field]: value } : x)) };
};
/** 목록의 끝에 더한다 */
export const add = <K extends Kind>(content: Content, kind: K, item: Omit<Item<K>, 'order'>): Content =>
  ({ ...content, [LIST[kind]]: [...content[LIST[kind]], { ...item, order: Math.max(0, ...content[LIST[kind]].map((x) => x.order)) + 1 }] });
type Chooser = { topics?: string[] | null } | null | undefined;
/** 고른 주제 가운데 맞는 것만 둔다 */
const only = <T extends Chooser>(x: T, fits: (id: string) => boolean): T => (x?.topics?.every(fits) ?? true ? x : { ...x, topics: x!.topics!.filter(fits) });
/** 지운다. 주제는 논문과 주요 연구 방향에 고른 것에서도 뺀다 */
export const drop = (content: Content, kind: Kind, id: string): Content => {
  const out = { ...content, [LIST[kind]]: (content[LIST[kind]] as Listed<unknown>[]).filter((x) => x.id !== id) };
  if (kind !== 'topic') return out;
  const without = <T extends Chooser>(x: T) => only(x, (t) => t !== id);
  const { directions } = content.about;
  if (directions?.some((d) => d?.topics?.includes(id))) out.about = { ...content.about, directions: directions.map(without) };
  return { ...out, papers: content.papers.map(without) };
};
/** 차례(order)를 앞에서부터 다시 적는다. 있던 수를 두되, 앞의 것보다 크지 않으면 하나 크게 한다: 두 사람이 함께 더하면 같은 수가 있을 수 있다 */
const seated = <T extends object>(list: T[], orders: (number | undefined)[]): Listed<T>[] => {
  let last = -Infinity;
  return list.map((x, n) => { last = Math.max(orders[n] ?? 0, last + 1); return ((x as Any).order === last ? x : { ...x, order: last }) as Listed<T>; });
};
/** 앞(-1)이나 뒤(1)의 것과 자리를 바꾼다. 구성원은 화면에서 같은 명단에 있는 것끼리 */
export const move = (content: Content, kind: Kind, id: string, step: 1 | -1): Content => {
  const list = content[LIST[kind]] as Listed<Any>[], i = list.findIndex((x) => x.id === id), its = (x: unknown) => listOf(x as Item<'member'>);
  let k = i + step;
  if (kind === 'member') while (list[k] && its(list[k]) !== its(list[i])) k += step;
  if (i < 0 || !list[k]) return content;
  const next = [...list];
  [next[i], next[k]] = [list[k]!, list[i]!];
  return { ...content, [LIST[kind]]: seated(next, list.map((x) => x.order)) }; // 차례(order)는 자리에 남는다
};

/** 저장되는 자리(drafts.path)마다 하나씩 나눈 것 */
export const split = (content: Content): Map<string, object> => new Map<string, object>([
  ...Object.entries(ONE).map(([part, path]) => [path, content[part as Part]] as const),
  ...LISTS.flatMap((list) => content[list].map((x) => [`${list}/${x.id}`, x] as const)),
]);
/** 나눈 것을 내용에 넣는다. null이면 지운다. 목록은 order의 차례이고, 같으면 id의 차례다(누가 보아도 같게) */
export const patch = (content: Content, docs: Iterable<readonly [path: string, item: object | null]>): Content => {
  const next = { ...content }, touched = new Set<(typeof LISTS)[number]>();
  for (const [path, item] of docs) {
    const [head = '', id = ''] = path.split('/'), part = (Object.keys(ONE) as Part[]).find((k) => ONE[k] === path), list = LISTS.find((l) => l === head);
    if (part && item) Object.assign(next, { [part]: item });
    if (!list) continue;
    if (!touched.has(list)) { touched.add(list); Object.assign(next, { [list]: [...next[list]] }); }
    const all = next[list] as Listed<unknown>[], i = all.findIndex((x) => x.id === id);
    all.splice(i < 0 ? all.length : i, i < 0 ? 0 : 1, ...(item ? [item as Listed<unknown>] : []));
  }
  for (const list of touched) next[list].sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  return next;
};

const sorted = (v: unknown): unknown =>
  (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted((v as Any)[k])])) : v);
/** 저장된 것과 같은지 견줄 글. 키의 순서만 다른 것은 같은 것이다 */
export const exact = (v: unknown): string => JSON.stringify(sorted(v));
/** 항목은 고쳐 쓰지 않고 새로 만드므로, 항목마다 한 번만 계산하면 된다 */
export const once = <T>(make: (item: object) => T) => {
  const made = new WeakMap<object, { is: T }>();
  return (item: object): T => {
    const had = made.get(item) ?? { is: make(item) };
    made.set(item, had);
    return had.is;
  };
};

/** 목록과 제목에 쓸 이름. 한국어가 없으면 영어 */
export const nameOf = (v: RawText): string => String((v && typeof v === 'object' ? v.ko || v.en : v) || '');

// ---- 방문자 화면과 달라진 곳
/** 읽었을 때 같은 것은 같은 모양이 된다: 키의 순서, 빈 글과 없는 글은 가리지 않는다. false는 일부러 뺀 것이라(RawReach) 빈 것과 다르다 */
const canon = (v: unknown): unknown => {
  if (v === '' || v === undefined || v === null) return null;
  if (typeof v !== 'object') return v;
  if (Array.isArray(v)) { const all = v.map(canon).filter((x) => x !== null); return all.length ? all : null; }
  const all = Object.keys(v).sort().map((k) => [k, canon((v as Any)[k])] as const).filter(([, x]) => x !== null);
  return all.length ? Object.fromEntries(all) : null;
};
const read = once((v) => JSON.stringify(canon(v)));
const textOf = (v: unknown) => (v && typeof v === 'object' ? read(v) : JSON.stringify(canon(v)));
/** 차례와 고른 주제를 뺀 것. 이 둘은 따로 견준다 */
const rest = once((x) => JSON.stringify(canon({ ...x, order: null, topics: null })));

type Entry = RawContent['papers'][number] & { order?: number };
const idsOf = (list: { id?: string }[]) => list.map((x) => x.id ?? '');
/** 둘 다에 있는 것의 차례가 다르다 */
const isTurned = (from: { id: string }[], to: { id: string }[]) => {
  const shared = (a: { id: string }[], b: { id: string }[]) => { const has = new Set(idsOf(b)); return idsOf(a).filter((id) => has.has(id)).join(); };
  return shared(from, to) !== shared(to, from);
};
/** 빠졌던 id를 넣은 것. 전에 그 앞에 있던 것 가운데 가장 가까운 것의 바로 뒤에 선다 */
const placed = (ids: string[], was: string[], id: string) => {
  const now = ids.filter((x) => x !== id), before = was.slice(0, was.indexOf(id)).findLast((x) => now.includes(x));
  return now.toSpliced(before === undefined ? 0 : now.indexOf(before) + 1, 0, id);
};
const isIn = (content: Content) => { const ids = new Set(idsOf(content.topics)); return (id: string) => ids.has(id); };
/** 지운 항목을 전에 있던 자리에 되살린다 */
const restore = (content: Content, kind: Kind, was: Entry[], x: Entry): Content => {
  const list = content[LIST[kind]] as Entry[], all = new Map([...list.map((y) => [y.id, y] as const), [x.id, only(x, isIn(content))]]);
  const next = placed(idsOf(list), idsOf(was), x.id ?? '').map((id) => all.get(id)!);
  return { ...content, [LIST[kind]]: seated(next, next.map((y) => y.order)) };
};
/** 지운 주제를 되살린다. 논문과 주요 연구 방향에 골라 두었던 것도 돌아온다 */
const revive = (content: Content, from: RawContent, topic: RawContent['topics'][number]): Content => {
  const { id } = topic, next = restore(content, 'topic', from.topics, topic), had = isIn(content), has = isIn(next);
  const chosen = <T extends Chooser>(x: T, old: Chooser): T => (old?.topics?.includes(id) ? { ...x, topics: placed(x?.topics ?? [], old.topics, id) } as T : only(x, (t) => t !== id));
  const papers = new Map(from.papers.map((p) => [p.id, p]));
  next.papers = content.papers.map((p) => (papers.has(p.id) ? chosen(p, papers.get(p.id)) : p));
  const old = from.about?.directions ?? [], now = content.about.directions ?? [];
  if (!old.some((d) => d?.topics?.includes(id))) return next;
  // 줄에는 id가 없다. 고치지 않았으면 전의 것 그대로이고, 고쳤으면 글이 같은 줄에, 그런 줄이 없으면 같은 자리의 줄에 돌아온다
  const lines = [...now], left = new Set(now.keys()), same = old.map((d) => { const i = now.findIndex((x, i) => left.has(i) && rest(x ?? {}) === rest(d ?? {})); left.delete(i); return i; });
  old.forEach((d, n) => { const i = same[n]! >= 0 ? same[n]! : n; if (d?.topics?.includes(id) && (same[n]! >= 0 || left.has(i))) lines[i] = chosen(lines[i], d); });
  const isSame = textOf(old.map((d) => only(d, had))) === textOf(now.map((d) => only(d, had)));
  return { ...next, about: { ...content.about, directions: isSame ? old.map((d) => only(d, has)) : lines } };
};
/** 둘 다에 있는 것끼리 전의 차례로 세운다. 그사이 더한 것은 제자리에 있다 */
const reorder = (content: Content, kind: Kind, was: { id: string }[]): Content => {
  const list = content[LIST[kind]] as Entry[], ids = idsOf(was), both = list.filter((x) => ids.includes(x.id ?? '')).sort((a, b) => ids.indexOf(a.id ?? '') - ids.indexOf(b.id ?? ''));
  return { ...content, [LIST[kind]]: seated(list.map((x) => (ids.includes(x.id ?? '') ? both.shift()! : x)), list.map((x) => x.order)) };
};

/** 하나뿐인 부분의 칸들과, 달라진 곳의 목록에서 그 앞에 붙는 말 */
const FIELDS: Record<Part, [names: Record<string, string>, of: string]> = {
  site: [SITE, ''], professor: [PROFESSOR, '지도교수의 '], about: [{ ...ABOUT, ...VIDEOS }, '연구실 소개의 '], recruitment: [RECRUITMENT, '연구원 모집의 '], contact: [CONTACT, '연락처의 '],
};
/** 방문자 화면의 내용(before)과 다른 곳. 하나씩 취소할 수 있다. 어떤 부분이 생기기 전의 버전에는 그 부분이 없다 */
export const changes = (before: RawContent, to: Content): Change[] => {
  const from = { ...before, topics: before.topics ?? [], papers: before.papers ?? [], members: before.members ?? [] }, out: Change[] = [], has = isIn(to), topicName = (t: { name?: RawText }) => nameOf(t.name) || '이름 없는 주제';
  // 지운 주제는 논문과 주요 연구 방향에서 빠지지만, 그것만 달라진 것은 주제를 지운 것에 들어 있다
  const seen = (all: unknown, f: string) => { const v = (all as Any | null | undefined)?.[f]; return f === 'directions' && Array.isArray(v) ? v.map((d: Chooser) => only(d, has)) : v; };
  for (const [kind, [names, of]] of Object.entries(FIELDS) as [Part, (typeof FIELDS)[Part]][]) {
    for (const f of Object.keys(names)) {
      if (textOf(seen(from[kind], f)) === textOf(seen(to[kind], f))) continue;
      const path = `${kind}/${f}`, old = (from[kind] as Any | null | undefined)?.[f] ?? null;
      out.push({ path, text: of + names[f], back: (c) => put(c, path, f === 'directions' && Array.isArray(old) ? old.map((d: Chooser) => only(d, isIn(c))) : old) });
    }
  }
  if (isTurned(from.topics, to.topics)) out.push({ path: `topic/${to.topics[0]!.id}/name`, text: '주제 순서', back: (c) => reorder(c, 'topic', from.topics) });
  for (const t of to.topics) {
    const old = from.topics.find((x) => x.id === t.id);
    if (!old) { out.push({ path: `topic/${t.id}/name`, text: `주제 추가: ${topicName(t)}`, back: (c) => drop(c, 'topic', t.id) }); continue; }
    for (const f of Object.keys(PARTS) as (keyof typeof PARTS)[]) {
      const path = `topic/${t.id}/${f}`;
      if (textOf(old[f]) !== textOf(t[f])) out.push({ path, text: `${topicName(t)}의 ${PARTS[f]}`, back: (c) => put(c, path, old[f] ?? null) });
    }
  }
  for (const t of from.topics) if (!has(t.id)) out.push({ text: `주제 삭제: ${topicName(t)}`, back: (c) => revive(c, from, t) });
  const whole = (kind: 'paper' | 'member', word: string, called: (x: Entry) => string, was: Entry[]) => {
    const list = to[LIST[kind]] as Entry[], old = new Map(was.map((x) => [x.id, x])), now = new Set(idsOf(list));
    for (const x of list) {
      const id = x.id ?? '', path = `${kind}/${id}`, its = old.get(id);
      if (!its) out.push({ path, text: `${word} 추가: ${called(x)}`, back: (c) => drop(c, kind, id) });
      else if (its !== x && (rest(its) !== rest(x) || textOf(only(its, has).topics) !== textOf(only(x, has).topics))) {
        out.push({ path, text: `${word} 수정: ${called(x)}`, back: (c) => patch(c, [[`${LIST[kind]}/${id}`, { ...only(its, isIn(c)), order: x.order }]]) });
      }
    }
    for (const x of was) if (!now.has(x.id ?? '')) out.push({ text: `${word} 삭제: ${called(x)}`, back: (c) => restore(c, kind, was, x) });
  };
  whole('paper', '논문', (p) => nameOf(p.title) || '제목 없는 논문', from.papers);
  whole('member', '구성원', (m) => nameOf((m as { name?: RawText }).name) || '이름 없는 구성원', from.members as Entry[]);
  if (isTurned(from.members, to.members)) out.push({ path: 'members', text: '구성원 순서', back: (c) => reorder(c, 'member', from.members) });
  return out;
};
/** 기록에 남길 글 */
export const summary = (diff: Change[]) => `${diff[0]?.text ?? ''}${diff.length > 1 ? ` 외 ${diff.length - 1}건` : ''}`;
/** 예전 내용을 가져온다. 그때 없던 부분은 지금 것을 둔다 */
export const recall = (content: Content, old: RawContent): Content => {
  const next = { ...content };
  for (const part of Object.keys(ONE) as Part[]) if (old[part]) Object.assign(next, { [part]: old[part] });
  for (const list of LISTS) { const all = old[list] as Entry[] | undefined; if (all) Object.assign(next, { [list]: seated(all, all.map((x) => x.order)) }); }
  return next;
};
