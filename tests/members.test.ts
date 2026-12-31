import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Editing } from '../src/admin/fields.tsx';
import type { Lang, RawMember } from '../src/lab/types.ts';
import { SITES } from '../src/site/copy.ts';
import { GLOBE, SHAPES } from '../src/site/icons.ts';
import { paths } from '../src/site/paths.ts';
import { page } from './render.ts';

const { Edit } = await import('../src/admin/fields.tsx'), { MemberForm, Members: Panel } = await import('../src/admin/forms/Members.tsx');

const draw = (lang: Lang, members: RawMember[], who?: string, edit?: boolean) => page(lang, { members }, who ? { view: 'member', id: who } : undefined, edit);
const all = (html: string, what: RegExp) => [...html.matchAll(what)].map((m) => m[1]!);
/** 그 사람의 <template> 안 */
const inside = (html: string, id: string) => html.match(new RegExp(`<template data-who="${id}">(.*?)</template>`))![1]!;
const dialog = (html: string) => html.match(/<dialog.*?<\/dialog>/)![0];
const LANGS = ['en', 'ko'] as const;

const PEOPLE: RawMember[] = [
  { id: 'a', name: { en: 'Gildong Hong', ko: '홍길동' }, course: 'phd', department: { en: 'Computing', ko: '컴퓨터학부' }, email: 'a@example.org', links: ['https://example.org/a', 'https://github.com/a'] },
  { id: 'b', name: 'Jane Roe', course: 'ms' },
  { id: 'c', name: { ko: '성춘향' }, course: 'postdoc', email: 'c@example.org' },
];

test('명단의 모든 사람에게 <template>과 주소가 하나씩 있고, 링크는 팝업을 여는 것임을 알린다', () => {
  const pages = ['c', 'a', 'b']; // 명단의 순서
  for (const lang of LANGS) {
    const html = draw(lang, PEOPLE);
    assert.deepEqual(all(html, /<template data-who="([^"]+)"/g), pages);
    assert.deepEqual(all(html, /<a class="into" aria-haspopup="dialog" href="([^"]+)"/g), pages.map((id) => paths.member(lang, id)));
  }
  assert.doesNotMatch(draw('en', []), /<dialog|<template/);
});

test('구성원의 주소로 만든 HTML에만 그 사람의 내용이 열려 있고, 닫기는 스크롤 페이지의 구성원으로 간다', () => {
  for (const lang of LANGS) {
    const home = dialog(draw(lang, PEOPLE)), html = draw(lang, PEOPLE, 'a'), open = dialog(html);
    assert.doesNotMatch(home, /^<dialog[^>]* open|class="profile"/);
    assert.match(open, /^<dialog[^>]* open=""/);
    assert.ok(open.includes(inside(html, 'a')));
    for (const d of [home, open]) assert.match(d, new RegExp(`<a class="away" href="${lang === 'ko' ? '/ko' : '/'}#members" aria-label="${lang === 'ko' ? '닫기' : 'Close'}"`));
    assert.equal(all(html.replace(/<template.*?<\/template>/g, ''), /id="(whose)"/g).length, 1);
  }
});

test('팝업은 <main>의 맨 앞에, 모든 사람의 <template>은 맨 뒤에 있다', () => {
  for (const who of [undefined, 'a']) assert.match(draw('en', PEOPLE, who), /<main[^>]*><dialog.*<section id="contact".*<\/section>(<template.*?<\/template>){3}<\/main>/);
});

test('대화 상자의 이름은 그 사람의 이름이고, 과정은 그 언어로 적는다', () => {
  for (const lang of LANGS) {
    const html = draw(lang, PEOPLE, 'a'), name = dialog(html).match(/^<dialog[^>]* aria-labelledby="([^"]+)"/)![1];
    assert.deepEqual(all(dialog(html), new RegExp(`id="${name}"[^>]*>([^<]+)<`, 'g')), [lang === 'ko' ? '홍길동' : 'Gildong Hong']);
    assert.deepEqual(['a', 'b', 'c'].flatMap((id) => all(inside(html, id), /<p class="course">([^<]+)<\/p>/g)),
      lang === 'ko' ? ['박사과정', '석사과정', '박사후연구원'] : ['PhD student', 'Master’s student', 'Postdoctoral researcher']);
  }
});

test('현재 구성원과 이전 구성원의 큰 제목 아래에 과정마다의 명단이 놓이고, 이름 옆에 인원이 나온다', () => {
  const left: RawMember[] = [{ id: 'x', name: '이몽룡', course: 'alumni' }, { id: 'y', name: '심청', course: 'alumni' }, { id: 'z', name: 'Jane Doe', course: 'former-postdoc' }, { id: 'w', name: 'John Doe', course: 'former-research-professor' }];
  const part = (html: string) => html.match(/<section id="members".*?<section id="recruitment"/)![0];
  /** 큰 제목마다 [제목, 명단들] */
  const eras = (html: string) => part(html).split('<section class="era">').slice(1).map((era) => [...era.matchAll(/<h([34])[^>]*><span>([^<]+)<span>( \d+)<\/span><\/span><\/h\1>/g)].map((m) => `h${m[1]} ${m[2]}${m[3]}`));
  const now = { en: ['h3 Current members 3', 'h4 Postdoctoral researchers 1', 'h4 PhD students 1', 'h4 Master’s students 1'], ko: ['h3 현재 구성원 3', 'h4 박사후연구원 1', 'h4 박사과정 1', 'h4 석사과정 1'] };
  const gone = { en: ['h3 Former members 4', 'h4 Research assistant professors 1', 'h4 Postdoctoral researchers 1', 'h4 Alumni 2'], ko: ['h3 이전 구성원 4', 'h4 연구교수 1', 'h4 박사후연구원 1', 'h4 졸업생 2'] };
  for (const lang of LANGS) {
    const html = draw(lang, [...left, ...PEOPLE]);
    assert.deepEqual(eras(html), [now[lang], gone[lang]]);
    // 사람이 있는 쪽만 나온다
    assert.deepEqual([eras(draw(lang, PEOPLE)), eras(draw(lang, left))], [[now[lang]], [gone[lang]]]);
    assert.doesNotMatch(part(html), /class="(under|none)"/);
    assert.match(part(draw(lang, [])), /class="none"/);
    // 팝업에는 큰 제목이 없으므로 이전 구성원임을 함께 적는다
    assert.deepEqual(['x', 'z', 'w'].flatMap((id) => all(inside(html, id), /<p class="course">([^<]+)<\/p>/g)), lang === 'ko' ? ['졸업생', '전 박사후연구원', '전 연구교수'] : ['Former member', 'Former postdoctoral researcher', 'Former research assistant professor']);
  }
});

/** 수정 화면의 오른쪽 */
const no = () => {}, panel = (members: RawMember[], its: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(Edit, { value: { content: { members }, photos: {} } as Editing }, its));

test('수정 화면의 제목 옆 인원은 이전 구성원을 빼고 센다', () => {
  const left: RawMember = { id: 'x', name: '이몽룡', course: 'alumni' }, away: RawMember = { id: 'z', name: 'Jane Doe', course: 'former-postdoc' };
  const count = (members: RawMember[]) => all(panel(members, createElement(Panel, { back: no, open: no, addMember: no })), /<h2>구성원<small>([^<]+)<\/small>/g);
  assert.deepEqual([count([...PEOPLE, left, away]), count([left, away])], [['3명'], ['0명']]);
});

/** 명단에서 그 사람의 자리 */
const card = (html: string, id: string) => html.match(new RegExp(`<li class="peer" id="who-${id}".*?</li>`))![0];
/** 표의 줄마다 이름과 값 */
const rows = (its: string) => [...its.matchAll(/<dt>(.*?)<\/dt><dd[^>]*>(.*?)<\/dd>/g)].map(([, name, value]) => `${name} ${value!.replace(/<[^>]+>/g, '')}`);

test('구성원은 제목이 위에 있고 명단이 페이지의 폭을 다 쓴다. 다른 부분은 제목이 왼쪽에 있다', () => {
  for (const people of [PEOPLE, []]) assert.deepEqual([...draw('ko', people).matchAll(/<section id="([\w-]+)" data-part="".*?<div class="(part[^"]*)"/g)].filter((m) => m[2]!.includes('over')).map((m) => m[1]), ['members']);
});

test('명단의 한 사람은 사진, 이름, 표의 순서이고, 표에는 구분과 아는 것이 나온다. 링크는 팝업에만 있다', () => {
  const ko = draw('ko', PEOPLE), en = draw('en', PEOPLE);
  for (const id of ['a', 'b', 'c']) assert.match(card(ko, id), /^<li [^>]*><div class="tile">.*?<\/div><div class="its"><p class="named"><a class="into"[^>]*>[^<]+<\/a><\/p><dl class="table inside">.*<\/dl><\/div><\/li>$/);
  assert.deepEqual(['a', 'b', 'c'].map((id) => rows(card(ko, id))), [['구분 박사과정', '학과 컴퓨터학부', '이메일 a@example.org'], ['구분 석사과정'], ['구분 박사후연구원', '이메일 c@example.org']]);
  assert.deepEqual(['a', 'b', 'c'].map((id) => rows(card(en, id))), [['Position PhD student', 'Department Computing', 'Email a@example.org'], ['Position Master’s student'], ['Position Postdoctoral researcher', 'Email c@example.org']]);
});

test('졸업생의 학위와 소속은 명단과 팝업의 표에 나오고, 명단에 구분은 없다', () => {
  const left: RawMember[] = [
    { id: 'x', name: '이몽룡', course: 'alumni', department: { en: 'Computing', ko: '컴퓨터학부' }, degree: 'ms', affiliation: { en: 'Example Co.', ko: '보기전자 연구소' }, email: 'x@example.org' },
    { id: 'y', name: '심청', course: 'alumni', degree: 'phd' },
    { id: 'z', name: '임꺽정', course: 'alumni', affiliation: '보기대학교' },
    { id: 'v', name: '성춘향', course: 'alumni' },
    { id: 'w', name: '홍길동', course: 'ms', degree: 'bs', affiliation: '보기전자' }, // 졸업생이 아니면 나오지 않는다
  ];
  const ko = draw('ko', left), en = draw('en', left), known = (html: string) => ['x', 'y', 'z', 'v'].map((id) => rows(inside(html, id)));
  assert.deepEqual(known(ko), [['학과 컴퓨터학부', '학위 석사', '소속 보기전자 연구소', '이메일 x@example.org'], ['학위 박사'], ['소속 보기대학교'], []]);
  assert.deepEqual(known(en), [['Department Computing', 'Degree MS', 'Affiliation Example Co.', 'Email x@example.org'], ['Degree PhD'], ['Affiliation 보기대학교'], []]);
  for (const html of [ko, en]) assert.deepEqual(['x', 'y', 'z', 'v'].map((id) => rows(card(html, id))), known(html));
  assert.deepEqual([rows(card(ko, 'w')), rows(inside(ko, 'w'))], [['구분 석사과정'], []]);
  assert.doesNotMatch(card(ko, 'v'), /<dl/); // 이름만 있는 졸업생
});

test('수정 화면에서 명단의 이름과 항목을 누르면 그 칸이 열린다', () => {
  const left: RawMember = { id: 'x', name: '이몽룡', course: 'alumni', degree: 'ms', affiliation: '보기전자' }, html = draw('ko', [...PEOPLE, left], undefined, true);
  const at = (id: string) => [...card(html, id).matchAll(/<(\w+)[^>]*? data-edit="([^"]+)"/g)].map((m) => m[1] + ' ' + m[2]);
  assert.deepEqual(at('a'), ['li member/a', 'div member/a/photo', 'p member/a/name', 'dd member/a/course', 'dd member/a/department', 'dd member/a/email']);
  assert.deepEqual(at('x'), ['li member/x', 'div member/x/photo', 'p member/x/name', 'dd member/x/degree', 'dd member/x/affiliation']);
  assert.deepEqual(all(inside(html, 'x'), /<dd data-edit="member\/x\/(\w+)"/g), ['degree', 'affiliation']);
});

test('졸업하지 않고 떠난 사람은 소속만 더 나오고, 명단에 구분은 없다', () => {
  const html = draw('ko', [{ id: 'z', name: 'Jane Doe', course: 'former-postdoc', department: '컴퓨터학부', degree: 'phd', affiliation: '보기대학교' }]);
  assert.deepEqual([rows(card(html, 'z')), rows(inside(html, 'z'))], Array(2).fill(['학과 컴퓨터학부', '소속 보기대학교']));
});

test('긴 소속은 좁은 칸에서 괄호 앞과 붙임표에서 나뉜다', () => {
  const html = draw('ko', [{ id: 'x', name: '이몽룡', course: 'alumni', affiliation: '(주)보기-이노와이어리스(Example-Innowireless)' }]);
  assert.equal(html.split('>(주)보기-이노와이어리스<wbr/>(Example-Innowireless)<').length, 3); // 명단과 팝업
});

test('학위의 칸은 졸업생에게만, 소속의 칸은 이전 구성원에게만 있다', () => {
  const form = (some: Partial<RawMember>) => { const m = { id: 'a', order: 1, name: '홍길동', ...some }; return panel([m], createElement(MemberForm, { member: m, back: no, remove: no })); };
  const fields = (html: string) => all(html, /data-field="member\/a\/(\w+)"/g), chosen = (html: string) => all(html.match(/data-field="member\/a\/degree".*?<\/fieldset>/)![0], /<label class="on">.*?>([^<>]+)<\/label>/g);
  assert.deepEqual(fields(form({ course: 'ms', degree: 'ms', affiliation: '보기전자' })), ['name', 'course', 'photo', 'department', 'email', 'links']);
  assert.deepEqual(fields(form({ course: 'alumni' })), ['name', 'course', 'degree', 'affiliation', 'photo', 'department', 'email', 'links']);
  for (const course of ['former-research-professor', 'former-postdoc']) assert.deepEqual(fields(form({ course })), ['name', 'course', 'affiliation', 'photo', 'department', 'email', 'links']);
  assert.deepEqual([undefined, '', 'bs', 'ms', 'phd'].map((degree) => chosen(form({ course: 'alumni', degree }))), [['적지 않음'], ['적지 않음'], ['학사'], ['석사'], ['박사']]);
});

test('수정 화면에서는 이름과 항목마다 그 사람의 경로가 붙는다', () => {
  const at = (id: string) => [...inside(draw('en', PEOPLE, undefined, true), id).matchAll(/<(\w+)[^>]*? data-edit="([^"]+)"/g)].map((m) => m[1] + ' ' + m[2]);
  assert.deepEqual(at('a'), ['div member/a', 'div member/a/photo', 'p member/a/course', 'h2 member/a/name', 'dd member/a/department', 'dd member/a/email', 'dd member/a/links']);
  assert.deepEqual(at('b'), ['div member/b', 'div member/b/photo', 'p member/b/course', 'h2 member/b/name']);
});

test('두 언어의 이름이 다르면 다른 언어의 이름도 나온다', () => {
  assert.match(inside(draw('en', PEOPLE), 'a'), /tabindex="-1">Gildong Hong<\/h2><p class="aka"><span lang="ko">홍길동<\/span>/);
  assert.match(inside(draw('ko', PEOPLE), 'a'), /tabindex="-1">홍길동<\/h2><p class="aka"><span lang="en">Gildong Hong<\/span>/);
  for (const lang of LANGS) for (const id of ['b', 'c']) assert.doesNotMatch(inside(draw(lang, PEOPLE), id), /class="aka"/);
});

test('적지 않은 항목은 빠지고, 하나도 없으면 표가 없다', () => {
  const html = draw('en', PEOPLE), names = (id: string) => all(inside(html, id), /<dt>([^<]+)<\/dt>/g);
  assert.deepEqual(names('a'), ['Department', 'Email', 'Links']);
  assert.deepEqual(names('c'), ['Email']);
  assert.doesNotMatch(inside(html, 'b'), /<dl/);
});

test('링크는 사이트의 아이콘이고 이름은 aria-label에 있다. 아이콘만으로 알 수 없으면 이름을 글자로 적는다', () => {
  const links = (list: string[], lang: Lang = 'en') => inside(draw(lang, [{ id: 'a', name: 'A', links: list }]), 'a').match(/<a class="site.*?<\/a>/g)!;
  const icon = (d: string) => new RegExp(`<path d="${d.replace(/[.]/g, '\\.')}"`);
  const [home, github] = links(['https://github.com/a', 'https://example.org/']);
  assert.match(home!, /^<a class="site" href="https:\/\/example\.org\/" aria-label="Homepage" data-name="Homepage"><svg[^>]* fill="none" stroke="currentColor" stroke-width="2"/);
  assert.match(home!, icon(GLOBE[1]));
  assert.match(github!, /^<a class="site" href="https:\/\/github\.com\/a" aria-label="GitHub" data-name="GitHub"><svg[^>]* width="22"[^>]* fill="currentColor"/);
  assert.match(github!, icon(SHAPES.github![1]));
  assert.match(links(['https://example.org/'], 'ko')[0]!, /aria-label="홈페이지"/);
  // 홈페이지가 여러 개이면 주소를, 아이콘이 없는 사이트는 이름을 적는다
  assert.deepEqual(links(['https://one.example.org', 'https://two.example.org', 'https://ieeexplore.ieee.org/author/1']).map((l) => [/aria-label/.test(l), l.match(/<span>([^<]+)<\/span>/)?.[1], icon(GLOBE[1]).test(l)]),
    [[false, 'one.example.org', true], [false, 'two.example.org', true], [false, 'IEEE Xplore', true]]);
});

test('아이콘의 이름이 있는 사이트에는 모두 그 모양이 있다', () => {
  assert.deepEqual(SITES.filter((s) => s.mark && s.mark !== 'home' && !SHAPES[s.mark]).map((s) => s.mark), []);
});

test('사진이 없는 사람에게는 명단과 팝업에 기본 그림이 나온다', () => {
  const html = draw('ko', [{ id: 'a', name: '홍길동' }, { id: 'b', name: '성춘향', photo: { src: '/b.jpg' } }, { id: 'c', name: '심청', photo: 'wanted' }]);
  for (const its of [card, inside]) {
    const tile = (id: string) => its(html, id).match(/<div class="tile">(.*?)<\/div>/)![1]!;
    assert.match(tile('a'), /^<svg class="silhouette" [^>]*aria-hidden="true">.+<\/svg>$/);
    assert.match(tile('b'), /^<img [^>]*>$/);
    assert.equal(tile('c'), '<span class="empty">사진</span>');
  }
});

test('명단의 사진은 화면에 가까워질 때 받고, 처음부터 열린 팝업의 사진은 바로 받는다', () => {
  const photo = [{ id: 'a', name: 'A', photo: { src: '/a.jpg' } }], html = draw('en', photo, 'a');
  const lazy = (s: string) => all(s, /<img ([^>]*)>/g).map((x) => x.includes('loading="lazy"'));
  assert.deepEqual(lazy(html.slice(html.indexOf('id="members"'), html.indexOf('<template'))), [true]);
  assert.deepEqual(lazy(dialog(html)), [false]);
  assert.deepEqual(lazy(inside(html, 'a')), [true]); // 꺼낼 때 behavior/members.ts가 바꾼다
});
