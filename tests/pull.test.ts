// DB의 내용을 폴더로 받는 것과, 그 폴더를 읽는 것. DB와 저장소는 가짜 fetch다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { KINDS } from '../src/admin/photo.ts';
import { GET as versionFile } from '../src/pages/admin/version.json.ts';
import { GET as photoFile, getStaticPaths } from '../src/pages/photos/[name].ts';
import { FILES, load, photos, version } from '../src/lab/load.ts';
import { pull } from '../src/lab/pull.ts';
import { PHOTO } from '../src/lab/rules.ts';

const DB = { url: 'https://db.example.org', key: 'sb_publishable_example' };
const QUICK = { waits: [1, 1, 1], ask: 50, photo: 50 };
const EMPTY = { site: {}, professor: {}, about: {}, recruitment: {}, contact: {}, topics: [], papers: [], members: [] };
const [A, B, C] = ['a', 'b', 'c'].map((x) => `photos/${x.repeat(8)}-0000-4000-8000-000000000000.png`) as [string, string, string];
const of = (...srcs: string[]) => ({ ...EMPTY, members: srcs.map((src, i) => ({ id: 'm' + i, order: i + 1, name: '이름', course: 'phd', photo: { src } })) });

/** 지금 반영된 버전들(마지막이 가장 최근), 저장소에 있는 사진, 받은 요청 */
let versions: { id: number; content: object }[], stored: Map<string, string>, asked: string[], to: string;
/** 요청마다 먼저 부른다. 대답을 주면 그것이 나간다 */
let first: (at: string, n: number, signal: AbortSignal) => Response | Promise<Response> | undefined;
const answer = (body: unknown, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const GONE = () => answer({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 400);

beforeEach(() => {
  versions = [{ id: 3, content: of(A) }];
  stored = new Map([[A, 'A의 바이트'], [B, 'B의 바이트']]);
  asked = [];
  first = () => undefined;
  to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pull-')), 'to');
  mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.ok(url.startsWith(DB.url + '/'), url);
    assert.deepEqual(init.headers, { apikey: DB.key });
    const at = url.slice(DB.url.length), n = asked.filter((x) => x === at).length;
    asked.push(at);
    const its = await first(at, n, init.signal!);
    if (its) return its;
    if (at.startsWith('/rest/v1/rpc/live?select=')) return answer(versions.slice(-1).map((v) => Object.fromEntries(at.split('=')[1]!.split(',').map((k) => [k, v[k as keyof typeof v]]))));
    const src = at.replace('/storage/v1/object/', ''), body = stored.get(src);
    return body === undefined ? GONE() : answer(body);
  });
});
afterEach(() => {
  mock.restoreAll();
  fs.rmSync(path.dirname(to), { recursive: true });
});
const read = (name: string) => fs.readFileSync(path.join(to, name), 'utf8');
const pictures = () => fs.readdirSync(path.join(to, 'photos')).map((f) => 'photos/' + f).sort();
const isPhoto = (at: string) => at.startsWith('/storage/');
/** 멈추고, 내용의 파일은 하나도 쓰지 않는다. 오류에 키가 없다 */
const stops = async (what: RegExp) => {
  await assert.rejects(pull(to, DB, QUICK), (e: Error) => { assert.match(e.message, what); assert.ok(!String(e.stack).includes(DB.key)); return true; });
  assert.ok(!FILES.some((f) => fs.existsSync(path.join(to, f + '.json'))) && !fs.existsSync(path.join(to, 'version.json')));
};

test('가장 최근 버전을 폴더로 받는다: JSON 8개, 쓰는 사진, 번호', async () => {
  versions.push({ id: 12, content: { ...of(B), site: { name: '연구실', logo: { ko: { src: 'content/images/yu-logo.svg', dark: A } } }, other: { x: 1 } } });
  assert.deepEqual(await pull(to, DB, QUICK), { id: 12, missing: [] });
  for (const f of FILES) assert.deepEqual(JSON.parse(read(f + '.json')), { ...versions[1]!.content }[f as never], f);
  assert.deepEqual(fs.readdirSync(to).sort(), [...FILES.map((f) => f + '.json'), 'photos', 'version.json'].sort());
  assert.deepEqual([read(A), read(B), pictures()], ['A의 바이트', 'B의 바이트', [A, B]]);
  assert.equal(version(to), 12);
  assert.deepEqual(photos(to).sort(), [A, B].map((src) => path.join(to, src)));
  assert.deepEqual(load(to).members.flatMap((l) => l.people).map((p) => p.photo), [{ src: '/' + B, alt: ['', ''] }]);
  assert.equal((load(to).site.logo as { dark: string }[])[0]!.dark, '/' + A);
});

test('받아 둔 사진은 다시 받지 않고, 폴더의 다른 파일은 지우지 않고, 이번 내용이 쓰지 않는 사진은 사이트에 넣지 않는다', async () => {
  await pull(to, DB, QUICK);
  fs.writeFileSync(path.join(to, 'memo.txt'), '메모');
  versions.push({ id: 4, content: of(A, B) }, { id: 5, content: of(B) });
  asked = [];
  await pull(to, DB, QUICK);
  await pull(to, DB, QUICK);
  assert.deepEqual(asked.filter(isPhoto), ['/storage/v1/object/' + B]);
  assert.deepEqual([pictures(), read('memo.txt')], [[A, B], '메모']);
  assert.deepEqual(photos(to), [path.join(to, B)]);
});

test('쓰다가 끊긴 사진은 받아 둔 것으로 남지 않는다', async (t) => {
  const write = fs.writeFileSync, broken = t.mock.method(fs, 'writeFileSync', (file: string, body: Buffer) => { write(file, body.subarray(0, 3)); throw new Error('끊김'); });
  await assert.rejects(pull(to, DB, QUICK), /끊김/);
  broken.mock.restore();
  await pull(to, DB, QUICK);
  assert.equal(read(A), 'A의 바이트');
});

test('끊김, 대답 없음, 429, 5xx는 다시 해 본다', async () => {
  const never = (signal: AbortSignal) => new Promise<Response>((_, no) => { signal.addEventListener('abort', () => no(signal.reason)); });
  /** 앞부분만 오고 끊긴 본문 */
  const cut = () => new Response(new ReadableStream({ start(c) { c.enqueue(Buffer.from('앞')); }, pull(c) { c.error(new TypeError('terminated')); } }));
  for (const wrong of [() => { throw new TypeError('fetch failed'); }, never, () => answer('', 429), () => answer('', 500), () => answer('', 503), () => answer('', 540)].flatMap((f) => [(s: AbortSignal) => f(s)]).concat(() => cut())) {
    fs.rmSync(to, { recursive: true, force: true });
    asked = [];
    first = (_, n, signal) => (n < 3 ? wrong(signal) : undefined);
    assert.deepEqual(await pull(to, DB, QUICK), { id: 3, missing: [] });
    assert.deepEqual([asked.length, read(A), pictures()], [8, 'A의 바이트', [A]]);
  }
});

test('그래도 안 되면 멈춘다. 내용에서도, 사진에서도', async () => {
  for (const only of [(at: string) => !isPhoto(at), isPhoto]) {
    for (const [wrong, said] of [[() => { throw new TypeError(`${DB.key}`); }, /접속이 되지 않거나 끊김/], [() => answer('', 503), /HTTP 503/], [() => answer('', 429), /HTTP 429/]] as const) {
      asked = [];
      first = (at) => (only(at) ? wrong() : undefined);
      await stops(said);
      assert.equal(asked.filter(only).length, 4);
    }
  }
  first = (_, _n, signal) => new Promise((_, no) => { signal.addEventListener('abort', () => no(signal.reason)); });
  await stops(/0\.05초 동안 대답이 없음/);
});

test('200이 아닌 대답은 받은 것이 아니다. 다시 하지 않고 멈춘다', async () => {
  for (const status of [201, 206, 400, 401, 403, 404]) {
    asked = [];
    first = () => answer({ message: 'x' }, status);
    await stops(new RegExp(`HTTP ${status}`));
    assert.equal(asked.length, 1);
    // 저장소가 없는 것(Bucket not found)은 사진이 없는 것이 아니다
    first = (at) => (isPhoto(at) ? answer({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }, status) : undefined);
    await stops(/저장소가 photos\/a.*주지 않았습니다/);
  }
});

test('버전이 없거나 내용의 모양이 다르면 멈춘다', async () => {
  versions = [];
  await stops(/버전이 하나도 없습니다.*seed\.mjs.*CONTENT/);
  for (const [f, wrong] of [['site', null], ['about', []], ['contact', undefined], ['topics', {}], ['members', null]] as const) {
    versions = [{ id: 1, content: { ...EMPTY, [f]: wrong } }];
    await stops(new RegExp(`버전 1의 내용에 ${f}이`));
  }
});

test('받는 동안 새 버전이 들어와 사진을 읽을 수 없게 되면 새 버전으로 다시 한다', async () => {
  versions = [{ id: 3, content: of(A, C) }];
  first = (at) => { if (at.endsWith(C)) { versions.push({ id: 4, content: of(B) }); return GONE(); } return undefined; };
  assert.deepEqual(await pull(to, DB, QUICK), { id: 4, missing: [] });
  assert.deepEqual([version(to), JSON.parse(read('members.json')), photos(to)], [4, of(B).members, [path.join(to, B)]]);
});

test('버전이 그대로인데 사진이 없으면 그 사진만 없는 것으로 만들고 알린다', async () => {
  const warn = mock.method(console, 'warn', () => {});
  versions = [{ id: 3, content: { ...of(A, C), site: { logo: { ko: { src: A, dark: C } } } } }];
  assert.deepEqual(await pull(to, DB, QUICK), { id: 3, missing: [C] });
  assert.deepEqual(asked.filter((at) => at.endsWith('=id')).length, 1);
  assert.deepEqual([photos(to), pictures()], [[path.join(to, A)], [A]]);
  const lab = load(to);
  assert.deepEqual(lab.members.flatMap((l) => l.people).map((p) => p.photo), [{ src: '/' + A, alt: ['', ''] }, null]);
  assert.deepEqual((lab.site.logo as { src: string; dark: string }[]).map(({ src, dark }) => [src, dark]), [['/' + A, ''], ['/' + A, '']]);
  assert.match(String(warn.mock.calls[0]!.arguments[0]), new RegExp(`${C} is not in the photos of the content`));
});

test('우리가 짓는 모양이 아닌 이름은 받지도 쓰지도 않는다', async () => {
  mock.method(console, 'warn', () => {});
  const id = A.slice(7, -4);
  const odd = ['photos/a.png', 'photos/', `photos/../${id}.png`, `photos/../photos/${id}.png`, `photos/${id}.png/../../x`, `photos/x/${id}.png`, `photos/${id}.html`, `photos/${id}.svgz`, `photos/${id}.PNG`, `photos/${id.toUpperCase()}.png`, `photos/${id}.png?download`, `photos/${id}.png\n`, `photos/${id}`, `photos//${id}.png`, `photos/${id}%2f.png`, `photos\\${id}.png`];
  versions = [{ id: 1, content: of(...odd.filter((x) => x.startsWith('photos/'))) }];
  await pull(to, DB, QUICK);
  assert.deepEqual([asked.filter(isPhoto), pictures()], [[], []]);
  // 그 이름의 파일이 폴더에 있어도 쓰지 않는다
  fs.writeFileSync(path.join(to, 'photos/a.png'), 'x');
  assert.deepEqual([photos(to), load(to).members.flatMap((l) => l.people).filter((p) => p.photo)], [[], []]);
  for (const x of odd) assert.ok(!PHOTO.test(x), x);
  // 올릴 때 짓는 이름은 모두 맞다
  for (const ext of KINDS.values()) assert.match(`photos/${crypto.randomUUID()}.${ext}`, PHOTO);
});

test('사이트에 담기는 파일: 다섯 형식의 사진이 제 이름과 바이트와 형식으로, 버전의 번호가 그대로 나온다', async (t) => {
  const before = process.env.CONTENT;
  t.after(() => { if (before === undefined) delete process.env.CONTENT; else process.env.CONTENT = before; });
  const its = [...KINDS].map(([type, ext], i) => ({ type, name: `${crypto.randomUUID()}.${ext}`, bytes: Buffer.from([0, 255, 128, i]) }));
  versions = [{ id: 7, content: of(...its.map(({ name }) => 'photos/' + name)) }];
  first = (at) => { const one = its.find(({ name }) => at.endsWith('/' + name)); return one && new Response(one.bytes); };
  await pull(to, DB, QUICK);
  process.env.CONTENT = to;
  type Context = Parameters<typeof photoFile>[0];
  const made = await Promise.all(getStaticPaths().map(async ({ params: { name }, props }) => {
    const answer = await photoFile({ props } as Context);
    assert.equal(answer.status, 200);
    return { type: answer.headers.get('content-type'), name, bytes: Buffer.from(await answer.arrayBuffer()) };
  }));
  const sorted = (all: { name: string }[]) => all.toSorted((a, b) => (a.name < b.name ? -1 : 1));
  assert.equal(made.length, 5);
  assert.deepEqual(sorted(made), sorted(its));
  const number = await versionFile({} as Context);
  assert.deepEqual([number.status, await number.json()], [200, { id: 7 }]);
});

test('받지 않은 폴더의 번호는 0이고, 올린 그림이 없다', () => {
  assert.deepEqual([version('content'), photos('content')], [0, []]);
});
