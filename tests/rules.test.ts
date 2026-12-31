import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { load } from '../src/lab/load.ts';
import { address, check, dial, urlIn, videoOf } from '../src/lab/rules.ts';
import type { RawContent, RawText } from '../src/lab/types.ts';
import { WRONG } from './wrong.ts';

const empty: RawContent = { site: {}, topics: [], papers: [], members: [] };

test('주소와 전화번호를 알아본다', () => {
  assert.deepEqual([address('example.org/a'), address(' https://a.kr '), address('javascript:x'), address(null)], ['https://example.org/a', 'https://a.kr', '', '']);
  assert.deepEqual([dial('053-810-3516'), dial('1234')], [['53', '810', '3516'], null]);
});

test('유튜브의 영상 하나를 가리키는 주소에서 그 id를 읽는다', () => {
  const id = 'aB3_-xYz901';
  for (const u of [
    `youtube.com/watch?v=${id}`, `youtu.be/${id}`, `youtube.com/shorts/${id}`, `youtube.com/live/${id}`, `youtube.com/watch?app=desktop&v=${id}`, `youtube.com/watch?list=PL0&index=2&v=${id}`,
  ]) for (const from of ['', 'www.', 'm.']) for (const scheme of ['https://', 'http://', '']) for (const more of ['', u.includes('?') ? '&t=90s' : '?si=Ab_c-1', u.includes('?') ? '&list=PL0&index=2' : '?t=90&list=PL0', '#t=90']) {
    assert.equal(videoOf(scheme + from + u + more), id, scheme + from + u + more);
  }
  for (const u of [` https://youtu.be/${id}\n`, `https://WWW.YouTube.com/watch?v=${id}`, `YOUTU.BE/${id}`, `https://youtu.be/${id}/`, `https://www.youtube.com/shorts/${id}/?t=1`, `https://www.youtube.com/live/${id}/#t`, `https://www.youtube.com/watch/?v=${id}`, `https://www.youtube.com/watch?V=1&v=${id}`,
    ...['&vv=1', '&V=1', '&x=v', '&x=v=1', '&&', '#v=Zz9_-Yx8765', '&t=1#a&v=1'].map((more) => `https://www.youtube.com/watch?v=${id}${more}`), `https://youtu.be/${id}?v=Zz9_-Yx8765`, `https://www.youtube.com/shorts/${id}?v=Zz9_-Yx8765`,
    `https://youtu.be/${id}?si=😀`, `https://youtu.be/${id}#😀`, `https://www.youtube.com/watch?v=${id}&a=😀`, `https://youtu.be/${id}?si=가%EA%B0%80`]) assert.equal(videoOf(u), id, u);
  for (const u of [
    '', ' ', null, undefined, 5, id, 'https://www.youtube.com/', 'https://www.youtube.com/@example', 'https://www.youtube.com/channel/UC0123456789', 'https://www.youtube.com/playlist?list=PL0123456789', 'https://www.youtube.com/watch',
    'https://www.youtube.com/watch?list=PL0', `https://www.youtube.com/watch?vv=${id}`, `https://www.youtube.com/watch#v=${id}`, `https://youtube.com.example.org/watch?v=${id}`, `https://notyoutube.com/watch?v=${id}`, `https://notyoutu.be/${id}`,
    `https://example.org/?u=https://www.youtube.com/watch?v=${id}`, `https://example.org/youtube.com/watch?v=${id}`, `https://youtube.com@example.org/watch?v=${id}`, `https://www.youtube.com/watch?v=${id.slice(1)}`, `https://www.youtube.com/watch?v=${id}0`,
    `https://youtu.be/${id.slice(1)}`, `https://youtu.be/${id}0`, `https://www.youtube.com/watch?v=short&v=${id}`, `javascript:alert("https://youtu.be/${id}")`, `javascript://youtu.be/${id}`,
    // id 뒤에 무엇이 더 있으면 다른 곳으로 가는 주소다
    `https://www.youtube.com/shorts/${id}/../..`, `https://www.youtube.com/shorts/${id}/more`, `https://www.youtube.com/live/${id}/more`, `https://youtu.be/${id}/more`, `https://youtu.be/${id}//`, `https://youtu.be/${id}\\..`, `https://youtu.be/${id}&t=30`, `https://www.youtube.com/shorts/${id}&t=30`,
    `https://www.youtube.com/watch?v=${id}/more`, `https://www.youtube.com/watch?v=${id}/`, `https://www.youtube.com/watch?v=${id}?t=30`, `https://www.youtube.com/watch?v=${id}%2Fmore`, `https://www.youtube.com/watch?V=${id}`, `https://www.youtube.com/WATCH?v=${id}`, `https://www.youtube.com/Shorts/${id}`, `https://www.youtube.com\\watch?v=${id}`, `https://www.youtube.com/x/../watch?v=${id}`, `https://www.youtube.com/watch?%76=${id}`,
    // 짝 없는 서로게이트
    ...['\ud800', '\udc00'].flatMap((x) => [`https://youtu.be/${id}?si=${x}`, `https://youtu.be/${id}#${x}`, `https://www.youtube.com/watch?v=${id}&a=${x}`, `https://www.youtube.com/watch?a=${x}&v=${id}`]),
    // v가 둘이다
    ...[`%76=Zz9_-Yx8765&v=${id}`, `v&v=${id}`, `%76=bad&v=${id}`, `v=${id}&v=Zz9_-Yx8765`, `v=${id}&%76=Zz9_-Yx8765`, `v=${id}&v`, `v=${id}&t=1&v#a`].map((q) => 'https://www.youtube.com/watch?' + q),
    { ko: `https://youtu.be/${id}` }, [`https://youtu.be/${id}`], 5, true, { toString: null },
  ]) assert.equal(videoOf(u), '', JSON.stringify(u));
  assert.deepEqual([' https://youtu.be/a\n', '  ', { toString: null }, ['a'], 5, null, undefined].map(urlIn), ['https://youtu.be/a', '', '', '', '', '', '']);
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

test('영상은 개수와 길이, 주소를 살피고, 한 언어로만 적은 것은 알리지 않는다', () => {
  const url = 'https://youtu.be/aB3_-xYz901', said = (about: object) => check({ ...empty, about });
  assert.deepEqual(said({ demos: [{ what: { en: 'x'.repeat(90), ko: '' }, text: { en: '', ko: '가'.repeat(45) }, url }], capstones: Array(12).fill({ url }), exercises: null }), []);
  assert.deepEqual(said({ demos: Array(13).fill({ url }), capstones: [{ what: { en: 'x'.repeat(91), ko: '가'.repeat(61) }, text: { ko: '가'.repeat(46) }, url: 'youtu.be/aB3_-xYz901' }] }), [
    'about.demos: 13, at most 12', 'about.capstones 1.what (English): 91 characters, at most 90', 'about.capstones 1.what (Korean): 61 characters, at most 60', 'about.capstones 1.text (Korean): 46 characters, at most 45',
  ]);
  assert.deepEqual(said({ exercises: [{ what: 'x' }, null, { url }, { url: 'https://example.org/a' }] }), [
    'about.exercises 1.url is missing, so the video is not shown', 'about.exercises 2.url is missing, so the video is not shown', 'about.exercises 4.url: "https://example.org/a" is not a video on YouTube, so the video is not shown',
  ]);
  const odd: unknown[] = [{ toString: null }, [{ toString: '주소' }], { ko: url }, [url], 5, 0, true, '  '];
  assert.deepEqual(said({ demos: odd.map((url) => ({ url })) }), odd.map((_, i) => `about.demos ${i + 1}.url is missing, so the video is not shown`));
});

test('졸업생도 과정이고, 학위와 소속을 살핀다', () => {
  const said = (some: object) => check({ ...empty, members: [{ id: 'm', course: 'alumni', name: '홍길동', ...some }] });
  for (const fine of [{}, { degree: '' }, { degree: 'bs' }, { degree: 'phd', affiliation: { en: 'x'.repeat(60), ko: '가'.repeat(30) } }]) assert.deepEqual(said(fine), []);
  assert.deepEqual(said({ degree: 'gone', affiliation: { en: 'x'.repeat(61), ko: '가' } }), ['member m.affiliation (English): 61 characters, at most 60', 'member m.degree: "gone" is not a degree']);
  for (const course of ['former-research-professor', 'former-postdoc']) assert.deepEqual(said({ course }), []);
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

test('논문의 영상은 유튜브의 영상 하나를 가리키는 주소인지 살핀다', () => {
  const said = (video: unknown) => check({ ...empty, papers: [{ id: 'p', title: 'T', kind: 'intl-journal', year: 2020, video: video as string }] });
  for (const v of [undefined, null, '', ' ', 'https://youtu.be/aB3_-xYz901', 'youtu.be/aB3_-xYz901', { toString: null }]) assert.deepEqual(said(v), [], JSON.stringify(v));
  for (const v of ['https://example.org/a', 'https://www.youtube.com/@name']) assert.deepEqual(said(v), [`paper p.video: "${v}" is not a video on YouTube, so the link is not shown`]);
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
