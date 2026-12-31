import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { files, load } from '../src/lab/load.ts';
import { navOf, pagesOf, type Page } from '../src/lab/pages.ts';
import type { Lab, RawContent } from '../src/lab/types.ts';
import { pageAt, paths } from '../src/site/paths.ts';
import { draw, labOf, page } from './render.ts';

const LANGS = ['en', 'ko'] as const;
const all = (html: string, what: RegExp) => [...html.matchAll(what)].map((m) => m[1]!);
const topic = (id: string): Page => ({ view: 'topic', id });
const addresses = (lab: Lab) => pagesOf(lab).map((p) => paths.of('ko', p));
const some = (...ids: string[]) => ({ topics: ids.map((id) => ({ id, name: id.toUpperCase(), method: 'How' })) });

test('보여 줄 것이 있는 페이지만 있다', () => {
  assert.deepEqual(addresses(labOf({})), ['/ko']);
  assert.deepEqual(addresses(labOf({ professor: { name: 'A B', email: 'a@example.org', interests: ['x'] }, topics: [{ id: 'x', name: 'X', line: 'only a card' }] })), ['/ko']);
  for (const k of ['education', 'career', 'activities']) assert.deepEqual(addresses(labOf({ professor: { [k]: [{ what: 'Something' }] } })), ['/ko', '/ko/professor'], k);
  const topics = [{ id: 'none', name: 'None' }, { id: 'text', name: 'T', background: 'Why' }, { id: 'paper', name: 'P' }, { id: 'code', name: 'C' }, { id: 'nameless', method: 'How' }];
  const papers = [{ title: 'A', topics: ['paper'] }, { title: 'B', kind: 'code', topics: ['code'] }];
  assert.deepEqual(addresses(labOf({ topics, papers })), ['/ko', '/ko/publications', '/ko/research/text', '/ko/research/paper', '/ko/research/code']);
  assert.deepEqual(addresses(labOf({ members: [{ id: 'a', name: 'A', course: 'ms' }, { id: 'b', name: 'B', course: 'phd' }] })), ['/ko', '/ko/members/b', '/ko/members/a']); // 명단의 순서
});

test('사이트 안으로 가는 모든 링크에 페이지나 파일이 있고, # 뒤의 id가 그 페이지에 있다', () => {
  const difficult: Partial<RawContent> = { ...some('a', 'b'), professor: { career: [{ what: 'x' }] }, about: { directions: [{ what: 'y', topics: ['a', 'c'] }] }, members: [{ id: 'm', name: 'M' }] }, there = files();
  for (const lab of [load('content'), labOf(difficult), labOf(some('a')), labOf({ topics: [{ id: 'card', name: 'Card' }] })]) {
    const drawn = new Map(LANGS.flatMap((lang) => pagesOf(lab).map((p) => [paths.of(lang, p), draw(lab, lang, p)] as const)));
    for (const [from, html] of drawn) {
      const links = all(html, /<a [^>]*?href="([/#][^"]*)"/g);
      assert.ok(links.length > 2 * navOf(lab).length, from); // 메뉴 둘과 언어 버튼
      for (const link of links) {
        if (link.startsWith('/content/')) { assert.ok(there.has(decodeURIComponent(link)), `${from}: ${link}가 public/에 없다`); continue; } // 논문의 코드
        const [to, id] = link.split('#') as [string, string?], other = drawn.get(to.split('?')[0] || from);
        assert.ok(other, `${from}: ${link}에 페이지가 없다`);
        if (id) assert.ok(other.includes(` id="${id}"`), `${from}: ${link}의 id가 없다`);
      }
    }
  }
});

test('메뉴 줄: 세부 페이지가 속한 메뉴가 표시되고, 메뉴는 스크롤 페이지의 그 부분으로, 언어 버튼은 같은 페이지로 간다', () => {
  const content = { ...some('x'), about: { purpose: 'Why' }, professor: { career: [{ what: 'x' }] } };
  const [home, professor] = ['true', 'false'].map((first) => [first, first === 'true' ? 'false' : 'true', 'false', 'false', 'false', 'false', 'false']);
  for (const [p, marked, now, there] of [[topic('x'), home, '0', '/ko/research/x'], [{ view: 'professor' }, professor, '1', '/ko/professor'], [{ view: 'home' }, home, '0', '/ko']] as const) {
    const html = page('en', content, p), top = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    assert.deepEqual(all(top, /aria-current="(\w+)"/g), [...marked!, ...marked!]);
    assert.deepEqual([all(top, /data-now="(\d)"/g), all(top, /class="swap" href="([^"]*)"/g)], [[now], [there]]);
    const parts = ['professor', 'about', 'publications', 'members', 'recruitment', 'contact'], links = p.view === 'home' ? ['#home', ...parts.map((k) => '#' + k)] : ['/', ...parts.map((k) => '/#' + k)];
    assert.deepEqual(all(top, /href="([^"]*)" aria-current/g), [...links, ...links]);
  }
  assert.match(page('ko', content, topic('x')), /class="tab" href="\/ko" .*class="tab" href="\/ko#professor"/);
});

test('돌아가는 링크: 지도교수는 그 부분으로. 주제는 그 카드로 가는 것이 보이고, 연구실 소개로 가는 것은 감춰져 있다', () => {
  const back = (p: Page) => LANGS.map((lang) => [...page(lang, { ...some('x'), about: { purpose: 'Why' }, professor: { career: [{ what: 'x' }] } }, p).matchAll(/<a class="back" href="([^"]*)" aria-label="([^"]*)"(?: data-from="(\w+)")?( hidden="")?>.*?<\/svg>([^<]*)</g)].map((m) => m.slice(1)));
  assert.deepEqual(back({ view: 'professor' }), [[['/#professor', 'Back to Home', undefined, undefined, 'Home']], [['/ko#professor', '홈으로 돌아가기', undefined, undefined, '홈']]]);
  assert.deepEqual(back(topic('x')), [
    [['/#topic-x', 'Back to Research', 'home', undefined, 'Research'], ['/#about', 'Back to About', 'about', ' hidden=""', 'About']],
    [['/ko#topic-x', '연구 분야로 돌아가기', 'home', undefined, '연구 분야'], ['/ko#about', '연구실 소개로 돌아가기', 'about', ' hidden=""', '연구실 소개']],
  ]);
});

test('주소에서 읽은 페이지가 그 주소를 만든 페이지와 같다. 끝의 /는 있어도 되고, 이 사이트에 없는 모양의 주소는 null이다', () => {
  for (const lang of LANGS) for (const p of pagesOf(load('content'))) for (const end of ['', '/']) assert.deepEqual(pageAt(paths.of(lang, p).replace(/\/$/, '') + end || '/'), { lang, page: p });
  for (const path of ['/korea', '/ko/ko', '/research', '/ko/research/', '/members', '/research/a/b', '/professor/a', '/publications/x', '/index.html', '/ko//professor', '//', '/ko//', '/professor//', '', 'professor', 'ko/professor', '/files/a.zip', '/admin']) assert.equal(pageAt(path), null, path);
});

test('주제의 탭은 세부 페이지가 있는 주제들이고, 옆 주제로 가는 링크는 처음과 끝이 이어진다', () => {
  const ways = (ids: string[], id: string) => all(page('en', some(...ids), topic(id)), /class="way \w+" href="\/research\/(\w+)"/g);
  assert.deepEqual([ways(['a', 'b', 'c'], 'a'), ways(['a', 'b', 'c'], 'b'), ways(['a', 'b', 'c'], 'c')], [['c', 'b'], ['a', 'c'], ['b', 'a']]);
  assert.deepEqual([ways(['a', 'b'], 'a'), ways(['a', 'b'], 'b')], [['b'], ['a']]); // 둘이면 다음만
  assert.match(page('en', some('a', 'b'), topic('a')), /<nav class="ways"[^>]*><span><\/span><a class="way next"/);
  assert.ok(!page('en', some('a'), topic('a')).includes('class="ways"'));
  const { topics } = some('a', 'b', 'c'), html = page('en', { topics: [topics[0]!, { id: 'none', name: 'None' } as never, topics[2]!] }, topic('c'));
  assert.deepEqual(all(html, /class="sub" id="tab-(\w+)"/g), ['a', 'c']);
  assert.deepEqual(all(html, /href="([^"]*)" aria-current="page"/g), ['/research/c']);
});

test('메뉴 둘을 빼면 한 페이지에서 탐색 영역의 이름은 저마다 다르다', () => {
  const lab = load('content');
  for (const lang of LANGS) for (const p of pagesOf(lab)) {
    const [wide, ...names] = all(draw(lab, lang, p), /<nav [^>]*aria-label="([^"]*)"/g);
    assert.equal(names[0], wide);
    assert.equal(new Set(names).size, names.length, `${paths.of(lang, p)}: ${names.join(', ')}`);
  }
});

test('탭이 접히는 폭: page.css의 @container가 탭의 수마다 max(1040, 96 + 157 * 수)와 같다', () => {
  const css = fs.readFileSync('src/site/styles/page.css', 'utf8');
  const folds = new Map([...css.matchAll(/@container \(max-width: ([\d.]+)px\) \{\n  \.bwc \.hero\[data-tabs(?:="(\d)")?\] \{ --across: var\(--cols\)/g)].map((m) => [m[2] ?? '', Number(m[1])]));
  for (let n = 1; n <= 8; n++) assert.equal(folds.get(String(n)) ?? folds.get(''), Math.max(1040, 96 + n * 157) - 0.02, `${n}개`);
  assert.ok(96 + 9 * 157 > 1360); // 9개부터는 세부 페이지의 가장 넓은 폭에도 들어가지 않는다
  const hero = (n: number) => { const ids = 'abcdefghijkl'.slice(0, n).split(''); return page('en', some(...ids), topic('a')).match(/data-tabs="(\d+)" style="--n:(\d+);--cols:(\d+)"/)?.slice(1).map(Number); };
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 12].map(hero), [[1, 1, 1], [2, 2, 2], [3, 3, 3], [4, 4, 4], [5, 5, 3], [6, 6, 3], [7, 7, 4], [8, 8, 4], [9, 9, 3], [9, 12, 4]]);
});

test('주제 페이지: 빈 것은 빠지고, 글과 개념도 가운데 하나만 있으면 한 단이 된다', () => {
  const its = (t: object, papers: RawContent['papers'] = []) => {
    const html = page('en', { topics: [{ id: 'x', name: 'X', ...t }], papers }, topic('x'));
    return [all(html, /<h2[^>]*>([^<]*)</g), html.match(/class="whole-topic( lone)?"/)?.[0], html.includes('class="full"'), html.match(/<\/div><p>(.*?)<\/p><\/div><nav/)?.[1]];
  };
  const figure = 'wanted', papers = [{ id: 'p', title: 'P', year: 2020, topics: ['x'] }, { id: 'q', title: 'Q', year: 2024, topics: ['x'] }], codes = [{ id: 'c', kind: 'code', title: 'C', topics: ['x'] }];
  assert.deepEqual(its({ method: 'How', background: 'Why', parts: ['a'], figure, full: 'The X' }, papers), [['Specific topics', 'Background', 'Method', 'Related papers'], 'class="whole-topic"', true, '2 papers<br/>2020–2024']);
  assert.deepEqual(its({ background: 'Why', full: 'X' }), [['Background'], 'class="whole-topic lone"', false, '']);
  assert.deepEqual(its({ figure }), [[], 'class="whole-topic lone"', false, '']);
  assert.deepEqual(its({}, codes), [['Open code'], undefined, false, '1 code release']);
  // 비어 있는 개념도 자리에만 표시가 붙는다
  assert.deepEqual([figure, { src: '/x.png', alt: 'X' }].map((f) => page('en', { topics: [{ id: 'x', name: 'X', figure: f }] }, topic('x')).includes(' data-picture-slot=""')), [true, false]);
});

test('지도교수 페이지: 비어 있는 장과 항목은 빠진다', () => {
  const its = (professor: object) => { const html = page('en', { professor }, { view: 'professor' }); return [html.match(/<h1[^>]*>([^<]*)/)?.[1], all(html, /<h2>([^<]*)</g), ['full', 'mail', 'face', 'sort'].filter((k) => new RegExp(`class="${k}[ "]`).test(html))]; };
  assert.deepEqual(its({ activities: [{ what: 'x', kind: 'award' }] }), ['Professor', ['Activities'], ['sort']]);
  assert.deepEqual(its({ name: 'A B', title: 'Professor', email: 'a@example.org', photo: 'wanted', interests: ['signals'], education: [{ what: 'x' }], career: [{ where: 'y' }] }), ['A B', ['Education', 'Experience', 'Research interests'], ['full', 'mail', 'face']]);
});

test('관련 논문은 위에서부터 차례로 떠오르고, 스크롤 페이지의 논문에는 그 움직임이 없다', () => {
  const papers = Array.from({ length: 11 }, (_, i) => ({ id: 'p' + i, title: 'P' + i, year: 2024 - Math.floor(i / 5), topics: ['x'] })), content = { ...some('x'), papers };
  const waits = [0, 0, 40, 80, 120, 160, 200, 200, 240, 280, 320, 320, 320, 320].map((n) => n + 'ms');
  assert.deepEqual(all(page('en', content, topic('x')), / in" style="animation-delay:(\d+ms)"/g), waits);
  assert.ok(!/data-turn| in" style/.test(page('en', content)));
});

test('고칠 곳의 표시는 켰을 때만 붙는다', () => {
  const content = { ...some('x'), papers: [{ id: 'p', title: 'P', topics: ['x'] }], professor: { name: 'A', interests: ['i'], career: [{ what: 'c' }] } };
  assert.deepEqual(all(page('en', content, topic('x'), true), /data-edit="([^"]*)"/g), ['topic/x/name', 'topic/x/method', 'topic/x/papers', 'paper/p']);
  assert.deepEqual(all(page('en', content, { view: 'professor' }, true), /data-edit="([^"]*)"/g), ['professor/name', 'professor/career', 'professor/career/0', 'professor/interests']);
  for (const p of [topic('x'), { view: 'professor' }, { view: 'home' }] as Page[]) assert.ok(!page('en', content, p).includes('data-edit'));
});
