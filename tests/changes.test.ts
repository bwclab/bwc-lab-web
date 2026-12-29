// 방문자 화면과 달라진 곳의 목록과 취소, 예전 내용 불러오기
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, byId, changes, drop, exact, get, move, patch, put, recall, summary } from '../src/admin/edit.ts';
import type { Content } from '../src/admin/types.ts';
import type { RawContent } from '../src/lab/types.ts';

const START: Content = {
  site: { name: { ko: '연구실', en: 'Lab' } },
  professor: { career: [{ year: 2020, what: '하나' }] },
  about: { directions: [{ what: '방향 1', topics: ['t1', 't2'] }, { what: '방향 2', topics: ['t2'] }, { what: '방향 3', topics: ['t3'] }] },
  recruitment: {},
  contact: { phone: '1' },
  topics: [{ id: 't1', order: 1, name: { ko: '주제 1' } }, { id: 't2', order: 2, name: { ko: '주제 2' } }, { id: 't3', order: 3, name: { ko: '주제 3' } }],
  papers: [{ id: 'p1', order: 1, title: 'A', topics: ['t1', 't2'] }, { id: 'p2', order: 2, title: 'B', topics: ['t2'] }, { id: 'p3', order: 3, title: 'C' }],
  members: [{ id: 'm1', order: 1, name: { ko: '가' }, course: 'phd' }, { id: 'm2', order: 2, name: { ko: '나' }, course: 'phd' }, { id: 'm3', order: 3, name: { ko: '다' }, course: 'master' }],
} as Content;
const texts = (c: Content, from = START) => changes(from, c).map((x) => x.text);
const paths = (c: Content) => changes(START, c).map((x) => x.path);
/** 그 줄을 취소한다 */
const cancel = (c: Content, text: string) => { const its = changes(START, c).find((x) => x.text === text); assert.ok(its, `${text} 없음: ${texts(c)}`); return its.back(c); };
/** 여러 차례로 모두 취소해 본다. 하나를 취소하면 그 줄만 없어지고, 끝에는 처음과 같다 */
const isUndone = (c: Content) => {
  for (const next of [0, -1, 1]) {
    let now = c;
    for (let all = changes(START, now); all.length; all = changes(START, now)) {
      const i = next === 1 ? all.length >> 1 : next, one = all.at(i)!;
      now = one.back(now);
      assert.deepEqual(texts(now), all.filter((x) => x !== one).map((x) => x.text), `${one.text}을(를) 취소한 뒤`);
    }
    for (const list of ['topics', 'papers', 'members'] as const) assert.deepEqual(now[list].map((x) => x.id), START[list].map((x) => x.id), list);
    assert.deepEqual([now.papers.map((p) => p.topics ?? []), now.about.directions?.map((d) => d?.topics)], [START.papers.map((p) => p.topics ?? []), START.about.directions?.map((d) => d?.topics)]);
  }
};

test('달라지지 않았으면 비어 있다. 키의 순서, 빈 글과 없는 글, 적힌 차례의 수는 가리지 않는다', () => {
  assert.deepEqual(changes(START, START), []);
  const same = { ...START, site: { name: { en: 'Lab', ko: '연구실' }, school: '' }, recruitment: { positions: [] }, members: START.members.map((m) => ({ ...m, order: m.order * 10 })) } as unknown as Content;
  assert.deepEqual(changes(START, same), []);
});

test('달라진 곳의 글, 차례, 자리', () => {
  let c = put(START, 'site/name', { ko: '새 연구실' });
  c = put(c, 'professor/career/0/what', '둘');
  c = put(c, 'contact/phone', '2');
  c = put(c, 'topic/t2/method', { ko: '방법' });
  c = add(c, 'topic', { id: 't4' });
  c = put(c, 'paper/p1/title', 'A2');
  c = drop(c, 'paper', 'p3');
  c = add(c, 'paper', { id: 'p4' });
  c = drop(c, 'member', 'm2');
  c = put(c, 'member/m1/name', { en: 'Ga' });
  assert.deepEqual(changes(START, c).map((x) => [x.path, x.text]), [
    ['site/name', '연구실 이름'], ['professor/career', '지도교수의 경력'], ['contact/phone', '연락처의 전화번호'],
    ['topic/t2/method', '주제 2의 연구 방법'], ['topic/t4/name', '주제 추가: 이름 없는 주제'],
    ['paper/p1', '논문 수정: A2'], ['paper/p4', '논문 추가: 제목 없는 논문'], [undefined, '논문 삭제: C'],
    ['member/m1', '구성원 수정: Ga'], [undefined, '구성원 삭제: 나'],
  ]);
  isUndone(c);
});

test('영상은 종류마다 한 줄이다. 영상이 없던 버전과도 견준다', () => {
  const url = 'https://youtu.be/aB3_-xYz901';
  let c = put(START, 'about/exercises', [{ url }]);
  c = put(put(c, 'about/demos', [{}, { url }]), 'about/demos/0/what', { ko: '제목' });
  assert.deepEqual(changes(START, c).map((x) => [x.path, x.text]), [['about/demos', '연구실 소개의 연구 시연 영상'], ['about/exercises', '연구실 소개의 교재 실습 영상']]);
  isUndone(c);
  assert.deepEqual(texts(put(c, 'about/demos', [...c.about.demos!].reverse()), c), ['연구실 소개의 연구 시연 영상']);
  assert.deepEqual(changes(START, { ...START, about: { ...START.about, demos: [], capstones: [] } }), []);
});

test('차례가 달라진 것은 목록마다 한 줄이다. 더하거나 지운 것만으로는 나오지 않는다', () => {
  const c = move(move(move(START, 'topic', 't3', -1), 'topic', 't3', -1), 'member', 'm1', 1);
  assert.deepEqual([texts(c), paths(c)], [['주제 순서', '구성원 순서'], ['topic/t3/name', 'members']]);
  isUndone(c);
  // 옮긴 사람을 고친 것만 취소하면 옮긴 것은 남는다
  isUndone(put(c, 'member/m1/name', { ko: '새 이름' }));
  isUndone(drop(add(put(c, 'topic/t1/name', { ko: '새 이름' }), 'topic', { id: 't4' }), 'member', 'm2'));
});

test('주제를 지운 것은 한 줄이고, 취소하면 논문과 주요 연구 방향에 골라 둔 것도 돌아온다', () => {
  const c = drop(START, 'topic', 't2');
  assert.deepEqual(changes(START, c).map((x) => [x.path, x.text]), [[undefined, '주제 삭제: 주제 2']]);
  const back = cancel(c, '주제 삭제: 주제 2');
  assert.deepEqual([back.topics.map((t) => t.id), back.papers[0]!.topics, back.about.directions?.[0]?.topics], [['t1', 't2', 't3'], ['t1', 't2'], ['t1', 't2']]);
  isUndone(c);
  isUndone(drop(c, 'topic', 't1'));
});

test('지운 주제를 되살려도 그사이 고친 논문과 방향은 그대로 남는다', () => {
  let c = drop(START, 'topic', 't2');
  c = put(c, 'paper/p1/title', 'A2');
  c = put(c, 'paper/p2/topics', ['t3']);
  c = put(c, 'about/directions/0/what', '고친 방향');
  assert.deepEqual(texts(c), ['연구실 소개의 주요 연구 방향', '주제 삭제: 주제 2', '논문 수정: A2', '논문 수정: B']);
  const back = cancel(c, '주제 삭제: 주제 2');
  assert.deepEqual([get(back, 'paper/p1/title'), back.papers[0]!.topics, back.papers[1]!.topics, back.about.directions?.[0]], ['A2', ['t1', 't2'], ['t2', 't3'], { what: '고친 방향', topics: ['t1', 't2'] }]);
  isUndone(c);
  // 지운 채로 논문을 취소하면 지운 주제는 돌아오지 않는다
  assert.deepEqual(byId(cancel(c, '논문 수정: B'), 'paper', 'p2')?.topics, []);
});

test('취소해도 다른 항목은 같은 객체다', () => {
  const c = put(put(START, 'paper/p1/title', 'A2'), 'site/name', { ko: '새 연구실' }), back = cancel(c, '논문 수정: A2');
  assert.deepEqual([back.papers[1] === c.papers[1], back.site === c.site, back.topics === c.topics, back.about === c.about], [true, true, true, true]);
});

test('그사이 다른 사람이 고친 것에도 그 줄만 취소된다', () => {
  const line = changes(START, put(START, 'topic/t1/method', { ko: '방법' }))[0]!;
  const later = patch(put(START, 'topic/t1/method', { ko: '방법' }), [['papers/p2', null], ['topics/t1', { id: 't1', order: 1, name: { ko: '남의 이름' }, method: { ko: '방법' } }]]);
  assert.deepEqual(texts(line.back(later)), ['남의 이름의 짧은 이름', '논문 삭제: B']);
});

test('어떤 부분이 없던 버전과도 견준다', () => {
  const old = { site: START.site, topics: START.topics.map(({ order, ...t }) => t), papers: START.papers.map(({ order, ...p }) => p) };
  assert.deepEqual(changes(old, START).map((x) => x.text), ['지도교수의 경력', '연구실 소개의 주요 연구 방향', '연락처의 전화번호', '구성원 추가: 가', '구성원 추가: 나', '구성원 추가: 다']);
});

test('예전 내용을 불러오면 그때와 같아지고, 그때 없던 부분은 지금 것이 남는다', () => {
  const c = drop(move(put(START, 'site/name', { ko: '새 연구실' }), 'paper', 'p1', 1), 'topic', 't2');
  assert.deepEqual(changes(START, recall(c, START)), []);
  assert.equal(exact(recall(c, START)), exact(START));
  const next = recall(c, { site: { name: 'x' }, topics: [{ id: 't9' }], papers: [] });
  assert.deepEqual([next.site, next.topics.map((t) => [t.id, typeof t.order]), next.papers, next.members === c.members, next.professor === c.professor], [{ name: 'x' }, [['t9', 'number']], [], true, true]);
});

test('주제나 논문이 없던 버전과도 견주고 불러온다', () => {
  const old = { site: START.site } as RawContent;
  assert.deepEqual(changes(old, { ...START, about: {} }).map((x) => x.text), ['지도교수의 경력', '연락처의 전화번호', '주제 추가: 주제 1', '주제 추가: 주제 2', '주제 추가: 주제 3', '논문 추가: A', '논문 추가: B', '논문 추가: C', '구성원 추가: 가', '구성원 추가: 나', '구성원 추가: 다']);
  assert.deepEqual(recall(START, old), START);
});

test('기록에 남길 글: 첫 줄과 나머지의 수', () => {
  const all = changes(START, put(put(START, 'site/name', { ko: '새 연구실' }), 'contact/phone', '2'));
  assert.deepEqual([summary(all), summary(all.slice(0, 1)), summary([...all, ...all])], ['연구실 이름 외 1건', '연구실 이름', '연구실 이름 외 3건']);
});
