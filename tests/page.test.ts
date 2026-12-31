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

test('저서는 지도교수의 주요 활동에서 골라 논문의 아래에 나중에 적은 것부터 나온다. 논문이 없어도 나오고, 저서가 없으면 아무것도 나오지 않는다', () => {
  const url = 'https://doi.org/10.1000/1', professor = { activities: [{ kind: 'book', what: { en: 'Old', ko: '예전 책' }, year: 2011 }, { kind: 'award', what: 'Prize', year: 2020 }, { kind: 'book', what: { en: 'New', ko: '새 책' }, where: 'Press', year: 2022, url }, { kind: 'book', what: '책', url: 'http://www.example.org/a?b=1' }] };
  for (const [i, [lang]] of LANGS.entries()) {
    const of = (some: object) => { const html = page(lang, some); return html.slice(html.indexOf('<section id="publications"'), html.indexOf('<section id="members"')); }, both = of({ professor, papers: [{ title: 'T', year: 2024 }] }), books = both.slice(both.indexOf('id="books"'));
    assert.ok(both.indexOf('id="to-all"') < both.indexOf('id="books"') && !books.includes('data-edit') && !books.includes('Prize'));
    assert.deepEqual(all(books, /class="name"[^>]*>([^<]+)</g), [['책', 'New', 'Old'], ['책', '새 책', '예전 책']][i]);
    assert.deepEqual(all(books, /<div class="side">(.*?)<\/div>/g), ['<a class="doi" href="http://www.example.org/a?b=1" tabindex="-1">example.org</a>', `<span>2022</span><a class="doi" href="${url}" tabindex="-1">10.1000/1</a>`, '<span>2011</span>']);
    const under = [['1 paper, 2024', '3 books, 2011–2022'], ['논문 1편, 2024', '저서 3권, 2011–2022']][i]!, count = /<p class="under">([^<]*)</g;
    assert.deepEqual(all(both, count), under);
    assert.deepEqual(all(of({ professor }), count), under.slice(1));
    assert.ok(!of({ professor }).includes('/publications') && !of({ papers: [{ title: 'T' }] }).includes('id="books"') && of({}).includes(WORDS.later[i]!));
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

test('연구실 소개는 글이 하나라도 있을 때만 있고, 메뉴와 스크롤 페이지의 부분은 늘 같은 차례다', () => {
  const ALL = ['home', 'professor', 'about', 'publications', 'members', 'recruitment', 'contact'], url = 'https://youtu.be/aB3_-xYz901', topics = [{ id: 'x', name: 'X', method: 'How' }];
  const some = [{ purpose: '목적' }, { vision: { en: 'Where', ko: '' } }, { goals: [{ what: '목표' }] }, { directions: [{ what: '방향' }] }], none = [undefined, {}, { purpose: { en: '', ko: ' ' }, vision: null, goals: [], directions: [{ what: '' }] }, { demos: [{ what: 'V', url }] }];
  for (const [lang, at] of LANGS) for (const [list, has] of [[some, true], [none, false]] as const) for (const about of list) for (const edit of [false, true]) {
    const html = page(lang, { about, topics }, { view: 'home' }, edit), parts = has ? ALL : ALL.filter((id) => id !== 'about');
    assert.deepEqual(all(html, /<(?:div|section) id="([a-z]+)" data-part=""/g), parts);
    for (const menu of [/class="tab" href="#(\w+)"/g, /<a href="#(\w+)" aria-current/g]) assert.deepEqual(all(html, menu), parts);
    assert.deepEqual(all(html, /class="tabs"[^>]*style="--n:(\d)"/g), [String(parts.length)]);
    const topic = page(lang, { about, topics }, { view: 'topic', id: 'x' }, edit);
    assert.deepEqual(all(topic, /class="tab" href="([^"]*)"/g), parts.map((id) => (id === 'home' ? at || '/' : `${at || '/'}#${id}`)));
    assert.equal(all(topic, /data-from="(\w+)"/g).join(), has ? 'home,about' : 'home');
  }
});

test('영상은 연구 실적의 바로 뒤에 있고 메뉴의 부분이 아니다. 하나도 없으면 아무것도 나오지 않는다', () => {
  const url = 'https://youtu.be/aB3_-xYz901?t=90', about = { exercises: [{ what: { en: 'Lab', ko: '실습' }, text: '설명', url }], demos: [{ what: 'gone' }, { what: { en: '<b>One', ko: '<b>하나' }, url }, { what: 'A/B-C/D', url }] };
  for (const [i, [lang]] of LANGS.entries()) {
    const html = page(lang, { about }), its = html.match(/<section id="videos".*?<\/section>/)![0];
    assert.deepEqual(all(html, /<(?:div|section) id="([a-z]+)"(?: data-part=""| data-stay="")/g).slice(1, 5), ['professor', 'publications', 'videos', 'members']);
    assert.ok(!its.includes('data-part') && !its.includes('data-edit') && !its.includes('target='));
    assert.ok(!html.includes('href="#videos"'));
    assert.deepEqual(all(its, /<h[23][^>]*>([^<]*)</g), [['Videos', 'Research demonstrations', 'Textbook labs'], ['영상', '연구 시연', '교재 실습']][i]);
    assert.deepEqual(all(its, /<img src="([^"]*)" alt="" loading="lazy"/g), Array(3).fill('https://i.ytimg.com/vi/aB3_-xYz901/hqdefault.jpg'));
    assert.deepEqual([...its.matchAll(/<a class="into" lang="(\w+)" href="([^"]*)">(.*?)<\/a>/g)].map((m) => [m[1], m[2], m[3]!.replace(/<\/?span[^>]*>/g, '')]), [
      [lang, url, ['&lt;b&gt;One', '&lt;b&gt;하나'][i]], ['en', url, 'A/<wbr/>B-C/<wbr/>D'], [lang, url, ['Lab', '실습'][i]],
    ]);
    assert.deepEqual(all(its, /<p class="more">([^<]*)</g), ['설명']);
    assert.deepEqual(all(page(lang, { about }, { view: 'home' }, true), /data-edit="(about\/[^"]*)"/g), ['about/demos', 'about/demos/1', 'about/demos/2', 'about/exercises', 'about/exercises/0']);
    for (const none of [{}, { demos: [], capstones: null, exercises: [{ what: 'gone', url: 'https://example.org' }] }]) assert.equal(page(lang, { about: none }), page(lang, {}));
  }
});
