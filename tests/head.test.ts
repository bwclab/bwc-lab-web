import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from '../src/lab/load.ts';
import { pagesOf, type Page } from '../src/lab/pages.ts';
import type { Lang, RawContent } from '../src/lab/types.ts';
import { heading } from '../src/site/behavior/heading.ts';
import { addressOf, titleOf } from '../src/site/title.ts';
import { draw, labOf } from './render.ts';

const { headOf, labName, lostTitle } = await import('../src/site/head.ts'); // render.ts가 .tsx를 읽게 한 뒤에
const { LostPage } = await import('../src/site/LostPage.tsx');
const LANGS = ['en', 'ko'] as const;
const site = { name: { en: 'Radio Lab.', ko: '전파 연구실' }, school: { en: 'School of Radio', ko: '전파학부' }, university: { en: 'Example University', ko: '보기대학교' } };
const both = (some: Partial<RawContent>, page: Page, what: 'share' | 'description' = 'description') => LANGS.map((lang) => headOf(labOf({ site, ...some }), lang, page)[what]);
const topic = (more: object) => both({ topics: [{ id: 'x', name: 'X', parts: ['p'], ...more }] }, { view: 'topic', id: 'x' });

test('연구실의 온 이름. 하나가 비면 있는 것만', () => {
  const names = (some: object) => LANGS.map((lang) => labName(labOf({ site: some }).site, lang));
  assert.deepEqual(names(site), ['Radio Lab., Example University', '보기대학교 전파 연구실']);
  assert.deepEqual(names({ name: site.name }), ['Radio Lab.', '전파 연구실']);
  assert.deepEqual(names({ university: site.university }), ['Example University', '보기대학교']);
  assert.deepEqual(names({}), ['', '']);
});

test('탭의 제목은 스크롤 페이지가 Kwonhue, 나머지는 그 페이지의 h1(구성원은 팝업의 이름). 공유할 때의 제목에는 온 이름이 붙는다', () => {
  const plain = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const odd = labOf({ site, professor: { career: [{ what: 'x' }] }, topics: [{ id: 'x', name: '"<b>" & \'x\'', method: 'How' }], members: [{ id: 'm', name: 'A "<i>" B' }], papers: [{ title: 'T' }] });
  for (const lab of [load('content'), odd]) for (const lang of LANGS) for (const page of pagesOf(lab)) {
    const html = draw(lab, lang, page), own = page.view === 'home' ? '' : html.match(page.view === 'member' ? /<h2 class="whose"[^>]*>(.*?)<\/h2>/ : /<h1[^>]*>(.*?)<\/h1>/)![1]!;
    const { title, share } = headOf(lab, lang, page), whole = labName(lab.site, lang);
    assert.deepEqual([title, share], own ? [`${plain(own)} | BWC Lab.`, `${plain(own)} | ${whole}`] : ['Kwonhue | BWC Lab.', whole]);
  }
  assert.deepEqual([titleOf('A'), titleOf('')], ['A | BWC Lab.', 'Kwonhue | BWC Lab.']);
  assert.deepEqual([both({ site: {} }, { view: 'home' }, 'share'), both({ site: {}, members: [{ id: 'm', name: 'M' }] }, { view: 'member', id: 'm' }, 'share')], [['', ''], ['M', 'M']]);
});

test('스크롤 페이지의 설명은 설립 목적, 없으면 연구 비전, 그것도 없으면 연구실의 이름과 연구 주제', () => {
  assert.deepEqual(both({ about: { purpose: { en: 'Why', ko: '목적' }, vision: 'Where' } }, { view: 'home' }), ['Why', '목적']);
  assert.deepEqual(both({ about: { vision: 'Where\nto' } }, { view: 'home' }), ['Where to', 'Where to']);
  assert.deepEqual(both({}, { view: 'home' }), ['', '']);
  const topics = [{ id: 'x', name: { en: 'Signals', ko: '신호' } }, { id: 'y', name: 'OTFS' }];
  assert.deepEqual(both({ topics }, { view: 'home' }), ['Radio Lab., Example University. Research interests: Signals, OTFS', '보기대학교 전파 연구실. 연구 분야: 신호, OTFS']);
  assert.deepEqual(both({ topics, site: {} }, { view: 'home' }), ['Research interests: Signals, OTFS', '연구 분야: 신호, OTFS']);
  assert.deepEqual(both({ topics, about: { vision: 'Where' } }, { view: 'home' }), ['Where', 'Where']);
});

test('지도교수의 설명은 직위와 소속, 연구 분야', () => {
  const say = (professor: object, some: Partial<RawContent> = {}) => both({ professor, ...some }, { view: 'professor' }), interests = [{ en: 'signals', ko: '신호' }, { en: 'access', ko: '접속' }];
  assert.deepEqual(say({ title: { en: 'Professor', ko: '교수' }, interests }), ['Professor, School of Radio, Example University. Research interests: signals, access', '교수, 보기대학교 전파학부. 연구 분야: 신호, 접속']);
  assert.deepEqual(say({}), ['School of Radio, Example University', '보기대학교 전파학부']);
  assert.deepEqual(say({ title: 'Prof.', interests }, { site: {} }), ['Prof. Research interests: signals, access', 'Prof. 연구 분야: 신호, 접속']);
  assert.deepEqual(say({ interests }, { site: {} }), ['Research interests: signals, access', '연구 분야: 신호, 접속']);
  assert.deepEqual(say({}, { site: {} }), ['', '']);
});

test('연구 실적의 설명은 논문의 수와 종류마다의 수. 없는 종류는 빠진다', () => {
  const say = (...kinds: string[]) => both({ papers: kinds.map((kind) => ({ title: 'T', kind })) }, { view: 'publications' });
  assert.deepEqual(say('dom-conf', 'intl-journal', 'dom-conf'), ['3 papers. International journals 1, Korean conferences 2', '논문 3편. 국제저널 1, 국내학술대회 2']);
  assert.deepEqual(say('other'), ['1 paper', '논문 1편']);
});

test('주제의 설명은 연구 배경의 첫 문단, 연구 방법의 첫 문단, 한 줄 설명, 전체 이름 가운데 처음 있는 것', () => {
  const all = { background: 'Back\none\n\nBack two', method: 'How one\n\nHow two', line: 'Line', full: 'Full X' };
  assert.deepEqual(topic(all), ['Back one', 'Back one']);
  assert.deepEqual(topic({ ...all, background: '' }), ['How one', 'How one']);
  assert.deepEqual(topic({ line: 'Line', full: 'Full X' }), ['Line', 'Line']);
  assert.deepEqual(topic({ full: { en: 'Full X', ko: 'X' } }), ['Full X', '']);
  assert.deepEqual(topic({}), ['', '']);
});

test('구성원의 설명은 과정, 학과, 온 이름', () => {
  const say = (some: object, more: Partial<RawContent> = {}) => both({ members: [{ id: 'm', name: 'M', course: 'phd', ...some }], ...more }, { view: 'member', id: 'm' });
  assert.deepEqual(say({ department: { en: 'Radio', ko: '전파학과' } }), ['PhD student, Radio, Radio Lab., Example University', '박사과정, 전파학과, 보기대학교 전파 연구실']);
  assert.deepEqual(say({}, { site: {} }), ['PhD student', '박사과정']);
  assert.deepEqual(say({ course: 'alumni' }, { site: {} }), ['Former member', '졸업생']);
});

test('온 주소는 paths.of의 모양 그대로다', () => {
  const at = (lang: Lang, page: Page) => addressOf('https://example.org', lang, page);
  assert.deepEqual([at('en', { view: 'home' }), at('ko', { view: 'home' }), at('en', { view: 'publications' }), at('ko', { view: 'member', id: 'm' })], ['https://example.org/', 'https://example.org/ko', 'https://example.org/publications', 'https://example.org/ko/members/m']);
});

test('옮겨 다닐 때 고치는 제목과 주소는 그 페이지의 HTML에 있는 것과 같다', () => {
  const link = (hreflang: string, href: string) => ({ hreflang, href, getAttribute() { return this.href; }, setAttribute(_: string, v: string) { this.href = v; } });
  const lab = labOf({ site, members: [{ id: 'm', name: 'M' }] }), from = 'https://example.org/publications';
  const its = ['', 'en', 'ko', 'x-default'].map((l) => link(l, from)), html = { title: '', querySelectorAll: () => its };
  heading(html as unknown as Document, 'ko', { view: 'member', id: 'm' }, 'M');
  assert.equal(html.title, headOf(lab, 'ko', { view: 'member', id: 'm' }).title);
  assert.deepEqual(its.map((e) => e.href), ['/ko/members/m', '/members/m', '/ko/members/m', '/members/m'].map((p) => 'https://example.org' + p));
});

test('없는 주소의 화면: 홈에 속하고, 메뉴와 돌아가는 링크는 스크롤 페이지로, 언어 버튼은 다른 언어의 홈으로 간다', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server'), { createElement } = await import('react'), lab = labOf({ site, about: { purpose: 'Why' } });
  for (const [lang, home, there, name] of [['en', '/', '/ko', 'Page not found'], ['ko', '/ko', '/', '페이지를 찾을 수 없습니다']] as const) {
    const html = renderToStaticMarkup(createElement(LostPage, { lab, lang })), all = (what: RegExp) => [...html.matchAll(what)].map((m) => m[1]);
    const parts = [home, ...['professor', 'about', 'publications', 'members', 'recruitment', 'contact'].map((k) => `${home}#${k}`)];
    assert.deepEqual(all(/href="([^"]*)" aria-current/g), [...parts, ...parts]);
    assert.deepEqual([all(/data-now="(\d)"/g), all(/class="swap" href="([^"]*)"/g), all(/class="back" href="([^"]*)"/g), all(/<h1[^>]*>([^<]*)/g)], [['0'], [there], [home], [name]]);
    assert.equal(lostTitle(lang), `${name} | BWC Lab.`);
  }
});
