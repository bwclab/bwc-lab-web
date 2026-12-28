// 반영 화면, 기록 화면, 위쪽 줄의 단추. 그려서 나온 것만 본다
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Editing } from '../src/admin/fields.tsx';
import type { Content, Past, State, Store } from '../src/admin/types.ts';
import './render.ts';

const { Edit } = await import('../src/admin/fields.tsx'), { Editor } = await import('../src/admin/Editor.tsx'), { Go, History, Publish, Records } = await import('../src/admin/forms/Publish.tsx'), { when } = await import('../src/admin/forms/values.ts');
const MAKING = '방문자 화면을 새로 만들고 있습니다. 1분쯤 걸리고, 이 창을 닫아도 계속됩니다.', STUCK = '반영한 내용이 아직 방문자 화면에 나오지 않았습니다. 잠시 뒤 다시 해 보세요.', SAME = '방문자 화면과 다른 곳이 없습니다.';
const AT = '2026-12-28T00:00:00+00:00', SITES = ['out', 'unknown', 'making', 'stuck'] as const;
const state = (its: Partial<State> = {}) => ({ site: 'out', said: '', publishing: false, arrived: 0, live: { content: {}, at: AT }, ...its }) as State;
const html = (its: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(Edit, { value: { store: { history: async () => [] } } as unknown as Editing }, its));
/** 글과 단추만 남긴다. [단추], 누를 수 없으면 [단추 x], 역할이 있는 글은 앞에 붙는다 */
const read = (text: string) => text.replace(/<svg.*?<\/svg>/g, '').replace(/<button([^>]*)>(.*?)<\/button>/g, (_, rest: string, its: string) => `|[${/aria-label="([^"]*)"/.exec(rest)?.[1] ?? its.replace(/<[^>]*>/g, ' ').trim()}${rest.includes('disabled') ? ' x' : ''}]|`)
  .replace(/<[^>]*role="(\w+)"[^>]*>/g, '|$1: ').replace(/<[^>]*>/g, '|').split('|').map((x) => x.trim()).filter(Boolean);
const no = () => {}, line = (text: string, path?: string) => ({ text, path, back: (c: never) => c });

const publish = (count: number, its: Partial<State> = {}, more: Partial<ComponentProps<typeof Publish>> = {}) =>
  read(html(createElement(Publish, { diff: [line('연구실 이름', 'site/name'), line('논문 삭제: A')].slice(0, count), state: state(its), failed: null, done: false, back: no, go: no, visit: no, ...more }))).slice(1);

test('반영 화면: 다른 곳이 없을 때는 사이트가 어디까지 되었는지가 나온다', () => {
  const [none, making, stuck] = [['사이트에 반영', SAME], ['사이트에 반영', MAKING, '[반영하는 중 x]'], ['사이트에 반영', STUCK, '[다시 반영하기]']];
  for (const [site, was] of [['out', none], ['unknown', none], ['making', making], ['stuck', stuck]] as const) {
    assert.deepEqual(publish(0, { site }), was, site);
    assert.deepEqual(publish(0, { site, publishing: true }), making, site);
    // 이 화면에 있는 동안 나왔다
    const arrived = site === 'out' || site === 'unknown' ? ['반영했습니다', '방문자 화면이 지금 내용으로 바뀌었습니다.', '[방문자 화면 보기]'] : was;
    assert.deepEqual(publish(0, { site }, { done: true, failed: 'done' }), arrived, site);
  }
});

test('반영 화면: 다른 곳이 있으면 목록이 나오고, 사이트가 어떻든 반영할 수 있다', () => {
  const one = ['사이트에 반영', '방문자 화면과 다른 곳이 1건 있습니다.', '[연구실 이름]', '[연구실 이름 취소]'];
  for (const site of SITES) assert.deepEqual(publish(1, { site }, { done: true }), [...one, '[반영하기]'], site);
  // 지운 것은 갈 곳이 없다
  assert.deepEqual(publish(2), ['사이트에 반영', '방문자 화면과 다른 곳이 2건 있습니다.', '[연구실 이름]', '[연구실 이름 취소]', '논문 삭제: A', '[논문 삭제: A 취소]', '[반영하기]']);
  assert.deepEqual(publish(1, { publishing: true }), [...one, '[반영하는 중 x]']);
});

test('반영 화면: 반영하지 못한 까닭을 읽어 준다. 다른 곳이 없으면 나오지 않는다', () => {
  for (const [failed, why] of [['unsaved', '저장하지 못한 변경이 있어 반영하지 못했습니다.'], ['newer', '그사이 새로 반영된 것이 있습니다. 목록을 다시 확인하세요.'], ['failed', '반영하지 못했습니다. 잠시 뒤 다시 해 보세요.']] as const) {
    assert.deepEqual(publish(1, {}, { failed }).slice(-2), ['[반영하기]', `alert: ${why}`], failed);
    assert.deepEqual(publish(0, {}, { failed }), ['사이트에 반영', SAME], failed);
  }
  assert.equal(publish(1, {}, { failed: 'done' }).at(-1), '[반영하기]');
});

test('기록 화면: 맨 위의 것에는 사이트의 상태가, 나머지에는 불러오기가 붙는다', () => {
  const all: Past[] = [{ id: 3, at: AT, name: '하나', note: '연구실 이름 외 1건' }, { id: 2, at: '2026-12-27T00:00:00+00:00', name: '', note: '전화번호' }, { id: 1, at: null, name: '', note: '처음' }];
  const records = (list: Past[] | 'failed' | null, its: Partial<State> = {}, failed = false) => read(html(createElement(Records, { list, state: state(its), failed, back: no, press: no }))).slice(3);
  const rest = [when(all[1]!.at!), '전화번호', '[불러오기]', '처음 내용', '[불러오기]'], first = [when(AT), '하나 · 연구실 이름 외 1건'];
  for (const [site, word] of [['out', ['지금 화면']], ['making', ['반영하는 중']], ['stuck', ['반영 안 됨']], ['unknown', []]] as const) assert.deepEqual(records(all, { site }), [...first, ...word, ...rest], site);
  // 아직 모르는 버전의 상태는 적지 않는다
  assert.deepEqual(records(all, { live: { content: { site: {}, topics: [], papers: [] }, at: all[1]!.at } }), [...first, ...rest]);
  assert.deepEqual(records(all.slice(2), { live: { content: { site: {}, topics: [], papers: [] }, at: null } }), ['처음 내용', '지금 화면']);
  assert.deepEqual(records(null), ['status: 불러오는 중입니다.']);
  assert.deepEqual(records('failed'), ['status: 불러오지 못했습니다. 잠시 뒤 다시 해 보세요.']);
  assert.equal(records(all.slice(2), {}, true).at(-1), 'alert: 불러오지 못했습니다. 잠시 뒤 다시 해 보세요.');
  assert.deepEqual(read(html(createElement(History, { state: state(), back: no, load: no }))), ['[뒤로]', '반영한 기록', '예전 내용을 불러온 뒤 다시 반영하면 그때 화면으로 돌아갑니다.', 'status: 불러오는 중입니다.']);
});

test('위쪽 줄의 단추', () => {
  const go = (count: number, its: Partial<State>) => read(html(createElement(Go, { count, state: state(its), onClick: no }))).join();
  for (const [site, none] of [['out', '[사이트에 반영 x]'], ['unknown', '[사이트에 반영 x]'], ['making', '[반영하는 중]'], ['stuck', '[다시 반영하기]']] as const) {
    assert.deepEqual([go(0, { site }), go(2, { site }), go(0, { site, publishing: true })], [none, '[사이트에 반영 2]', '[반영하는 중]'], site);
  }
});

test('수정 화면은 맨 앞에서, 저장소가 읽어 주라는 것만 읽어 준다', () => {
  const content: Content = { site: {}, professor: {}, about: {}, recruitment: {}, contact: {}, topics: [], papers: [], members: [] };
  const first = (its: Partial<State>) => {
    const now = state({ status: 'saved', content, live: { content, at: null }, undo: 0, photos: {}, ...its }), store = { get: () => now, subscribe: () => no } as unknown as Store;
    return /<p class="said"[^>]*>.*?<\/p>/.exec(renderToStaticMarkup(createElement(Editor, { store, email: '', leaving: false, leave: no })))?.[0];
  };
  for (const [said, text] of [['', ''], ['making', MAKING], ['stuck', STUCK], ['done', '반영했습니다']] as const) {
    for (const site of SITES) assert.equal(first({ said, site, arrived: 1 }), `<p class="said" role="status">${text}</p>`, `${said} ${site}`);
  }
});
