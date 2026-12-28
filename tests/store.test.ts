// 저장. 서버와 브라우저와 시계를 흉내 낸다.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Draft } from '../src/admin/drafts.ts';
import { add, byId, drop, get, move, put } from '../src/admin/edit.ts';
import { steady } from '../src/admin/fetch.ts';
import { memory } from '../src/admin/memory.ts';
import { type Ears, type Item, Refused, type Remote, type Saved, supabase, type Version } from '../src/admin/remote.ts';
import { createStore } from '../src/admin/store.ts';

const FIRST: Item[] = [
  ['site/main', { name: '연구실' }], ['site/professor', { name: '교수' }], ['site/about', {}], ['site/contact', { phone: '1' }],
  ['topics/t1', { id: 't1', order: 1, name: '주제' }], ['papers/p1', { id: 'p1', order: 1, title: 'A', topics: ['t1'] }], ['papers/p2', { id: 'p2', order: 2, title: 'B', topics: [] }], ['papers/p0', null],
];

// ---- 흉내
let events: EventTarget, page: EventTarget & { hidden: boolean }, guards: number, urls: string[], freed: string[];
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const pass = async (ms: number) => { mock.timers.tick(ms); await flush(); };
const fire = async (on: EventTarget, name: string, rest = {}) => { on.dispatchEvent(Object.assign(new Event(name, { cancelable: true }), rest)); await flush(); };
const look = async (hidden: boolean) => { page.hidden = hidden; await fire(page, 'visibilitychange'); };
/** 저장을 네 번 다시 해 보고 그만둔다 */
const giveUp = async () => { for (const ms of [700, 1000, 2000, 4000, 8000]) await pass(ms); };
/** 여는 때를 정할 수 있는 문 */
const gate = () => { let open = () => {}; const shut = new Promise<void>((r) => { open = r; }); return { open: async () => { open(); await flush(); }, shut }; };

const server = (first = FIRST) => {
  const rows = new Map<string, Draft>(), photos = new Map<string, Blob>(), saves: Item[][] = [], got: string[] = [], order = new Map<string, number>();
  let n = 0, past = 0, ears: Ears | undefined;
  const its = {
    rows, photos, saves, got, reads: 0, stopped: 0,
    /** 서버에 적는다. 다른 사람이 한 것이면 hear로 알린다 */
    write(path: string, data: object | null) { const row = { path, data, updated_at: String(++n).padStart(6, '0') }; rows.set(path, row); order.delete(path); return row; },
    hear: (row: Draft) => ears!.changed(row),
    stale: () => ears!.stale(),
    /** 다른 사람이 고쳤고 그것이 바로 왔다 */
    async other(path: string, data: object | null) { its.hear(its.write(path, data)); await flush(); },
    /** 있으면 던진다 */
    broken: undefined as Error | undefined,
    refuse: (_: Item): 'long' | 'odd' | undefined => undefined,
    /** 서버에 닿기 전, 적은 뒤 대답하기 전, 읽은 뒤 대답하기 전에 기다릴 것 */
    before: undefined as Promise<void> | undefined, after: undefined as Promise<void> | undefined, slow: undefined as Promise<void> | undefined,
    versions: [{ id: 1, at: '2026-01-01T00:00:00+00:00', by: '', content: { site: {}, topics: [], papers: [] } }] as Version[],
    lost: false,
    /** 적고 나서 대답하지 못한다 */
    mute: false,
  };
  for (const [path, data] of first) its.write(path, data);
  const remote: Remote = {
    async read() {
      its.reads++;
      if (its.broken) throw its.broken;
      const all = [...rows.values()];
      await its.slow;
      return all;
    },
    version: async (since) => its.versions.filter((v) => v.id > since).at(-1) ?? null,
    async save(items) {
      const turn = saves.push(items) + past;
      await its.before;
      if (its.broken) throw its.broken;
      const all = items.flatMap((x): Saved[] => {
        const path = x[0], why = its.refuse(x);
        if (why) return [{ path, why }];
        // DB의 private.touch()처럼, 뒤에 보낸 것이 먼저 적혔으면 건너뛴다
        if ((order.get(path) ?? 0) > turn) return [];
        const row = its.write(...x);
        order.set(path, turn);
        return [row];
      });
      await its.after;
      if (its.mute) throw new Error('cut');
      return all;
    },
    listen(to) { ears = to; return () => { its.stopped++; }; },
    async upload(name, blob) { await its.before; if (its.broken) throw its.broken; photos.set(name, blob); },
    async download(name) {
      got.push(name);
      await its.slow;
      const blob = photos.get(name);
      if (its.lost || !blob) throw new Error(name);
      return blob;
    },
  };
  return Object.assign(its, { remote, paths: () => { past += saves.length; return saves.splice(0).map((items) => items.map(([path]) => path)); }, at: (path: string) => rows.get(path)?.data as Record<string, unknown> | null | undefined });
};
const open = async (its = server(), refused = () => {}) => {
  const store = createStore(its.remote, refused), seen = [store.get().status];
  store.subscribe(() => { if (store.get().status !== seen.at(-1)) seen.push(store.get().status); });
  store.open();
  await flush();
  const type = (path: string, value: unknown, key: string | null = path) => store.edit((c) => put(c, path, value), key, path);
  return { its, store, seen, type, now: (path: string) => { const { content } = store.get(); return content && get(content, path); }, status: () => store.get().status };
};

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  events = new EventTarget();
  page = Object.assign(new EventTarget(), { hidden: false });
  [guards, urls, freed] = [0, [], []];
  const held = new Set<unknown>();
  Object.assign(globalThis, {
    document: page,
    addEventListener: (name: string, f: EventListener) => { if (name === 'beforeunload') { held.add(f); guards = held.size; } events.addEventListener(name, f); },
    removeEventListener: (name: string, f: EventListener) => { if (name === 'beforeunload') { held.delete(f); guards = held.size; } events.removeEventListener(name, f); },
  });
  mock.method(URL, 'createObjectURL', () => { urls.push(`blob:${urls.length + 1}`); return urls.at(-1); });
  mock.method(URL, 'revokeObjectURL', (url: string) => { freed.push(url); });
});
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
  for (const name of ['document', 'addEventListener', 'removeEventListener', 'createImageBitmap', 'Image', 'localStorage']) delete (globalThis as Record<string, unknown>)[name];
});

// ---- 불러오기
test('불러온다: 지운 항목은 없고, 없는 부분은 빈 객체이고, 고치기 전에는 아무것도 쓰지 않는다', async () => {
  const { its, store, seen } = await open(), { content, live } = store.get();
  assert.deepEqual(seen, ['loading', 'saved']);
  assert.deepEqual([content?.recruitment, content?.papers.map((p) => p.id), content?.members], [{}, ['p1', 'p2'], []]);
  assert.deepEqual(live, { content: its.versions[0]!.content, at: null });
  await pass(60_000);
  assert.deepEqual([its.paths(), its.reads, guards], [[], 1, 0]);
});

test('없던 부분도 고치면 저장된다', async () => {
  const { its, type } = await open();
  type('recruitment/positions', []);
  await pass(700);
  assert.deepEqual(its.saves, [[['site/recruitment', { positions: [] }]]]);
});

test('10초가 넘으면 응답 없음이 되고, 1, 2, 4, 8초 뒤에 다시 읽다가 불러오면 이어진다', async () => {
  const its = server();
  its.broken = new Error('cut');
  const { seen, store } = await open(its);
  store.edit((c) => put(c, 'site/name', 'x'), null, '');
  assert.equal(store.get().content, null);
  for (const [s, reads] of [[1, 2], [2, 3], [4, 4]] as const) { await pass(s * 1000 - 1); assert.equal(its.reads, reads - 1); await pass(1); assert.equal(its.reads, reads); }
  await pass(2999);
  assert.deepEqual(seen, ['loading']);
  await pass(1);
  assert.deepEqual(seen, ['loading', 'late']);
  its.broken = undefined;
  await pass(8000);
  assert.deepEqual(seen, ['loading', 'late', 'saved']);
});

test('방문자 화면의 내용: 새 버전을 알게 되면 다시 읽는다', async () => {
  const { its, store } = await open(), before = store.get().live;
  its.stale();
  await flush();
  assert.equal(store.get().live, before);
  its.versions.push({ id: 5, at: '2026-02-01T00:00:00+00:00', by: 'editor@example.org', content: { site: { name: '새' }, topics: [], papers: [] } });
  its.stale();
  await flush();
  assert.deepEqual([store.get().live?.at, store.get().live?.content.site.name], ['2026-02-01T00:00:00+00:00', '새']);
});

// ---- 저장
test('마지막 변경에서 0.7초 뒤에 달라진 항목만 저장한다', async () => {
  const { its, type, seen } = await open();
  type('paper/p1/title', 'AB');
  await pass(600);
  type('paper/p1/title', 'ABC');
  await pass(699);
  assert.deepEqual([its.paths(), guards], [[], 1]);
  await pass(1);
  assert.deepEqual([its.paths(), its.at('papers/p1')?.title, seen, guards], [[['papers/p1']], 'ABC', ['loading', 'saved', 'saving', 'saved'], 0]);
  await pass(60_000);
  assert.deepEqual(its.paths(), []);
});

test('바뀐 것이 없으면 아무 일도 없다', async () => {
  const { its, store, type } = await open(), before = store.get();
  store.edit((c) => c, null, '');
  store.edit((c) => ({ ...c }), null, '');
  type('paper/p1/title', 'A');
  type('paper/none/title', 'x');
  await pass(700);
  assert.deepEqual([store.get() === before, store.undo(), its.paths()], [true, null, []]);
  // 고쳤다가 처음으로 돌려놓은 것도 저장하지 않는다
  type('paper/p1/title', 'AB');
  type('paper/p1/title', 'A');
  assert.equal(store.get().status, 'saved');
  await pass(700);
  assert.deepEqual(its.paths(), []);
});

test('지우면 null을 쓰고, 되돌리면 다시 채운다', async () => {
  const { its, store, now } = await open();
  store.edit((c) => drop(c, 'topic', 't1'), null, 'topic/t1/name');
  await pass(700);
  assert.deepEqual([its.at('topics/t1'), its.at('papers/p1')?.topics], [null, []]);
  assert.equal(store.undo(), 'topic/t1/name');
  await pass(700);
  assert.deepEqual([its.at('topics/t1'), its.at('papers/p1')?.topics, now('topic/t1/name')], [{ id: 't1', order: 1, name: '주제' }, ['t1'], '주제']);
  // 더했다가 저장하기 전에 되돌린 것은 쓰지 않는다
  its.paths();
  store.edit((c) => add(c, 'paper', { id: 'new' }), null, '');
  store.undo();
  await pass(700);
  assert.deepEqual(its.paths(), []);
});

test('저장하는 도중에 다시 고친 것은 이어서 저장한다', async () => {
  const { its, type, seen, status } = await open(), { shut, open: answer } = gate();
  its.after = shut;
  type('paper/p1/title', '하나');
  await pass(700);
  type('paper/p1/title', '하나 둘');
  await pass(700);
  assert.deepEqual([its.paths(), status()], [[['papers/p1']], 'saving']);
  its.after = undefined;
  await answer();
  assert.equal(status(), 'saving');
  await pass(700);
  assert.deepEqual([its.paths(), its.at('papers/p1')?.title, seen.slice(2)], [[['papers/p1']], '하나 둘', ['saving', 'saved']]);
});

test('끊기면 1, 2, 4, 8초 뒤에 다시 하고, 그래도 안 되면 저장하지 못한 것이다', async () => {
  const { its, store, type, seen, status, now } = await open();
  its.broken = new Error('cut');
  type('paper/p1/title', '새 제목');
  await pass(700);
  for (const s of [1, 2, 4, 8]) {
    its.paths();
    await pass(s * 1000 - 1);
    assert.deepEqual([its.paths(), status()], [[], 'saving'], `${s}`);
    await pass(1);
    assert.equal(its.paths().length, 1, `${s}`);
  }
  assert.deepEqual([seen.at(-1), guards, now('paper/p1/title')], ['error', 1, '새 제목']);
  await pass(60_000);
  assert.deepEqual(its.paths(), []);
  // 다시 저장
  its.broken = undefined;
  store.retry();
  await flush();
  assert.deepEqual([its.at('papers/p1')?.title, seen.slice(2), guards], ['새 제목', ['saving', 'error', 'saving', 'saved'], 0]);
});

test('저장하지 못한 채로 있다가 다시 연결되거나, 창으로 돌아오거나, 더 고치면 저장된다', async () => {
  const ways = [() => fire(events, 'online'), () => look(false), () => fire(events, 'pageshow', { persisted: true })];
  for (const [i, back] of ways.entries()) {
    const { its, type, status, store } = await open();
    its.broken = new Error('cut');
    type('paper/p1/title', `새 제목 ${i}`);
    await giveUp();
    assert.equal(status(), 'error');
    its.broken = undefined;
    const reads = its.reads;
    await fire(events, 'pageshow', { persisted: false });
    assert.equal(its.reads, reads);
    // 그사이 다른 사람이 다른 항목을 고쳤는데 알림을 놓쳤다
    its.write('papers/p2', { id: 'p2', order: 2, title: '놓친 것' });
    await back();
    assert.deepEqual([its.reads, status(), its.at('papers/p1')?.title, byId(store.get().content!, 'paper', 'p2')?.title], [reads + 1, 'saved', `새 제목 ${i}`, '놓친 것']);
    store.close();
  }
  const { its, type, status } = await open();
  its.broken = new Error('cut');
  type('paper/p1/title', '하나');
  await giveUp();
  its.broken = undefined;
  type('paper/p2/title', '둘');
  assert.equal(status(), 'saving');
  await pass(700);
  assert.deepEqual([status(), its.at('papers/p1')?.title, its.at('papers/p2')?.title], ['saved', '하나', '둘']);
});

test('저장되었는데 대답만 끊겼으면, 알림이 온 뒤에는 저장된 것이다', async () => {
  const { its, type, status } = await open();
  its.broken = new Error('cut');
  type('paper/p1/title', '하나');
  await pass(700);
  await its.other('papers/p1', { topics: ['t1'], title: '하나', order: 1, id: 'p1' });
  assert.equal(status(), 'saved');
});

test('저장되었는데 대답이 끊긴 사이에 되돌렸으면, 되돌린 것이 저장된다', async () => {
  for (const echo of [true, false]) {
    const { its, store, type, status, now } = await open();
    its.broken = new Error('cut');
    type('paper/p1/title', '하나');
    await pass(700);
    const row = its.write('papers/p1', { ...its.at('papers/p1'), title: '하나' });
    store.undo();
    if (echo) its.hear(row);
    assert.deepEqual([now('paper/p1/title'), status(), guards], ['A', 'saving', 1]);
    its.broken = undefined;
    await pass(700);
    assert.deepEqual([its.at('papers/p1')?.title, now('paper/p1/title'), status(), guards], ['A', 'A', 'saved', 0]);
    store.close();
  }
});

test('너무 긴 항목 하나만 저장되지 않고, 줄이면 저장된다', async () => {
  const { its, store, type, status } = await open();
  its.refuse = ([path, data]) => (path === 'papers/p1' && String((data as { title: string }).title).length > 5 ? 'long' : undefined);
  store.edit((c) => put(put(c, 'paper/p1/title', '너무 긴 제목'), 'paper/p2/title', '둘'), null, '');
  await pass(700);
  assert.deepEqual([status(), guards, its.at('papers/p2')?.title, its.paths()], ['long', 1, '둘', [['papers/p1', 'papers/p2']]]);
  // 그 글 그대로는 다시 보내지 않는다
  type('paper/p2/title', '셋');
  assert.equal(status(), 'saving');
  await pass(700);
  assert.deepEqual([status(), its.paths()], ['long', [['papers/p2']]]);
  assert.equal(await store.settle(), false);
  type('paper/p1/title', '줄임');
  await pass(700);
  assert.deepEqual([status(), guards, its.at('papers/p1')?.title], ['saved', 0, '줄임']);
});

test('다른 까닭으로 받지 않은 항목은 저장하지 못한 것이고, 다시 저장하면 보낸다', async () => {
  const { its, store, type, status } = await open();
  its.refuse = () => 'odd';
  type('paper/p1/title', '하나');
  await pass(700);
  assert.equal(status(), 'error');
  its.refuse = () => undefined;
  store.retry();
  await flush();
  assert.equal(status(), 'saved');
});

test('DB가 받지 않는 글자는 들어올 때 빠진다', async () => {
  const { its, store, type, now } = await open();
  type('paper/p1/title', 'a\u0000b\ud800c\udc00d😀');
  store.edit((c) => add(c, 'member', { id: 'm1', links: [{ url: '\u0000x' }, '\ud83d'] }), null, '');
  assert.equal(now('paper/p1/title'), 'abcd😀');
  await pass(700);
  assert.deepEqual([its.at('papers/p1')?.title, its.at('members/m1')?.links], ['abcd😀', [{ url: 'x' }, '']]);
  // 빼고 나니 그대로면 바뀐 것이 아니다
  const before = store.get();
  type('paper/p1/title', 'abcd😀\u0000');
  assert.equal(store.get(), before);
});

test('창이 가려지면 기다리지 않고 저장한다. 저장하는 도중이면 그 뒤에 달라진 것만 보낸다', async () => {
  const { its, type, status } = await open(), { shut, open: answer } = gate();
  type('paper/p1/title', '하나');
  await look(true);
  assert.deepEqual([its.paths(), status()], [[['papers/p1']], 'saved']);
  await look(true);
  assert.deepEqual(its.paths(), []);

  its.after = shut;
  type('paper/p1/title', '둘');
  type('paper/p2/title', '그대로');
  await pass(700);
  type('paper/p1/title', '셋');
  await look(true);
  assert.deepEqual(its.saves.map((items) => items.map(([, x]) => (x as { title: string }).title)), [['둘', '그대로'], ['셋']]);
  await answer();
  assert.deepEqual([status(), its.at('papers/p1')?.title], ['saved', '셋']);
});

test('저장하는 도중에 앞의 것으로 되돌리면 되돌린 것이 저장된다', async () => {
  for (const [echo, end] of [[true, 'wait'], [false, 'wait'], [false, 'hide'], [false, 'settle']] as const) {
    const { its, store, status, now } = await open(), { shut, open: answer } = gate();
    its.after = shut;
    store.edit((c) => add(put(c, 'paper/p1/title', '둘'), 'paper', { id: 'new' }), null, '');
    await pass(700);
    store.undo();
    assert.deepEqual([status(), guards], ['saving', 1]);
    // 내가 보낸 것의 알림이 대답보다 먼저 온다
    if (echo) { its.hear(its.rows.get('papers/p1')!); its.hear(its.rows.get('papers/new')!); }
    its.after = undefined;
    if (end === 'hide') { await look(true); assert.equal(its.at('papers/p1')?.title, 'A'); page.hidden = false; }
    const all = end === 'settle' && store.settle();
    await answer();
    if (all) assert.equal(await all, true); else await pass(700);
    assert.deepEqual([its.at('papers/p1')?.title, its.at('papers/new'), now('paper/p1/title'), status(), guards], ['A', null, 'A', 'saved', 0], end);
    store.close();
  }
});

test('더한 것을 저장하는 도중에 되돌리고 창을 가려도 지운 것이 저장된다', async () => {
  const { its, store, status } = await open(), { shut, open: answer } = gate();
  its.after = shut;
  store.edit((c) => add(c, 'paper', { id: 'new' }), null, '');
  await pass(700);
  store.undo();
  assert.deepEqual([status(), guards], ['saving', 1]);
  await look(true);
  assert.deepEqual([its.paths(), its.at('papers/new')], [[['papers/new'], ['papers/new']], null]);
  await answer();
  assert.equal(status(), 'saved');
});

/** '둘'을 보낸 것이 서버에 닿지 않은 동안 '셋'을 적고 창을 가렸다. open: 닿게 한다 */
const crossed = async () => {
  const all = await open(), { its, type } = all, first = gate();
  its.before = first.shut;
  type('paper/p1/title', '둘');
  await pass(700);
  its.before = undefined;
  type('paper/p1/title', '셋');
  return { ...all, first, title: () => its.at('papers/p1')?.title };
};

test('먼저 보낸 것이 나중에 닿아도 나중에 보낸 것이 남는다. 열린 창은 다시 보내지 않고 저장된 것이 되고, 닫힌 창에서도 그렇다', async () => {
  for (const closed of [false, true]) {
    const { its, store, status, now, first, title } = await crossed();
    await look(true);
    assert.deepEqual([title(), status(), guards], ['셋', 'saving', 1]);
    if (closed) store.close();
    await first.open();
    assert.equal(title(), '셋');
    page.hidden = false;
    if (closed) continue;
    assert.deepEqual([now('paper/p1/title'), status(), guards], ['셋', 'saved', 0]);
    await pass(60_000);
    assert.deepEqual([its.paths(), status()], [[['papers/p1'], ['papers/p1']], 'saved']);
    store.close();
  }
});

test('먼저 보낸 것이 건너뛰어졌어도, 나중에 보낸 것의 대답을 모르면 저장된 것이 아니다', async () => {
  for (const cut of [false, true]) {
    const { its, store, status, first, title } = await crossed(), second = gate(), save = its.remote.save;
    its.after = second.shut;
    if (cut) its.remote.save = async (items) => { await save(items); throw new Error('cut'); };
    await look(true);
    page.hidden = false;
    its.after = undefined;
    its.remote.save = save;
    await first.open();
    assert.deepEqual([title(), status(), guards], ['셋', 'saving', 1]);
    await second.open();
    if (cut) { assert.deepEqual([status(), guards], ['saving', 1]); await pass(1000); }
    assert.deepEqual([title(), status(), guards, its.saves.length], ['셋', 'saved', 0, cut ? 3 : 2]);
    store.close();
  }
});

test('보내고 있는 앞의 글로 다시 고쳤으면 그것도 보낸다', async () => {
  const { its, store, type, first, title } = await crossed();
  its.before = first.shut;
  await look(true);
  page.hidden = false;
  type('paper/p1/title', '둘');
  await look(true);
  assert.deepEqual(its.saves.map((x) => (x[0]![1] as { title: string }).title), ['둘', '셋', '둘']);
  store.close();
  await first.open();
  assert.equal(title(), '둘');
});

test('나중에 보낸 것이 먼저 저장된 뒤 앞의 글로 되돌려도 그것을 보낸다. 앞의 것이 맨 나중에 닿아도 되돌린 것이 남는다', async () => {
  // 고친 글, 지웠다 되살린 것, 여러 줄 가운데 한 줄만
  for (const how of ['write', 'drop', 'one'] as const) {
    const { its, store, type } = await open(), first = gate(), title = () => its.at('papers/p1')?.title;
    its.before = first.shut;
    type('paper/p1/title', '둘');
    if (how === 'one') type('paper/p2/title', '그대로');
    await pass(700);
    its.before = undefined;
    if (how === 'drop') store.edit((c) => drop(c, 'paper', 'p1'), null, ''); else type('paper/p1/title', '셋');
    await look(true);
    page.hidden = false;
    assert.equal(title(), how === 'drop' ? undefined : '셋');
    if (how === 'drop') store.undo(); else type('paper/p1/title', '둘');
    await look(true);
    store.close();
    assert.deepEqual([its.saves.length, its.saves.at(-1)!.map(([path]) => path).includes('papers/p1')], [3, true], how);
    await first.open();
    assert.equal(title(), '둘', how);
    if (how === 'one') assert.equal(its.at('papers/p2')?.title, '그대로');
    page.hidden = false;
  }
});

test('나중에 보낸 것이 대답 없이 끊겼으면, 그 앞의 것이 저장된 것만으로는 저장된 것이 아니다', async () => {
  for (const mute of [false, true]) {
    const { its, store, type, status, first, title } = await crossed();
    its.broken = new Error('cut');
    await look(true);
    page.hidden = false;
    its.broken = undefined;
    type('paper/p1/title', '둘');
    // 앞의 것도 적히기만 하고 대답은 끊긴다
    its.mute = mute;
    await first.open();
    its.mute = false;
    // 끊긴 '셋'이 이제야 적힐 수도 있다
    assert.deepEqual([title(), status(), guards], ['둘', 'saving', 1]);
    its.hear(its.rows.get('papers/p1')!);
    assert.equal(status(), 'saving');
    await pass(2000);
    assert.deepEqual([title(), status(), its.saves.length], ['둘', 'saved', 3]);
    store.close();
  }
});

test('먼저 보낸 것과 나중에 보낸 것 사이에 다른 사람이 고쳤으면, 마지막에 고친 것을 다시 저장한다', async () => {
  const { its, type, status, now, first, title } = await crossed();
  await look(true);
  await its.other('papers/p1', { id: 'p1', order: 1, title: '남의 것', topics: [] });
  await first.open();
  assert.deepEqual([title(), status()], ['둘', 'saving']);
  its.hear(its.rows.get('papers/p1')!);
  await pass(700);
  assert.deepEqual([title(), now('paper/p1/title'), status()], ['셋', '셋', 'saved']);
  type('paper/p1/title', '넷');
  await pass(700);
  assert.deepEqual([title(), status()], ['넷', 'saved']);
});

test('남은 것이 있을 때만 창을 닫기 전에 묻는다', async () => {
  const { type, store } = await open(), leave = () => { const e = new Event('beforeunload', { cancelable: true }); events.dispatchEvent(e); return e.defaultPrevented; };
  assert.equal(leave(), false);
  type('paper/p1/title', '하나');
  assert.equal(leave(), true);
  await pass(700);
  assert.equal(leave(), false);
  type('paper/p1/title', '둘');
  store.close();
  assert.equal(leave(), false);
});

// ---- 다른 사람의 변경
test('다른 사람의 변경은 바로 들어온다. 다른 항목은 같은 객체다', async () => {
  const { its, store, now, status } = await open(), { content } = store.get();
  await its.other('papers/p2', { id: 'p2', order: 0, title: '남이 고침' });
  await its.other('papers/p0', { id: 'p0', order: 9, title: '되살림' });
  assert.deepEqual([store.get().content?.papers.map((p) => p.id), now('paper/p2/title'), byId(store.get().content!, 'paper', 'p1') === byId(content!, 'paper', 'p1'), store.get().content?.topics === content?.topics], [['p2', 'p1', 'p0'], '남이 고침', true, true]);
  await its.other('papers/p1', null);
  assert.deepEqual([store.get().content?.papers.map((p) => p.id), status(), store.get().undo], [['p2', 'p0'], 'saved', 0]);
  await pass(60_000);
  assert.deepEqual(its.paths(), []);
});

test('내가 저장하지 않은 항목은 내 것을 두고, 나중에 저장한 것이 남는다', async () => {
  const { its, type, now } = await open();
  type('paper/p1/title', '내 것');
  await its.other('papers/p1', { id: 'p1', order: 1, title: '남의 것' });
  await its.other('papers/p2', { id: 'p2', order: 2, title: '남의 것' });
  assert.deepEqual([now('paper/p1/title'), now('paper/p2/title')], ['내 것', '남의 것']);
  await pass(700);
  assert.deepEqual([its.at('papers/p1')?.title, its.paths()], ['내 것', [['papers/p1']]]);
  // 남이 지운 것도 같다
  type('paper/p2/title', '내 것');
  await its.other('papers/p2', null);
  await pass(700);
  assert.equal(its.at('papers/p2')?.title, '내 것');
});

test('저장하는 도중에 온 변경: 서버에 나중에 적힌 것이 남고 두 곳이 같아진다', async () => {
  for (const [when, title] of [['before', '내 것'], ['after', '내 것']] as const) {
    const { its, type, now, status, store } = await open(), { shut, open: answer } = gate();
    its[when] = shut;
    type('paper/p1/title', '내 것');
    await pass(700);
    await its.other('papers/p1', { id: 'p1', order: 1, title: '남의 것' });
    assert.equal(now('paper/p1/title'), '내 것');
    its[when] = undefined;
    await answer();
    await pass(700);
    assert.deepEqual([its.at('papers/p1')?.title, now('paper/p1/title'), status()], [title, title, 'saved'], when);
    store.close();
  }
});

test('늦게 온 옛 알림과 내가 저장한 것의 알림은 버린다', async () => {
  const { its, type, now, store } = await open(), old = its.write('papers/p1', { id: 'p1', order: 1, title: '옛것' });
  type('paper/p1/title', '새것');
  await pass(700);
  const before = store.get();
  its.hear(old);
  its.hear(its.rows.get('papers/p1')!);
  await flush();
  assert.deepEqual([now('paper/p1/title'), store.get() === before], ['새것', true]);
  await pass(700);
  assert.equal(its.at('papers/p1')?.title, '새것');
});

test('듣기 전과 듣기 시작하는 사이의 변경을 놓치지 않는다', async () => {
  const its = server(), first = gate();
  its.slow = first.shut;
  const { now, store } = await open(its);
  // 이미 읽어 간 뒤에 바뀌었고 아직 듣지 못했다. 듣기 시작하면 다시 읽는다
  its.write('papers/p1', { id: 'p1', order: 1, title: '틈' });
  its.stale();
  // 첫 대답보다 먼저 온 알림
  its.hear(its.write('papers/p2', { id: 'p2', order: 2, title: '먼저 옴' }));
  assert.equal(store.get().content, null);
  its.slow = undefined;
  await first.open();
  assert.deepEqual([its.reads, now('paper/p1/title'), now('paper/p2/title')], [2, '틈', '먼저 옴']);
});

// ---- 되돌리기
test('잇달아 적은 것은 한 번에 되돌리고, 멈추면 따로 되돌린다', async () => {
  const { store, type, now } = await open();
  for (const title of ['가', '가나', '가나다']) type('paper/p1/title', title);
  store.pause();
  type('paper/p1/title', '라');
  type('paper/p2/title', '마');
  store.edit((c) => move(c, 'paper', 'p1', 1), null, 'papers');
  store.edit((c) => move(c, 'paper', 'p1', -1), null, 'papers');
  assert.equal(store.get().undo, 5);
  assert.deepEqual([store.undo(), store.undo(), store.undo()], ['papers', 'papers', 'paper/p2/title']);
  assert.deepEqual([store.undo(), now('paper/p1/title')], ['paper/p1/title', '가나다']);
  // 되돌린 뒤에 적은 것은 새 걸음이다
  type('paper/p1/title', '바');
  type('paper/p1/title', '바사');
  store.undo();
  type('paper/p1/title', '바');
  store.undo();
  assert.deepEqual([now('paper/p1/title'), store.undo(), now('paper/p1/title'), store.undo(), store.get().undo], ['가나다', 'paper/p1/title', 'A', null, 0]);
});

test('100번까지 되돌린다', async () => {
  const { store, type, now } = await open();
  for (let i = 1; i <= 103; i++) type('paper/p1/title', `${i}`, null);
  assert.equal(store.get().undo, 100);
  while (store.undo() !== null);
  assert.equal(now('paper/p1/title'), '3');
});

test('되돌려도 그사이 다른 사람이 고친 다른 항목은 그대로다', async () => {
  const { its, store, type, now } = await open();
  type('paper/p1/title', '내 것');
  await pass(700);
  await its.other('papers/p2', { id: 'p2', order: 2, title: '남의 것' });
  await its.other('members/m1', { id: 'm1', order: 1 });
  store.undo();
  await pass(700);
  assert.deepEqual([now('paper/p1/title'), now('paper/p2/title'), store.get().content?.members.length, its.at('papers/p1')?.title, its.at('papers/p2')?.title], ['A', '남의 것', 1, 'A', '남의 것']);
});

// ---- 권한
test('권한이 없다고 하면 로그인에 알리고, 권한이 있으면 다시 저장하되 끝없이 하지 않는다', async () => {
  let told = 0;
  const { its, type, status } = await open(server(), () => { told++; });
  its.broken = new Refused('x');
  type('paper/p1/title', '하나');
  await pass(700);
  assert.deepEqual([told, status()], [1, 'saving']);
  its.broken = undefined;
  await pass(1000);
  assert.deepEqual([told, status(), its.at('papers/p1')?.title], [1, 'saved', '하나']);
  its.broken = new Refused('x');
  type('paper/p1/title', '둘');
  await pass(600_000);
  for (let i = 0; i < 10; i++) await pass(60_000);
  assert.deepEqual([told, status()], [6, 'error']);
  // 읽기가 거절된 것도 알린다
  its.stale();
  await flush();
  assert.equal(told, 7);
  // 끊긴 것은 알리지 않는다
  its.broken = new Error('cut');
  await pass(1000);
  assert.equal(told, 7);
});

// ---- 로그아웃과 닫기
test('로그아웃하기 전에 남은 것을 모두 저장한다', async () => {
  const { its, store, type } = await open(), { shut, open: answer } = gate();
  assert.equal(await store.settle(), true);
  its.after = shut;
  type('paper/p1/title', '하나');
  await pass(700);
  type('paper/p1/title', '둘');
  const all = store.settle();
  its.after = undefined;
  await answer();
  assert.deepEqual([await all, its.at('papers/p1')?.title], [true, '둘']);
  its.broken = new Error('cut');
  type('paper/p1/title', '셋');
  assert.deepEqual([await store.settle(), store.get().status], [false, 'saving']);
});

test('그림을 올리는 동안은 저장하는 중이고, 닫기 전에 묻고, 로그아웃은 기다리지 않는다', async () => {
  for (const cut of [false, true]) {
    const { its, store, seen, type, status } = await open(), slow = gate();
    canvas(300, 200);
    its.before = slow.shut;
    // 화면처럼, 끝나면 내용에 넣는다
    const put = store.upload(photo('image/png')).then((made) => { if ('src' in made) type('professor/photo', { src: made.src }); return made; });
    assert.deepEqual([status(), guards], ['saving', 1]);
    await flush();
    assert.deepEqual([await store.settle(), status(), guards], [false, 'saving', 1]);
    // 올릴 수 없는 다른 것이 먼저 끝나도 그대로다
    assert.deepEqual(await store.upload(photo('image/heic')), { why: 'kind' });
    await pass(0);
    assert.equal(status(), 'saving');
    if (cut) its.broken = new Error('cut');
    await slow.open();
    assert.equal('why' in await put, cut);
    await pass(0);
    assert.deepEqual([status(), guards], cut ? ['saved', 0] : ['saving', 1]);
    await pass(700);
    assert.deepEqual([seen, status(), guards, await store.settle(), Boolean((its.at('site/professor')?.photo as { src: string } | undefined)?.src)], [['loading', 'saved', 'saving', 'saved'], 'saved', 0, true, !cut]);
    store.close();
  }
});

test('그림을 올리는 도중에 닫으면, 끝난 뒤에도 상태가 바뀌거나 닫기 전에 묻지 않는다', async () => {
  const { its, store } = await open(), slow = gate();
  canvas(300, 200);
  its.before = slow.shut;
  const made = store.upload(photo('image/png'));
  await flush();
  store.close();
  const before = store.get();
  await slow.open();
  store.edit((c) => put(c, 'professor/photo', made), null, '');
  await pass(700);
  assert.deepEqual([store.get() === before, guards, urls, its.paths()], [true, 0, [], []]);
});

test('닫으면 더 듣지도 보내지도 않고 그림을 놓는다', async () => {
  const its = server([...FIRST, ['members/m1', { id: 'm1', order: 1, photo: { src: 'photos/a.png' } }]]);
  its.photos.set('a.png', new Blob());
  const { store, type } = await open(its), slow = gate();
  its.slow = slow.shut;
  its.stale();
  type('paper/p1/title', '하나');
  const reads = its.reads, before = store.get();
  store.close();
  await slow.open();
  await fire(events, 'online');
  await look(false);
  await look(true);
  await pass(60_000);
  assert.deepEqual([its.reads, its.paths(), its.stopped, freed, store.get() === before], [reads, [], 1, urls, true]);
  assert.equal(urls.length, 1);
});

// ---- 그림
const withPhotos = (): Item[] => [...FIRST, ['members/m1', { id: 'm1', order: 1, photo: { src: 'photos/a.png' } }], ['members/m2', { id: 'm2', order: 2, photo: { src: 'photos/b.png', alt: 'photos/no.png' } }]];
const HEADS: Record<string, string> = { 'image/png': '\x89PNG\r\n\x1a\n', 'image/jpeg': '\xff\xd8\xff\xe1', 'image/webp': 'RIFF\0\0\0\0WEBP', 'image/gif': 'GIF89a', 'image/svg+xml': '<svg ' };
const raw = (type: string, text: string) => new File([Uint8Array.from(text, (c) => c.charCodeAt(0))], 'x', { type });
const photo = (type: string, size = 20) => raw(type, (HEADS[type] ?? '').padEnd(size, '\0'));
const long = (n: number, little = false) => { const all = [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255]; return String.fromCharCode(...(little ? all.reverse() : all)); };
/** [이름, 내용]의 조각들로 만든 그림 */
const png = (...parts: [string, string][]) => HEADS['image/png'] + [['IHDR', 'x'.repeat(13)], ...parts, ['IEND', '']].map(([name, its]) => long(its!.length) + name + its + 'crc.').join('');
const webp = (...parts: [string, string][]) => HEADS['image/webp'] + parts.map(([name, its]) => name + long(its.length, true) + its + '\0'.repeat(its.length % 2)).join('');
/** 브라우저의 그림. 만든 것의 형식과 크기를 정한다 */
const canvas = (w: number, h: number, made?: (type: string) => Blob | null) => {
  const drawn: number[][] = [];
  Object.assign(globalThis, {
    createImageBitmap: async () => ({ width: w, height: h, close() {} }),
    Image: class { naturalWidth = w; naturalHeight = h; decode = async () => {}; },
  });
  Object.assign(page, { createElement: () => ({ getContext: () => ({ drawImage: (...all: unknown[]) => { drawn.push(all.slice(3) as number[]); } }), toBlob: (done: (b: Blob | null) => void, type: string) => done(made ? made(type) : new Blob(['small'], { type })) }) });
  return drawn;
};

test('내용에 적힌 그림을 한 번씩 받고, 받지 못한 것은 다시 읽을 때 받는다', async () => {
  const its = server(withPhotos());
  its.versions[0]!.content = { site: { logo: { ko: { src: 'content/images/a.svg', dark: 'photos/old.png' } } }, topics: [], papers: [{ code: 'photos/no.zip' }] };
  its.photos.set('a.png', new Blob()).set('old.png', new Blob());
  const { store, type } = await open(its);
  assert.deepEqual([its.got.splice(0).sort(), Object.keys(store.get().photos).sort()], [['a.png', 'b.png', 'old.png'], ['photos/a.png', 'photos/old.png']]);
  const { photos } = store.get();
  type('paper/p1/title', '하나');
  await pass(700);
  assert.deepEqual([its.got, store.get().photos === photos], [[], true]);
  its.photos.set('b.png', new Blob());
  its.stale();
  await flush();
  assert.deepEqual([its.got.splice(0), Object.keys(store.get().photos).length, store.get().photos === photos], [['b.png'], 3, false]);
  its.stale();
  await flush();
  assert.deepEqual(its.got, []);
});

test('다른 사람이 넣은 그림도 받는다. 늦게 와도 그동안 고친 것은 그대로다', async () => {
  const { its, store, type, now } = await open(), slow = gate();
  its.photos.set('c.png', new Blob());
  its.slow = slow.shut;
  await its.other('members/m3', { id: 'm3', order: 3, photo: { src: 'photos/c.png' } });
  type('paper/p1/title', '하나');
  assert.deepEqual(store.get().photos, {});
  await slow.open();
  assert.deepEqual([store.get().photos, now('paper/p1/title'), its.got], [{ 'photos/c.png': 'blob:1' }, '하나', ['c.png']]);
});

test('올린 그림은 새 이름으로 저장하고, 다시 받지 않고 바로 보인다', async () => {
  const { its, store, type } = await open();
  canvas(300, 200);
  for (const [kind, ext] of [['image/png', 'png'], ['image/webp', 'webp'], ['image/gif', 'gif'], ['image/svg+xml', 'svg'], ['image/jpeg', 'jpg']]) {
    const made = await store.upload(photo(kind!));
    assert.ok('src' in made);
    assert.match(made.src, new RegExp(`^photos/[0-9a-f-]{36}\\.${ext}$`));
    assert.deepEqual([made.w, made.h, its.photos.get(made.src.slice(7))?.type, store.get().photos[made.src]], [300, 200, kind, urls.at(-1)]);
    type('professor/photo', made);
    await flush();
  }
  assert.deepEqual(its.got, []);
});

test('큰 그림은 줄이고, JPEG는 작아도 다시 그린다', async () => {
  const { its, store } = await open();
  let drawn = canvas(4000, 3000);
  assert.deepEqual({ ...(await store.upload(photo('image/png'))), src: '' }, { src: '', w: 2400, h: 1800 });
  assert.deepEqual({ ...(await store.upload(photo('image/jpeg'), 960)), src: '' }, { src: '', w: 960, h: 720 });
  await store.upload(photo('image/gif'));
  assert.deepEqual(drawn, [[2400, 1800], [960, 720]]);
  drawn = canvas(200, 2400);
  await store.upload(photo('image/webp'));
  assert.deepEqual(drawn, []);
  await store.upload(photo('image/jpeg'));
  assert.deepEqual([drawn, await [...its.photos.values()].at(-1)!.text()], [[[200, 2400]], 'small']);
  // 비율대로 줄인 것을 반올림한다
  drawn = canvas(4001, 3000);
  await store.upload(photo('image/png'));
  assert.deepEqual(drawn, [[2400, 1800]]);
  // 그 형식으로 만들지 못하면 실제로 만든 형식을 따른다
  canvas(4000, 3000, () => new Blob([], { type: 'image/png' }));
  assert.match((await store.upload(photo('image/webp')) as { src: string }).src, /\.png$/);
});

test('찍은 곳이 적혀 있을 수 있는 그림은 작아도 다시 그리고, 아닌 것은 그대로 올린다', async () => {
  const { its, store } = await open(), jpeg = HEADS['image/jpeg'] + 'Exif\0\0', EXIF = 'II*\0', heic = '\0\0\0\x18ftypheic';
  // [이름의 형식, 내용, 다시 그린 형식. 그대로면 '']
  const cases: [string, string, string][] = [
    ['image/png', png(['tEXt', 'Software\0eXIf exif: XML:com.adobe.xmp'], ['zTXt', 'Raw profile type icc\0'], ['IDAT', 'eXIfEXIFXMP ']), ''],
    ['image/png', png(['eXIf', EXIF], ['IDAT', 'x']), 'png'],
    ['image/png', png(['IDAT', 'xyz'], ['eXIf', EXIF]), 'png'],
    ['image/png', png(['iTXt', 'XML:com.adobe.xmp\0\0\0\0\0<x:xmpmeta>']), 'png'],
    ['image/png', png(['zTXt', 'Raw profile type exif\0\0']), 'png'],
    ['image/png', png(['tEXt', 'exif:GPSLatitude\x001/1']), 'png'],
    ['image/webp', webp(['VP8 ', 'EXIFx'], ['ALPH', 'XMP ']), ''],
    ['image/webp', webp(['VP8 ', 'xyz'], ['EXIF', EXIF]), 'webp'],
    ['image/webp', webp(['VP8X', '1234567890'], ['XMP ', '<']), 'webp'],
    // 이름과 내용이 다르다
    ['image/png', jpeg, 'jpg'], ['image/webp', jpeg, 'jpg'], ['image/gif', jpeg, 'jpg'], ['image/png', heic, 'png'],
    ['image/jpeg', png(['eXIf', EXIF]), 'png'],
    ['image/png', HEADS['image/gif']! + 'XMP ', ''], ['image/gif', HEADS['image/gif']!, ''], ['image/svg+xml', '<svg>', ''],
  ];
  for (const [type, text, kind] of cases) {
    const drawn = canvas(300, 200), made = await store.upload(raw(type, text));
    assert.ok('src' in made);
    const blob = its.photos.get(made.src.slice(7))!;
    assert.deepEqual([drawn.length, made.w, made.h], [kind ? 1 : 0, 300, 200], `${type} ${text}`);
    if (kind) assert.ok(made.src.endsWith('.' + kind), `${made.src} ${kind}`);
    else assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), Uint8Array.from(text, (c) => c.charCodeAt(0)));
  }
});

test('올릴 수 없는 그림', async () => {
  const { its, store } = await open(), MB = 1024 * 1024;
  canvas(100, 100);
  for (const kind of ['image/heic', 'application/pdf', '', 'image/png ', 'constructor']) assert.deepEqual(await store.upload({ type: kind } as File), { why: 'kind' }, kind);
  assert.deepEqual(await store.upload(photo('image/gif', 10 * MB + 1)), { why: 'large' });
  assert.ok('src' in await store.upload(photo('image/gif', 10 * MB)));
  // 줄여서 작아지면 된다
  assert.ok('src' in await store.upload(photo('image/jpeg', 11 * MB)));
  // 다시 그리지 못한 사진을 그대로 올리지 않는다
  its.photos.clear();
  canvas(100, 100, () => null);
  assert.deepEqual(await store.upload(photo('image/jpeg')), { why: 'failed' });
  Object.assign(globalThis, { createImageBitmap: async () => { throw new Error('broken'); } });
  assert.deepEqual(await store.upload(photo('image/png')), { why: 'failed' });
  its.broken = new Error('cut');
  assert.deepEqual([await store.upload(photo('image/gif')), its.photos.size], [{ why: 'failed' }, 0]);
  // 올리는 동안 닫혔으면 못 올린 까닭이 아니라 닫혔다고 한다
  const slow = gate();
  its.before = slow.shut;
  const last = store.upload(photo('image/gif'));
  store.close();
  await slow.open();
  assert.deepEqual(await last, { why: 'closed' });
});

// ---- 저장하지 않는 창
test('저장하지 않는 창: 상태는 늘 memory이고 고친 것은 창에 남는다', async () => {
  const store = createStore(memory({ site: { name: '연구실' }, topics: [{ id: 't2' }, { id: 't1' }], papers: [{ id: 'p1', title: 'A' }] })), seen = [store.get().status];
  store.subscribe(() => seen.push(store.get().status));
  store.open();
  await flush();
  assert.deepEqual([store.get().content?.topics, store.get().content?.members, store.get().live?.at], [[{ order: 1, id: 't2' }, { order: 2, id: 't1' }], [], null]);
  store.edit((c) => put(c, 'paper/p1/title', 'B'), null, 'x');
  await pass(700);
  canvas(10, 10);
  const up = store.upload(photo('image/png'));
  assert.deepEqual([store.get().status, guards], ['memory', 0]);
  const made = await up;
  assert.ok('src' in made && store.get().photos[made.src]);
  await look(false);
  assert.deepEqual([store.get().content?.papers[0]?.title, new Set(seen), guards, store.undo()], ['B', new Set(['memory']), 0, 'x']);
});

// ---- Supabase에 보내는 것
type Sent = { method: string; url: URL; rows: { path: string; data: object | null; sender: string; turn: number }[]; keepalive: boolean | undefined; headers: Headers };
const through = (answer: (sent: Sent) => [status: number, body: unknown] | undefined | Promise<[status: number, body: unknown]>) => {
  const sent: Sent[] = [];
  mock.method(globalThis, 'fetch', async (to: string, init: RequestInit) => {
    const its = { method: init.method ?? 'GET', url: new URL(to), rows: (typeof init.body === 'string' ? JSON.parse(init.body) : []) as Sent['rows'], keepalive: init.keepalive, headers: new Headers(init.headers) };
    sent.push(its);
    const [status, body] = await answer(its) ?? [201, its.rows.map(({ path }) => ({ path, updated_at: '1' }))];
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  });
  /** 저장소를 새로 연다(창 하나) */
  const fresh = () => supabase(createClient('https://example.supabase.co', 'sb_publishable_example', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: steady } }));
  return { sent, remote: fresh(), fresh };
};

test('줄마다 data를 적어 path의 차례로 보낸다', async () => {
  const { sent, remote } = through(() => undefined);
  assert.deepEqual(await remote.save([['topics/a', { id: 'a' }], ['papers/b', null], ['papers/a', { id: 'a' }]]), ['papers/a', 'papers/b', 'topics/a'].map((path) => ({ path, updated_at: '1' })));
  assert.deepEqual(sent.map((x) => [x.method, x.url.pathname, x.url.searchParams.get('select'), x.rows.map(({ path, data }) => ({ path, data }))]), [['POST', '/rest/v1/drafts', 'path,updated_at', [{ path: 'papers/a', data: { id: 'a' } }, { path: 'papers/b', data: null }, { path: 'topics/a', data: { id: 'a' } }]]]);
  assert.match(sent[0]!.headers.get('prefer') ?? '', /resolution=merge-duplicates/);
});

// ---- 보낸 브라우저와 차례
const KEY = 'bwc-sender', NAME = '01234567-89ab-4cde-8f01-23456789abcd', UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, NOON = Date.UTC(2026, 11, 28, 12);
/** 브라우저의 저장소와 시계. blind: 읽지 못한다, full: 적지 못한다 */
const browser = (kept?: string) => {
  const its = { kept, at: NOON, blind: false, full: false };
  mock.method(Date, 'now', () => its.at);
  Object.assign(globalThis, { localStorage: {
    getItem(key: string) { assert.equal(key, KEY); if (its.blind) throw new Error('SecurityError'); return its.kept ?? null; },
    setItem(key: string, value: string) { assert.equal(key, KEY); if (its.blind || its.full) throw new Error('QuotaExceededError'); its.kept = value; },
  } });
  return its;
};
/** 창을 연다. 연 것을 부르면 한 번 보내고, 보낸 이름과 차례를 준다 */
const frames = () => {
  const { sent, fresh } = through(() => undefined);
  return (remote = fresh()) => async () => { await remote.save([['papers/a', null]]); const { sender, turn } = sent.at(-1)!.rows[0]!; return [sender, turn] as const; };
};

test('이름은 브라우저마다 하나이고, 차례는 보낸 때다. 나누어 보내는 것은 같은 차례다', async () => {
  const its = browser(), { sent, remote, fresh } = through(({ rows }) => (rows.length > 1 ? [400, { code: '23514', message: 'x' }] : undefined));
  await remote.save([['papers/a', null], ['papers/b', null]]);
  const { sender } = sent[0]!.rows[0]!;
  assert.match(sender, UUID);
  assert.deepEqual(sent.map(({ rows }) => rows.map((r) => [r.sender, r.turn])), [[[sender, NOON], [sender, NOON]], [[sender, NOON]], [[sender, NOON]]]);
  assert.equal(its.kept, `${sender} ${NOON}`);
  its.at += 5;
  await fresh().save([['papers/a', null]]);
  assert.deepEqual([sent.at(-1)!.rows[0]!.sender, sent.at(-1)!.rows[0]!.turn], [sender, NOON + 5]);
  // 다른 브라우저
  its.kept = undefined;
  await fresh().save([['papers/a', null]]);
  assert.notEqual(sent.at(-1)!.rows[0]!.sender, sender);
});

test('같은 때에 보내거나 시계가 뒤로 가도 차례가 커진다. 두 창이 번갈아 보내도, 새로 열어도 그렇다', async () => {
  const its = browser(), frame = frames(), [one, two] = [frame(), frame()], all = [await one(), await one(), await two()];
  its.at -= 3_600_000;
  all.push(await one(), await two(), await two(), await one(), await frame()());
  its.at += 7_200_000;
  all.push(await two(), await one());
  assert.deepEqual(all.map(([, turn]) => turn - NOON), [0, 1, 2, 3, 4, 5, 6, 7, 3_600_000, 3_600_001]);
  assert.equal(new Set(all.map(([sender]) => sender)).size, 1);
});

test('적힌 것의 모양이 다르면 새 이름을 짓는다. DB가 받지 않을 값은 나가지 않는다', async () => {
  const frame = frames();
  browser(`${NAME} 7`);
  assert.deepEqual(await frame()(), [NAME, NOON]);
  browser(`${NAME} ${NOON + 9}`);
  assert.deepEqual(await frame()(), [NAME, NOON + 10]);
  for (const kept of ['', 'x', NAME, `${NAME} `, `${NAME} x`, `${NAME} -1`, `${NAME} 1.5`, `${NAME} 1e3`, `${NAME} NaN`, `${NAME} ${'9'.repeat(16)}`, `x${NAME} 7`, `${NAME} 7 `, `${NAME.slice(1)} 7`, `${NAME.replaceAll('-', '0')} 7`, `${'-'.repeat(36)} 7`, `{"sender":"${NAME}"}`]) {
    const its = browser(kept), send = frame(), [sender, turn] = await send();
    assert.match(sender, UUID, kept);
    assert.deepEqual([sender !== NAME, turn, its.kept], [true, NOON, `${sender} ${NOON}`], kept);
    assert.deepEqual(await send(), [sender, NOON + 1], kept);
  }
});

test('저장소를 읽거나 적지 못해도 저장되고, 이 창 안에서는 차례가 커진다', async () => {
  const frame = frames();
  for (const how of ['blind', 'full'] as const) {
    const its = Object.assign(browser(), { [how]: true }), send = frame(), [sender, turn] = await send();
    assert.equal(turn, NOON, how);
    its.at -= 1000;
    assert.deepEqual([await send(), await send()], [[sender, NOON + 1], [sender, NOON + 2]], how);
    // 다시 쓸 수 있게 되면 이어서 적는다
    its[how] = false;
    assert.deepEqual([await send(), its.kept], [[sender, NOON + 3], `${sender} ${NOON + 3}`], how);
    // 쓰다가 막혀도 그 이름으로 이어 간다
    its[how] = true;
    assert.deepEqual(await send(), [sender, NOON + 4], how);
  }
  // 차례를 적어 두지 못하면 다른 창과 이름을 함께 쓰지 않는다
  browser(`${NAME} 7`).full = true;
  assert.notEqual((await frame()())[0], NAME);
});

/** private.touch()처럼 받는 표. wait: 보낸 순서(0부터)로, 닿기 전에 기다릴 것 */
const table = (wait: Record<number, Promise<void>> = {}, first: Sent['rows'] = []) => {
  const rows = new Map(first.map((r) => [r.path, r]));
  let n = 0;
  const { sent, remote, fresh } = through(async (one) => {
    await wait[sent.length - 1];
    if (one.rows.some((r) => JSON.stringify(r.data).length > 1000)) return [400, { code: '23514', message: 'drafts_size_check' }];
    const done = one.rows.filter((r) => { const old = rows.get(r.path); return !(old && old.sender === r.sender && old.turn > r.turn); });
    for (const r of done) rows.set(r.path, r);
    return [201, done.map(({ path }) => ({ path, updated_at: '1' + String(++n).padStart(6, '0') }))];
  });
  return { sent, remote, fresh, title: (id: string) => (rows.get('papers/' + id)?.data as { title: string } | null | undefined)?.title };
};

test('나누어 보내는 도중에 보낸 새 글을, 늦게 닿은 옛 글이 덮지 않는다', async () => {
  browser();
  const its = server(), half = gate(), { sent, remote, title } = table({ 1: half.shut });
  its.remote.save = remote.save;
  const { type, status, now } = await open(its);
  type('paper/p1/title', '둘');
  type('paper/p2/title', 'x'.repeat(2000));
  await pass(700);
  assert.equal(sent.length, 2);
  type('paper/p1/title', '셋');
  await look(true);
  assert.deepEqual([title('p1'), status()], ['셋', 'saving']);
  await half.open();
  assert.deepEqual([title('p1'), now('paper/p1/title'), status()], ['셋', '셋', 'long']);
  type('paper/p2/title', '줄임');
  await pass(700);
  assert.deepEqual([title('p1'), title('p2'), status()], ['셋', '줄임', 'saved']);
});

test('창을 다시 열어 저장한 글과 지운 것을, 앞의 창이 보낸 늦은 것이 덮지 않는다', async () => {
  for (const [last, left] of [[{ id: 'p1', title: '새 글' }, '새 글'], [null, undefined]] as const) {
    browser();
    const slow = gate(), { sent, remote, fresh, title } = table({ 0: slow.shut }), late = remote.save([['papers/p1', { id: 'p1', title: '늦은 글' }]]);
    await flush();
    assert.equal((await fresh().save([['papers/p1', last]])).length, 1);
    await slow.open();
    assert.deepEqual([await late, title('p1'), sent.length], [[], left, 2]);
  }
});

test('같은 브라우저의 다른 창이 뒤에 보낸 것에 밀린 글은 한 번 더 보내고, 그것이 남는다', async () => {
  browser();
  const slow = gate(), { sent, remote, fresh, title } = table({ 0: slow.shut }), its = server();
  its.remote.save = remote.save;
  const { type, status, seen } = await open(its);
  type('paper/p1/title', '이 창');
  await pass(700);
  const [other] = await fresh().save([['papers/p1', { id: 'p1', title: '다른 창' }]]);
  assert.ok(other && !other.why);
  its.hear({ path: 'papers/p1', data: { id: 'p1', title: '다른 창' }, updated_at: other.updated_at });
  await slow.open();
  assert.deepEqual([title('p1'), status()], ['다른 창', 'saving']);
  await pass(700);
  assert.deepEqual([title('p1'), status(), seen], ['이 창', 'saved', ['loading', 'saved', 'saving', 'saved']]);
  await pass(60_000);
  assert.equal(sent.length, 3);
});

test('다른 창이 뒤에 보낸 것에 밀렸을 때는 이름을 새로 짓지 않는다', async () => {
  const its = browser(), slow = gate(), { sent, remote, fresh } = table({ 0: slow.shut }), late = remote.save([['papers/p1', { id: 'p1' }]]);
  await fresh().save([['papers/p1', { id: 'p1' }]]);
  const { kept } = its;
  await slow.open();
  assert.deepEqual([await late, its.kept, new Set(sent.map(({ rows }) => rows[0]!.sender)).size], [[], kept, 1]);
});

test('같은 이름으로 더 큰 차례가 적혀 있으면 이름을 새로 지어 한 번 더 보낸다. 로그아웃하기 전의 저장도 끝난다', async () => {
  for (const how of ['ok', 'blind'] as const) for (const leaving of [false, true]) {
    const its = browser(`${NAME} 7`), first = server(), { sent, remote, title } = table({}, how === 'ok' ? [{ path: 'papers/p1', data: null, sender: NAME, turn: NOON + 1e9 }] : []);
    first.remote.save = remote.save;
    const { store, type, status } = await open(first);
    if (how === 'blind') {
      // 적어 두지 못하는 창에서도 그렇다
      its.blind = true;
      type('paper/p1/title', '둘');
      await pass(700);
      its.at += 1000;
      sent.at(-1)!.rows[0]!.turn = NOON + 1e9;
    }
    const before = sent.length;
    type('paper/p1/title', '셋');
    if (leaving) assert.equal(await store.settle(), true); else { await pass(700); assert.equal(status(), 'saving'); await pass(700); }
    assert.deepEqual([title('p1'), status(), sent.length - before], ['셋', 'saved', 2], how);
    const [old, made] = sent.slice(-2).map(({ rows }) => rows[0]!.sender);
    assert.notEqual(old, made);
    assert.match(made!, UUID);
    if (how === 'ok') assert.ok(its.kept?.startsWith(made + ' '));
    await pass(60_000);
    assert.equal(sent.length - before, 2);
    store.close();
  }
});

test('대답에 끝없이 빠져도 로그아웃하기 전의 저장은 끝나고, 저장되지 않았다고 한다', async () => {
  const { its, store, type, status } = await open();
  let sent = 0;
  its.remote.save = async () => { sent++; return []; };
  type('paper/p1/title', '둘');
  assert.equal(await store.settle(), false);
  assert.ok(sent > 1 && sent <= 10, String(sent));
  assert.deepEqual([status(), guards], ['saving', 1]);
  store.close();
});

test('마지막으로 본 것보다 새 버전 하나만 묻는다', async () => {
  const { sent, remote } = through(() => [200, []]);
  assert.equal(await remote.version(7), null);
  assert.deepEqual(['id', 'order', 'limit'].map((k) => sent[0]!.url.searchParams.get(k)), ['gt.7', 'id.desc', '1']);
});

test('한 줄이 거절되면 나누어 나머지를 저장한다', async () => {
  const bad = (name: string) => ({ code: '23514', message: `new row for relation "drafts" violates check constraint "${name}"` });
  const { sent, remote } = through(({ rows }) => (rows.some((r) => r.path === 'papers/p05') ? [400, bad('drafts_size_check')] : rows.some((r) => r.path === 'papers/p11') ? [400, bad('drafts_id_check')] : undefined));
  const items = Array.from({ length: 16 }, (_, i): Item => [`papers/p${String(i).padStart(2, '0')}`, {}]), all = await remote.save(items);
  assert.deepEqual(all.map((x) => x.path), items.map(([path]) => path));
  assert.deepEqual(all.filter((x) => x.why), [{ path: 'papers/p05', why: 'long' }, { path: 'papers/p11', why: 'odd' }]);
  assert.ok(sent.length < 20, String(sent.length));
});

test('가벼운 것은 페이지가 사라져도 끝까지 보내고, 모두 합해 한도를 넘으면 보통으로 보낸다', async () => {
  const { sent, remote } = through(() => undefined), long = (n: number): Item[] => [['papers/a', { text: '가'.repeat(n / 3) }]];
  await Promise.all([remote.save(long(40_000)), remote.save(long(40_000))]);
  await remote.save(long(40_000));
  await remote.save(long(66_000));
  assert.deepEqual(sent.map((x) => Boolean(x.keepalive)), [true, false, true, false]);
});

test('권한 때문에 거절된 것과 끊긴 것을 가린다', async () => {
  for (const [status, body, refused] of [
    [403, { code: '42501', message: 'x' }, true], [401, { code: '42501', message: 'x' }, true], [401, { code: 'PGRST301', message: 'x' }, true], [401, { code: 'PGRST303', message: 'x' }, true], [403, {}, true],
    [429, {}, false], [503, {}, false], [540, {}, false], [404, { code: 'PGRST205', message: 'x' }, false],
  ] as const) {
    const { remote } = through(() => [status, body]);
    for (const ask of [() => remote.save([['papers/a', null]]), () => remote.read(), () => remote.version(0)]) await assert.rejects(ask, (e) => e instanceof Refused === refused, `${status} ${JSON.stringify(body)}`);
  }
  // 사진 저장소는 400으로 답하고 까닭을 본문에 적는다
  const { remote } = through(() => [400, { statusCode: '403', error: 'Unauthorized', message: 'x' }]);
  await assert.rejects(remote.upload('a.png', new Blob()), Refused);
});

test('그림은 2분, 나머지는 10초를 기다린다', async () => {
  const waits: number[] = [];
  mock.method(AbortSignal, 'timeout', (ms: number) => { waits.push(ms); return new AbortController().signal; });
  const { sent, remote } = through(({ url }) => (url.pathname.includes('/storage/') ? [200, { Id: '1', Key: 'x' }] : [200, []]));
  await remote.read();
  await remote.upload('a.png', new Blob(['x'], { type: 'image/png' }));
  await remote.download('a.png');
  assert.deepEqual([waits, sent.slice(1).map((x) => [x.method, x.url.pathname, x.headers.get('x-upsert')])], [[10_000, 120_000, 120_000], [['POST', '/storage/v1/object/photos/a.png', 'false'], ['GET', '/storage/v1/object/photos/a.png', null]]]);
});

test('알림: 준비되었을 때, 내용이 빠졌을 때, 새 버전에는 다시 읽고, 서버가 닫으면 다시 들어간다', async () => {
  type Hear = (its: unknown) => void;
  const made: { name: string; config: unknown; on: [string, { table?: string }, Hear][]; state: Hear }[] = [], removed: unknown[] = [], heard: unknown[] = [];
  const channel = (name: string, config: unknown) => {
    const its = { name, config, on: [] as [string, { table?: string }, Hear][], state: (() => {}) as Hear };
    made.push(its);
    const self = { on: (...x: [string, { table?: string }, Hear]) => { its.on.push(x); return self; }, subscribe: (f: Hear) => { its.state = f; return its; } };
    return self;
  };
  const stop = supabase({ storage: { from: () => ({}) }, channel, removeChannel: (x: unknown) => { removed.push(x); } } as unknown as SupabaseClient).listen({ changed: (x) => heard.push(x), stale: () => heard.push('stale') });
  const say = (kind: string, table: string | undefined, its: unknown) => { made.at(-1)!.on.filter(([k, f]) => k === kind && f.table === table).forEach(([, , f]) => f(its)); return heard.splice(0); };
  assert.deepEqual(made[0]!.config, { config: { private: true } });
  assert.deepEqual([say('system', undefined, { status: 'error' }), say('system', undefined, { status: 'ok' }), say('postgres_changes', 'versions', {})], [[], ['stale'], ['stale']]);
  const row = { path: 'papers/a', data: null, updated_at: '1' };
  assert.deepEqual(say('postgres_changes', 'drafts', { new: row, errors: null }), [row]);
  for (const its of [{ new: row, errors: ['413'] }, { new: { path: 'papers/a', updated_at: '1' }, errors: null }, { new: {}, errors: null }]) assert.deepEqual(say('postgres_changes', 'drafts', its), ['stale']);
  made[0]!.state('CHANNEL_ERROR');
  await pass(60_000);
  assert.equal(made.length, 1);
  made[0]!.state('CLOSED');
  await pass(5000);
  assert.equal(made.length, 2);
  stop();
  made[1]!.state('CLOSED');
  await pass(60_000);
  assert.deepEqual([made.length, removed], [2, [made[1]]]);
});
