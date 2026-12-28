// 로그인의 상태. 브라우저와 서버의 대답만 흉내 내고, supabase-js는 실제의 것을 쓴다.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { readDrafts } from '../src/admin/drafts.ts';
import { steady } from '../src/admin/fetch.ts';
import { cameBack, createLogin, REFUSED } from '../src/admin/login.ts';

const AT = 'https://example.org/admin';

test('돌아온 주소에 붙은 것', () => {
  const at = (rest: string) => cameBack(AT + rest);
  for (const none of ['', '?', '#', '?x=1', '#x', '?code=', '?error=&error_code=']) assert.equal(at(none), null, none);
  assert.deepEqual(at('?code=abc'), { code: 'abc', at: 'failed' });
  // Supabase는 오류를 ?와 # 두 곳에 붙인다. 한 곳에만 있어도 읽는다
  const both = (s: string) => [`?${s}#${s}&sb=`, `?${s}`, `#${s}`];
  const cases: [string, string][] = [
    ['error=access_denied&error_code=&error_description=' + REFUSED.replaceAll(' ', '+'), 'no'],
    ['error=access_denied&error_description=The+user+denied+access', 'out'],
    ['error=access_denied&error_description=', 'out'],
    ['error=access_denied', 'out'],
    ['error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance', 'failed'],
    ['error=access_denied&error_code=user_banned&error_description=User+is+banned', 'failed'],
    ['error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code', 'failed'],
    ['error=invalid_request&error_code=bad_oauth_state', 'failed'],
    ['error=temporarily_unavailable', 'failed'],
    ['error_code=x', 'failed'],
    ['error_description=x', 'failed'],
  ];
  for (const [text, to] of cases) for (const rest of both(text)) assert.deepEqual(at(rest), { code: '', at: to }, rest);
  assert.deepEqual(at('?error=server_error&code=abc'), { code: '', at: 'failed' });
});

// ---- 흉내
type Answer = [status: number, body: unknown] | 'cut' | 'hang';
const USER = { id: '1', email: 'editor@example.org', aud: 'authenticated' };
const OTHER = { ...USER, id: '2', email: 'second@example.org' };
const session = (expires = 3600, user = USER, sign = 'x') => ({ access_token: `${btoa('{}')}.${btoa(JSON.stringify({ exp: 9e9 }))}.${sign}`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + expires, user });
const EDITOR: Answer = [200, [{ email: USER.email }]];
const paused: Answer = [540, { message: 'Project paused' }], busy: Answer = [429, { code: 'over_request_rate_limit', message: 'x' }];

let events: EventTarget, page: EventTarget & { hidden: boolean }, kept: Map<string, string>, tab: Map<string, string>, asked: string[], sent: string[], left: (string | null)[], went: string[], server: Record<string, Answer | Promise<Answer>>;
const KEY = 'sb-example-auth-token';
const flush = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(), await new Promise((r) => setImmediate(r)); };
const pass = async (ms: number) => { mock.timers.tick(ms); await flush(); };
const box = (of: () => Map<string, string>) => ({ getItem: (k: string) => of().get(k) ?? null, setItem: (k: string, v: string) => { of().set(k, v); }, removeItem: (k: string) => { of().delete(k); } });
/** 브라우저의 fetch를 흉내 낸다 */
const reply = async (to: unknown, init?: RequestInit) => {
  const { pathname, searchParams } = new URL(String(to)), name = pathname.split('/').at(-1)!;
  asked.push(name);
  if (name === 'logout') left.push(searchParams.get('scope'));
  sent.push(String(init?.body ?? ''));
  const its = await (server[name] ?? 'cut');
  if (its === 'hang') return new Promise((_, no) => init?.signal?.addEventListener('abort', () => no(init.signal!.reason)));
  if (its === 'cut') throw new TypeError('fetch failed');
  return new Response(JSON.stringify(its[1]), { status: its[0], headers: { 'content-type': 'application/json' } });
};
const open = async (href = AT) => {
  const seen: string[] = [];
  Object.assign(globalThis, { location: Object.assign(new URL(href), { assign: (to: string) => { went.push(to); } }) });
  const db = createClient('https://example.supabase.co', 'sb_publishable_example', {
    auth: { flowType: 'pkce', detectSessionInUrl: false, autoRefreshToken: false, storage: box(() => kept) },
    global: { fetch: steady },
  });
  const login = createLogin(db);
  login.subscribe(() => { if (login.get().at !== seen.at(-1)) seen.push(login.get().at); });
  await login.start();
  await flush();
  return { login, seen, at: () => login.get().at };
};
const signedIn = (expires?: number) => kept.set(KEY, JSON.stringify(session(expires)));
const stillKept = () => kept.has(KEY);
/** 다른 탭이 저장한 것을 이 탭에 알린다 */
const stored = (key: string, newValue = kept.get(key) ?? null) => events.dispatchEvent(Object.assign(new Event('storage'), { key, newValue }));

let replaced: string[];
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  for (const say of ['warn', 'error'] as const) mock.method(console, say, () => {}); // supabase-js가 끊긴 것을 적는다
  events = new EventTarget();
  page = Object.assign(new EventTarget(), { hidden: false });
  [kept, tab, asked, sent, left, went, replaced] = [new Map(), new Map(), [], [], [], [], []];
  mock.method(globalThis, 'fetch', reply);
  server = { editors: EDITOR, logout: [200, {}], token: [200, session()] };
  Object.assign(globalThis, { document: page, sessionStorage: box(() => tab), addEventListener: events.addEventListener.bind(events), history: { state: null, replaceState: (_: unknown, __: string, to: string) => replaced.push(to) } });
});
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
  for (const name of ['document', 'sessionStorage', 'addEventListener', 'history', 'location']) delete (globalThis as Record<string, unknown>)[name];
});

test('로그인 전: 서버에 묻지 않고, 주소를 건드리지 않는다', async () => {
  const its = await open();
  assert.deepEqual(its.seen, ['out']);
  assert.deepEqual([asked, replaced], [[], []]);
});

test('이미 로그인했으면 다른 모습 없이 내용이 나온다', async () => {
  signedIn();
  const its = await open();
  assert.deepEqual(its.seen, ['in']);
  assert.deepEqual(its.login.get(), { at: 'in', email: USER.email });
});

test('권한이 없으면 이 브라우저에서 로그아웃한다', async () => {
  signedIn();
  server.editors = [200, []];
  const its = await open();
  assert.deepEqual([its.seen, stillKept(), left], [['no'], false, ['local']]);
});

test('돌아온 주소를 읽고 지운다', async () => {
  for (const [rest, at] of [['?error=access_denied', 'out'], [`?error=access_denied&error_description=${REFUSED}`, 'no'], ['#error=server_error', 'failed']]) {
    const its = await open(AT + rest);
    assert.deepEqual([its.seen, replaced.splice(0)], [[at], ['/admin']], rest);
  }
  // 로그인한 채로 그런 주소를 열었다. 나중에 로그아웃하면 지난 안내가 나오지 않는다
  signedIn();
  const its = await open(AT + '?error=server_error');
  await its.login.leave();
  await flush();
  assert.deepEqual([its.seen, left], [['in', 'out'], ['local']]);
});

test('코드를 로그인으로 바꾼다', async () => {
  const back = AT + '?code=abc';
  kept.set(KEY + '-code-verifier', '"v"');
  assert.deepEqual((await open(back)).seen, ['in']);
  kept.clear();
  // 이 브라우저에서 시작한 로그인이 아니다
  assert.deepEqual((await open(back)).seen, ['failed']);
  for (const answer of [[400, { code: 'bad_code_verifier', message: 'x' }], 'cut'] as Answer[]) {
    kept.set(KEY + '-code-verifier', '"v"');
    server.token = answer;
    assert.deepEqual((await open(back)).seen, ['failed']);
  }
});

test('응답이 없으면 1, 2, 4, 8초 뒤에 다시 물어보고, 로그인은 남는다', async () => {
  for (const [name, answer] of [['editors', 'cut'], ['editors', paused], ['editors', busy], ['editors', [503, {}]], ['editors', [404, { code: 'PGRST205', message: 'x' }]]] as [string, Answer][]) {
    signedIn();
    server = { ...server, editors: EDITOR, [name]: answer };
    const its = await open();
    assert.equal(its.at(), 'late', name);
    asked.length = 0;
    for (const s of [1, 2, 4, 8, 8]) {
      await pass(s * 1000 - 1);
      assert.equal(asked.length, 0, `${s}초 전`);
      await pass(1);
      assert.equal(asked.splice(0).length, 1, `${s}초 뒤`);
    }
    server = { ...server, editors: EDITOR };
    await pass(8000);
    assert.deepEqual([its.seen, stillKept()], [['late', 'in'], true]);
  }
});

test('화면으로 돌아오거나 다시 연결되면 바로 물어보고, 가려진 동안에는 쉰다', async () => {
  for (const [from, event] of [[() => events, 'online'], [() => page, 'visibilitychange']] as const) {
    signedIn();
    server.editors = 'cut';
    const its = await open();
    page.hidden = true;
    asked.length = 0;
    await pass(60_000);
    assert.equal(asked.length, 0);
    page.hidden = false;
    server.editors = EDITOR;
    from().dispatchEvent(new Event(event));
    await flush();
    assert.equal(its.at(), 'in', event);
  }
});

test('10초 동안 대답이 없으면 응답 없음이 되고, 늦게 온 대답도 받는다', async () => {
  signedIn();
  server.editors = 'hang';
  const its = await open();
  await pass(9_999);
  assert.deepEqual(its.seen, []);
  await pass(1);
  assert.deepEqual([its.seen, stillKept()], [['late'], true]);
});

test('토큰이 끝난 채로 끊겨도 로그인은 남고, 서버가 거절하면 로그인 전이 된다', async () => {
  for (const answer of ['cut', busy, paused, [500, {}]] as Answer[]) {
    signedIn(-10);
    server.token = answer;
    const its = await open();
    await pass(10_000);
    assert.deepEqual([its.seen, stillKept()], [['late'], true]);
    // 서버가 돌아오면 이어진다
    server.token = [200, session()];
    for (let i = 0; i < 8; i++) await pass(8000);
    assert.deepEqual(its.seen, ['late', 'in']);
  }

  signedIn(-10);
  server.token = [400, { code: 'refresh_token_not_found', message: 'x' }];
  const other = await open();
  assert.deepEqual([other.seen, stillKept()], [['out'], false]);
});

test('서버가 받지 않는 토큰이면 로그인 전이 된다', async () => {
  signedIn();
  server.editors = [401, { code: 'PGRST303', message: 'JWT expired' }];
  const its = await open();
  assert.deepEqual([its.seen, stillKept()], [['out'], false]);
});

test('다른 탭에서 로그인하면 이 탭도 로그인된다', async () => {
  const its = await open();
  stored(KEY + '-code-verifier', 'v');
  await flush();
  assert.deepEqual(its.seen, ['out']);
  signedIn();
  stored(KEY);
  await flush();
  assert.deepEqual(its.seen, ['out', 'in']);
});

test('다른 탭에서 다른 사람이 로그인하면, 앞사람에 대한 늦은 대답이 그 로그인을 끊지 않고 화면도 새 사람이 된다', async () => {
  const REJECTED: Answer = [401, { code: 'PGRST303', message: 'JWT expired' }];
  for (const late of [[200, []], REJECTED] as Answer[]) for (const told of [true, false]) {
    signedIn();
    server = { ...server, editors: EDITOR };
    const its = await open();
    let release!: (its: Answer) => void;
    server.editors = new Promise<Answer>((done) => { release = done; });
    page.dispatchEvent(new Event('visibilitychange'));
    await flush();
    server.editors = EDITOR;
    kept.set(KEY, JSON.stringify(session(3600, OTHER)));
    // 알림보다 대답이 먼저 올 수도 있다
    if (told) stored(KEY);
    await flush();
    release(late);
    await flush();
    if (!told) stored(KEY);
    await flush();
    const now = its.login.get();
    assert.deepEqual([its.seen, now.at === 'in' && now.email, JSON.parse(kept.get(KEY) ?? '{}').user?.email], [['in'], OTHER.email, OTHER.email], `${JSON.stringify(late)} ${told}`);
  }
});

test('로그인된 채로 다른 탭에서 사람이 바뀌면 이 탭도 바뀌고, 같은 사람의 토큰만 바뀌면 그대로다', async () => {
  signedIn();
  const its = await open(), first = its.login.get();
  asked.length = 0;
  // 다시 묻지도 않는다: 시계가 빠른 PC에서는 물을 때마다 토큰이 바뀌어, 두 탭이 주고받다가 한쪽이 로그인 전이 된다
  kept.set(KEY, JSON.stringify(session(3600, USER, 'y')));
  stored(KEY);
  await flush();
  assert.deepEqual([asked, its.login.get() === first], [[], true]);
  kept.set(KEY, JSON.stringify(session(3600, OTHER)));
  stored(KEY);
  await flush();
  assert.deepEqual([its.seen, its.login.get()], [['in'], { at: 'in', email: OTHER.email }]);
  // 바뀐 사람에게 권한이 없으면 여느 때처럼 로그아웃한다
  server = { ...server, editors: [200, []] };
  signedIn();
  stored(KEY);
  await flush();
  assert.deepEqual([its.seen, stillKept()], [['in', 'no'], false]);
});

test('뒤로 와서 되살아난 페이지는 처음부터 다시 본다', async () => {
  const its = await open(), shown = (persisted: boolean) => events.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
  signedIn();
  shown(false);
  await flush();
  assert.deepEqual(its.seen, ['out']);
  shown(true);
  await flush();
  assert.deepEqual(its.seen, ['out', 'loading', 'in']);
});

test('로그인된 화면으로 돌아오면 권한을 다시 묻는다. 그대로이거나 대답이 없으면 화면이 바뀌지 않는다', async () => {
  for (const [from, event] of [[() => events, 'online'], [() => page, 'visibilitychange']] as const) {
    signedIn();
    server = { ...server, editors: EDITOR };
    const its = await open(), back = async () => { from().dispatchEvent(new Event(event)); await flush(); };
    asked.length = 0;
    page.hidden = true;
    await back();
    assert.deepEqual(asked, []);
    page.hidden = false;
    await back();
    assert.deepEqual(asked, ['editors']);
    for (const answer of ['cut', busy, paused, 'hang'] as Answer[]) {
      server.editors = answer;
      await back();
      await pass(30_000);
      assert.deepEqual([its.seen, stillKept()], [['in'], true]);
    }
    server = { ...server, editors: [200, []] };
    await back();
    assert.deepEqual([its.seen, stillKept()], [['in', 'no'], false], event);
  }
});

test('Google로 가기 전에 이 탭의 로그인을 적어 두고, 돌아오면 그것으로 바꾼다', async () => {
  // 두 탭이 차례로 시작하고, 먼저 시작한 탭이 먼저 돌아온다. kept는 함께 쓰고 tab은 탭마다 다르다
  const tabs = [new Map<string, string>(), new Map<string, string>()], verifiers: string[] = [];
  for (const its of tabs) {
    tab = its;
    const { login } = await open();
    await login.enter();
    assert.equal(tab.size, 1);
    verifiers.push(JSON.parse(kept.get(KEY + '-code-verifier')!));
  }
  assert.notEqual(verifiers[0], verifiers[1]);
  assert.equal(went.length, 2);
  const url = new URL(went[0]!);
  assert.deepEqual([url.pathname, ...['provider', 'redirect_to', 'prompt', 'code_challenge_method'].map((k) => url.searchParams.get(k))], ['/auth/v1/authorize', 'google', AT, 'select_account', 's256']);
  for (const [i, its] of tabs.entries()) {
    tab = its;
    sent.length = 0;
    assert.equal((await open(AT + '?code=abc')).at(), 'in');
    assert.deepEqual([JSON.parse(sent[0]!).code_verifier, tab.size], [verifiers[i], 0]);
  }
  // 취소하고 돌아왔으면 적어 둔 것도 지운다
  await (await open()).login.enter();
  assert.equal(tab.size, 1);
  await open(AT + '?error=access_denied');
  assert.equal(tab.size, 0);
});

test('탭의 저장이 막혀 있어도 로그인할 수 있다', async () => {
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get: () => { throw new Error('SecurityError'); } });
  await (await open()).login.enter();
  assert.equal(went.length, 1);
  assert.deepEqual((await open(AT + '?code=abc')).seen, ['in']);
});

test('저장소가 권한이 없다고 하면 다시 묻고, 로그인된 화면이 아니면 그대로 둔다', async () => {
  signedIn();
  const its = await open(), first = its.login.get();
  asked.length = 0;
  its.login.again();
  await flush();
  assert.deepEqual([asked, its.login.get() === first], [['editors'], true]);
  server.editors = [200, []];
  its.login.again();
  await flush();
  // 늦게 온 거절이 "권한 없음"을 지우지 않는다
  its.login.again();
  await flush();
  assert.deepEqual([its.seen, stillKept()], [['in', 'no'], false]);
});

test('초안을 1,000줄씩 path의 순서대로 끝까지 읽고, 도중에 실패하면 던진다', async () => {
  const rows = Array.from({ length: 2000 }, (_, i) => ({ path: `papers/p${String(i).padStart(4, '0')}` })), queries: URLSearchParams[] = [];
  const db = createClient('https://example.supabase.co', 'sb_publishable_example', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: async (to) => {
    const { searchParams: q } = new URL(String(to)), after = q.get('path')?.replace('gt.', '') ?? '';
    queries.push(q);
    if (after && broken) return new Response('{}', { status: 400 });
    return Response.json(rows.filter((r) => r.path > after).slice(0, 1000));
  } } });
  let broken = false;
  assert.deepEqual(await readDrafts(db), rows);
  assert.deepEqual(queries.map((q) => [q.get('select'), q.get('order'), q.get('limit'), q.get('path')]), [null, 'gt.papers/p0999', 'gt.papers/p1999'].map((after) => ['path,data,updated_at', 'path.asc', '1000', after]));
  broken = true;
  await assert.rejects(readDrafts(db));
});
