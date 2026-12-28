// 연락처의 움직이는 지도. 그리는 것은 Leaflet이고, 땅과 이름은 campus.json, 표시할 자리와 글은 HTML(Contact.tsx)에서 온다. 모양은 styles/map.css에 있다.
// 두 파일은 연락처가 가까워질 때 한 번 받는다. 번들러가 아는 import()가 있으면 Astro가 동작 스크립트를 HTML 밖으로 빼므로 주소만 얻어서 받는다.
import type * as Leaflet from 'leaflet';
import kit from 'leaflet/dist/leaflet.js?url';
import { holds, open, RANGE, shift, shown, type Box, type Campus, type Kind, type Land, type Point } from '../../lab/campus.ts';
import data from '../campus.json?url';

/** 지도에서 보던 곳. moved: 방문자가 움직였다. wide: 그때의 창의 폭 */
export interface Seen { center: Leaflet.LatLng; zoom: number; moved: boolean; wide: number }

let lib: typeof Leaflet | null = null, land: Campus | null = null, coming: Promise<void> | null = null, tries = 0, cache: RequestCache | undefined;
/** 받지 못한 것만 다음에 붙일 때 다시 받는다(답이 ok가 아니면 open(null)이 던진다). 브라우저는 실패한 모듈을 기억하므로 그때는 주소를 조금 바꾼다 */
const get = () => (coming ??= Promise.all([
  lib ?? import(/* @vite-ignore */ kit + (tries ? '?' + tries : '')).then(() => { const { L } = window as unknown as { L: typeof Leaflet }; if (!L.map) throw 0; lib = L; }).catch(() => { tries++; }),
  land ?? fetch(data, { cache }).then((answer) => (answer.ok ? answer.json() : null)).then((its) => { land = open(its); }).catch(() => { cache = 'reload'; }),
]).then(() => { coming = null; }));

const NEAR = 1.5; // 창의 몇 배만큼 가까워지면 받고 그릴지
const PAD = 1; // 보이는 것의 둘레로 상자의 몇 배까지 그려 둘지
const FROM: Record<Kind | 'here', number> = { here: 0, stop: 0, main: 0, street: 0, major: 14.7, bus: 15.3, portal: 15.4, minor: 15.9, park: 16, house: 16.4 }; // 이만큼 확대해야 나오는 이름표

/** fresh: 옅게 떠오른다. ear: 끊으면(abort) 상자가 HTML의 모습으로 돌아간다. 그리다 멈춘 때도 같다. 돌려주는 함수는 보던 곳을 알려 준다 */
const draw = (box: HTMLElement, L: typeof Leaflet, its: Campus, seen: Seen | null, fresh: boolean, ear: AbortController) => {
  const doc = box.ownerDocument, view = doc.defaultView!, ko = doc.documentElement.lang === 'ko', calm = view.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { lat, lng, name, label = '' } = box.dataset, at: Point = [Number(lat), Number(lng)], here = its.house.find((h) => holds(h, at));
  const ground = Object.assign(doc.createElement('div'), { className: 'ground' }); // Leaflet은 받은 요소에 이것저것 남기므로 따로 만들어 주고 통째로 지운다
  ground.setAttribute('role', 'application');
  ground.setAttribute('aria-label', label);
  box.firstElementChild!.after(ground);
  box.dataset.ready = fresh ? 'new' : '';
  const undo = (act: () => void) => ear.signal.addEventListener('abort', act);
  undo(() => { ground.remove(); delete box.dataset.ready; });

  const [low, high]: Point[] = [[RANGE.south, RANGE.west], [RANGE.north, RANGE.east]], still = { animate: false };
  const map = L.map(ground, {
    zoomSnap: 0, zoomDelta: .75, maxZoom: 18.5, maxBounds: [low!, high!], maxBoundsViscosity: 1, renderer: L.svg({ padding: PAD }),
    scrollWheelZoom: false, touchZoom: false, boxZoom: false, trackResize: false, zoomControl: false, attributionControl: false, zoomAnimation: !calm, inertia: !calm,
  });
  undo(() => {
    L.DomUtil.restoreOutline(); // 마우스로 누른 요소를 다음 키 입력까지 붙들고 있다
    map.off(); map.remove();
    Object.assign(map, { _animatingZoom: false }); // 확대하는 도중이면 0.25초 뒤에 지워진 지도를 마저 움직이려고 한다
  });
  if (calm) map.panBy = (by) => L.Map.prototype.panBy.call(map, by, still); // 화살표 키
  map.getPane('mapPane')!.setAttribute('aria-hidden', 'true');

  // ---- 이름표: 아이콘(i)과 글자(b) ----
  interface Sign { e: HTMLElement; kind: Kind | 'here'; at: Point; sizes: Box[] }
  let fixed: Box[] = []; // 단추와 출처
  const sign = (kind: Sign['kind'], at: Point, text: string, icon: string): Sign => {
    const e = Object.assign(doc.createElement('span'), { className: 'tag ' + kind });
    if (icon) e.innerHTML = `<i><svg viewBox="0 0 15 15"><path d="${its.icons[icon]}"/></svg></i>`;
    if (text) e.append(Object.assign(doc.createElement('b'), { textContent: text }));
    L.marker(at, { interactive: false, keyboard: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: e }) }).addTo(map);
    return { e, kind, at, sizes: [] };
  };
  const from = (e: Element, { left, top }: DOMRect): Box => { const r = e.getBoundingClientRect(); return { left: r.left - left, top: r.top - top, right: r.right - left, bottom: r.bottom - top }; };
  /** 이름표마다 그 자리에서부터 차지하는 크기. 그 자리의 이름표는 아이콘과 글자가 한 덩어리다. 글꼴이 온 뒤에 한 번 더 잰다 */
  const measure = () => {
    signs.forEach((t) => { t.e.hidden = false; });
    for (const t of signs) t.sizes = (t.kind === 'here' ? [t.e] : [...t.e.children]).map((e) => from(e, t.e.parentElement!.getBoundingClientRect()));
    fixed = [...box.querySelectorAll('.zooms button, .source')].map((e) => from(e, box.getBoundingClientRect()));
  };
  const boxesOf = ({ at, sizes }: Sign): Box[] => { const { x, y } = map.latLngToContainerPoint(at); return sizes.map((b) => ({ left: x + b.left, top: y + b.top, right: x + b.right, bottom: y + b.bottom })); };
  const always = ({ kind }: Sign) => kind === 'here' || kind === 'stop';
  /** 파란 건물의 네모. 이름표가 가리지 않게 한다 */
  const cover = (rings: Point[][]): Box => { const { min, max } = L.bounds(rings.flat().map((p) => map.latLngToContainerPoint(p))); return { left: min!.x, top: min!.y, right: max!.x, bottom: max!.y }; };
  const choose = () => {
    const { x, y } = map.getSize(), zoom = map.getZoom(), near = signs.filter((t) => zoom >= FROM[t.kind]), blue = here ? [cover(here)] : [];
    const yes = shown(near.map((t) => ({ boxes: boxesOf(t), always: always(t) })), [...fixed, ...blue], x, y);
    signs.forEach((t) => { t.e.hidden = !yes[near.indexOf(t)]; });
  };

  // ---- 보는 곳 ----
  let moved = seen?.moved ?? false, ours = true; // ours: 방문자가 아니라 여기서 움직인다
  /** 범위 밖이 보이지 않을 만큼까지만 축소된다 */
  const least = () => {
    const all = L.bounds(map.project(low!, 0), map.project(high!, 0)).getSize(), size = map.getSize();
    map.options.minZoom = Math.log2(Math.max(size.x / all.x, size.y / all.y));
  };
  const limit = (zoom: number) => Math.min(map.getMaxZoom(), Math.max(map.getMinZoom(), zoom));
  const under: Point = here ? [Math.min(...here.flat().map((p) => p[0])), at[1]] : at; // 이름표는 건물의 바로 아래에 놓인다
  /** 역과 그 자리의 이름표가 온전히 보이고 단추나 출처와 겹치지 않으려면 옮겨야 하는 만큼 */
  const off = () => { const { x, y } = map.getSize(); return shift(signs.filter(always).flatMap(boxesOf), fixed, x, y); };
  /** 처음 모습: 역에서 그 자리까지. 이름표가 겹치면 조금 비킨다 */
  const first = () => {
    map.fitBounds([signs.find((t) => t.kind === 'stop')!.at, at], { paddingTopLeft: [40, 34], paddingBottomRight: [40, 58], ...still });
    const by = off();
    if (by) map.panBy([-by[0], -by[1]], still);
  };

  least();
  map.setView(at, 15);
  const signs = [
    ...(name ? [sign('here', under, name, 'pin')] : []),
    ...its.names.filter((n) => !(name && here && n.name[1] && holds(here, n.at))).map((n) => sign(n.kind, n.at, n.name[ko ? 1 : 0], n.icon)), // 그 건물의 이름은 내용의 이름이 대신한다
  ];
  measure();
  if (seen) map.setView(seen.center, seen.zoom, still);
  if (!moved && (seen?.wide !== view.innerWidth || String(off()) !== '0,0')) first(); // 언어가 바뀌면 상자의 높이와 이름표의 폭이 달라진다

  // ---- 그리기 ----
  let done = L.bounds([0, 0], [0, 0]), scale = 0; // 그려 둔 만큼과 그때의 확대
  const settled = () => {
    const { min, max } = map.getPixelBounds(), more = map.getSize().multiplyBy(PAD);
    done = L.bounds(min!.subtract(more), max!.add(more)); scale = map.getZoom();
    ground.style.setProperty('--px', String(2 ** scale / (156543.03 * Math.cos(at[0] * Math.PI / 180)))); // 1미터가 몇 픽셀인지
    choose();
  };
  const face = (shapes: Point[][][], className: string, fillRule: 'nonzero' | 'evenodd' = 'nonzero') => L.polygon(shapes, { className, interactive: false, smoothFactor: .5, fillRule }).addTo(map);
  const paths = (className: string, some: Campus['roads']) => some.forEach(([width, lines]) => {
    const path = L.polyline(lines, { className, interactive: false, smoothFactor: .5 }).addTo(map);
    (path.getElement() as SVGElement).style.setProperty('--w', String(width));
  });
  for (const land of ['campus', 'wood', 'field', 'lot', 'water'] as Land[]) face(its[land], land, land === 'field' ? 'evenodd' : 'nonzero'); // 경기장 안의 운동장은 비워 두어 둘레가 보인다
  const walks = its.roads.filter(([width]) => width < 3), roads = its.roads.filter(([width]) => width >= 3);
  paths('walk', walks); paths('edge', roads); paths('road', roads); // 테두리를 모두 먼저 그려야 만나는 곳이 이어진다
  face(its.house.filter((h) => h !== here), 'house');
  if (here) face([here], 'spot');
  settled();
  ours = false;
  map.on('moveend', settled);
  map.on('move', () => { if (map.getZoom() === scale && !done.contains(map.getPixelBounds())) map.fire('moveend'); }); // 끄는 동안 그려 둔 것이 모자라면 바로 더 그린다
  map.on('movestart zoomstart', () => { moved ||= !ours; });

  // ---- 방문자가 하는 일. 끌기, 두 번 누르기, 키보드는 Leaflet이 한다 ----
  const quiet = { signal: ear.signal }, loud = { ...quiet, passive: false };
  let frame = 0, next = () => {};
  /** 한 장면에 한 번만 그린다 */
  const soon = (act: () => void) => { next = act; frame ||= view.requestAnimationFrame(() => { frame = 0; next(); }); };
  box.querySelectorAll('.zooms button').forEach((e, i) => e.addEventListener('click', () => { map.setZoom(limit(map.getZoom() + (i ? -.75 : .75))); }, quiet));
  // 손가락 하나와 펜은 페이지를 움직이고, 끌기는 마우스만. Leaflet은 누르는 신호를 기기에 따라 둘 가운데 하나로 받는다
  for (const kind of ['pointerdown', 'touchstart'] as const) ground.addEventListener(kind, (e) => { if (!('pointerType' in e) || e.pointerType !== 'mouse') e.stopPropagation(); }, { ...quiet, capture: true });
  const place = ({ clientX, clientY }: { clientX: number; clientY: number }) => { const { left, top } = ground.getBoundingClientRect(); return L.point(clientX - left, clientY - top); };
  /** 상자의 p에 있는 지도의 자리. Leaflet의 것은 픽셀로 반올림해서 조금씩 확대할 때마다 밀린다 */
  const spotAt = (p: Leaflet.Point) => map.unproject(map.project(map.getCenter()).add(p).subtract(map.getSize().divideBy(2)));
  /** 지도의 자리(spot)가 상자의 p에 오도록 확대한다 */
  const zoom = (spot: Leaflet.LatLng, p: Leaflet.Point, to: number) => soon(() => {
    const z = limit(to);
    map.setView(map.unproject(map.project(spot, z).subtract(p).add(map.getSize().divideBy(2)), z), z, still);
  });
  // 바퀴는 페이지를 움직이고, Ctrl(⌘)을 누른 채로만 확대한다. 노트북의 두 손가락 벌리기도 이것으로 온다
  let turn = 0;
  box.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    turn = limit((frame ? turn : map.getZoom()) - e.deltaY * (e.deltaMode ? .05 : .008));
    const p = place(e);
    zoom(spotAt(p), p, turn);
  }, loud);
  // 손가락 둘: 처음에 짚은 곳이 손가락을 따라간다. 이미 페이지가 움직이고 있으면(막을 수 없는 신호) 두고 본다
  let pinch: { spot: Leaflet.LatLng; far: number; zoom: number } | null = null;
  const fingers = (e: TouchEvent) => {
    const [a, b, ...more] = [...e.touches].filter((t) => box.contains(t.target as Node)).map(place);
    if (!a || !b || more.length) { pinch = null; return; }
    if (!e.cancelable) return;
    e.preventDefault();
    const mid = a.add(b).divideBy(2), far = Math.max(1, a.distanceTo(b));
    pinch ??= { spot: spotAt(mid), far, zoom: map.getZoom() };
    zoom(pinch.spot, mid, pinch.zoom + Math.log2(far / pinch.far));
  };
  for (const kind of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) box.addEventListener(kind, fingers, { ...loud, capture: true });
  // 맥의 사파리는 두 손가락 벌리기를 바퀴가 아니라 이것으로 알린다
  let begun = 0;
  for (const kind of ['gesturestart', 'gesturechange']) box.addEventListener(kind, (e) => {
    e.preventDefault();
    if (pinch) return;
    if (kind === 'gesturestart') begun = map.getZoom();
    const p = place(e as MouseEvent);
    zoom(spotAt(p), p, begun + Math.log2((e as MouseEvent & { scale: number }).scale));
  }, loud);

  const sized = new view.ResizeObserver(() => {
    const { x, y } = map.getSize(), center = map.getCenter();
    if (!ground.clientWidth || (x === ground.clientWidth && y === ground.clientHeight)) return;
    ours = true;
    map.invalidateSize(still);
    least(); measure();
    if (moved) map.setView(center, map.getZoom(), still); else first();
    settled();
    ours = false;
  });
  sized.observe(ground);
  if (doc.fonts.status !== 'loaded') doc.fonts.ready.then(() => { if (!ear.signal.aborted) { measure(); choose(); } });

  undo(() => { sized.disconnect(); view.cancelAnimationFrame(frame); });

  return (): Seen => ({ center: map.getCenter(), zoom: map.getZoom(), moved, wide: view.innerWidth });
};

/** page: 가장 바깥 요소(.bwc). seen: 앞에서 보던 곳. 지도가 없는 페이지이면 null. stop()은 지도를 떼고, 그렸으면 보던 곳을 돌려준다 */
export const chart = (page: HTMLElement, seen: Seen | null) => {
  const box = page.querySelector<HTMLElement>('.live'), view = page.ownerDocument.defaultView!;
  if (!box || !view.ResizeObserver) return null;
  const ear = new view.AbortController();
  let look: (() => Seen) | null = null;
  const show = (fresh: boolean) => {
    if (ear.signal.aborted || look || !lib || !land) return;
    watch.disconnect();
    // 자료가 온전하지 않으면 지도 없이 두고, 다음에 붙일 때 자료를 새로 받는다
    try { look = draw(box, lib, land, seen, fresh, ear); } catch { ear.abort(); land = null; cache = 'reload'; }
  };
  const watch = new view.IntersectionObserver((list) => { if (list.some((x) => x.isIntersecting)) { if (lib && land) show(false); else get().then(() => show(true)); } }, { rootMargin: `${NEAR * 100}% 0px` });
  watch.observe(box);
  // 본문을 바꾼 첫 장면에 이미 있도록, 페이지가 제자리에 선 뒤(이 차례의 끝)에 본다
  if (lib && land) queueMicrotask(() => { const { top, bottom } = box.getBoundingClientRect(), more = view.innerHeight * NEAR; if (top < view.innerHeight + more && bottom > -more) show(false); });
  return { stop() { const last = look?.() ?? null; watch.disconnect(); ear.abort(); return last; } };
};
