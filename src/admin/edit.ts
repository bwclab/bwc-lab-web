// 내용을 바꾸는 함수. 모두 새 내용을 돌려주고, 바뀌지 않은 항목은 같은 객체 그대로 둔다: 무엇을 저장하고 다시 그릴지 이것으로 안다.
// path는 한 칸의 자리다: site/name, professor/career/1/what, topic/otfs/background, paper/p07/title, member/m03/department
import { listOf } from '../lab/prepare.ts';
import type { RawText } from '../lab/types.ts';
import type { Content, Listed } from './types.ts';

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
/** 지운다. 주제는 논문과 주요 연구 방향에 고른 것에서도 뺀다 */
export const drop = (content: Content, kind: Kind, id: string): Content => {
  const out = { ...content, [LIST[kind]]: (content[LIST[kind]] as Listed<unknown>[]).filter((x) => x.id !== id) };
  if (kind !== 'topic') return out;
  const without = <T extends { topics?: string[] | null } | null | undefined>(x: T): T => (x?.topics?.includes(id) ? { ...x, topics: x.topics.filter((t) => t !== id) } : x);
  const { directions } = content.about;
  if (directions?.some((d) => d?.topics?.includes(id))) out.about = { ...content.about, directions: directions.map(without) };
  return { ...out, papers: content.papers.map(without) };
};
/** 앞(-1)이나 뒤(1)의 것과 자리를 바꾼다. 구성원은 화면에서 같은 명단에 있는 것끼리 */
export const move = (content: Content, kind: Kind, id: string, step: 1 | -1): Content => {
  const list = content[LIST[kind]] as Listed<Any>[], i = list.findIndex((x) => x.id === id), its = (x: unknown) => listOf(x as Item<'member'>);
  let k = i + step;
  if (kind === 'member') while (list[k] && its(list[k]) !== its(list[i])) k += step;
  if (i < 0 || !list[k]) return content;
  const next = [...list];
  [next[i], next[k]] = [list[k]!, list[i]!];
  // 차례(order)는 자리에 남는다. 두 사람이 함께 더하면 같은 수가 있을 수 있어, 그때는 앞의 것보다 하나 크게 한다
  let last = -Infinity;
  return { ...content, [LIST[kind]]: next.map((x, n) => { last = Math.max(list[n]!.order, last + 1); return x.order === last ? x : { ...x, order: last }; }) };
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

/** 목록과 제목에 쓸 이름. 한국어가 없으면 영어 */
export const nameOf = (v: RawText): string => String((v && typeof v === 'object' ? v.ko || v.en : v) || '');
