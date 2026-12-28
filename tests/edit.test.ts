// 내용을 바꾸는 함수
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, byId, drop, exact, get, move, nameOf, patch, put, split } from '../src/admin/edit.ts';
import type { Content } from '../src/admin/types.ts';

const START: Content = {
  site: { name: { ko: '연구실', en: 'Lab' }, areas: ['가', '나'] },
  professor: { career: [{ year: 2020, what: '하나' }, { year: 2019, what: '둘' }] },
  about: { directions: [{ what: '방향', topics: ['t1', 't2'] }, { what: '다른 방향', topics: ['t2'] }] },
  recruitment: {},
  contact: {},
  topics: [{ id: 't1', order: 1, name: '주제 1' }, { id: 't2', order: 2, name: '주제 2' }],
  papers: [{ id: 'p1', order: 1, title: 'A', topics: ['t1'] }, { id: 'p2', order: 2, title: 'B', topics: ['t2'] }, { id: 'p3', order: 3, title: 'C' }],
  // 화면에서는 박사 과정(m1, m4)과 학부생(m2, m3)이 다른 명단에 있다
  members: [{ id: 'm1', order: 1, course: 'phd' }, { id: 'm2', order: 2, course: 'undergraduate' }, { id: 'm3', order: 3, course: 'undergraduate' }, { id: 'm4', order: 4, course: 'phd' }],
};
const kept = exact(START);
const orders = (list: { id?: string; order: number }[]) => list.map((x) => `${x.id}:${x.order}`).join(' ');

test('한 칸에 적으면 그 항목만 새것이고 나머지는 같은 객체다', () => {
  const next = put(START, 'paper/p2/title', '새 제목');
  assert.equal(get(next, 'paper/p2/title'), '새 제목');
  assert.deepEqual(next.papers.map((p, i) => p === START.papers[i]), [true, false, true]);
  for (const part of ['site', 'professor', 'about', 'recruitment', 'contact', 'topics', 'members'] as const) assert.equal(next[part], START[part], part);
  const line = put(START, 'professor/career/1/what', '셋');
  assert.deepEqual([get(line, 'professor/career/1/what'), line.professor.career?.[0] === START.professor.career?.[0]], ['셋', true]);
  assert.equal(get(put(START, 'site/areas/1', '다'), 'site/areas/1'), '다');
  assert.equal(exact(START), kept);
});

test('없는 항목과 그사이 비어 버린 목록의 줄에는 적히지 않는다', () => {
  assert.equal(put(START, 'paper/none/title', 'x'), START);
  assert.equal(put(START, 'nothing/x/y', 'x'), START);
  assert.equal(get(START, 'paper/none/title'), undefined);
  assert.equal(get(START, 'contact/links/0/url'), undefined);
  for (const career of [null, undefined, []]) {
    const empty = { ...START, professor: { career } };
    assert.equal(exact(put(empty, 'professor/career/1/what', 'x')), exact(empty));
  }
  // 비어 있던 칸에는 적힌다
  assert.deepEqual(put(START, 'contact/phone', '1').contact, { phone: '1' });
});

test('더하면 끝에 온다', () => {
  assert.equal(orders(add(START, 'topic', { id: 't3' }).topics), 't1:1 t2:2 t3:3');
  assert.equal(orders(add({ ...START, topics: [] }, 'topic', { id: 't3' }).topics), 't3:1');
});

test('주제를 지우면 논문과 주요 연구 방향에서도 빠진다', () => {
  const next = drop(START, 'topic', 't1');
  assert.deepEqual([byId(next, 'topic', 't1'), next.papers[0]!.topics, next.about.directions?.map((d) => d?.topics)], [undefined, [], [['t2'], ['t2']]]);
  assert.deepEqual([next.papers[1] === START.papers[1], next.papers[2] === START.papers[2], next.about.directions?.[1] === START.about.directions?.[1]], [true, true, true]);
  // 고르지 않은 주제를 지우면 소개는 그대로다
  const other = drop(add(START, 'topic', { id: 't9' }), 'topic', 't9');
  assert.deepEqual([other.about === START.about, other.papers.every((p, i) => p === START.papers[i])], [true, true]);
  const paper = drop(START, 'paper', 'p1');
  assert.deepEqual([paper.papers.length, paper.topics === START.topics], [2, true]);
});

test('자리를 바꾸면 둘만 달라지고 차례는 자리에 남는다', () => {
  const next = move(START, 'topic', 't2', -1);
  assert.equal(orders(next.topics), 't2:1 t1:2');
  assert.equal(move(START, 'topic', 't1', -1), START);
  assert.equal(move(START, 'topic', 't2', 1), START);
  assert.equal(move(START, 'topic', 'none', 1), START);
});

test('구성원은 같은 명단에 있는 것끼리 자리를 바꾼다', () => {
  const next = move(START, 'member', 'm4', -1);
  assert.equal(orders(next.members), 'm4:1 m2:2 m3:3 m1:4');
  assert.deepEqual([next.members[1] === START.members[1], next.members[2] === START.members[2]], [true, true]);
  assert.equal(move(START, 'member', 'm2', -1), START);
  assert.equal(orders(move(START, 'member', 'm2', 1).members), 'm1:1 m3:2 m2:3 m4:4');
});

test('차례가 같은 둘은 id의 차례로 서고, 자리를 바꾸면 차례가 달라진다', () => {
  const tie = patch(START, [['topics/tb', { id: 'tb', order: 2 }], ['topics/ta', { id: 'ta', order: 2 }]]);
  assert.equal(orders(tie.topics), 't1:1 t2:2 ta:2 tb:2');
  const next = move(tie, 'topic', 'tb', -1);
  assert.equal(orders(next.topics), 't1:1 t2:2 tb:3 ta:4');
  assert.deepEqual([next.topics[0] === tie.topics[0], next.topics[1] === tie.topics[1]], [true, true]);
});

test('나눈 것을 다시 넣으면 처음과 같고, null은 지운다', () => {
  assert.deepEqual([...split(START).keys()].slice(0, 6), ['site/main', 'site/professor', 'site/about', 'site/recruitment', 'site/contact', 'topics/t1']);
  const none = { site: {}, professor: {}, about: {}, recruitment: {}, contact: {}, topics: [], papers: [], members: [] };
  assert.equal(exact(patch(none, [...split(START)].reverse())), kept);
  const next = patch(START, [['papers/p2', null], ['papers/none', null], ['site/contact', { phone: '1' }], ['site/about', null]]);
  assert.deepEqual([orders(next.papers), next.contact, next.about === START.about, next.topics === START.topics], ['p1:1 p3:3', { phone: '1' }, true, true]);
  assert.equal(exact(START), kept);
});

test('견줄 때는 키의 순서만 다른 것이 같은 것이다', () => {
  assert.equal(exact({ a: 1, b: { c: [1, 2], d: null } }), exact({ b: { d: null, c: [1, 2] }, a: 1 }));
  for (const other of [{ a: [2, 1] }, { a: [1, 2, ''] }, { a: [1, 2], b: null }]) assert.notEqual(exact({ a: [1, 2] }), exact(other));
});

test('이름은 한국어, 없으면 영어', () => {
  assert.deepEqual([nameOf({ ko: '가', en: 'A' }), nameOf({ ko: '', en: 'A' }), nameOf('B'), nameOf(null), nameOf(3)], ['가', 'A', 'B', '', '3']);
});
