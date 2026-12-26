import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORDS } from '../src/site/copy.ts';
import { page } from './render.ts';

const all = (html: string, what: RegExp) => [...html.matchAll(what)].map((m) => m[1]);
const LANGS = [['en', ''], ['ko', '/ko']] as const; // [언어, 주소의 앞]

test('연구 실적에는 최신 6편만 나온다', () => {
  const papers = [2021, 2022, 2023, 2024, 2024, 2025, 2025, 2025].map((year, i) => ({ title: `Paper ${i}`, year }));
  for (const [lang] of LANGS) assert.deepEqual(all(page(lang, { papers }), /class="name"[^>]*>([^<]+)</g), [7, 6, 5, 4, 3, 2].map((i) => `Paper ${i}`));
});

test('논문 종류의 링크는 그 종류의 목록으로, 전체 보기는 전체 목록으로 간다. 종류의 옆에 수가 있다', () => {
  const papers = ['dom-conf', 'intl-journal', 'dom-conf'].map((kind) => ({ title: 'T', kind }));
  for (const [lang, at] of LANGS) {
    const html = page(lang, { papers });
    assert.deepEqual(all(html, /href="([^"]*\/publications[^"]*)"/g), [`${at}/publications?kind=intl-journal`, `${at}/publications?kind=dom-conf`, `${at}/publications`]);
    assert.deepEqual(all(html, /\?kind=[^>]*>[^<]*<span>(\d+)</g), ['1', '2']);
  }
});

test('지도교수의 이력이 한 종류만 있어도 그 이름이 적힌 링크로 세부 페이지에 가고, 없으면 링크가 없다', () => {
  const line = [{ what: 'Something', year: 2020 }], links = (lang: 'en' | 'ko', professor: object) => all(page(lang, { professor: { name: 'A B', ...professor } }), /href="([^"]*\/professor">[^<]*)/g);
  for (const [i, [lang, at]] of LANGS.entries()) {
    for (const k of ['education', 'career', 'activities'] as const) assert.deepEqual(links(lang, { [k]: line }), [`${at}/professor">${WORDS.see([WORDS[k]])[i]}`], k);
    assert.deepEqual(links(lang, {}), []);
  }
});

test('구성원과 주제의 링크. 세부 페이지가 없는 주제는 글자만 나온다', () => {
  const some = {
    members: [{ id: 'a', name: 'A B', course: 'phd' }, { id: 'b', name: 'C D', course: 'ms' }],
    topics: [{ id: 'x', name: 'X', method: 'How' }, { id: 'y', name: 'Y' }],
    about: { directions: [{ what: 'Way', topics: ['x', 'y'] }] },
  };
  for (const [lang, at] of LANGS) {
    const html = page(lang, some), about = html.slice(html.indexOf('id="about"'), html.indexOf('id="publications"'));
    assert.deepEqual(all(html, /href="([^"]*\/members\/[^"]*)"/g), [`${at}/members/a`, `${at}/members/b`]);
    assert.deepEqual(all(about, /href="([^"]*)"/g), [`${at}/research/x`]);
    assert.match(about, /<span class="to">Y<\/span>/);
  }
});
