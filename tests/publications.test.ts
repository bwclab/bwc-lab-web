import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from '../src/lab/load.ts';
import type { Lab, RawPaper } from '../src/lab/types.ts';
import { read } from '../src/site/behavior/choose.ts';
import { library, START } from '../src/site/behavior/library.js';
import { KINDS } from '../src/site/copy.ts';
import { kindIn, paths } from '../src/site/paths.ts';
import { parse } from './dom.ts';
import { draw, labOf, page } from './render.ts';

const LANGS = ['en', 'ko'] as const, HERE = { view: 'publications' } as const;
const all = (html: string, what: RegExp) => [...html.matchAll(what)].map((m) => m[1]!);
/** 화면의 논문에서 고른 것과 내용의 논문에서 고른 것. 논문은 놓인 순서(id)로 견준다 */
const both = (lab: Lab, lang: 'en' | 'ko') => {
  const its = read(parse(draw(lab, lang, HERE)) as unknown as HTMLElement), topics = lab.topics.map((t) => t.id).filter((id) => lab.papers.some((p) => p.topics.includes(id)));
  assert.deepEqual([its.papers.length, its.topics], [lab.papers.length, topics]);
  const seen = library(its.papers, its.kinds, its.topics), meant = library(lab.papers.map((p, i) => ({ ...p, id: i })), KINDS, topics);
  return (some: object) => [seen, meant].map((look) => {
    const { years, none, shown, rest, result, tabId, ...more } = look({ ...START, ...some }, () => {}, lang === 'en');
    return { years: years.map((y) => ({ ...y, papers: y.papers.map(({ id, kind, wait }) => [id, kind, wait]) })), none, shown, rest, result, tabId, counts: KINDS.map((_, i) => more[`n${i + 1}`]), all: more.n0 };
  });
};

const WORD = /\p{L}{2,}/u;
/** 언어마다의 저자에서 찾을 말: 전체, 한 낱말, 그 앞부분, 치는 중인 글(한글은 끝 글자의 받침을 뺀 것, 영어는 대문자), 저자와 연도 */
const typed = (authors: [string, string], year: number) => authors.flatMap((s) => {
  const word = s.match(WORD)![0], end = word.charCodeAt(word.length - 1) - 0xac00;
  return [s, word, word.slice(0, -1), /[가-힣]$/.test(word) ? word.slice(0, -1) + String.fromCharCode(0xac00 + end - (end % 28)) : word.toUpperCase(), `${word} ${year}`];
});

test('화면의 줄에서 읽은 논문으로 고른 결과가 내용의 논문으로 고른 것과 같다', () => {
  // 저자를 두 언어로 적은 논문이 내용에 없으면 저자로 찾는 것은 아래의 테스트에서만 본다
  const lab = load('content'), by = lab.papers.findIndex((p) => Array.isArray(p.authors) && p.authors.every((s) => WORD.test(s)));
  const names = by < 0 ? [] : typed(lab.papers[by]!.authors as [string, string], lab.papers[by]!.year);
  const words = ['', 'otfs', ...names, '2019', '10.1109', 'https://doi.org/10.1109/LWC', '코드', 'code', '영상', 'video', '국내', '한국통신학회', 'IEEE', 'ㅊ', 'multi-user', '간섭 noma', '0', 'zzz'];
  const [one, other] = [lab.topics[0]!.id, lab.topics.at(-1)!.id];
  for (const lang of LANGS) {
    const look = both(lab, lang);
    for (const query of names) assert.ok(look({ query, all: true })[0]!.years.some((y) => y.papers.some(([id]) => id === by)), lang);
    for (const some of [...words.flatMap((query) => [{ query }, { query, kind: 'dom-conf' }, { query, topic: one, all: true }]), ...KINDS.flatMap(({ id }) => [{ kind: id }, { kind: id, all: true }, { kind: id, topic: other }])]) {
      const [seen, meant] = look(some);
      assert.deepEqual(seen, meant, `${lang} ${JSON.stringify(some)}`);
    }
  }
});

test('이 언어의 화면에 없는 다른 언어의 제목, 저자, 학술지와 줄 옆의 표시도 찾는다', () => {
  const papers: RawPaper[] = [
    { title: { en: 'A “new” way & more', ko: '새로운 방법' }, authors: { en: 'A. Bcd', ko: '가나단' }, venue: { en: 'Some Journal', ko: '어떤 학회지' }, kind: 'dom-journal', year: 2020, doi: '10.1000/x.1', code: 'https://example.org/c' },
    { title: '한 언어로만', kind: 'gone' }, { title: 'Naïve <b>', url: 'https://www.example.org/p', kind: 'intl-conf', year: 2020, video: 'https://youtu.be/aB3_-xYz901' },
  ];
  const lab = labOf({ papers }); // 놓이는 순서: 연도가 없는 것, 그다음은 적은 차례의 거꾸로
  for (const lang of LANGS) {
    const look = both(lab, lang), found = (query: string) => { const [seen, meant] = look({ query }); assert.deepEqual(seen, meant, `${lang} ${query}`); return seen!.years.flatMap((y) => y.papers.map(([id]) => id)); };
    for (const q of ['new way', '새로운', 'bcd', '가나', 'some journal', '학회지', '10.1000/x.1', 'https://doi.org/10.1000/X.1', '코드', 'code 2020', ...typed(['A. Bcd', '가나단'], 2020)]) assert.deepEqual(found(q), [2], q);
    assert.deepEqual([found('naive b'), found('example.org'), found('언어'), found('gone'), found('없는 말'), found('영상'), found('video 2020')], [[1], [1], [0], [], [], [1], [1]]);
  }
});

test('논문 옆의 코드와 영상은 있는 것만 한 줄에 나온다', () => {
  const code = 'https://example.org/c', video = 'https://youtu.be/aB3_-xYz901', side = (lang: 'en' | 'ko', some: object) => all(page(lang, { papers: [{ title: 'T', ...some }] }, HERE), /<div class="side">(.*?)<\/div>/g)[0];
  const [c, v] = [`<a class="code" href="${code}" aria-label="T 코드">코드</a>`, `<a class="watch" href="${video}" aria-label="T 영상">영상</a>`];
  assert.deepEqual([{}, { code }, { video }, { code, video }].map((some) => side('ko', some)), ['', `<span>${c}</span>`, `<span>${v}</span>`, `<span>${c}${v}</span>`]);
  assert.equal(side('en', { video }), `<span><a class="watch" href="${video}" aria-label="Video of T">Video</a></span>`);
});

test('처음 모습: HTML에는 논문이 모두 있고, 앞의 해들 뒤의 해는 가려 두며 더 보기에 그 수가 있다', () => {
  const years = (...counts: number[]) => counts.flatMap((n, i) => Array.from({ length: n }, (_, j) => ({ id: `p${i}-${j}`, title: `T${i}-${j}`, year: 2030 - i, kind: 'intl-journal' })));
  const its = (...counts: number[]) => LANGS.map((lang) => {
    const html = page(lang, { papers: years(...counts) }, HERE);
    assert.equal(all(html, /class="(name)"/g).length, counts.reduce((a, b) => a + b, 0));
    return [all(html, /class="year"( data-rest="")?/g).map(Boolean), html.match(/<button class="wide" type="button"( hidden="")?>([^<]*)</)?.slice(1).map((s) => s ?? null)];
  });
  assert.deepEqual(its(1, 15, 3, 9), [[[false, false, true, true], [null, 'Show 12 earlier papers']], [[false, false, true, true], [null, '이전 논문 12편 더 보기']]]);
  assert.deepEqual(its(5, 6, 1, 2, 2)[1], [[false, false, false, true, true], [null, '이전 논문 4편 더 보기']]);
  assert.deepEqual(its(12, 3)[0], [[false, false], [' hidden=""', '']]); // 넷보다 적게 남으면 함께 보인다
  assert.ok(!all(page('en', { papers: years(12, 9) }, HERE), /<section class="year" data-rest="">(.*?)<\/section>/g).join('').includes('animation-delay'));
});

test('탭에는 종류마다의 수, 버튼에는 논문이 있는 주제가 있다', () => {
  const papers = [{ title: 'A', kind: 'dom-conf', topics: ['y'] }, { title: 'B', kind: 'dom-conf', topics: ['x'] }, { title: 'C', kind: 'intl-journal' }, { title: 'D', kind: 'code', topics: ['z'] }];
  const topics = ['z', 'x', 'y'].map((id) => ({ id, name: id.toUpperCase() })), html = page('en', { papers, topics }, HERE);
  assert.deepEqual(all(html, /role="tab" id="([\w-]+)"/g), ['kind-all', ...KINDS.map((k) => 'kind-' + k.id)]);
  assert.deepEqual(all(html, /class="sum-of">(\d+)</g), ['3', '1', '0', '0', '2']);
  assert.deepEqual([all(html, /class="chip"[^>]*data-topic="(\w*)"/g), all(html, /class="chip"[^>]*>([^<]*)</g)], [['', 'x', 'y'], ['All topics', 'X', 'Y']]);
  assert.ok(!page('en', { papers: [{ title: 'A' }] }, HERE).includes('class="chip"'));
});

test('종류의 주소와 그 주소에서 읽은 종류, 돌아가는 링크, 표시된 메뉴', () => {
  for (const lang of LANGS) for (const { id } of [{ id: '' }, ...KINDS]) assert.equal(kindIn(new URL(paths.publications(lang, id), 'http://x').search), id);
  assert.equal(kindIn('?a=b'), '');
  const html = page('ko', { papers: [{ title: 'A' }] }, HERE);
  assert.match(html, /class="back" href="\/ko#publications" aria-label="홈으로 돌아가기"/);
  assert.match(html, /class="tabs" data-now="2".*href="\/ko#publications" aria-current="true"/);
  assert.match(page('ko', { papers: [{ title: 'A' }], about: { purpose: '목적' } }, HERE), /class="tabs" data-now="3".*href="\/ko#publications" aria-current="true"/); // 연구실 소개가 있으면 메뉴가 하나 많다
});

test('찾는 데 쓰는 표시는 전체 목록에만 있다', () => {
  const some = { papers: [{ id: 'p', title: { en: 'A', ko: '가' }, kind: 'dom-conf', topics: ['x'] }], topics: [{ id: 'x', name: 'X' }] };
  assert.match(page('en', some, HERE, true), /<li class="entry in"[^>]*data-kind="dom-conf" data-topics="x" data-also="가" data-edit="paper\/p">/);
  for (const p of [{ view: 'home' }, { view: 'topic', id: 'x' }] as const) assert.ok(!/data-(kind|topics|also|rest)=/.test(page('en', some, p)));
});
