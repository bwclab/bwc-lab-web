import assert from 'node:assert/strict';
import { test } from 'node:test';

type Held = typeof import('../src/site/behavior/held.ts');
/** 브라우저가 하는 일을 손으로 시킨다. shoot: 그림을 뜨고 콜백을 부른다. ready와 end: 움직임의 시작과 끝. fail: 움직임을 시작하지 못했다(finished는 끝나지 않는다). lose: 콜백이 실패해 finished도 거절된다. cut: 사이트가 끊었는지. on: 부른 문서. made: 돌려준 전환 */
type Move = { shoot(): unknown; ready(): void; fail(): void; end(): void; lose(): void; cut(): boolean; on: unknown; made: unknown };

let copies = 0;
/** 장면(16ms)을 손으로 넘기는 가짜 창. moves: 시작한 전환. auto: 전환을 시작하자마자 할 일. able: 전환을 아는 브라우저인지 */
const fake = async ({ safari = true, able = true, auto = (_: Move) => {} } = {}) => {
  let clock = 0, frames: (() => void)[] = [], timers: { at: number; act: () => void }[] = [];
  const moves: Move[] = [];
  class Document {
    startViewTransition(make: () => unknown) {
      const ready = Promise.withResolvers<void>(), finished = Promise.withResolvers<void>();
      let cut = false;
      const made = { ready: ready.promise, finished: finished.promise, skipTransition() { cut = true; finished.resolve(); } }, fail = () => ready.reject(new Error());
      const move = { shoot: make, ready: ready.resolve, fail, end: finished.resolve, lose() { fail(); finished.reject(new Error()); }, cut: () => cut, on: this, made };
      moves.push(move);
      auto(move);
      return made;
    }
  }
  if (!able) Reflect.deleteProperty(Document.prototype, 'startViewTransition');
  const view = {
    Document, innerWidth: 800, innerHeight: 600, CSS: { supports: (name: string, value: string) => safari && name === 'hanging-punctuation' && value === 'first' },
    setTimeout: (act: () => void, ms: number) => { timers.push({ at: clock + ms, act }); }, requestAnimationFrame: (act: () => void) => { frames.push(act); },
  };
  const doc = Object.assign(new Document(), { defaultView: view }), root = { style: { overflow: '' }, dataset: {} as Record<string, string>, ownerDocument: doc };
  const { watch, held } = await import(`../src/site/behavior/held.ts?${copies++}`) as Held; // 도는 전환의 수를 시험마다 처음부터 센다
  const own = Document.prototype.startViewTransition, tell = () => held(root as unknown as HTMLElement), locked = () => 'held' in root.dataset;
  watch(view as unknown as Window & typeof globalThis);
  return {
    moves, locked, view, doc, waits: () => frames.length, wrapped: () => Document.prototype.startViewTransition !== own,
    open() { root.style.overflow = 'hidden'; tell(); },
    close() { root.style.overflow = ''; tell(); },
    /** 사이트가 전환을 시작한다 */
    turn(make: () => unknown = () => {}) { doc.startViewTransition(make); return moves.at(-1)!; },
    /** 전환이 움직임을 시작하고 두 장면이 지나도록 돈다 */
    async draw(move: Move) { move.shoot(); move.ready(); assert.ok(all(await this.pass(2))); },
    /** 장면을 n번 넘기고, 넘길 때마다 잠겨 있었는지 돌려준다 */
    async pass(n: number) {
      const seen: boolean[] = [];
      for (let i = 0; i < n; i++) {
        clock += 16;
        const late = timers.filter((t) => t.at <= clock); timers = timers.filter((t) => t.at > clock);
        late.forEach((t) => t.act());
        await soon();
        const now = frames; frames = [];
        now.forEach((f) => { try { f(); } catch { /* 브라우저는 알리기만 한다 */ } });
        seen.push(locked());
      }
      return seen;
    },
  };
};
const all = (seen: boolean[]) => seen.every(Boolean), soon = () => new Promise((done) => { setImmediate(done); });
/** 콜백이 불린 뒤에 실패한 전환 */
const wreck = async (move: Move) => { await soon(); move.shoot(); move.fail(); move.end(); };

test('전환이 없으면 닫은 뒤 두 번째 장면에서 풀리고, 띄운 적이 없으면 아무것도 하지 않는다', async () => {
  const page = await fake();
  page.close();
  assert.deepEqual([page.locked(), page.waits()], [false, 0]);
  page.open();
  assert.ok(all(await page.pass(3)));
  page.close();
  assert.deepEqual(await page.pass(3), [true, false, false]);
  assert.deepEqual([page.waits(), page.moves.length], [0, 0]);
});

test('전환이 이어지면 마지막 것이 끝난 다음 장면까지 잠겨 있고, 빈 전환은 돌리지 않는다', async () => {
  const page = await fake();
  page.open();
  const first = page.turn(() => page.close());
  first.shoot(); first.ready();
  assert.ok(all(await page.pass(20)));
  const second = page.turn(); // 첫째가 끝나기 전에 시작했다
  first.end();
  second.shoot(); second.ready();
  assert.ok(all(await page.pass(20)));
  second.end();
  assert.deepEqual(await page.pass(1), [true]);
  const third = page.turn(); // 한 장면 만에 다시 시작했다
  third.shoot(); third.ready();
  assert.ok(all(await page.pass(20)));
  third.end();
  assert.deepEqual(await page.pass(2), [true, false]);
  assert.equal(page.moves.length, 3);
});

test('닫자마자 다시 띄우면 잠긴 채로 있고, 다시 닫으면 처음부터 센다', async () => {
  const page = await fake();
  page.open();
  page.close();
  await page.pass(1);
  page.open();
  assert.ok(all(await page.pass(10)));
  assert.equal(page.waits(), 0);
  page.close();
  assert.deepEqual(await page.pass(2), [true, false]);
});

test('콜백이 불린 뒤에 실패한 전환이 있으면 빈 전환 하나가 그려진 다음에 풀린다', async () => {
  const page = await fake();
  page.open();
  page.close();
  await wreck(page.turn());
  assert.ok(all(await page.pass(2)));
  assert.equal(page.moves.length, 2);
  assert.ok(all(await page.pass(20))); // 아직 움직임을 시작하지 못했다
  const empty = page.moves[1]!;
  await page.draw(empty); // 그려졌으면 끝까지 돌리지 않고 끊는다
  assert.deepEqual(await page.pass(2), [true, false]);
  assert.equal(page.moves.length, 2);
});

test('시작하자마자 끊긴 전환은 상관없다. 콜백은 끊긴 뒤에 불린다', async () => {
  const page = await fake();
  page.open();
  page.close();
  const move = page.turn();
  move.fail();
  await page.pass(1);
  move.shoot(); move.end();
  assert.deepEqual(await page.pass(2), [true, false]);
  assert.equal(page.moves.length, 1);
});

test('시작한 뒤에 끊겼으면 콜백이 아직 불리지 않았어도 빈 전환이 필요하다', async () => {
  const page = await fake();
  page.open();
  page.close();
  const move = page.turn();
  await soon();
  move.fail(); move.end();
  assert.ok(all(await page.pass(3)));
  assert.equal(page.moves.length, 2);
});

test('실패한 뒤에 다른 전환이 돌고 있으면 빈 전환을 시작하지 않고, 그것이 그려졌으면 끝나고 바로 풀린다', async () => {
  const page = await fake();
  page.open();
  page.close();
  await wreck(page.turn());
  await page.pass(1);
  const next = page.turn();
  assert.ok(all(await page.pass(20)));
  assert.equal(page.moves.length, 2);
  await page.draw(next); next.end();
  assert.deepEqual(await page.pass(2), [true, false]);
  assert.equal(page.moves.length, 2);
});

test('실패한 뒤의 전환이 움직이지 못하고 끊겼으면 빈 전환이 필요하다', async () => {
  const page = await fake();
  page.open();
  page.close();
  await wreck(page.turn());
  await page.pass(1);
  const next = page.turn();
  next.fail(); next.end();
  assert.ok(all(await page.pass(3)));
  assert.equal(page.moves.length, 3);
});

test('빈 전환은 많아야 세 번이고, 그것도 안 되면 푼다', async () => {
  for (const auto of [wreck, () => { throw new Error(); }]) {
    let tries = -1; // 처음 것은 사이트의 전환이다
    const page = await fake({ auto: (move) => { if (tries++ < 0) wreck(move); else auto(move); } });
    page.open();
    page.close();
    page.turn();
    await page.pass(30);
    assert.deepEqual([tries, page.locked(), page.waits()], [3, false, 0]);
  }
});

test('finished가 오지 않아도 움직임을 시작한 지 3초, 실패한 지 1초가 지나면 끝난 것으로 본다', async () => {
  const page = await fake();
  page.open();
  page.close();
  const move = page.turn();
  move.shoot(); move.ready();
  assert.ok(all(await page.pass(180))); // 2.9초
  await page.pass(12);
  assert.deepEqual([page.locked(), page.moves.length], [false, 1]);

  page.open();
  page.close();
  const stuck = page.turn();
  stuck.shoot();
  assert.ok(all(await page.pass(250))); // 4초 동안 콜백이 끝나지 않았다
  stuck.fail();
  await page.pass(55);
  assert.equal(page.moves.length, 2);
  await page.pass(15);
  assert.deepEqual([page.locked(), page.moves.length], [true, 3]);
  const empty = page.moves[2]!;
  await page.draw(empty);
  await page.pass(2);
  assert.equal(page.locked(), false);
});

test('사파리에서만 감싸고, 콜백과 그 결과는 그대로 넘긴다', async () => {
  assert.equal((await fake({ safari: false })).wrapped(), false);
  const page = await fake();
  assert.equal(page.wrapped(), true);
  assert.equal(page.turn(() => 'made').shoot(), 'made');
});

test('원래 함수를 그 문서에 대고 부르고, 브라우저가 돌려준 전환을 그대로 돌려준다', async () => {
  const { doc, moves } = await fake();
  const made = doc.startViewTransition(() => {});
  assert.equal(made, moves[0]!.made);
  assert.equal(moves[0]!.on, doc);
});

test('전환을 모르는 사파리에서는 감싸지 않고, 닫은 뒤 두 번째 장면에서 풀린다', async () => {
  const page = await fake({ able: false });
  assert.equal('startViewTransition' in page.doc, false);
  page.open();
  page.close();
  assert.deepEqual(await page.pass(2), [true, false]);
});

test('콜백이 실패해 finished가 거절된 전환도 끝난 것이다', async () => {
  const page = await fake();
  page.open();
  page.close();
  const move = page.turn();
  await soon();
  move.shoot(); move.lose();
  assert.ok(all(await page.pass(2)));
  assert.equal(page.moves.length, 2); // 1초를 기다리지 않고 빈 전환을 시작했다
  const empty = page.moves[1]!;
  await page.draw(empty);
  assert.deepEqual(await page.pass(2), [true, false]);
});

test('창의 크기가 바뀌는 동안에는 빈 전환을 시작하지 않고 잠겨 있다가, 멈추면 빈 전환을 돌리고 풀린다', async () => {
  for (const side of ['innerWidth', 'innerHeight'] as const) {
    const page = await fake();
    page.open();
    page.close();
    await wreck(page.turn());
    for (let i = 0; i < 50; i++) { page.view[side]++; assert.deepEqual(await page.pass(1), [true]); }
    assert.equal(page.moves.length, 1);
    assert.ok(all(await page.pass(2)));
    assert.equal(page.moves.length, 2);
    const empty = page.moves[1]!;
    await page.draw(empty);
    assert.deepEqual(await page.pass(2), [true, false]);
    assert.deepEqual([page.moves.length, page.waits()], [2, 0]);
  }
});

test('크기가 바뀌며 실패한 빈 전환은 몇 번이든 세지 않고, 크기가 그대로인 채 세 번 실패하면 푼다', async () => {
  for (const side of ['innerWidth', 'innerHeight'] as const) {
    const page = await fake();
    page.open();
    page.close();
    await wreck(page.turn());
    for (let i = 0; i < 10; i++) {
      page.view[side]++;
      assert.ok(all(await page.pass(3))); // 바뀐 장면 하나와 조용한 장면 둘
      assert.equal(page.moves.length, 2 + i);
      await wreck(page.moves.at(-1)!);
    }
    await page.pass(2);
    await wreck(page.moves.at(-1)!);
    await page.pass(2);
    await wreck(page.moves.at(-1)!);
    assert.equal(page.moves.length, 13); // 사이트의 것 하나, 바뀌는 동안 열, 그대로인 채 둘. 마지막 변화 뒤의 것부터 세면 셋이다
    assert.deepEqual(await page.pass(3), [true, false, false]);
    assert.deepEqual([page.moves.length, page.waits()], [13, 0]);
  }
});

test('전환이 없어도 창의 크기가 바뀌는 동안에는 기다리고, 빈 전환 없이 풀린다', async () => {
  const page = await fake();
  page.open();
  page.close();
  for (let i = 0; i < 5; i++) { page.view.innerWidth++; assert.deepEqual(await page.pass(1), [true]); }
  assert.deepEqual(await page.pass(2), [true, false]);
  assert.equal(page.moves.length, 0);
});

test('조용한 장면 하나가 지난 뒤에 크기가 바뀌면 그다음부터 두 장면을 새로 센다', async () => {
  const page = await fake();
  page.open();
  page.close();
  assert.deepEqual(await page.pass(1), [true]);
  page.view.innerWidth++;
  assert.deepEqual(await page.pass(3), [true, true, false]);
});

test('빈 전환이 그려질 때마다 다른 전환이 또 실패하면, 몇 번이든 다시 빈 전환을 돌리고 나서 풀린다', async () => {
  const page = await fake();
  page.open();
  page.close();
  await wreck(page.turn());
  for (let i = 0; i < 6; i++) {
    assert.ok(all(await page.pass(2)));
    assert.equal(page.moves.length, 2 + 2 * i);
    const empty = page.moves.at(-1)!;
    await page.draw(empty);
    await soon();
    await wreck(page.turn());
  }
  assert.ok(all(await page.pass(2)));
  const empty = page.moves.at(-1)!;
  await page.draw(empty);
  assert.deepEqual(await page.pass(2), [true, false]);
  assert.deepEqual([page.moves.length, page.waits()], [14, 0]);
});

test('빈 전환이 실패했어도 사이트의 전환이 그려졌으면, 그 뒤의 실패는 처음부터 센다', async () => {
  const page = await fake();
  page.open();
  page.close();
  await wreck(page.turn());
  for (let i = 0; i < 2; i++) { await page.pass(2); await wreck(page.moves.at(-1)!); }
  const good = page.turn();
  await page.draw(good); good.end();
  await soon();
  await wreck(page.turn());
  assert.equal(page.moves.length, 5);
  for (let i = 0; i < 3; i++) {
    assert.ok(all(await page.pass(2)));
    assert.equal(page.moves.length, 6 + i);
    await wreck(page.moves.at(-1)!);
  }
  assert.deepEqual(await page.pass(2), [true, false]);
  assert.equal(page.moves.length, 8);
});

test('세 번 실패해 푼 뒤에도 다시 띄웠다 닫으면 처음부터 센다', async () => {
  const page = await fake({ auto: wreck });
  page.open();
  page.close();
  page.turn();
  await page.pass(30);
  assert.deepEqual([page.locked(), page.moves.length], [false, 4]);
  page.open();
  page.close();
  await page.pass(30);
  assert.deepEqual([page.locked(), page.moves.length], [false, 7]);
});

test('빈 전환은 움직임을 시작하고 두 장면이 지나기 전에는 끊지 않고, 지나면 끊는다', async () => {
  const page = await fake();
  page.open();
  page.close();
  await wreck(page.turn());
  await page.pass(2);
  const empty = page.moves[1]!;
  empty.shoot(); empty.ready();
  await page.pass(1);
  await soon();
  assert.equal(empty.cut(), false);
  await page.pass(1);
  await soon();
  assert.equal(empty.cut(), true);
});

test('움직임을 시작했어도 두 장면이 지나기 전에 끊긴 전환으로는 낫지 않는다', async () => {
  for (const frames of [0, 1]) {
    const page = await fake();
    page.open();
    page.close();
    await wreck(page.turn());
    const next = page.turn();
    next.shoot(); next.ready();
    await page.pass(frames);
    next.end();
    assert.ok(all(await page.pass(3)));
    assert.equal(page.moves.length, 3); // 빈 전환이 필요하다
    await page.draw(page.moves[2]!);
    assert.deepEqual(await page.pass(2), [true, false]);
  }
});

test('성한 때에 시작한 전환은 움직임을 시작하자마자 끊겨도 빈 전환 없이 풀린다', async () => {
  const page = await fake();
  page.open();
  const move = page.turn(() => page.close());
  move.shoot(); move.ready(); move.end();
  assert.deepEqual(await page.pass(2), [true, false]);
  assert.equal(page.moves.length, 1);
});

test('빈 전환이 도는 동안 다시 띄우면 잠긴 채로 있고, 빈 전환은 그려지고 나서 끊긴다', async () => {
  const page = await fake();
  page.open();
  page.close();
  await wreck(page.turn());
  await page.pass(2);
  const empty = page.moves[1]!;
  empty.shoot(); empty.ready();
  page.open();
  assert.ok(all(await page.pass(20)));
  assert.deepEqual([empty.cut(), page.moves.length, page.waits()], [true, 2, 0]);
  page.close();
  assert.deepEqual(await page.pass(2), [true, false]);
});

test('빈 전환이 그려지기 전에 다른 전환이 끼어들어 둘 다 끊기면 빈 전환을 다시 돌린다', async () => {
  const page = await fake();
  page.open();
  page.close();
  await wreck(page.turn());
  await page.pass(2);
  const empty = page.moves[1]!, next = page.turn();
  empty.shoot(); empty.ready(); empty.end();
  await wreck(next);
  assert.ok(all(await page.pass(2)));
  assert.equal(page.moves.length, 4);
  await page.draw(page.moves[3]!);
  assert.deepEqual(await page.pass(2), [true, false]);
});
