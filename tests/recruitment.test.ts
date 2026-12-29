import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Editing } from '../src/admin/fields.tsx';
import type { Content } from '../src/admin/types.ts';
import { changes } from '../src/admin/edit.ts';
import { check } from '../src/lab/rules.ts';
import type { RawApply, RawContact } from '../src/lab/types.ts';
import { page } from './render.ts';

const { Edit } = await import('../src/admin/fields.tsx'), { RecruitmentForm } = await import('../src/admin/forms/Recruitment.tsx');
/** 지원 방법의 첫 줄을 펼친 칸에 있는 제목(이메일은 칸이 열려 있을 때 label)과, 넣고 빼는 단추 */
const form = (its: RawApply) => {
  const value = { content: { recruitment: { apply: [its] }, contact: {} }, line: 'recruitment/apply/0' } as unknown as Editing;
  const html = renderToStaticMarkup(createElement(Edit, { value }, createElement(RecruitmentForm, { back: () => {} }))).split('class="in"')[1]!;
  return [...html.matchAll(/<legend>([^<]*)|>((?:링크|이메일) [^<]*)<\/button>/g)].map((m) => m[1] ?? m[2]);
};
const TOP = ['지원하는 사람', '서류', '기한'], SAME = [...TOP, '이메일 빼기'], NOTICE = { what: '학부연구생', link: { ko: '모집 공지', en: 'Notice' }, url: 'https://example.org/notice' };

test('지원 방법의 링크: 있으면 이름과 주소의 칸과 빼는 단추가, 없으면 넣는 단추만 나온다', () => {
  const has = [...SAME, '링크 이름', '링크 주소', '링크 빼기'], none = [...SAME, '링크', '링크 추가'];
  for (const its of [NOTICE, { url: { ko: NOTICE.url, en: '' } }, { link: '모집 공지' }]) assert.deepEqual(form(its), has, JSON.stringify(its));
  for (const its of [{ what: '학부연구생' }, { ...NOTICE, link: null, url: null }, { link: { ko: '', en: '' }, url: { ko: '', en: '' } }]) assert.deepEqual(form(its), none, JSON.stringify(its));
});

test('지원 방법의 링크를 빼도 카드의 나머지는 그대로다', () => {
  const cards = (its: RawApply) => page('ko', { recruitment: { apply: [its] } }).match(/<li class="apply".*?<\/li>/)![0], link = /<p class="further">.*?<\/p>/;
  assert.match(cards(NOTICE), /모집 공지/);
  assert.equal(cards({ ...NOTICE, link: null, url: null }), cards(NOTICE).replace(link, ''));
});

test('지원 방법의 이메일: 비운 것은 칸으로 남고, 뺀 것은 넣는 단추만 나온다', () => {
  for (const email of [undefined, null, '', 'a@example.org']) assert.deepEqual(form({ email }), [...TOP, '이메일 빼기', '링크', '링크 추가'], String(email));
  assert.deepEqual(form({ email: false }), [...TOP, '이메일', '이메일 추가', '링크', '링크 추가']);
});

test('이메일을 비우면 연락처, 지도교수의 차례로 대신 나오고, 빼면 그 자리에만 나오지 않는다', () => {
  const both = (contact: RawContact['email'], apply: RawApply['email']) => {
    const html = page('ko', { professor: { name: 'P', email: 'p@example.org' }, contact: { address: 'x', email: contact }, recruitment: { apply: [{ what: 'x', email: apply }] } });
    return ['contact', 'recruitment'].map((id) => /mailto:([^"]*)/.exec(html.split(`<section id="${id}"`)[1]!.split('</section>')[0]!)?.[1] ?? '');
  };
  assert.deepEqual(both('', ''), ['p@example.org', 'p@example.org']);
  assert.deepEqual(both('c@example.org', null), ['c@example.org', 'c@example.org']);
  assert.deepEqual(both('c@example.org', false), ['c@example.org', '']);
  assert.deepEqual(both('', false), ['p@example.org', '']);
  assert.deepEqual(both(false, 'a@example.org'), ['', 'a@example.org']);
  assert.deepEqual(both(false, ''), ['', 'p@example.org']); // 연락처에서 뺀 것은 모집에 닿지 않는다
});

test('이메일을 뺀 것은 비운 것과 달라서 반영할 것에 나오고, 취소하면 돌아온다', () => {
  const content = (contact: RawContact['email'], apply: RawApply['email']) => ({ site: {}, professor: {}, about: {}, recruitment: { apply: [{ what: 'x', email: apply }] }, contact: { email: contact }, topics: [], papers: [], members: [] }) as unknown as Content;
  const before = content('', ''), after = content(false, false), diff = changes(before, after);
  assert.deepEqual(diff.map((d) => d.text), ['연구원 모집의 지원 방법', '연락처의 이메일']);
  assert.deepEqual(changes(before, diff.reduce((c, d) => d.back(c), after)), []);
  assert.deepEqual(changes(before, content(null, undefined)), []);
  assert.deepEqual(check(after).filter((s) => s.includes('email')), []);
});
