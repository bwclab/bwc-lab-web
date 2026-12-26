import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from '../src/lab/load.ts';
import { address, check, dial } from '../src/lab/rules.ts';
import type { RawContent, RawText } from '../src/lab/types.ts';

const empty: RawContent = { site: {}, topics: [], papers: [], members: [] };

test('주소와 전화번호를 알아본다', () => {
  assert.deepEqual([address('example.org/a'), address(' https://a.kr '), address('javascript:x'), address(null)], ['https://example.org/a', 'https://a.kr', '', '']);
  assert.deepEqual([dial('053-810-3516'), dial('1234')], [['53', '810', '3516'], null]);
});

test('기준에서 벗어난 곳을 알려 준다', () => {
  assert.deepEqual(check(empty), []);
  const said = check({
    ...empty,
    professor: { email: 'x', career: [{ from: 2005, to: 2001, kind: 'gone' }] },
    contact: { phone: '12', links: [{ what: 'x' }] },
    topics: [{ id: 'A B', name: { en: 'x'.repeat(21), ko: '' } }],
    papers: [{ id: 'p', title: 'T', kind: 'gone', doi: 'x', url: 'x', topics: ['gone'] }],
    members: [{ id: 'm', course: 'ms' }, { id: 'm', course: 'gone', links: ['no address'] }],
  });
  for (const part of ['professor.email', 'career 1: it ends', 'career 1.kind', 'contact.phone', 'links 1.url is missing', 'topic 1.id', 'name (English): 21 characters, at most 20', 'one language only', 'there is no topic "gone"', 'is not a kind of paper', '.year is missing', 'is not a DOI', 'p.url', 'member 2.id', 'is not a course', 'is not an address, so']) {
    assert.ok(said.some((s) => s.includes(part)), part);
  }
});

test('논문 제목은 250자까지 그대로 두고, 넘으면 알려 준다', () => {
  const said = (title: RawText) => check({ ...empty, papers: [{ id: 'p', title, kind: 'intl-journal', year: 2020 }] });
  const long = { English: (n: number) => 'x'.repeat(n), Korean: (n: number) => ({ en: 'Test', ko: '가'.repeat(n) }) };
  for (const [lang, title] of Object.entries(long)) assert.deepEqual([said(title(250)), said(title(251))], [[], [`paper p.title (${lang}): 251 characters, at most 250`]]);
});

test('저장소의 내용을 읽을 수 있고 그림이 모두 있다', (t) => {
  const warn = t.mock.method(console, 'warn', () => {}), lab = load('content');
  assert.ok(lab.topics.length && lab.papers.length && lab.members.length && Array.isArray(lab.site.logo) && lab.site.logo[0].src.startsWith('/content/images/'));
  assert.ok(!warn.mock.calls.some((c) => String(c.arguments[0]).includes('is not in public/')));
});
