import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

const NAMES = ['SITE_URL', 'VERCEL_PROJECT_PRODUCTION_URL', 'SITE_NOINDEX'] as const;
type Env = Partial<Record<(typeof NAMES)[number], string>>;
let n = 0;
/** 이 환경 변수만 있을 때 astro.config.mjs의 [site, NOINDEX]. 끝나면 환경을 되돌린다 */
const read = async (env: Env) => {
  const before = NAMES.map((name) => [name, process.env[name]] as const);
  const set = (name: string, v?: string) => { if (v === undefined) delete process.env[name]; else process.env[name] = v; };
  for (const name of NAMES) set(name, env[name]);
  try {
    const { default: its } = await import(`../astro.config.mjs?${n++}`); // ?가 다르면 처음부터 다시 읽는다
    return [its.site, its.vite.define['import.meta.env.NOINDEX']];
  } finally { for (const [name, v] of before) set(name, v); }
};

test('사이트의 주소: SITE_URL, 없으면 Vercel의 대표 도메인, 둘 다 없으면 없음', async () => {
  const site = async (env: Env) => (await read(env))[0];
  assert.equal(await site({}), undefined);
  assert.equal(await site({ SITE_URL: '', VERCEL_PROJECT_PRODUCTION_URL: '' }), undefined);
  assert.equal(await site({ SITE_URL: 'https://example.org' }), 'https://example.org');
  assert.equal(await site({ VERCEL_PROJECT_PRODUCTION_URL: 'example.vercel.app' }), 'https://example.vercel.app');
  assert.equal(await site({ SITE_URL: 'https://example.org', VERCEL_PROJECT_PRODUCTION_URL: 'example.vercel.app' }), 'https://example.org');
});

test('대표 도메인의 자리에 온 주소를 적으면 멈춘다. SITE_URL이 있으면 보지 않는다', async () => {
  for (const wrong of ['http://example.org', 'https://example.org/', 'http://']) {
    await assert.rejects(read({ VERCEL_PROJECT_PRODUCTION_URL: wrong }), /VERCEL_PROJECT_PRODUCTION_URL.*도메인만.*SITE_URL/);
    assert.deepEqual(await read({ SITE_URL: 'https://example.org', VERCEL_PROJECT_PRODUCTION_URL: wrong }), ['https://example.org', 'false']);
  }
});

test('SITE_NOINDEX는 값이 있으면 무엇이든 켜지고, 빈 글은 없는 것이다', async () => {
  const off = async (env: Env) => (await read(env))[1];
  for (const env of [{}, { SITE_NOINDEX: '' }]) assert.equal(await off(env), 'false');
  for (const SITE_NOINDEX of ['1', '0', 'false', ' ']) for (const env of [{}, { SITE_URL: 'https://example.org' }]) assert.equal(await off({ ...env, SITE_NOINDEX }), 'true');
});

test('수정 화면의 주소와 키: 둘 다 있거나 둘 다 없어야 하고, 공개해도 되는 것만 받는다', async () => {
  const { default: { vite } } = await import('../astro.config.mjs');
  const [plugin] = vite!.plugins as unknown as { configResolved: (its: { env: object }) => void }[];
  const check = (url?: string, key?: string) => plugin!.configResolved({ env: { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } });
  const jwt = (role: string) => ['{"alg":"HS256"}', JSON.stringify({ iss: 'supabase', role }), 'x'].map((s) => Buffer.from(s).toString('base64url')).join('.');
  const URL = 'https://example.supabase.co', KEY = 'sb_publishable_example';
  for (const [url, key] of [[], ['', ''], [URL, KEY], ['http://127.0.0.1:54321', KEY]]) assert.doesNotThrow(() => check(url, key), `${url} ${key}`);
  assert.throws(() => check(URL), /없는 것: PUBLIC_SUPABASE_PUBLISHABLE_KEY$/);
  assert.throws(() => check('', KEY), /없는 것: PUBLIC_SUPABASE_URL$/);
  // 오류는 빌드 기록에 남으므로 값을 적지 않는다
  const stops = (url: string, key: string, secret: string, what: RegExp) => assert.throws(() => check(url, key), (e: Error) => what.test(e.message) && !e.message.includes(secret), `${url} ${key}`);
  for (const key of ['sb_secret_example', jwt('anon'), jwt('service_role'), `${KEY},sb_secret_example`, `${KEY},${jwt('service_role')}`, `${KEY}sb_secret_example`, `${KEY}${jwt('service_role')}`, `${KEY}${KEY}`, `${KEY}\n`, 'sbp_example', 'a.b.c', 'example', ` ${KEY}`, `${KEY} sb_secret_example`]) stops(URL, key, key, /PUBLIC_SUPABASE_PUBLISHABLE_KEY에는 공개해도 되는 키/);
  for (const url of ['postgresql://postgres:password@db.example.supabase.co:5432/postgres', 'https://user:password@example.supabase.co', URL + '/', URL + '/rest/v1', 'other.supabase.co', 'sb_secret_example', URL + ',sb_secret_example', URL + 'sb_secret_example']) stops(url, KEY, url, /PUBLIC_SUPABASE_URL에는 프로젝트의 주소만/);
});

test('사이트를 만드는 내용: CONTENT, DB의 가장 최근 버전, content/의 차례. 운영 배포에서는 content/로 만들지 않는다', async (t) => {
  const { default: { integrations } } = await import('../astro.config.mjs');
  const { hooks } = integrations!.flat().find((x) => x && x.name === 'content') as unknown as { hooks: { 'astro:config:setup': (its: object) => Promise<void> } };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'config-')), before = { ...process.env };
  t.after(() => { process.env = before; fs.rmSync(root, { recursive: true }); });
  const content = { site: {}, professor: {}, about: {}, recruitment: {}, contact: {}, topics: [], papers: [], members: [] };
  let asked: string[] = [], status = 200;
  t.mock.method(globalThis, 'fetch', async (url: string) => { asked.push(url); return Response.json(status === 200 ? [{ id: 5, content }] : {}, { status }); });
  const DB = { PUBLIC_SUPABASE_URL: 'https://db.example.org', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example' };
  /** 정해진 폴더. 정하지 않았으면 null */
  const source = async (env: Record<string, string>, command = 'build') => {
    asked = [];
    process.env = { ...Object.fromEntries(Object.entries(before).filter(([k]) => !/^(PUBLIC_|CONTENT$|VERCEL)/.test(k))), ...env };
    let dir: string | null = null;
    await hooks['astro:config:setup']({
      command, logger: { info: () => {} }, config: { root: pathToFileURL(root + '/'), cacheDir: pathToFileURL(root + '/cache/') },
      updateConfig: ({ vite }: { vite: { define: Record<string, string> } }) => { dir = JSON.parse(vite.define['process.env.CONTENT']!); },
    });
    return dir;
  };
  const got = path.join(root, 'cache', 'content') + path.sep;
  for (const command of ['build', 'dev']) {
    assert.equal(await source({}, command), 'content');
    assert.equal(await source(DB, command), got);
    assert.deepEqual(JSON.parse(fs.readFileSync(got + 'version.json', 'utf8')), { id: 5 });
    assert.deepEqual([await source({ ...DB, CONTENT: 'box' }, command), asked], ['box', []]);
  }
  // 타입 검사와 만든 사이트 보기는 받지 않는다
  for (const command of ['sync', 'preview']) assert.deepEqual([await source(DB, command), asked], [null, []]);
  // .env에 적은 것도 같다
  fs.writeFileSync(path.join(root, '.env'), Object.entries(DB).map(([k, v]) => `${k}=${v}`).join('\n'));
  assert.equal(await source({}), got);
  // 어디에 적어도 CONTENT가 먼저이고, 같은 것은 셸이 .env보다 먼저다
  assert.deepEqual([await source({ CONTENT: 'box' }), asked], ['box', []]);
  fs.appendFileSync(path.join(root, '.env'), '\nCONTENT=file');
  assert.deepEqual([await source({}), await source(DB), await source({ VERCEL_ENV: 'production' }), asked], ['file', 'file', 'file', []]);
  assert.equal(await source({ CONTENT: 'box' }), 'box');
  assert.equal(await source({ CONTENT: '' }), got);
  fs.rmSync(path.join(root, '.env'));

  assert.equal(await source({ ...DB, VERCEL_ENV: 'production' }), got);
  assert.equal(await source({ CONTENT: 'content', VERCEL_ENV: 'production' }), 'content');
  assert.equal(await source({ VERCEL_ENV: 'preview' }), 'content');
  await assert.rejects(source({ VERCEL_ENV: 'production' }), /운영 배포인데.*없습니다/);
  // 틀린 값은 DB에 묻기 전에, DB의 거절은 content/로 되돌아가지 않고 멈춘다
  for (const wrong of [{ PUBLIC_SUPABASE_URL: DB.PUBLIC_SUPABASE_URL }, { ...DB, PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_example' }, { ...DB, PUBLIC_SUPABASE_URL: DB.PUBLIC_SUPABASE_URL + '/rest/v1' }]) {
    await assert.rejects(source(wrong), /PUBLIC_SUPABASE_/);
    assert.deepEqual(asked, []);
  }
  status = 401;
  await assert.rejects(source(DB), /HTTP 401/);
});
