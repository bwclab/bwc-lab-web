// 로그인이 바뀔 때 저장소를 열고 닫는 것. 로그인과 서버만 흉내 내고, 저장소는 실제의 것을 쓴다.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { createDesk } from '../src/admin/desk.ts';
import { put } from '../src/admin/edit.ts';
import type { State } from '../src/admin/login.ts';
import { memory } from '../src/admin/memory.ts';
import { Refused } from '../src/admin/remote.ts';
import { createStore } from '../src/admin/store.ts';

const A: State = { at: 'in', email: 'one@example.org' }, B: State = { at: 'in', email: 'two@example.org' };
const flush = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
const pass = async (ms: number) => { mock.timers.tick(ms); await flush(); };

let asked: string[], told: string[], answer: boolean;
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const events = new EventTarget();
  [asked, told, answer] = [[], [], true];
  Object.assign(globalThis, {
    document: Object.assign(new EventTarget(), { hidden: false }), addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events),
    confirm: (text: string) => { asked.push(text); return answer; },
    alert: (text: string) => { told.push(text); },
  });
});
afterEach(() => {
  mock.timers.reset();
  for (const name of ['document', 'addEventListener', 'removeEventListener', 'confirm', 'alert', 'Image']) delete (globalThis as Record<string, unknown>)[name];
});

const setup = async (first: State = A) => {
  let state = first;
  const heard = new Set<() => void>(), log: string[] = [], server = { ...memory({ site: { name: '처음' }, topics: [], papers: [] }), memory: false }, { read, save, publish } = server;
  const its = { down: false, refuse: false, long: false, slow: undefined as Promise<void> | undefined, out: undefined as Promise<void> | undefined, stay: false, refused: () => {} };
  const check = async () => { await its.slow; if (its.refuse) throw new Refused(); if (its.down) throw new Error('끊김'); };
  Object.assign(server, { upload: check, publish: async (...x: Parameters<typeof publish>) => { await check(); return publish(...x); }, read: async () => { await check(); return read(); }, save: async (items: Parameters<typeof save>[0]) => { await check(); return its.long ? items.map(([path]) => ({ path, why: 'long' as const })) : save(items); } });
  const login = {
    get: () => state, subscribe: (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; },
    leave: async () => { log.push('로그아웃'); await its.out; if (its.stay) throw new Error('못 나감'); to({ at: 'out' }); return { error: null }; },
  };
  const to = (next: State) => { state = next; heard.forEach((f) => f()); };
  let n = 0, live = 0;
  const desk = createDesk(login, () => {
    const store = createStore(server, () => its.refused()), id = ++n, { open, close } = store;
    return Object.assign(store, {
      open() { log.push(`${id} 엶`); assert.equal(++live, 1, '저장소가 둘 열려 있다'); open(); },
      close() { const now = desk.get(); assert.ok(now.at !== 'in' || now.store !== store, '화면이 쓰는 저장소를 닫는다'); log.push(`${id} 닫음`); live--; close(); },
    });
  });
  const seen = [desk.get().at];
  desk.subscribe(() => seen.push(desk.get().at));
  await flush();
  const now = () => { const it = desk.get(); assert.ok(it.at === 'in'); return it; };
  return {
    its, desk, log, seen, now,
    to: async (next: State) => { to(next); await flush(); },
    type: (name: string) => now().store.edit((c) => put(c, 'site/name', name), 'site/name', 'site/name'),
    text: () => now().store.get().content?.site.name,
    /** 저장된 것 */
    saved: async () => (await read()).find((d) => d.path === 'site/main')?.data,
  };
};

test('로그인하고 내용이 오면 화면이 열리고, 확인하는 동안과 끊긴 동안에도 저장소는 그대로다', async () => {
  const t = await setup({ at: 'loading' });
  assert.deepEqual([t.seen, t.log], [['loading'], []]);
  await t.to(A);
  assert.deepEqual([t.seen, t.log, t.now().email], [['loading', 'in'], ['1 엶'], 'one@example.org']);
  const { store } = t.now();
  t.type('고침');
  for (const at of ['loading', 'late'] as const) {
    await t.to({ at });
    assert.equal(t.desk.get().at, at);
    await t.to(A);
    assert.equal(t.now().store, store);
  }
  // 같은 사람이면 화면에 다시 알리지 않는다
  const n = t.seen.length;
  await t.to({ ...A });
  await pass(700);
  assert.deepEqual([t.seen.length, t.log, t.text(), await t.saved()], [n, ['1 엶'], '고침', { name: '고침' }]);
});

test('내용이 오지 않으면 로그인 화면의 틀에 응답 없음이 나오고, 오면 이어진다', async () => {
  const t = await setup({ at: 'loading' });
  t.its.down = true;
  await t.to(A);
  await pass(10_000);
  assert.deepEqual(t.seen, ['loading', 'late']);
  t.its.down = false;
  await pass(8000);
  assert.deepEqual([t.seen, t.log], [['loading', 'late', 'in'], ['1 엶']]);
});

test('권한이 없어지면 닫고, 다 저장된 채로 로그인이 풀려도 닫는다', async () => {
  for (const at of ['no', 'out', 'failed'] as const) {
    const t = await setup();
    await t.to({ at });
    assert.deepEqual([t.desk.get().at, t.log], [at, ['1 엶', '1 닫음']]);
    await t.to(A);
    assert.deepEqual([t.desk.get().at, t.log.at(-1)], ['in', '2 엶']);
  }
  await pass(0);
  assert.deepEqual(told, []);
});

test('저장하지 못한 것이 있는데 권한이 없어지면 닫고 알린다', async () => {
  for (const between of [null, { at: 'out' }] as (State | null)[]) {
    told = [];
    const t = await setup();
    t.its.refuse = true;
    t.type('버림');
    if (between) await t.to(between);
    await t.to({ at: 'no' });
    assert.deepEqual([t.log, told], [['1 엶', '1 닫음'], []]); // 바뀐 화면이 먼저 나온다
    await pass(0);
    await t.to({ at: 'no' });
    await pass(1000);
    assert.deepEqual([told, await t.saved()], [['저장하지 못한 변경이 사라졌습니다.'], { name: '처음' }]);
  }
});

test('다른 사람이 되었는데 남은 것을 저장하지 못하면 알리고 새로 연다', async () => {
  for (const why of ['refuse', 'down', 'long'] as const) {
    told = [];
    const t = await setup();
    t.its[why] = true;
    t.type('앞사람의 글');
    await t.to(B);
    t.its[why] = false;
    await pass(8000);
    assert.deepEqual([t.log, told, t.now().email, t.text(), await t.saved()], [['1 엶', '1 닫음', '2 엶'], ['저장하지 못한 변경이 사라졌습니다.'], 'two@example.org', '처음', { name: '처음' }]);
  }
});

test('저장하지 못한 채로 로그인이 풀리면 두었다가, 같은 사람이 돌아오면 저장한다', async () => {
  for (const wait of [0, 60_000]) {
    const t = await setup(), { store } = t.now();
    t.type('남은 글');
    t.its.refuse = true;
    await t.to({ at: 'out' });
    for (let i = 0; i < wait / 1000; i++) await pass(1000);
    assert.deepEqual([t.desk.get().at, t.log, await t.saved()], ['out', ['1 엶'], { name: '처음' }]);
    t.its.refuse = false;
    await t.to(A);
    await pass(700);
    assert.deepEqual([t.now().store === store, t.text(), await t.saved(), store.get().status], [true, '남은 글', { name: '남은 글' }, 'saved']);
  }
});

test('풀린 뒤에 저장이 끝나면 그때 닫는다', async () => {
  const t = await setup();
  let release = () => {};
  t.its.slow = new Promise((r) => { release = r; });
  t.type('보낸 글');
  await pass(700);
  await t.to({ at: 'out' });
  assert.deepEqual(t.log, ['1 엶']);
  release();
  await flush();
  assert.deepEqual([t.log, await t.saved()], [['1 엶', '1 닫음'], { name: '보낸 글' }]);
});

test('다른 사람이 되면 남은 것을 저장한 뒤 닫고 새로 연다', async () => {
  for (const between of [null, { at: 'out' }] as (State | null)[]) {
    const t = await setup();
    t.type('앞사람의 글');
    if (between) await t.to(between);
    await t.to(B);
    await pass(0);
    assert.deepEqual([t.log, t.now().email, t.text(), await t.saved(), told], [['1 엶', '1 닫음', '2 엶'], 'two@example.org', '앞사람의 글', { name: '앞사람의 글' }, []]);
  }
  // 남은 것이 없으면 바로
  const t = await setup();
  await t.to(B);
  await pass(0);
  assert.deepEqual([t.log, t.seen.at(-2), told], [['1 엶', '1 닫음', '2 엶'], 'loading', []]);
});

test('남은 것을 저장하는 사이에 앞사람이 돌아오면 그대로 이어 쓴다', async () => {
  const t = await setup();
  t.type('글');
  let release = () => {};
  t.its.slow = new Promise((r) => { release = r; });
  await t.to(B);
  assert.equal(t.desk.get().at, 'loading');
  await t.to(A);
  release();
  await flush();
  assert.deepEqual([t.log, t.text(), await t.saved()], [['1 엶'], '글', { name: '글' }]);
});

test('로그아웃: 남은 것을 저장하고 나간다. 두 번 눌러도 한 번이다', async () => {
  const t = await setup();
  t.type('마지막 글');
  await Promise.all([t.desk.leave(), t.desk.leave()]);
  assert.deepEqual([t.log, asked, t.desk.get().at, await t.saved()], [['1 엶', '로그아웃', '1 닫음'], [], 'out', { name: '마지막 글' }]);
  await t.desk.leave();
  assert.equal(t.log.length, 3);
});

test('로그아웃: 저장하지 못했으면 묻고, 남겠다고 하면 그대로 둔다', async () => {
  const t = await setup();
  t.its.down = true;
  t.type('못 한 글');
  answer = false;
  await Promise.all([t.desk.leave(), t.desk.leave()]);
  assert.deepEqual([asked, t.log, t.text()], [['저장하지 못한 변경이 있습니다. 그래도 로그아웃하시겠습니까?'], ['1 엶'], '못 한 글']);
  answer = true;
  await t.desk.leave();
  assert.deepEqual([asked.length, t.log, t.desk.get().at, await t.saved()], [2, ['1 엶', '로그아웃', '1 닫음'], 'out', { name: '처음' }]);
  await pass(0);
  assert.deepEqual(told, []);
});

test('로그아웃을 기다리는 사이에 다른 사람이 되었으면 그 로그인을 끊지 않는다', async () => {
  const t = await setup();
  t.type('글');
  let release = () => {};
  t.its.slow = new Promise((r) => { release = r; });
  const left = t.desk.leave();
  await t.to(B);
  release();
  await left;
  await flush();
  assert.deepEqual([t.log, asked, t.now().email], [['1 엶', '1 닫음', '2 엶'], [], 'two@example.org']);
});

test('로그아웃하는 동안에는 화면을 잠그고, 그만두면 푼다', async () => {
  const t = await setup(), locks: boolean[] = [], see = () => { const now = t.desk.get(); if (now.at === 'in' && now.leaving !== locks.at(-1)) locks.push(now.leaving); };
  t.desk.subscribe(see);
  see();
  t.its.down = true;
  t.type('못 한 글');
  answer = false;
  await t.desk.leave();
  assert.deepEqual([locks, t.log, asked.length, told], [[false, true, false], ['1 엶'], 1, []]);
  // 로그아웃하지 못했다
  answer = true;
  t.its.stay = true;
  await t.desk.leave();
  await pass(0);
  assert.deepEqual([locks, told], [[false, true, false, true, false], ['로그아웃하지 못했습니다. 잠시 후 다시 시도하세요.']]);
  // 버리기로 했어도 로그아웃하지 못했으면 남는다
  await t.to({ at: 'out' });
  assert.deepEqual(t.log, ['1 엶', '로그아웃']);
});

test('로그아웃이 끝나기 전에 생긴 변경은 묻지 않고 버리지 않는다', async () => {
  const t = await setup();
  let release = () => {};
  t.its.out = new Promise((r) => { release = r; });
  const left = Promise.all([t.desk.leave(), t.desk.leave()]);
  await flush();
  const { store } = t.now();
  t.type('늦게 생긴 글');
  t.its.refuse = true;
  release();
  await left;
  assert.deepEqual([t.log, asked, t.desk.get().at], [['1 엶', '로그아웃'], [], 'out']);
  t.its.refuse = false;
  await t.to(A);
  await pass(700);
  assert.deepEqual([t.now().store === store, t.now().leaving, await t.saved(), told], [true, false, { name: '늦게 생긴 글' }, []]);
});

test('묻는 사이에 다른 탭에서 로그아웃했어도, 버리기로 했으면 닫는다', async () => {
  const t = await setup();
  let release = () => {};
  t.its.down = true;
  t.type('못 한 글');
  t.its.slow = new Promise((r) => { release = r; });
  const left = t.desk.leave();
  await t.to({ at: 'out' });
  t.its.stay = true; // 이미 나갔으므로 다시 알리지 않는다
  release();
  await left;
  await pass(0);
  assert.deepEqual([t.log, asked.length, told], [['1 엶', '로그아웃', '1 닫음'], 1, []]);
});

test('반영하는 동안 로그아웃하면 반영이 끝난 뒤에 나간다', async () => {
  const t = await setup();
  let release = () => {};
  t.its.slow = new Promise((r) => { release = r; });
  t.type('반영할 글');
  const { store } = t.now(), log: string[] = [], done = store.publish('연구실 이름').then((how) => log.push(how)), left = t.desk.leave().then(() => log.push('나감'));
  await flush();
  assert.deepEqual([log, t.log, t.now().leaving], [[], ['1 엶'], true]);
  release();
  await Promise.all([done, left]);
  assert.deepEqual([log, t.log, asked, (await store.history()).length], [['done', '나감'], ['1 엶', '로그아웃', '1 닫음'], [], 2]);
});

test('반영하는 동안 로그인이 풀리면 끝날 때까지 두고, 저장하지 못한 것이 없으면 알리지 않는다', async () => {
  const t = await setup();
  let release = () => {};
  t.its.slow = new Promise((r) => { release = r; });
  t.type('반영할 글');
  const done = t.now().store.publish('연구실 이름');
  await t.to({ at: 'out' });
  assert.deepEqual(t.log, ['1 엶']);
  release();
  assert.equal(await done, 'done');
  await flush();
  await pass(0);
  assert.deepEqual([t.log, told], [['1 엶', '1 닫음'], []]);
});

test('권한이 없어 그림을 올리지 못했으면, 저장하지 못한 변경이 있다고 한 번 더 알리지 않는다', async () => {
  const t = await setup(), { store } = t.now();
  // 저장소가 권한이 없다고 알리면 로그인이 권한 없음이 된다
  t.its.refused = () => { void t.to({ at: 'no' }); };
  t.its.refuse = true;
  Object.assign(globalThis, { Image: class { naturalWidth = 1; naturalHeight = 1; decode = async () => {}; } });
  assert.deepEqual(await store.upload(new File(['<svg '], 'x', { type: 'image/svg+xml' })), { why: 'failed' });
  await flush();
  await pass(0);
  assert.deepEqual([t.log, told, t.desk.get().at], [['1 엶', '1 닫음'], [], 'no']);
});

test('다 저장하고 반영하는 동안 권한이 없어지면, 잃은 것이 없으므로 사라졌다고 하지 않는다', async () => {
  const t = await setup();
  t.type('반영할 글');
  await pass(700);
  t.its.slow = new Promise(() => {});
  void t.now().store.publish('연구실 이름');
  await flush();
  assert.equal(t.now().store.get().publishing, true);
  await t.to({ at: 'no' });
  await pass(0);
  assert.deepEqual([t.log, told, await t.saved()], [['1 엶', '1 닫음'], [], { name: '반영할 글' }]);
});

test('그림을 올리는 동안 권한이 없어지면 사라졌다고 알린다', async () => {
  const t = await setup();
  t.its.slow = new Promise(() => {});
  Object.assign(globalThis, { Image: class { naturalWidth = 1; naturalHeight = 1; decode = async () => {}; } });
  void t.now().store.upload(new File(['<svg '], 'x', { type: 'image/svg+xml' }));
  await flush();
  await t.to({ at: 'no' });
  await pass(0);
  assert.deepEqual(told, ['저장하지 못한 변경이 사라졌습니다.']);
});
