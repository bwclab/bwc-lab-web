import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { holds, open, RANGE, shift, shown, within, type Box, type Campus, type Packed, type Point } from '../src/lab/campus.ts';
import { check } from '../src/lab/rules.ts';
import type { RawContact } from '../src/lab/types.ts';
import { labOf, page } from './render.ts';

const at = { lat: 35.83, lng: 128.75 }, name = { en: 'Hall', ko: '회관' }, room = { en: 'Hall, Room 1', ko: '회관 1호' };
const map = (m: unknown, more: RawContact = {}) => labOf({ contact: { ...more, map: m as RawContact['map'] } }).contact.map;
const said = (m: unknown) => check({ site: {}, topics: [], papers: [], members: [], contact: { map: m as RawContact['map'] } });

test('지도에는 자리, 그림, "wanted", 없음의 네 가지를 적는다', () => {
  assert.deepEqual(map({ ...at, name }), { ...at, name: ['Hall', '회관'] });
  assert.deepEqual(map({ src: '/m.png', alt: 'M' }), { src: '/m.png', alt: ['M', 'M'] });
  assert.equal(map('wanted'), 'wanted');
  for (const none of [undefined, null, '', {}, { name }]) assert.equal(map(none), null);
});

test('자리의 이름이 비면 건물 및 호실이, 그것도 없으면 이름 없이', () => {
  assert.deepEqual([map(at, { room }), map({ ...at, name: { en: '', ko: ' ' } }, { room }), map(at)], [{ ...at, name: ['Hall, Room 1', '회관 1호'] }, { ...at, name: ['Hall, Room 1', '회관 1호'] }, { ...at, name: null }]);
  assert.deepEqual(map({ ...at, name: { ko: '회관' } }), { ...at, name: ['회관', '회관'] });
});

test('수가 아니거나 범위 밖인 자리는 알려 주고 지도 없이 나온다', () => {
  assert.deepEqual(said({ ...at, name }), []);
  for (const wrong of [{ lat: '35.83', lng: 128.75 }, { lat: 35.83 }, { lat: NaN, lng: 128.75 }, { lat: 128.75, lng: 35.83 }, { lat: RANGE.north + .0001, lng: 128.75 }]) {
    assert.equal(map({ ...wrong, name }), null);
    assert.equal(said({ ...wrong, name }).length, 1, JSON.stringify(wrong));
  }
  assert.match(said({ ...at, name: { en: 'Hall', ko: '' } })[0]!, /contact\.map\.name.*one language only/);
  assert.match(said({ ...at, name: { en: 'x'.repeat(25), ko: '회관' } })[0]!, /25 characters, at most 24/);
});

test('지도의 HTML: 받기 전에는 빈 자리이고, 단추와 출처가 있다', () => {
  const contact = { room, map: { ...at, name } }, html = page('ko', { contact }), box = html.match(/<div class="slot map live".*?<\/a><\/div>/)?.[0] ?? '';
  assert.match(box, /data-in="" data-lat="35.83" data-lng="128.75" data-name="회관" data-label="지도: 회관 1호"><span>지도<\/span>/);
  assert.deepEqual([...box.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]), ['확대', '축소']);
  assert.match(box, /<a class="source" href="https:\/\/www\.openstreetmap\.org\/copyright">© OpenStreetMap<\/a>/);
  assert.match(html, /class="halves two"/);
  assert.doesNotMatch(page('ko', { contact: { room, map: { lat: 0, lng: 0 } } }), /class="halves two"|class="slot map/);
  assert.match(page('en', { contact: { map: at } }), /data-label="Map"/);
  assert.doesNotMatch(page('en', { contact: { map: at } }), /data-name/);
  assert.match(page('en', { contact: { map: at } }, { view: 'home' }, true), /class="slot map live"[^>]* data-edit="contact\/map"/);
});

test('구멍 안은 그 면의 밖이다', () => {
  const ring = (a: number, b: number): Point[] => [[a, a], [a, b], [b, b], [b, a], [a, a]], land = [ring(0, 10), ring(4, 6)];
  assert.deepEqual(([[1, 1], [5, 5], [11, 5], [5, 1]] as Point[]).map((p) => holds(land, p)), [true, false, false, true]);
});

const box = (left: number, top: number, w = 20, h = 10): Box => ({ left, top, right: left + w, bottom: top + h });
test('겹치거나 끝에서 잘리는 이름표는 숨고, 늘 보이는 것과 상자 밖의 것은 그대로다', () => {
  const see = (...tags: (Box[] | true)[]) => shown(tags.map((t) => (t === true ? { boxes: [box(90, 40)], always: true } : { boxes: t })), [box(80, 0)], 100, 100);
  assert.deepEqual(see([box(10, 10)], [box(20, 15)], [box(40, 10)]), [true, false, true]);
  assert.deepEqual(see([box(70, 8)], [box(2, 50)], [box(-60, 50)], true, [box(75, 45)]), [false, false, true, true, false]);
  // 아이콘과 글자 사이의 빈 곳에는 다른 이름표가 들어갈 수 있고, 하나라도 겹치면 둘 다 숨는다
  assert.deepEqual(see([box(40, 10, 10), box(20, 40, 50)], [box(10, 22)], [box(40, 60), box(45, 45)], [box(40, 60)]), [true, true, false, true]);
});
test('처음 모습이 단추나 출처와 겹치면 가장 조금 비킨다', () => {
  const by = (b: Box, ...fixed: Box[]) => shift([b], fixed, 100, 100)?.map((n) => n + 0);
  assert.deepEqual([by(box(40, 40), box(80, 0)), by(box(40, 50), box(50, 58)), by(box(0, 40)), by(box(0, 0, 200))], [[0, 0], [0, -4], [4, 0], undefined]);
});

test('campus.json: 자료가 온전하고, 건물 안의 자리는 그 건물 하나에만 있다', () => {
  const packed = JSON.parse(fs.readFileSync('src/site/campus.json', 'utf8')) as Packed, its: Campus = open(packed), turn = (ring: Point[]) => ring.reduce((sum, [y, x], i) => sum + ring.at(i - 1)![1] * y - x * ring.at(i - 1)![0], 0);
  for (const land of ['campus', 'wood', 'field', 'lot', 'water', 'house'] as const) {
    assert.ok(its[land].length, land);
    for (const rings of its[land]) for (const ring of rings) assert.deepEqual(ring[0]!.map((n) => n.toFixed(6)), ring.at(-1)!.map((n) => n.toFixed(6)), land); // 닫힌 둘레
    for (const [first, ...rest] of its[land]) for (const hole of rest) if (holds([first!], hole[0]!)) assert.ok(turn(first!) * turn(hole) < 0, land + '의 구멍은 거꾸로 돈다');
  }
  assert.deepEqual(its.roads.map(([w]) => w), its.roads.map(([w]) => w).toSorted((a, b) => a - b));
  for (const n of its.names) {
    assert.ok(within(n.at), n.name[1]);
    assert.ok(n.icon ? its.icons[n.icon] : n.name[0] && n.name[1], n.name[1]);
    assert.equal(Boolean(n.name[0]), Boolean(n.name[1]));
  }
  assert.equal(its.names[0]!.kind, 'stop');
  const on = (...p: Point) => its.house.filter((h) => holds(h, p)).length;
  assert.deepEqual([on(35.833021, 128.757965), on(35.826, 128.752)], [1, 0]); // 중앙도서관, 건물이 없는 곳
});
