// 연락처의 지도(site/behavior/map.ts)에서 화면과 상관없는 계산. 방문자가 받는 스크립트에 들어가므로 다른 것을 부르지 않는다.
/** [위도, 경도] */
export type Point = [lat: number, lng: number];
/** 지도의 범위. 자료(tools/campus.mjs)는 이만큼 받고, 지도는 이 밖을 보여 주지 않고, 내용의 자리는 이 안이어야 한다(rules.ts) */
export const RANGE = { south: 35.819, west: 128.736, north: 35.843, east: 128.774 } as const;
export const within = ([lat, lng]: Point) => lat >= RANGE.south && lat <= RANGE.north && lng >= RANGE.west && lng <= RANGE.east;

/** 이름표의 종류. main: 정문, portal: 다른 문, major: 처음부터 보이는 건물, minor: 확대하면 보이는, 아이콘이 있는 건물. bus와 park는 아이콘뿐이다 */
export type Kind = 'stop' | 'main' | 'portal' | 'major' | 'minor' | 'bus' | 'street' | 'house' | 'park';
/** campus: 학교의 경계, wood: 숲과 잔디, field: 운동장, lot: 주차장 */
export type Land = 'campus' | 'wood' | 'field' | 'lot' | 'water' | 'house';
/** campus.json. 선 하나는 [위도, 경도, 앞 점과의 차이, …]이고 1e-6도의 정수. 면은 바깥 둘레와 안쪽 구멍들이며 둘은 도는 방향이 반대다. icons: 이름마다의 윤곽(15×15). names는 겹칠 때 남을 것부터 */
export type Packed = Record<Land, number[][][]> & { roads: Record<string, number[][]>; icons: Record<string, string>; names: [Kind, lat: number, lng: number, en: string, ko: string, icon: string][] };
export interface Name { kind: Kind; at: Point; name: [en: string, ko: string]; icon: string }
/** roads: 폭(미터)마다의 길, 좁은 것부터 */
export type Campus = Record<Land, Point[][][]> & { roads: [width: number, lines: Point[][]][]; icons: Record<string, string>; names: Name[] };

const line = (all: number[]) => {
  const out: Point[] = [];
  for (let i = 0, lat = 0, lng = 0; i < all.length; i += 2) out.push([(lat += all[i]!) / 1e6, (lng += all[i + 1]!) / 1e6]);
  return out;
};
export const open = ({ roads, names, icons, ...its }: Packed): Campus => {
  const land = (kind: Land) => its[kind].map((rings) => rings.map(line));
  return {
    campus: land('campus'), wood: land('wood'), field: land('field'), lot: land('lot'), water: land('water'), house: land('house'), icons,
    roads: Object.entries(roads).map(([w, all]) => [Number(w), all.map(line)] as [number, Point[][]]).sort((a, b) => a[0] - b[0]),
    names: names.map(([kind, lat, lng, en, ko, icon]) => ({ kind, at: [lat / 1e6, lng / 1e6], name: [en, ko], icon })),
  };
};

/** 그 면 안인지. 구멍 안은 밖이다 */
export const holds = (rings: Point[][], [lat, lng]: Point) => {
  let inside = false;
  for (const ring of rings) ring.forEach(([y, x], i) => {
    const [b, a] = ring.at(i - 1)!;
    if (y > lat !== b > lat && lng < ((a - x) * (lat - y)) / (b - y) + x) inside = !inside;
  });
  return inside;
};

/** 지도의 상자 안에서 아이콘이나 글자 하나가 차지하는 자리 */
export interface Box { left: number; top: number; right: number; bottom: number }
/** 이름표 하나: 아이콘과 글자가 따로다. always: 늘 보인다 */
export interface Tag { boxes: Box[]; always?: boolean }
const GAP = { x: 5, y: 2 }, EDGE = { x: 4, y: 3 }; // 이름표 사이와 상자의 끝에 비워 둘 만큼
const touch = (a: Box, b: Box) => a.left < b.right + GAP.x && a.right + GAP.x > b.left && a.top < b.bottom + GAP.y && a.bottom + GAP.y > b.top;
const inside = (b: Box, w: number, h: number) => b.left >= EDGE.x && b.top >= EDGE.y && b.right <= w - EDGE.x && b.bottom <= h - EDGE.y;
/** 보일 이름표. 앞의 것과 겹치거나 상자의 끝에 걸려 잘리면 숨는다. 상자 밖의 것은 끌면 들어오므로 그대로 둔다. fixed: 단추처럼 늘 있는 것 */
export const shown = (tags: Tag[], fixed: Box[], w: number, h: number) => {
  const kept = [...fixed];
  const beyond = (b: Box) => b.right <= 0 || b.left >= w || b.bottom <= 0 || b.top >= h;
  return tags.map(({ boxes, always }) => {
    const ok = always || ((boxes.every(beyond) || boxes.every((b) => inside(b, w, h))) && !boxes.some((b) => kept.some((k) => touch(b, k))));
    if (ok) kept.push(...boxes);
    return ok;
  });
};
/** 모두 온전히 보이고 fixed와 겹치지 않으려면 지도를 옆이나 위아래로 얼마나 옮겨야 하는지. 가장 조금 옮기는 것이고, 그런 자리가 없으면 null */
export const shift = (boxes: Box[], fixed: Box[], w: number, h: number): [x: number, y: number] | null => {
  for (let n = 0; n < w; n++) for (const [x, y] of [[0, -n], [0, n], [-n, 0], [n, 0]] as const) {
    const its = boxes.map((b) => ({ left: b.left + x, top: b.top + y, right: b.right + x, bottom: b.bottom + y }));
    if (its.every((b) => inside(b, w, h) && !fixed.some((k) => touch(b, k)))) return [x, y];
  }
  return null;
};
