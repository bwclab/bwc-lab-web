import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from '../src/lab/load.ts';
import { pagesOf } from '../src/lab/pages.ts';
import type { Lab, Lang } from '../src/lab/types.ts';
import { translate } from '../src/site/behavior/translate.ts';
import { parse, type Node } from './dom.ts';
import { draw, labOf } from './render.ts';

const edits = (live: Node, from: Node, to: Node) => translate(...([live, from, to] as unknown as Parameters<typeof translate>));
const change = (live: Node, from: Node, to: Node) => { const its = edits(live, from, to); assert.ok(its); its.forEach((edit) => edit()); };
const equal = (a: Node, b: Node): boolean => a.isEqualNode(b) && a.querySelectorAll('template').every((t, i) => equal(t.content!, b.querySelectorAll('template')[i]!.content!));
const bones = (n: Node): Node[] => [n, ...n.children.flatMap(bones)];

test('있는 모든 페이지를 다른 언어로 옮겨 적으면 그 언어의 HTML과 같고, 되돌리면 처음과 같다', () => {
  // 줄의 수가 두 언어에서 다른 내용
  const uneven = labOf({ topics: [{ id: 'x', name: 'X', method: { en: 'One\n\nTwo\n\nThree', ko: '하나' } }], members: [{ id: 'm', name: 'M', department: { en: 'Radio', ko: '무선' } }] });
  const see = (lab: Lab) => { for (const page of pagesOf(lab)) {
    const [en, ko] = (['en', 'ko'] as Lang[]).map((lang) => parse(draw(lab, lang, page))) as [Node, Node], live = en.clone(null), what = JSON.stringify(page);
    assert.ok(!equal(live, ko), what);
    change(live, en, ko); assert.ok(equal(live, ko), what);
    change(live, ko, en); assert.ok(equal(live, en), what);
  } };
  see(load('content')); see(uneven);
});

test('두 언어에서 같은 것은 화면에서 달라져 있어도 그대로 두고, 요소도 그대로다', () => {
  const lab = load('content'), [en, ko] = (['en', 'ko'] as Lang[]).map((lang) => parse(draw(lab, lang, { view: 'home' }))) as [Node, Node], live = en.clone(null);
  const lamp = live.querySelector('.lamp')!, menu = live.querySelectorAll('nav').at(-1)!, tabs = live.querySelectorAll('.tab'), before = live.querySelectorAll('div');
  lamp.at['aria-checked'] = 'true'; delete menu.at.hidden; tabs[0]!.at['aria-current'] = 'false'; tabs[3]!.at['aria-current'] = 'true'; tabs[3]!.at.style = 'color:red';
  change(live, en, ko);
  assert.deepEqual([lamp.at['aria-checked'], 'hidden' in menu.at, ...tabs.map((t) => t.at['aria-current'])], ['true', false, 'false', 'false', 'false', 'true', 'false', 'false', 'false']);
  assert.deepEqual([tabs[3]!.at.style, tabs[3]!.textContent, lamp.at['aria-label']], ['color:red', '연구 실적', '다크 테마']);
  assert.ok(live.querySelectorAll('div').every((e, i) => e === before[i]));
});

test('화면이 HTML과 어긋나 있으면 아무것도 고치지 않는다', () => {
  const [en, ko] = ['<div><p>a</p><p>b</p></div>', '<div><p>가</p><p>나</p></div>'].map(parse) as [Node, Node], live = parse('<div><p>a</p></div>');
  assert.equal(edits(live, en, ko), null);
  assert.equal(live.textContent, 'a');
  assert.equal(bones(live).length, 3);
});
