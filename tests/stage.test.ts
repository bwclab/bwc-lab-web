import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from '../src/lab/pages.ts';
import type { RawContent } from '../src/lab/types.ts';
import { patch } from '../src/admin/page/patch.ts';
import { hasPage, placesOf, reach, samePage, wayTo, type Place } from '../src/admin/page/way.ts';
import { Node, parse, type Text } from './dom.ts';
import { labOf, page as html } from './render.ts';

// ---- 다른 곳만 고치기 ----
type Any = Node | Text;
const over = new WeakMap<Any, Node>(); // 요소마다 그것이 든 요소
const settle = (n: Node): Node => { for (const c of n.childNodes) { over.set(c, n); if (c instanceof Node) settle(c); } if (n.content) settle(n.content); return n; };
Object.defineProperties(Node.prototype, {
  firstChild: { get(this: Node) { return this.childNodes[0] ?? null; } },
  parentNode: { get(this: Node) { return over.get(this) ?? null; } },
  nextSibling: { get(this: Node) { const its = over.get(this)?.childNodes ?? []; return its[its.indexOf(this) + 1] ?? null; } },
  removeChild: { value(this: Node, n: Any) { assert.equal(over.get(n), this); this.childNodes.splice(this.childNodes.indexOf(n), 1); over.delete(n); } },
  insertBefore: { value(this: Node, n: Any, after: Any | null) {
    const from = over.get(n);
    if (from) from.childNodes.splice(from.childNodes.indexOf(n), 1);
    assert.ok(!after || over.get(after) === this);
    this.childNodes.splice(after ? this.childNodes.indexOf(after) : this.childNodes.length, 0, n); over.set(n, this);
  } },
});
const edits = (live: Node, from: Node, to: Node) => patch(...([live, from, to, (n: Any) => (n instanceof Node ? settle(n.clone(null)) : n.clone())] as unknown as Parameters<typeof patch>));
const change = (live: Node, from: Node, to: Node) => { const its = edits(live, from, to); assert.ok(its); for (const edit of its) edit(); };
/** 떠오르는 차례를 뺀 HTML. 화면에 이미 있는 것의 차례는 고치지 않는다 */
const text = (n: Any): string => (n instanceof Node ? `<${n.tag} ${Object.entries(n.at).map(([k, v]) => `${k}=${v.replace(/animation-delay:[^;]*;?/, '')}`).filter((x) => x !== 'style=').sort().join(' ')}>${[...n.childNodes, ...(n.content ? [n.content] : [])].map(text).join('')}</>` : `"${n.nodeValue}"`);
const equal = (a: Node, b: Node) => text(a) === text(b);
const open = (n: Node) => settle(n.clone(null));
const by = (n: Node, k: string, v: string) => n.querySelectorAll('.' + k).find((e) => Object.values(e.at).includes(v))!;

const LAB: RawContent = {
  site: { name: { ko: '연구실', en: 'Lab' } },
  professor: { name: { ko: '홍길동', en: 'Gildong Hong' }, career: [{ what: { ko: '교수', en: 'Professor' }, from: 2001 }] },
  about: { goals: [{ what: '하나' }, { what: '둘' }], demos: ['a', 'b', 'c'].map((k) => ({ what: { ko: `영상 ${k}`, en: `Video ${k}` }, url: 'https://youtu.be/aB3_-xYz90' + k })) },
  topics: ['a', 'b', 'c'].map((id) => ({ id, name: { ko: `주제 ${id}`, en: `Topic ${id}` }, parts: [{ ko: '부분', en: 'Part' }], method: { ko: '방법', en: 'Method' } })),
  papers: [
    ...Array.from({ length: 15 }, (_, i) => ({ id: `p${i}`, title: `Paper ${i}`, venue: 'Journal', year: 2020 - i, kind: 'intl-journal', topics: i % 2 ? ['a'] : ['b'] })),
    { id: 'home', title: 'Home paper', venue: 'Journal', year: 2010, kind: 'dom-journal', topics: [] },
    { id: 'code', title: 'Code', year: 2021, kind: 'code', topics: ['b', 'c'] },
  ],
  members: ['m1', 'm2', 'm3'].map((id) => ({ id, name: { ko: `사람 ${id}`, en: `Person ${id}` }, course: 'phd' })),
} as RawContent;
const HOME = { view: 'home' } as Page, PAPERS = { view: 'publications' } as Page, of = (id: string): Page => ({ view: 'topic', id });
const drawn = (lab: RawContent, page = HOME, edit = true) => parse(html('ko', lab, page, edit));

/** 고친 화면이 새 HTML과 같다. 돌려주는 것은 화면 */
const turn = (before: RawContent, after: RawContent, page = HOME, was = true, now = true) => {
  const from = drawn(before, page, was), to = drawn(after, page, now), live = open(from), old = open(from);
  change(live, from, to);
  assert.ok(equal(live, to));
  change(live, to, from);
  assert.ok(equal(live, old));
  change(live, from, to);
  return live;
};

test('목록에 더하거나 빼거나 차례를 바꾸거나 적어도 새로 그린 HTML과 같아지고, 거꾸로도 같다', () => {
  const { topics, papers, members = [], about } = LAB, demos = about!.demos!, more = { id: 'x', name: '새것', title: 'New', year: 2015, kind: 'intl-journal', topics: ['a'], course: 'masters' };
  const changes: Partial<RawContent>[] = [
    { topics: [topics[0]!, more, ...topics.slice(1)] }, { topics: topics.slice(1) }, { topics: [topics[2]!, topics[0]!, topics[1]!] }, { topics: [] }, { topics: topics.map((t) => ({ ...t, parts: [], name: '한 이름' })) },
    { papers: [...papers, more] }, { papers: papers.slice(3) }, { papers: papers.map((p) => ({ ...p, year: 2015 })) }, { papers: papers.map((p, i) => ({ ...p, year: 2000 + i })) }, { papers: [] },
    { members: [more, ...members] }, { members: [members[1]!, members[0]!, members[2]!] }, { members: members.map((m, i) => (i ? m : { ...m, course: 'masters', email: 'a@example.org', department: '학과' })) }, { members: [] },
    { about: { goals: [...about!.goals!].reverse() } }, { about: { goals: [] } }, ...[[], [demos[2], demos[0], demos[1]], demos.slice(1), [demos[0], { url: 'x' }, ...demos.slice(1)], demos.map((v) => ({ ...v, what: 'A-b/C-d', text: '설명' }))].map((demos) => ({ about: { ...about, demos } as RawContent['about'] })),
    { about: { ...about, exercises: demos } }, { professor: undefined }, { site: { name: '<b>&"' } },
  ];
  for (const some of changes) for (const page of [HOME, PAPERS, of('a')]) if (hasPage(labOf({ ...LAB, ...some }), page)) turn(LAB, { ...LAB, ...some }, page);
});

test('목록이 바뀌어도 나머지 형제의 요소는 그대로다', () => {
  const same = (some: Partial<RawContent>, kind: string, ids: string[], page = HOME) => {
    const from = drawn(LAB, page), to = drawn({ ...LAB, ...some }, page), live = open(from), old = ids.map((id) => by(live, kind, id));
    change(live, from, to);
    assert.ok(old.every(Boolean));
    ids.forEach((id, i) => assert.equal(by(live, kind, id), old[i], `${kind} ${id}`));
  };
  const { topics: [a, b, c], members: [m1, m2, m3] = [], papers } = LAB, x = { id: 'x', name: '새것' };
  same({ topics: [a!, x, b!, c!] }, 'door', ['topic-a', 'topic-b', 'topic-c']);
  same({ topics: [b!, c!] }, 'door', ['topic-b', 'topic-c']);
  same({ topics: [c!, a!, b!] }, 'door', ['topic-a', 'topic-b', 'topic-c']);
  same({ members: [{ ...x, course: 'phd' }, m3!, m1!, m2!] }, 'peer', ['who-m1', 'who-m2', 'who-m3']);
  same({ members: [m1!, m3!] }, 'peer', ['who-m1', 'who-m3']);
  const [v0, v1, v2] = LAB.about!.demos!;
  same({ about: { ...LAB.about, demos: [v0!, { ...v1, url: 'https://example.org' }, v2!] } }, 'clip', ['about/demos/0', 'about/demos/2']);
  same({ about: { ...LAB.about, demos: [v0!, v1!, v2!, { url: v0!.url }] } }, 'clip', ['about/demos/0', 'about/demos/1', 'about/demos/2']);
  const line = { what: '강사', from: 1999 }, [old] = LAB.professor!.career!, page: Page = { view: 'professor' }, before = drawn({ ...LAB, professor: { career: [old!, line] } }, page), live = open(before);
  const lines = () => live.querySelectorAll('li').filter((e) => e.at['data-edit']?.startsWith('professor/career/')).map((e) => [e.at['data-edit'], e] as const), its = new Map(lines());
  change(live, before, drawn({ ...LAB, professor: { career: [old!, { ...line, from: 2010 }] } }, page)); // 연도가 바뀌어 위로 올라간다
  assert.deepEqual(lines().map(([k]) => k), ['professor/career/1', 'professor/career/0']);
  for (const [k, e] of lines()) assert.equal(e, its.get(k!), k);
  same({ papers: [{ id: 'x', title: 'New', year: 2020, kind: 'intl-journal' }, ...papers.slice(1)] }, 'entry', ['paper/p1', 'paper/p2', 'paper/p14'], PAPERS);
  same({ papers: papers.map((p) => (p.id === 'p1' ? { ...p, title: 'Other' } : p)) }, 'entry', ['paper/p0', 'paper/p1', 'paper/p2'], PAPERS);
});

test('논문의 연도가 옮겨 가도 다른 연도의 묶음은 그대로다', () => {
  const from = drawn(LAB, PAPERS), to = drawn({ ...LAB, papers: LAB.papers.map((p) => (p.id === 'p2' ? { ...p, year: 1990 } : p)) }, PAPERS), live = open(from);
  const years = () => new Map(live.querySelectorAll('.year').map((e) => [e.querySelector('h2')!.textContent, e])), old = years();
  change(live, from, to);
  assert.ok(old.has('2019') && !years().has('2018') && years().has('1990'));
  for (const [year, e] of years()) if (year !== '1990') assert.equal(e, old.get(year), year);
});

test('동작이 바꿔 둔 상태는 남고, 이미 떠오른 것이 다시 떠오르지 않는다', () => {
  const from = drawn(LAB), to = drawn({ ...LAB, topics: LAB.topics.map((t) => ({ ...t, name: '바뀐 이름' })) }), live = open(from), [tab] = live.querySelectorAll('.tab'), lamp = live.querySelector('.lamp')!;
  tab!.at['aria-current'] = 'true'; lamp.at['aria-checked'] = 'true';
  change(live, from, to);
  assert.deepEqual([tab!.at['aria-current'], lamp.at['aria-checked'], by(live, 'door', 'topic-a').querySelector('h3')!.textContent], ['true', 'true', '바뀐 이름']);
  const [a, b] = ['<p style="animation-delay:55ms;color:red">가</p>', '<p style="animation-delay:110ms;color:red">나</p>', '<p style="animation-delay:55ms;color:blue">가</p>'].map(parse) as [Node, Node], c = parse('<p style="animation-delay:55ms;color:blue">가</p>'), its = open(a);
  change(its, a, b); assert.deepEqual([its.children[0]!.at.style, its.textContent], [a.children[0]!.at.style, '나']);
  change(its, b, c); assert.equal(its.children[0]!.at.style, c.children[0]!.at.style);
});

test('수정 화면과 방문자 화면을 오가도 요소는 그대로다', () => {
  const from = drawn(LAB), to = drawn(LAB, HOME, false), live = open(from), all = (n: Node): Node[] => n.children.flatMap((e) => [e, ...all(e)]), old = all(live).filter((e) => 'data-edit' in e.at && e.at.class); // 클래스가 없는 것은 수정할 때만 있는 감싼 요소다
  change(live, from, to);
  assert.ok(old.length > 20 && equal(live, to));
  assert.ok(old.every((e) => { let up: Node | undefined = e; while (up && up !== live) up = over.get(up); return up === live; }));
});

test('구성원의 팝업에 나올 것(template)도 고친다', () => {
  const live = turn(LAB, { ...LAB, members: LAB.members!.map((m) => ({ ...m, department: '새 학과' })) }), its = live.querySelectorAll('template');
  assert.equal(its.length, 3);
  assert.ok(its.every((t) => t.content!.textContent.includes('새 학과')));
});

test('화면이 앞의 HTML과 어긋나 있으면 아무것도 고치지 않는다', () => {
  const [from, to] = ['<div><p>a</p><p>b</p></div>', '<div><p>가</p><p>나</p></div>'].map(parse) as [Node, Node], live = open(parse('<div><p>a</p></div>'));
  assert.equal(edits(live, from, to), null);
  assert.equal(live.textContent, 'a');
});

// ---- 고치는 칸이 보이는 곳 ----
const lab = labOf(LAB), at = (page: Page, who = '', list?: Place['list']): Place => ({ page, who, ...(list && { list }) });
const way = (path: string, here: Place, { topic = null, found = false, fresh = true, content = LAB }: { topic?: string | null; found?: boolean; fresh?: boolean; content?: RawContent } = {}) => wayTo({ path, topic }, content, labOf(content), here, () => found, fresh);

test('부분의 칸은 스크롤 페이지에서, 지금 페이지에도 있으면 거기에서 본다', () => {
  assert.deepEqual(way('about/goals/0/what/ko', at(of('a'))), at(HOME));
  assert.equal(way('contact/room', at(HOME)), null);
  assert.equal(way('site/school', at({ view: 'professor' }), { found: true }), null);
  assert.deepEqual(way('site/school', at(PAPERS)), at(HOME));
});

test('지도교수의 학력, 경력, 활동은 세부 페이지에서 본다', () => {
  assert.deepEqual(way('professor/career/0/what', at(HOME)), at({ view: 'professor' }));
  assert.equal(way('professor/name', at(HOME), { found: true }), null);
  assert.equal(way('professor/name', at({ view: 'professor' })), null);
  assert.deepEqual(way('professor/name', at(of('a'))), at(HOME));
  assert.equal(way('professor/career', at(HOME), { content: { ...LAB, professor: { name: '홍길동' } } }), null); // 세부 페이지가 없다
});

test('주제의 칸은 그 주제의 페이지에서, 카드에 있는 것은 카드에서 본다', () => {
  assert.deepEqual(way('topic/a/method', at(HOME)), at(of('a')));
  assert.equal(way('topic/a/method', at(of('a'))), null);
  assert.deepEqual(way('topic/a/method', at(of('b'))), at(of('a')));
  assert.deepEqual(way('topic/a/line', at(of('a'))), at(HOME));
  assert.equal(way('topic/a/name', at(of('a')), { found: true }), null);
  assert.deepEqual(way('topic/a/name', at(PAPERS)), at(HOME));
  assert.deepEqual(way('topic/a/parts', at(HOME)), at(of('a'))); // 휴대폰의 카드에는 없다
  assert.equal(way('topic/a/parts', at(HOME), { found: true }), null);
  assert.deepEqual(way('topic/gone/method', at(of('b'))), at(HOME));
});

test('구성원은 팝업을 연 채로 고치고, 사람이 닫은 뒤에는 카드에 없는 칸을 고칠 때만 다시 연다', () => {
  assert.deepEqual(way('member/m1/name', at(HOME)), at(HOME, 'm1'));
  assert.equal(way('member/m1/name', at(HOME, 'm1')), null);
  assert.deepEqual(way('member/m2/name', at(HOME, 'm1')), at(HOME, 'm2'));
  assert.deepEqual(way('member/m1/name', at(of('a'))), at(HOME, 'm1'));
  assert.equal(way('member/m1/email', at(HOME), { fresh: false }), null);
  assert.equal(way('member/m1/email', at(HOME, 'm1'), { fresh: false }), null);
  assert.deepEqual(way('member/m1/links', at(HOME), { fresh: false }), at(HOME, 'm1'));
  assert.deepEqual(way('member/m1', at(HOME, 'm1')), at(HOME)); // 명단에서 차례를 바꾼다
  assert.deepEqual(way('member/m1/name', at(HOME, 'm1'), { content: { ...LAB, members: [] }, fresh: false }), at(HOME)); // 이름을 지웠다
});

test('논문은 연 주제, 지금 보이는 곳, 전체 목록의 차례로 본다', () => {
  assert.deepEqual(way('paper/p1/title', at(HOME), { topic: 'a' }), at(of('a')));
  assert.deepEqual(way('paper/p1/title', at(PAPERS), { topic: 'a', found: true }), at(of('a')));
  assert.equal(way('paper/p1/title', at(of('a')), { topic: 'a' }), null);
  assert.equal(way('paper/p1/title', at(HOME), { topic: 'b', found: true }), null); // 고르지 않은 주제이면 보이는 곳에서
  assert.equal(way('paper/p0/title', at(HOME), { found: true }), null);
  assert.deepEqual(way('paper/p14/title', at(HOME)), at(PAPERS, '', { all: true }));
  assert.equal(way('paper/none/title', at(HOME)), null);
  assert.deepEqual(way('paper/code/title', at(HOME)), at(of('b'))); // 코드는 주제의 페이지에만 있다
  assert.equal(way('paper/code/title', at(of('c'))), null);
  assert.deepEqual(way('paper/code/title', at(of('a'))), at(of('b')));
});

test('전체 목록은 그 논문이 보이는 만큼만 바꾼다', () => {
  assert.deepEqual(reach({ kind: 'intl-journal' }, lab, 'p1'), { kind: 'intl-journal' });
  assert.deepEqual(reach({ kind: 'dom-journal' }, lab, 'p1'), {});
  assert.deepEqual(reach({ query: 'zzz' }, lab, 'p1'), {});
  assert.deepEqual(reach({ kind: 'intl-journal', all: true }, lab, 'p14'), { kind: 'intl-journal', all: true });
  assert.deepEqual(reach({}, lab, 'p14'), { all: true });
});

test('자기 자리가 없는 칸은 그것이 든 항목이나 목록에 두른다', () => {
  assert.equal(placesOf('site/logo/ko', LAB)[0], 'site/logo');
  assert.deepEqual(placesOf('professor/career/2/what', LAB), ['professor/career/2/what', 'professor/career/2', 'professor/career']);
  assert.deepEqual(placesOf('recruitment/positions/0/url', LAB), ['recruitment/positions/0/link', 'recruitment/positions/0', 'recruitment/positions']);
  assert.deepEqual(placesOf('member/m1/email', LAB), ['member/m1/email', 'member/m1', 'members/phd']);
  assert.deepEqual(placesOf('paper/p1/venue', LAB).slice(0, 2), ['paper/p1/venue', 'paper/p1']);
  assert.deepEqual(placesOf('topic/a/line', LAB), ['topic/a/line']);
});

test('있는 페이지만 있다고 한다', () => {
  assert.ok(hasPage(lab, of('a')) && !hasPage(lab, of('gone')) && hasPage(lab, { view: 'professor' }) && !hasPage(labOf({}), { view: 'professor' }));
  assert.ok(samePage(of('a'), of('a')) && !samePage(of('a'), of('b')) && !samePage(HOME, PAPERS));
});
