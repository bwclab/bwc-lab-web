import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { load } from '../src/lab/load.ts';
import { address, check, dial } from '../src/lab/rules.ts';
import type { RawContent, RawText } from '../src/lab/types.ts';
import { WRONG } from './wrong.ts';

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

test('졸업생도 과정이고, 학위와 소속을 살핀다', () => {
  const said = (some: object) => check({ ...empty, members: [{ id: 'm', course: 'alumni', name: '홍길동', ...some }] });
  for (const fine of [{}, { degree: '' }, { degree: 'bs' }, { degree: 'phd', affiliation: { en: 'x'.repeat(60), ko: '가'.repeat(30) } }]) assert.deepEqual(said(fine), []);
  assert.deepEqual(said({ degree: 'gone', affiliation: { en: 'x'.repeat(61), ko: '가' } }), ['member m.affiliation (English): 61 characters, at most 60', 'member m.degree: "gone" is not a degree']);
});

test('논문 제목은 250자까지 그대로 두고, 넘으면 알려 준다', () => {
  const said = (title: RawText) => check({ ...empty, papers: [{ id: 'p', title, kind: 'intl-journal', year: 2020 }] });
  const long = { English: (n: number) => 'x'.repeat(n), Korean: (n: number) => ({ en: 'Test', ko: '가'.repeat(n) }) };
  for (const [lang, title] of Object.entries(long)) assert.deepEqual([said(title(250)), said(title(251))], [[], [`paper p.title (${lang}): 251 characters, at most 250`]]);
});

test('논문의 코드로 이 사이트의 파일도 받는다', () => {
  const said = (code: string) => check({ ...empty, papers: [{ id: 'p', title: 'T', kind: 'intl-journal', year: 2020, code }] });
  for (const v of ['', 'http://example.org/a', 'https://example.org/a.zip', '/content/code/a.zip']) assert.deepEqual(said(v), [], v);
  for (const v of WRONG.filter(Boolean)) assert.deepEqual(said(v), [`paper p.code: "${v}" must start with https://`]);
  assert.equal(check({ ...empty, papers: [{ id: 'p', title: 'T', kind: 'intl-journal', year: 2020, url: '/content/code/a.zip' }] }).length, 1); // 논문의 주소는 다른 사이트의 것만
});

test('코드 파일의 주소에는 앞에 /가 붙고, 그림이나 코드가 public/에 없거나 이름의 대소문자가 다르면 알려 준다', (t) => {
  const warn = t.mock.method(console, 'warn', () => {}), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'content-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const has = 'content/code/' + fs.readdirSync('public/content/code')[0];
  const Case = has.replace(/[^/]+$/, (s) => (s === s.toLowerCase() ? s.toUpperCase() : s.toLowerCase())); // 이름의 대소문자만 다르다
  const codes = [has, '/' + has, 'content/code/none.zip', '/content/code/none.zip', 'content/code/../code/none.zip', 'https://example.org/a.zip', Case];
  for (const f of ['professor', 'about', 'recruitment', 'contact']) fs.writeFileSync(path.join(dir, f + '.json'), '{}');
  fs.writeFileSync(path.join(dir, 'site.json'), JSON.stringify({ logo: { en: { src: 'content/images', dark: 'content/none/a.svg' } } })); // 폴더의 이름, 없는 폴더
  for (const f of ['topics', 'members']) fs.writeFileSync(path.join(dir, f + '.json'), '[]');
  fs.writeFileSync(path.join(dir, 'papers.json'), JSON.stringify(codes.map((code, i) => ({ id: 'p' + i, title: 'T', kind: 'intl-journal', year: 2020 - i, code }))));
  assert.deepEqual(load(dir).papers.map((p) => p.code), ['/' + has, '/' + has, '/content/code/none.zip', '/content/code/none.zip', undefined, 'https://example.org/a.zip', '/' + Case]);
  assert.deepEqual(String(warn.mock.calls[0]?.arguments[0]).split('\n  ').slice(1), [
    'paper p4.code: "content/code/../code/none.zip" must start with https://', 'content/images is not in public/', 'content/none/a.svg is not in public/', 'content/code/none.zip is not in public/', '/content/code/none.zip is not in public/', `${Case} is not in public/`,
  ]);
});

test('저장소의 내용을 읽을 수 있고 그림과 코드 파일이 모두 있다', (t) => {
  const warn = t.mock.method(console, 'warn', () => {}), lab = load('content');
  assert.ok(lab.topics.length && lab.papers.length && lab.members.length && Array.isArray(lab.site.logo) && lab.site.logo[0].src.startsWith('/content/images/'));
  assert.ok(!warn.mock.calls.some((c) => String(c.arguments[0]).includes('is not in public/')));
});
