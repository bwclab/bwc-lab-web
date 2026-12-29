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

const { Edit } = await import('../src/admin/fields.tsx'), { Members: Panel } = await import('../src/admin/forms/Members.tsx');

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

test('제목 아래의 인원은 졸업생을 빼고 세고, 졸업생의 수는 그 명단의 이름 옆에 나온다', () => {
  const left: RawMember[] = [{ id: 'x', name: '이몽룡', course: 'alumni' }, { id: 'y', name: '심청', course: 'alumni' }];
  const under = (html: string) => all(html, /<section id="members".*?<p class="under">([^<]+)<\/p>.*?<section id="recruitment"/g);
  const last = (html: string) => all(html, /<h3><span>([^<]+<span> \d+)<\/span>/g).at(-1);
  for (const lang of LANGS) {
    const ko = lang === 'ko', html = draw(lang, [...left, ...PEOPLE]), only = draw(lang, left);
    assert.deepEqual(under(html), [ko ? '3명' : '3 members']);
    for (const h of [html, only]) assert.equal(last(h), ko ? '졸업생<span> 2' : 'Alumni<span> 2');
    assert.deepEqual(all(inside(html, 'x'), /<p class="course">([^<]+)<\/p>/g), [ko ? '졸업생' : 'Former member']);
    // 졸업생만 있으면 인원이 없고 명단은 있다
    const part = only.match(/<section id="members".*?<section id="recruitment"/)![0];
    assert.doesNotMatch(part, /class="(under|none)"/);
    assert.match(draw(lang, []).match(/<section id="members".*?<section id="recruitment"/)![0], /class="none"/);
  }
});

test('수정 화면의 제목 옆 인원도 졸업생을 빼고 센다', () => {
  const no = () => {}, left: RawMember = { id: 'x', name: '이몽룡', course: 'alumni' };
  const count = (members: RawMember[]) => all(renderToStaticMarkup(createElement(Edit, { value: { content: { members } } as Editing }, createElement(Panel, { back: no, open: no, addMember: no }))), /<h2>구성원<small>([^<]+)<\/small>/g);
  assert.deepEqual([count([...PEOPLE, left]), count([left])], [['3명'], ['0명']]);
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

test('명단의 사진은 화면에 가까워질 때 받고, 처음부터 열린 팝업의 사진은 바로 받는다', () => {
  const photo = [{ id: 'a', name: 'A', photo: { src: '/a.jpg' } }], html = draw('en', photo, 'a');
  const lazy = (s: string) => all(s, /<img ([^>]*)>/g).map((x) => x.includes('loading="lazy"'));
  assert.deepEqual(lazy(html.slice(html.indexOf('id="members"'), html.indexOf('<template'))), [true]);
  assert.deepEqual(lazy(dialog(html)), [false]);
  assert.deepEqual(lazy(inside(html, 'a')), [true]); // 꺼낼 때 behavior/members.ts가 바꾼다
});
