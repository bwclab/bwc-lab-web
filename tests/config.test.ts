import assert from 'node:assert/strict';
import { test } from 'node:test';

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
