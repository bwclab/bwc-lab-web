import assert from 'node:assert/strict';
import { test } from 'node:test';
import { byYear, kindsOf, range } from '../src/lab/papers.ts';
import { entries } from '../src/lab/prepare.ts';

/** 연도마다 논문 한 편. 연도가 없으면 null */
const papers = (...years: (number | null)[]) => entries(years.map((year, i) => ({ id: String(i), title: 'T', year })));
const seen = (list: ReturnType<typeof papers>, first?: number) => byYear(list, first).map((y) => [y.year, y.papers.length, y.count]);

test('최신 6편은 해의 중간이어도 끊고, 그 해의 수는 그대로 센다', () => {
  const list = papers(2022, 2023, 2023, 2023, 2024, 2024, 2025, 2025, 2025);
  assert.deepEqual(seen(list, 6), [[2025, 3, 3], [2024, 2, 2], [2023, 1, 3]]);
  assert.deepEqual(byYear(list, 6).flatMap((y) => y.papers), list.slice(0, 6));
  assert.deepEqual(seen(papers(2024, 2025, 2025, 2025, 2025, 2025, 2025), 6), [[2025, 6, 6]]); // 해의 끝에서 차면 다음 해는 나오지 않는다
});

test('6편보다 적으면 모두, 수를 주지 않으면 전체', () => {
  assert.deepEqual(seen(papers(2024, 2025), 6), [[2025, 1, 1], [2024, 1, 1]]);
  assert.deepEqual(seen(papers(2023, 2023, 2024)), [[2024, 1, 1], [2023, 2, 2]]);
  assert.deepEqual(seen([], 6), []);
});

test('연도가 없는 논문은 맨 앞에 따로 묶인다', () => {
  assert.deepEqual(seen(papers(2025, null, 2024, null), 3), [[0, 2, 2], [2025, 1, 1]]);
});

test('연도의 범위', () => {
  assert.deepEqual([papers(2003, 1996, null, 2026), papers(2020, 2020), papers(null), []].map(range), ['1996–2026', '2020', '', '']);
});

test('종류별 수: 논문이 있는 종류만 정해진 순서로', () => {
  const list = entries(['dom-conf', 'intl-journal', 'dom-conf', 'gone'].map((kind, i) => ({ id: String(i), title: 'T', kind })));
  assert.deepEqual(kindsOf(list).map((k) => [k.id, k.count]), [['intl-journal', 1], ['dom-conf', 2]]);
});
