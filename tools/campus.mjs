// 연락처의 지도에 쓰는 자료(src/site/campus.json)를 만든다. 건물이나 길이 바뀌면 다시 돌린다.
//   node tools/campus.mjs                                              받아서
//   node tools/campus.mjs <osm.json>… <campus-map.do> <영문 campus-map.do>  받아 둔 파일로
// 땅, 건물, 길, 역은 OpenStreetMap(ODbL 1.0)에서, 건물의 번호와 이름과 문은 학교의 캠퍼스맵(한국어, 영어)에서 온다.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { RANGE, within } from '../src/lab/campus.ts';
import { ICONS } from './maki.mjs';

const OUT = new URL('../src/site/campus.json', import.meta.url), OSM = 'https://overpass-api.de/api/interpreter', SCHOOL = ['https://www.yu.ac.kr/main/intro/campus-map.do', 'https://www.yu.ac.kr/english/about/campus-map.do'];
// 길의 종류마다의 폭(미터). 여기에 없는 것은 그리지 않는다
const WIDE = { primary: 24, secondary: 20, tertiary: 12, primary_link: 10, secondary_link: 9, tertiary_link: 8, residential: 7, unclassified: 7, living_street: 6, pedestrian: 6, service: 4.5, footway: 2, path: 2, steps: 2 };
const STATION = { find: '영남대', name: ['Yeungnam Univ. Station', '영남대역'] };
const GATES = { 정문: 'main', 서문: 'portal', 동문: 'portal' };
const STREETS = { 대학로: [35.83507, 128.7497], 계양로: [35.8322, 128.74895] }; // 이름이 놓일 자리
const SCHOOL_NAME = '영남대학교';
// 아이콘이 붙는 건물의 번호와 아이콘(maki.mjs). major는 처음부터 보이고 minor는 확대하면 보인다
const MARKS = { major: { B04: 'book', C01: 'hall', E02: 'stage' }, minor: { A04: 'museum', D09: 'food', F24: 'book', F25: 'food', G03: 'book' } };
// 영문 캠퍼스맵의 이름은 철자가 틀린 낱말만 바로잡고, 잘렸거나(D10) 다른 건물의 이름이 적힌(C31) 것은 번호로 둔다
const SPELL = { Restarurant: 'Restaurant', Buliding: 'Building', Ladoratory: 'Laboratory', foofed: 'roofed', annnex: 'annex' }, WRONG = ['D10', 'C31'];
const LOT = 900; // 이보다 넓은(제곱미터) 주차장에만 아이콘이 붙는다

const box = [RANGE.south, RANGE.west, RANGE.north, RANGE.east].join();
const QUERY = `[out:json][timeout:50][bbox:${box}];
(wr["building"]; way["highway"~"^(${Object.keys(WIDE).join('|')})$"]; wr["natural"~"^(water|wood)$"]; wr["landuse"~"^(forest|grass|meadow)$"]; wr["leisure"~"^(pitch|stadium|track|park|garden)$"];
way["amenity"="parking"]; wr["amenity"="university"]; node["highway"="bus_stop"]; node["railway"="station"];);
out geom;`;
const get = async (url, body) => {
  const answer = await fetch(url, { method: body ? 'POST' : 'GET', body, headers: { 'user-agent': 'campus-map-builder' } });
  if (!answer.ok) throw new Error(`${answer.status} ${url}`);
  return answer.text();
};
const day = (at) => new Date(at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }); // 2026-12-28
const files = process.argv.slice(2);
if (files.length && files.length < 3) throw new Error('파일이 모자랍니다: node tools/campus.mjs <osm.json>… <campus-map.do> <영문 campus-map.do>');
const pages = files.slice(-2), read = (f) => fs.readFileSync(f, 'utf8');
const school = files.length ? pages.map(read) : await Promise.all(SCHOOL.map((url) => get(url))), osm = files.length ? files.slice(0, -2).map(read) : [await get(OSM, new URLSearchParams({ data: QUERY }))];
const answers = osm.map((o) => JSON.parse(o)), elements = [...new Map(answers.flatMap((o) => o.elements).map((e) => [e.type + e.id, e])).values()];

// ---- OpenStreetMap ----
const whole = (v) => Math.round(v * 1e6), points = (g) => g.map((p) => [whole(p.lat), whole(p.lon)]);
const same = (a, b) => a[0] === b[0] && a[1] === b[1], area = (ring) => ring.reduce((sum, [y, x], i) => sum + ring.at(i - 1)[1] * y - x * ring.at(i - 1)[0], 0);
/** 첫 점과, 그 뒤로는 앞 점과의 차이 */
const pack = (line) => line.flatMap(([y, x], i) => (i ? [y - line[i - 1][0], x - line[i - 1][1]] : [y, x]));
/** 여러 토막으로 나뉜 둘레를 잇고, 정해진 방향으로 돌게 한다 */
const rings = (parts, way) => {
  const out = [], left = [...parts];
  while (left.length) {
    let ring = left.shift();
    while (!same(ring[0], ring.at(-1))) {
      const end = ring.at(-1), i = left.findIndex((p) => same(p[0], end) || same(p.at(-1), end));
      if (i < 0) throw new Error('이어지지 않는 둘레가 있습니다');
      const [next] = left.splice(i, 1);
      ring = [...ring, ...(same(next[0], end) ? next : next.toReversed()).slice(1)];
    }
    out.push(area(ring) * way < 0 ? ring.toReversed() : ring);
  }
  return out;
};
const shape = (e) => {
  const its = (inner) => (e.members ?? []).filter((m) => m.geometry && (m.role === 'inner') === inner).map((m) => points(m.geometry));
  return (e.geometry ? rings([points(e.geometry)], 1) : [...rings(its(false), 1), ...rings(its(true), -1)]).map(pack);
};
const data = { campus: [], wood: [], field: [], lot: [], water: [], house: [], roads: {}, icons: ICONS, names: [] };
const name = (kind, [lat, lng], en = '', ko = '', icon = '') => data.names.push([kind, whole(lat), whole(lng), en, ko, icon]);
const lots = [], meters = Math.cos((RANGE.south + RANGE.north) / 2 * Math.PI / 180) * .11132 ** 2; // 1e-6도 사방의 넓이
for (const e of elements) {
  const t = e.tags ?? {}, wide = WIDE[t.highway];
  if (e.type === 'node') continue;
  if (t.natural === 'water') data.water.push(shape(e));
  else if (t.building) data.house.push(shape(e));
  else if (wide) (data.roads[wide] ??= []).push(pack(points(e.geometry)));
  else if (/^(pitch|stadium|track)$/.test(t.leisure)) data.field.push(shape(e));
  else if (t.amenity === 'university' && t.name === SCHOOL_NAME) data.campus.push(shape(e));
  else if (t.natural === 'wood' || /^(forest|grass|meadow)$/.test(t.landuse) || /^(park|garden)$/.test(t.leisure)) data.wood.push(shape(e));
  else if (t.amenity === 'parking' && t.access !== 'private') {
    const ring = points(e.geometry), size = Math.abs(area(ring)) / 2 * meters, middle = (i) => (Math.min(...ring.map((p) => p[i])) + Math.max(...ring.map((p) => p[i]))) / 2e6;
    data.lot.push(shape(e));
    if (size > LOT) lots.push([size, [middle(0), middle(1)]]);
  }
}

// ---- 이름. 겹칠 때 남을 것부터 ----
const need = (what, v) => { if (!v) throw new Error('찾지 못했습니다: ' + what); return v; };
const gps = (s) => s.split(',').map(Number).reverse();
/** 캠퍼스맵의 HTML에 JSON으로 적혀 있는 목록 */
const listed = (html, list) => JSON.parse(need(list, html.match(new RegExp(`var ${list}\\s*=\\s*(\\[.*\\]);`)))[1]);
const station = need(STATION.find, elements.find((e) => e.tags?.railway === 'station' && e.tags.name === STATION.find));
name('stop', [station.lat, station.lon], ...STATION.name, 'train');
const [gates, english] = school.map((html) => new Map(listed(html, 'gateList').map((g) => [g.gName, g])));
for (const [ko, kind] of Object.entries(GATES)) name(kind, gps(need(ko, gates.get(ko)).gGPS), need(ko, english.get(ko)).gEngName.toLowerCase().replace(/\b./g, (c) => c.toUpperCase()), ko);
const [built, called] = school.map((html) => listed(html, 'campusList').flatMap((c) => c.dList.flatMap((d) => d.bList)).filter((b) => /^[A-Z]\d+$/.test(b.bNo)));
const inEnglish = new Map(called.filter((b) => !WRONG.includes(b.bNo)).map((b) => [b.bNo, (b.bEngName ?? '').trim().replace(/\w+/g, (w) => SPELL[w] ?? w)]));
const houses = built.map((b) => [b.bNo, b.bName.trim(), gps(b.bGPS), inEnglish.get(b.bNo) || b.bNo]).filter(([, , at]) => within(at));
need('건물의 이름', houses.length);
for (const [kind, its] of Object.entries(MARKS)) for (const [no, icon] of Object.entries(its)) { const h = need(no, houses.find((x) => x[0] === no)); name(kind, h[2], h[3], h[1], icon); }
for (const e of elements) if (e.tags?.highway === 'bus_stop') name('bus', [e.lat, e.lon], '', '', 'bus');
for (const [ko, at] of Object.entries(STREETS)) name('street', at, need(ko, elements.find((e) => e.tags?.highway && e.tags.name === ko)?.tags['name:en']), ko);
for (const h of houses) if (!Object.values(MARKS).some((its) => h[0] in its)) name('house', h[2], h[3], h[1]);
for (const [, at] of lots.sort((a, b) => b[0] - a[0])) name('park', at, '', '', 'park');

// ---- 적기 ----
const source = {
  map: { from: 'OpenStreetMap contributors', copyright: 'https://www.openstreetmap.org/copyright', license: 'Open Database License (ODbL) 1.0', licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/', date: day(answers[0].osm3s.timestamp_osm_base) },
  names: { what: 'building numbers and names, gates', from: SCHOOL, date: day(files.length ? fs.statSync(pages[0]).mtime : Date.now()) },
  icons: { from: 'Maki 8.2.0 (https://github.com/mapbox/maki)', license: 'CC0 1.0' },
};
const json = `{\n${Object.entries({ source, ...data }).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}\n`;
fs.writeFileSync(OUT, json);
console.log(Object.entries(data).map(([k, v]) => `${k} ${Array.isArray(v) ? v.length : Object.keys(v).length}`).join(', '));
console.log(`${Buffer.byteLength(json)}바이트, gzip ${gzipSync(json).length}바이트. 지도 ${source.map.date}, 캠퍼스맵 ${source.names.date}`);
