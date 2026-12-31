// 서버 쪽 함수(api/)의 대답. DB와 호스팅은 가짜 fetch다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { POST } from '../api/publish.ts';
import { GET } from '../api/wake.ts';

const ENV = { PUBLIC_SUPABASE_URL: 'https://db.example.org', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example', DEPLOY_HOOK: 'https://host.example.org/hook/secret' };
const TOKEN = 'aaa.bbb-_.ccc', EDITOR = [{ email: 'editor@example.org' }];
let before: NodeJS.ProcessEnv, asked: { url: string; init: RequestInit }[], logs: string;
/** DB와 호스팅의 대답 */
let db: () => Response | Promise<Response>, host: () => Response | Promise<Response>;

beforeEach(() => {
  before = { ...process.env };
  Object.assign(process.env, ENV);
  asked = [];
  logs = '';
  db = () => Response.json(EDITOR);
  host = () => Response.json({ job: { id: 'job-secret' } }, { status: 201 });
  mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => { asked.push({ url, init }); return url.startsWith(ENV.PUBLIC_SUPABASE_URL) ? db() : host(); });
  for (const k of ['log', 'info', 'warn', 'error'] as const) mock.method(console, k, (...all: unknown[]) => { logs += all.map(String).join(' ') + '\n'; });
});
afterEach(() => { mock.restoreAll(); process.env = before; });

/** [대답, 호스팅에 알린 횟수]. 대답과 기록에 비밀값이 없는지도 본다 */
const call = async (authorization: string | null = `Bearer ${TOKEN}`) => {
  asked = [];
  const answer = await POST(new Request('https://example.org/api/publish', { method: 'POST', headers: authorization === null ? {} : { authorization } }));
  assert.doesNotMatch((await answer.text()) + JSON.stringify([...answer.headers]) + logs, /secret|host\.example|aaa\.bbb|editor@/);
  return [answer.status, asked.filter((x) => x.url === ENV.DEPLOY_HOOK).length];
};
const broken = () => { throw new TypeError(`Failed to parse URL from ${ENV.DEPLOY_HOOK}`); };

test('publish: 수정 권한자이면 그 사람의 토큰으로 DB에 묻고 호스팅에 한 번 알린다', async () => {
  assert.deepEqual(await call(), [202, 1]);
  assert.deepEqual(asked.map(({ url, init: { method, headers } }) => ({ url, method, headers })), [
    { url: ENV.PUBLIC_SUPABASE_URL + '/rest/v1/editors?select=email&limit=1', method: undefined, headers: { apikey: ENV.PUBLIC_SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${TOKEN}` } },
    { url: ENV.DEPLOY_HOOK, method: 'POST', headers: undefined },
  ]);
  for (const { init } of asked) assert.ok(init.signal instanceof AbortSignal); // 기다리는 시간에 끝이 있다
});

test('publish: 토큰이 없거나 토큰의 모양이 아니면 DB에 묻지 않고 401', async () => {
  for (const wrong of [null, '', 'Bearer', 'Bearer ', TOKEN, `Basic ${TOKEN}`, `Bearer ${ENV.PUBLIC_SUPABASE_PUBLISHABLE_KEY}`, 'Bearer a.b', `Bearer ${TOKEN}, x`]) {
    assert.deepEqual(await call(wrong), [401, 0], String(wrong));
    assert.equal(asked.length, 0);
  }
});

test('publish: 권한은 DB가 정한다. 권한자가 아니면 호스팅에 알리지 않는다', async () => {
  for (const [answer, status] of [
    [() => Response.json([]), 403], [() => Response.json([null]), 403], [() => Response.json([{}]), 403], [() => Response.json('글'), 403], [() => Response.json({ code: 'PGRST303' }, { status: 401 }), 401],
    [() => Response.json({}, { status: 403 }), 502], [() => Response.json({}, { status: 404 }), 502], [() => Response.json(EDITOR, { status: 500 }), 502], [() => new Response('<html>'), 502], [() => Response.json(null), 502], [() => Response.json({ length: 1 }), 502], [broken, 502],
  ] as const) {
    db = answer;
    assert.deepEqual(await call(), [status, 0]);
  }
});

test('publish: 호스팅이 거절하거나 대답하지 않으면 502', async () => {
  for (const wrong of [() => new Response('secret', { status: 404 }), () => new Response('secret', { status: 429 }), () => new Response('secret', { status: 500 }), broken]) {
    host = wrong;
    assert.deepEqual(await call(), [502, 1]);
  }
});

test('publish: 환경 변수가 하나라도 없으면 아무 데도 묻지 않고 503', async () => {
  for (const name of Object.keys(ENV)) for (const v of [undefined, '']) {
    Object.assign(process.env, ENV);
    if (v === undefined) delete process.env[name]; else process.env[name] = v;
    assert.deepEqual([await call(), asked.length], [[503, 0], 0], name);
  }
});

test('wake: 번호만 몇 번 묻고, 대답이 오면 200, 아니면 502', async () => {
  const wake = async () => { asked = []; return (await GET()).status; };
  assert.equal(await wake(), 200);
  assert.ok(asked.length > 1);
  for (const { url, init } of asked) {
    assert.equal(url, ENV.PUBLIC_SUPABASE_URL + '/rest/v1/rpc/live?select=id');
    assert.deepEqual(init.headers, { apikey: ENV.PUBLIC_SUPABASE_PUBLISHABLE_KEY });
    assert.ok(init.signal instanceof AbortSignal);
  }
  let n = 0;
  db = () => (n++ ? Response.json([]) : broken()); // 처음에는 끊겼다
  assert.equal(await wake(), 200);
  for (const wrong of [broken, () => new Response('', { status: 540 }), () => new Response('', { status: 401 })]) { db = wrong; assert.equal(await wake(), 502); }
  assert.equal(logs, '');
});

test('함수는 하나씩 따로 묶이므로 저장소의 다른 파일을 부르지 않는다. 방문자 화면의 주소와 머리글에는 손대지 않는다', () => {
  assert.deepEqual(fs.readdirSync('api').sort(), ['papers.ts', 'publish.ts', 'wake.ts']);
  for (const f of fs.readdirSync('api')) assert.doesNotMatch(fs.readFileSync(`api/${f}`, 'utf8'), /^\s*import |\bimport\(|\bfrom '/m, f);
  const { $schema, regions, crons, headers, ...rest } = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  assert.deepEqual([regions, crons.map((c: { path: string }) => c.path), headers.map((h: { source: string }) => h.source), rest], [['icn1'], ['/api/wake', '/api/papers'], ['/photos/(.*)', '/admin(/.*)?'], {}]);
});

test('예약은 날마다 한 번이고, 올린 SVG를 주소로 바로 열어도 스크립트가 돌지 않는다', () => {
  const { crons, headers } = JSON.parse(fs.readFileSync('vercel.json', 'utf8')) as { crons: { schedule: string }[]; headers: { headers: { key: string; value: string }[] }[] };
  // 무료 플랜은 더 잦으면 배포가 실패하고, 뜸하면 DB가 멈춘다
  for (const { schedule } of crons) assert.match(schedule, /^[0-5]?\d ([01]?\d|2[0-3]) \* \* \*$/);
  const its = new Map(headers[0]!.headers.map(({ key, value }) => [key.toLowerCase(), value]));
  const rules = new Map(its.get('content-security-policy')!.split(';').map((s) => s.trim().split(/\s+/)).map(([name = '', ...values]) => [name, values]));
  assert.deepEqual(rules.get('default-src'), ["'none'"]);
  assert.ok(![...rules.keys()].some((name) => name.startsWith('script-src')));
  assert.ok(rules.has('sandbox') && !rules.get('sandbox')!.includes('allow-scripts'));
  assert.equal(its.get('x-content-type-options'), 'nosniff');
});

test('수정 화면은 다른 사이트의 틀에 들어가지 않는다. 왼쪽의 페이지는 같은 사이트의 틀이다', () => {
  const { headers } = JSON.parse(fs.readFileSync('vercel.json', 'utf8')) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
  const admin = headers.find((h) => h.source.startsWith('/admin'))!, on = new RegExp(`^${admin.source}$`);
  for (const path of ['/admin', '/admin/', '/admin/page', '/admin/index.html']) assert.match(path, on);
  for (const path of ['/', '/ko', '/administrator', '/members/m01', '/ko/admin']) assert.doesNotMatch(path, on);
  assert.deepEqual(admin.headers, [{ key: 'Content-Security-Policy', value: "frame-ancestors 'self'" }]);
});
