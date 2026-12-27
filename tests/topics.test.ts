import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepare } from '../src/lab/prepare.ts';
import { hasPage, papersOf } from '../src/lab/topics.ts';

test('주제의 논문 수와, 세부 페이지가 있는 주제', () => {
  const lab = prepare({
    site: {},
    topics: ['paper', 'code', 'none'].map((id) => ({ id, name: id })),
    papers: [{ id: 'a', title: 'A', topics: ['paper'] }, { id: 'b', title: 'B', topics: ['paper', 'gone'] }, { id: 'c', kind: 'code', title: 'C', topics: ['code'] }, { id: 'd', title: 'D' }],
    members: [],
  });
  // 코드는 논문으로 세지 않지만 세부 페이지에 보여 줄 것이다
  assert.deepEqual(lab.topics.map((t) => [t.id, papersOf(lab, t.id).length, hasPage(lab, t)]), [['paper', 2, true], ['code', 0, true], ['none', 0, false]]);
});
