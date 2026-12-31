// 새 논문 자동 추가: 찾은 논문을 받는 DB의 함수(public.report), 찾는 함수(api/papers.ts), 수정 화면. 찾는 곳과 호스팅은 가짜 fetch다.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, afterEach, before, beforeEach, mock, test } from 'node:test';
import type { PGlite } from '@electric-sql/pglite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GET } from '../api/papers.ts';
import type { Editing } from '../src/admin/fields.tsx';
import { autos, day, when } from '../src/admin/forms/values.ts';
import type { Auto, State } from '../src/admin/types.ts';
import './render.ts';
import { open } from './supabase.ts';

const { Edit } = await import('../src/admin/fields.tsx'), { AutoPapers } = await import('../src/admin/forms/Auto.tsx');

const SECRET = 'cron-secret', NOW = Date.UTC(2026, 11, 31, 20);
const flush = () => new Promise((r) => setImmediate(r));

// ---- DB
let db: PGlite;
before(async () => {
  db = await open();
  await db.query('insert into private.reporters (hash) values ($1)', [createHash('sha256').update(SECRET).digest('hex')]);
});
after(() => db.close());

type Data = Record<string, unknown>;
const paper = (doi: string, more: Data = {}) => ({ kind: 'intl-journal', year: 2026, title: `Paper ${doi}`, authors: 'Kwonhue Choi', venue: 'IEEE Access', doi, topics: ['otfs'], ...more });
const idOf = (doi: string) => 'doi-' + createHash('sha256').update(doi.toLowerCase()).digest('hex').slice(0, 12);
const save = (data: Data) => db.query('insert into public.drafts (path, data) values ($1, $2) on conflict (path) do update set data = excluded.data', [`papers/${data.id}`, JSON.stringify(data)]);
/** 지운 항목은 줄이 남고 비어 있다 */
const wipe = (id: string) => db.query('update public.drafts set data = null where path = $1', [`papers/${id}`]);
const release = (papers: Data[], more: Data = {}) => db.query("insert into public.versions (by, note, content) values ('editor@example.org', '', $1)", [JSON.stringify({ site: { name: '연구실' }, topics: [{ id: 'otfs' }], ...more, papers })]);
const turn = (on: boolean) => db.query('update public.auto set enabled = $1 where id = 1', [on]);
const report = async (papers: unknown, token: string | null = SECRET) => (await db.query<{ id: number | null }>('select public.report($1, $2) as id', [token, JSON.stringify(papers)])).rows[0]!.id;
const drafts = async () => new Map((await db.query<{ path: string; data: Data | null }>("select path, data from public.drafts where path like 'papers/%' order by (data ->> 'order')::numeric")).rows.map(({ path, data }) => [path.slice(7), data]));
const latest = async () => (await db.query<{ id: number; by: string; note: string; content: Data & { papers: Data[] } }>('select id, by, note, content from public.versions order by id desc limit 1')).rows[0]!;
const checked = async () => (await db.query<{ at: Date | null }>('select checked_at as at from public.auto')).rows[0]!.at;
/** 목록에 논문 둘이 있고 사이트에도 나와 있다. 끝나면 되돌린다 */
const trial = (name: string, f: () => Promise<void>) => test(name, async () => {
  await db.exec('begin');
  try {
    for (const p of LISTED) await save(p);
    await release(LISTED);
    await f();
  } finally { await db.exec('rollback'); }
});
const LISTED: Data[] = [
  { id: 'p1', order: 1, kind: 'intl-journal', year: 2025, title: 'Listed Journal Paper', doi: '10.1000/Listed.1' },
  { id: 'p2', order: 7, kind: 'dom-conf', year: 2025, title: { ko: '발표한 논문', en: 'A Talk' } },
];

trial('비밀값이 다르면 아무 일도 하지 않는다', async () => {
  await turn(true);
  const was = await latest();
  for (const wrong of ['', 'x', SECRET + ' ', createHash('sha256').update(SECRET).digest('hex'), null]) {
    await db.exec('savepoint s');
    await assert.rejects(report([paper('10.1000/new')], wrong), { code: '42501' }, String(wrong));
    await db.exec('rollback to s');
  }
  assert.deepEqual([(await drafts()).size, (await latest()).id, await checked()], [2, was.id, null]);
});

trial('꺼져 있으면 모르는 논문만 초안에 넣고, 사이트에 반영하지 않는다', async () => {
  const was = await latest();
  assert.equal(await report([paper('10.1000/LISTED.1'), paper('10.1000/New'), paper('10.1000/next', { url: 'https://example.org', code: 'x', video: 'x', id: 'p1', order: 0, auto: 'x', volume: '3' })]), null);
  const all = await drafts(), [one, two] = [all.get(idOf('10.1000/new'))!, all.get(idOf('10.1000/next'))!];
  assert.deepEqual([...all.keys()], ['p1', 'p2', idOf('10.1000/new'), idOf('10.1000/next')]);
  assert.match(String(one.auto), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.ok(Math.abs(Date.parse(String(one.auto)) - Date.now()) < 60_000);
  assert.deepEqual(one, { ...paper('10.1000/New'), id: idOf('10.1000/new'), order: 8, auto: one.auto });
  // 적어 둔 칸만 받는다
  assert.deepEqual(two, { ...paper('10.1000/next'), volume: '3', id: idOf('10.1000/next'), order: 9, auto: one.auto });
  assert.deepEqual([(await latest()).id, (await checked()) !== null], [was.id, true]);
  // 다시 알려도 그대로다
  assert.equal(await report([paper('10.1000/new'), paper('10.1000/next')]), null);
  assert.deepEqual(await drafts(), all);
});

trial('같은 논문은 DOI나, 종류와 제목으로 안다. 학술대회에서 발표한 것을 저널에 실으면 다른 논문이다', async () => {
  const added = async (p: Data) => { await report([p]); return (await drafts()).has(idOf(String(p.doi))); };
  assert.equal(await added(paper('10.1000/a', { title: 'listed  journal-paper.' })), false);
  assert.equal(await added(paper('10.1000/b', { title: { en: 'A talk', ko: '다른 제목' }, kind: 'intl-conf' })), false);
  assert.equal(await added(paper('10.1000/c', { title: { en: 'Another', ko: '발표한  논문' }, kind: 'dom-conf' })), false);
  assert.equal(await added(paper('10.1000/d', { title: 'A Talk' })), true);
  assert.equal(await added(paper('10.1000/e', { title: 'Listed Journal Paper', kind: 'intl-conf' })), true);
  // 이름이 같은 코드는 논문이 아니다. 견줄 글자가 없는 제목끼리는 같다고 보지 않는다
  await save({ id: 'c1', order: 20, kind: 'code', title: 'Code And Paper', doi: '10.5281/zenodo.1' });
  await save({ id: 'c2', order: 21, kind: 'intl-journal', title: '…', doi: '' });
  assert.deepEqual([await added(paper('10.1000/f', { title: 'Code and Paper' })), await added(paper('10.1000/g', { title: '—' }))], [true, true]);
});

trial('지운 논문은 다시 들어오지 않는다: 자동으로 더한 것도, 사람이 더해 한 번 반영했던 것도', async () => {
  await report([paper('10.1000/new')]);
  await wipe(idOf('10.1000/new'));
  await wipe('p1');
  await release([LISTED[1]!]);
  await turn(true);
  const { id } = await latest();
  assert.equal(await report([paper('10.1000/new'), paper('10.1000/listed.1'), paper('10.1000/other', { title: 'Listed Journal Paper' })]), id);
  assert.deepEqual([...(await drafts()).values()].filter(Boolean).map((p) => p!.id), ['p2']);
  assert.equal((await latest()).id, id);
});

trial('켜져 있으면 사이트에 나온 내용에 찾은 논문만 더해 새 버전을 남긴다. 고치다 만 글은 나가지 않는다', async () => {
  await turn(true);
  await save({ ...LISTED[0], title: '고치다 만 제목' });
  await save({ id: 'p3', order: 9, title: '사람이 더하는 중인 논문' });
  await db.exec(`insert into public.drafts (path, data) values ('site/main', '{"name": "고치다 만 이름"}')`);
  const was = await latest(), id = await report([paper('10.1000/one'), paper('10.1000/two', { title: { en: 'Two', ko: '둘째' }, kind: 'dom-journal' })]), its = await latest(), all = await drafts();
  assert.deepEqual([its.id, its.by, its.note], [id, '자동', '논문 추가: Paper 10.1000/one 외 1건']);
  assert.ok(its.id > was.id);
  assert.deepEqual(its.content, { ...was.content, papers: [...LISTED, all.get(idOf('10.1000/one')), all.get(idOf('10.1000/two'))] });
  // 두 번 불려도 하나다
  assert.equal(await report([paper('10.1000/one'), paper('10.1000/two')]), id);
  assert.equal((await latest()).id, id);
  // 모르는 것이 하나면 그 제목만, 한국어 제목이 있으면 한국어로 적는다
  await report([paper('10.1000/three', { title: { en: 'Three', ko: '셋째' } })]);
  assert.equal((await latest()).note, '논문 추가: 셋째');
});

trial('꺼져 있는 동안 넣어 둔 것은 켠 다음에 나온다. 그사이 고친 대로 나오고, 지운 것은 나오지 않는다', async () => {
  await report([paper('10.1000/keep'), paper('10.1000/drop')]);
  await save({ ...(await drafts()).get(idOf('10.1000/keep'))!, topics: ['otfs', 'noma'] });
  await wipe(idOf('10.1000/drop'));
  await turn(true);
  await report([paper('10.1000/keep'), paper('10.1000/drop')]);
  assert.deepEqual((await latest()).content.papers.slice(2).map((p) => [p.doi, p.topics]), [['10.1000/keep', ['otfs', 'noma']]]);
});

trial('한꺼번에 열 편보다 많으면 넣어만 두고 사람이 반영하게 한다', async () => {
  await turn(true);
  const many = Array.from({ length: 11 }, (_, i) => paper(`10.1000/many.${i}`)), { id } = await latest();
  assert.equal(await report(many), id);
  assert.deepEqual([(await latest()).id, (await drafts()).size], [id, 13]);
  await wipe(idOf('10.1000/many.0'));
  await report(many);
  assert.deepEqual([(await latest()).id > id, (await latest()).content.papers.length], [true, 12]);
});

trial('온라인에 먼저 나온 논문은 권이 정해지면 빈칸을 채운다. 적혀 있는 것과 사람이 더한 논문은 그대로 둔다', async () => {
  await turn(true);
  const early = paper('10.1000/early'), id = idOf('10.1000/early'), done = { ...early, year: 2027, volume: '16', issue: '2', pages: '100-110' };
  await report([early]);
  await save({ ...(await drafts()).get(id)!, title: '고치다 만 제목', issue: '9' });
  await report([done, { ...paper('10.1000/listed.1'), volume: '1' }]);
  const { note, content: { papers } } = await latest(), at = (list: Iterable<Data | null>) => { const p = [...list].find((x) => x?.id === id)!; return [p.title, p.year, p.volume, p.issue, p.pages]; };
  assert.deepEqual([note, at(papers), papers[0]], [`논문 수정: ${early.title}`, [early.title, 2027, '16', '2', '100-110'], LISTED[0]]);
  assert.deepEqual([at((await drafts()).values()), (await drafts()).get('p1')], [['고치다 만 제목', 2027, '16', '9', '100-110'], LISTED[0]]);
  // 다 채운 다음에 등록된 값이 달라져도 따라가지 않는다
  const last = await latest();
  await report([{ ...done, year: 2028, volume: '17', pages: '1-9' }]);
  assert.deepEqual(await latest(), last);
});

trial('반영한 것이 하나도 없으면 켜져 있어도 넣기만 한다', async () => {
  await db.exec('delete from public.versions');
  await turn(true);
  assert.equal(await report([paper('10.1000/new')]), null);
  assert.deepEqual([(await drafts()).size, await latest()], [3, undefined]);
});

// ---- 찾는 함수
const ENV = { PUBLIC_SUPABASE_URL: 'https://db.example.org', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example', CRON_SECRET: SECRET, DEPLOY_HOOK: 'https://host.example.org/hook/hook-secret', VERCEL_PROJECT_PRODUCTION_URL: 'site.example.org' };
type Answer = () => Response | Promise<Response>;
const LIVE = {
  topics: ['deep-learning', 'otfs', 'noma', 'isac'].map((id) => ({ id })),
  members: [{ name: { en: 'Gildong Hong', ko: '홍길동' } }, { name: 'Jane Doe' }, { name: { en: 'Mongryong Lee', ko: '이몽룡' } }],
  papers: [
    { id: 'p1', kind: 'intl-journal', title: 'Listed', venue: 'AEU – International Journal of Electronics and Communications', doi: '10.1000/Listed' },
    { id: 'p2', kind: 'dom-journal', title: { en: 'B', ko: '나' }, authors: { en: 'Gildong Hong, Kwonhue Choi', ko: '홍길동, 최권휴' }, venue: { en: 'The Journal of Korean Institute of Communications and Information Sciences', ko: '한국통신학회논문지' } },
    { id: 'p3', kind: 'intl-conf', title: 'C', venue: 'IEEE Vehicular Technology Conference (VTC Spring)' },
    { id: 'p4', kind: 'dom-conf', title: 'D', authors: { en: 'Mongryong Lee, Kwonhue Choi', ko: '이몽용, 최권휴' }, venue: 'IEEE Access' },
  ],
};
const HIM = { given: 'Kwonhue', family: 'Choi' };
const date = (...parts: number[]) => ({ 'date-parts': [parts] });
const work = (DOI: string, more: Data = {}) => ({ DOI, type: 'journal-article', title: [`Work ${DOI}`], author: [{ given: 'A.', family: 'Kim' }, HIM], 'container-title': ['IEEE Access'], volume: '14', page: '1-9', published: date(2026, 12, 1), created: { 'date-time': '2026-12-01T00:00:00Z' }, ...more });

let env: NodeJS.ProcessEnv, asked: { url: URL; init: RequestInit }[], logs: string, answers: Record<'live' | 'report' | 'crossref' | 'openalex' | 'site' | 'hook', Answer>, abstracts: Record<string, string>;
const json = (its: unknown, status = 200): Answer => () => Response.json(its, { status });
const found = (...items: unknown[]): Answer => json({ status: 'ok', message: { items } });
const cut: Answer = () => { throw new TypeError(`Failed to parse URL from ${ENV.DEPLOY_HOOK} ${SECRET}`); };
const which = ({ hostname, pathname }: URL) => (hostname === 'api.crossref.org' ? 'crossref' : hostname === 'api.openalex.org' ? 'openalex' : hostname === 'site.example.org' ? 'site' : hostname === 'host.example.org' ? 'hook' : pathname.endsWith('/live') ? 'live' : 'report');
beforeEach(() => {
  env = { ...process.env };
  Object.assign(process.env, ENV);
  delete process.env.SITE_URL;
  [asked, logs, abstracts] = [[], '', {}];
  answers = {
    live: json([{ content: LIVE }]), report: json(null), crossref: found(work('10.1000/listed')), site: json({ id: 1 }), hook: json({ job: { id: 'hook-secret' } }, 201),
    openalex: () => { const text = abstracts[decodeURIComponent(asked.at(-1)!.url.pathname.split('doi:')[1]!)]; return Response.json(text === undefined ? { error: 'Not found' } : { abstract_inverted_index: Object.fromEntries(text.split(' ').map((w, i) => [w, [i]])) }, { status: text === undefined ? 404 : 200 }); },
  };
  mock.timers.enable({ apis: ['Date'], now: NOW }); // 메모리 안의 DB도 setTimeout을 쓴다
  mock.method(globalThis, 'fetch', async (to: string, init: RequestInit = {}) => { const url = new URL(to); asked.push({ url, init }); return answers[which(url)](); });
  for (const k of ['log', 'info', 'warn', 'error'] as const) mock.method(console, k, (...all: unknown[]) => { logs += all.map(String).join(' ') + '\n'; });
});
afterEach(() => { mock.timers.reset(); mock.restoreAll(); process.env = env; });

/** 한 번 불러서 끝날 때까지. 대답과 기록에 비밀값이 없는지도 본다 */
const call = async (authorization: string | null = `Bearer ${SECRET}`) => {
  asked = [];
  const going = GET(new Request('https://site.example.org/api/papers', { headers: authorization === null ? {} : { authorization } }));
  let answer: Response | undefined;
  going.then((its) => { answer = its; });
  for (let i = 0; !answer && i < 500; i++) { await flush(); if (i % 20 === 19) mock.timers.tick(10_000); }
  assert.ok(answer, '끝나지 않는다');
  assert.doesNotMatch((await answer.text()) + JSON.stringify([...answer.headers]) + logs, /secret|host\.example/);
  return answer.status;
};
const times = (what: string) => asked.filter(({ url }) => which(url) === what).length;
/** DB에 알린 논문 */
const told = () => (JSON.parse(String(asked.find(({ url }) => which(url) === 'report')!.init.body)) as { papers: Data[] }).papers;
/** 이 논문들이 등록되어 있을 때 DB에 알리는 것 */
const finds = async (...items: unknown[]) => { answers.crossref = found(...items); assert.equal(await call(), 200, logs); return told(); };

test('비밀값이 다르면 아무 데도 묻지 않고 401, 환경 변수가 하나라도 없으면 503', async () => {
  for (const wrong of [null, '', SECRET, 'Bearer', 'Bearer x', `Bearer ${SECRET}x`, `Basic ${SECRET}`]) assert.deepEqual([await call(wrong), asked.length], [401, 0], String(wrong));
  for (const name of ['PUBLIC_SUPABASE_URL', 'PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'CRON_SECRET', 'DEPLOY_HOOK']) for (const v of [undefined, '']) {
    Object.assign(process.env, ENV);
    if (v === undefined) delete process.env[name]; else process.env[name] = v;
    assert.deepEqual([await call('Bearer '), await call(), asked.length], [503, 503, 0], name);
  }
});

test('찾는 곳에는 교수님의 이름과 재작년부터라는 것만 보내고, 찾은 것은 비밀값과 함께 DB에 알린다', async () => {
  assert.equal(await call(), 200);
  const { url, init } = asked.find((x) => which(x.url) === 'crossref')!;
  assert.deepEqual([url.origin + url.pathname, url.searchParams.get('query.author'), url.searchParams.get('filter'), url.searchParams.get('rows'), init.headers], ['https://api.crossref.org/works', 'Kwonhue Choi', 'from-pub-date:2024', '200', undefined]);
  assert.deepEqual([...url.searchParams.keys()].sort(), ['filter', 'query.author', 'rows', 'select']);
  const db = asked.filter((x) => x.url.hostname === 'db.example.org');
  assert.deepEqual(db.map(({ url, init }) => [url.pathname + url.search, init.method, new Headers(init.headers).get('apikey')]), [['/rest/v1/rpc/live?select=content', undefined, ENV.PUBLIC_SUPABASE_PUBLISHABLE_KEY], ['/rest/v1/rpc/report', 'POST', ENV.PUBLIC_SUPABASE_PUBLISHABLE_KEY]]);
  assert.equal((JSON.parse(String(db[1]!.init.body)) as Data).token, SECRET);
  for (const { init } of asked) assert.ok(init.signal instanceof AbortSignal);
  assert.equal(times('openalex'), 0); // 아는 논문의 초록은 읽지 않는다
});

test('저자에 교수님의 이름이 그대로 있는 저널과 학술대회 논문만 찾는다. 먼저 등록된 것부터', async () => {
  const by = (...author: unknown[]) => ({ author });
  const papers = await finds(
    work('10.1/late', { created: { 'date-time': '2026-12-20T00:00:00Z' } }),
    work('10.1/hyphen', by({ given: 'Kwon-Hue', family: 'CHOI' })), work('10.1/space', by({ given: 'Kwon Hue', family: 'Choi' })), work('10.1/turned', by({ given: 'Choi', family: 'Kwonhue' })), work('10.1/one', by({ name: 'Kwonhue Choi' })),
    work('10.1/conf', { type: 'proceedings-article' }),
    work('10.1/short', by({ given: 'K.', family: 'Choi' })), work('10.1/other', by({ given: 'Kwonhue', family: 'Choice' })), work('10.1/nobody', { author: undefined }),
    ...['posted-content', 'book-chapter', 'peer-review', 'dataset'].map((type) => work(`10.1/${type}`, { type })),
    ...['Correction to: Work', 'Corrections to “Work”', 'Author Correction: Work', 'Publisher Correction: Work', 'Corrigendum to “Work”', 'Erratum: Work', 'Retraction: Work', 'RETRACTED ARTICLE: Work', 'Expression of Concern: Work'].map((title, i) => work(`10.1/notice.${i}`, { title: [title] })),
    ...['Correction of Phase Noise', 'Retractable Antennas', 'Error Correction'].map((title, i) => work(`10.1/title.${i}`, { title: [title] })),
    work('10.1/untitled', { title: [] }), work('10.1/undated', { published: undefined }),
  );
  assert.deepEqual(papers.map((p) => p.doi), ['10.1/hyphen', '10.1/space', '10.1/turned', '10.1/one', '10.1/conf', '10.1/title.0', '10.1/title.1', '10.1/title.2', '10.1/late']);
});

test('이름의 표기와 국내인지는 목록에 있는 것을 따르고, 없으면 등록된 대로 적는다', async () => {
  const at = (name: string, more: Data = {}) => work(`10.2/${name}`, { 'container-title': [name], ...more }), conf = (name: string) => at(name, { type: 'proceedings-article' });
  const papers = await finds(
    at('AEU - International Journal of Electronics and Communications'), at('Journal of Korean Institute of Communications and Information Sciences'), at('Computers, Materials &amp;amp; Continua'),
    // 이름이 같아도 학술대회의 것은 저널이 따르지 않는다
    at('IEEE Access'), conf('2027 IEEE 105th Vehicular Technology Conference (VTC2027-Spring)'), conf('2026 14th International Conference on Green and Human Information Technology (ICGHIT)'),
    conf('ICC 2026 - IEEE International Conference on Communications'), conf('GLOBECOM 2026 - 2026 IEEE Global Communications Conference'), conf('MILCOM 2026 - 2026 IEEE Military Communications Conference (MILCOM)'), conf('IEEE INFOCOM 2026 - IEEE Conference on Computer Communications'), conf('Proceedings of the 9th Workshop on Signals'), conf('2026'),
  );
  assert.deepEqual(papers.map((p) => [p.kind, p.venue]), [
    ['intl-journal', 'AEU – International Journal of Electronics and Communications'], ['dom-journal', LIVE.papers[1]!.venue], ['intl-journal', 'Computers, Materials & Continua'],
    ['intl-journal', 'IEEE Access'], ['intl-conf', 'IEEE Vehicular Technology Conference (VTC Spring)'], ['intl-conf', 'International Conference on Green and Human Information Technology (ICGHIT)'],
    ['intl-conf', 'IEEE International Conference on Communications (ICC)'], ['intl-conf', 'IEEE Global Communications Conference (GLOBECOM)'], ['intl-conf', 'IEEE Military Communications Conference (MILCOM)'], ['intl-conf', 'IEEE Conference on Computer Communications (INFOCOM)'], ['intl-conf', 'Workshop on Signals'], ['intl-conf', '2026'],
  ]);
});

test('제목은 태그와 문자 참조를 푼다. 한국어 제목이 있으면 두 언어로 적고 국내저널로 본다', async () => {
  const [marked, korean, only] = await finds(
    work('10.3/a', { title: ['  Low&amp;amp;High <i>K</i>-User\n  <mml:math><mml:mi>α</mml:mi></mml:math> &lt;sub&gt;2&lt;/sub&gt; &#x2013; if p &lt; 0.05 &bogus; &#x110000;'] }),
    work('10.3/b', { title: ['On OTFS'], 'original-title': ['OTFS에 대하여'], author: [{ given: 'Gildong', family: 'Hong' }, HIM], 'container-title': ['Some Journal'] }), work('10.3/c', { title: ['한국어 제목'], 'original-title': [] }),
  );
  assert.equal(marked!.title, 'Low&High K-User α 2 – if p < 0.05 &bogus; &#x110000;');
  assert.deepEqual([korean!.title, korean!.kind, korean!.authors], [{ en: 'On OTFS', ko: 'OTFS에 대하여' }, 'dom-journal', { en: 'Gildong Hong, Kwonhue Choi', ko: '홍길동, 최권휴' }]);
  assert.deepEqual([only!.title, only!.kind], ['한국어 제목', 'dom-journal']);
});

test('저자의 한글 이름은 국내 논문에서, 모두 한 사람으로 알 때만 적는다', async () => {
  const of = async (more: Data, ...author: unknown[]) => (await finds(work('10.4/a', { title: ['A'], 'original-title': ['가'], author: [...author, HIM], ...more })))[0]!.authors;
  const hong = { given: 'Gildong', family: 'Hong' };
  assert.deepEqual(await of({}, hong), { en: 'Gildong Hong, Kwonhue Choi', ko: '홍길동, 최권휴' });
  assert.equal(await of({}, hong, { given: 'Jane', family: 'Doe' }), 'Gildong Hong, Jane Doe, Kwonhue Choi');
  assert.equal(await of({}, { given: 'Mongryong', family: 'Lee' }), 'Mongryong Lee, Kwonhue Choi'); // 명단과 논문의 표기가 다르다
  assert.equal(await of({ 'original-title': [] }, hong), 'Gildong Hong, Kwonhue Choi');
});

test('권이 아직 없는 저널 논문은 호와 쪽도 비운다. 연도는 실린 해, 아직이면 나온 해', async () => {
  const papers = await finds(
    work('10.5/early', { volume: undefined, issue: undefined, page: '1-1' }), work('10.5/done', { volume: '30', issue: '2', page: '100-110', 'published-print': date(2027, 2) }), work('10.5/number', { page: undefined, 'article-number': '4321' }),
    work('10.5/conf', { type: 'proceedings-article', volume: undefined, page: '1-6' }),
  );
  assert.deepEqual(papers.map((p) => [p.year, p.volume, p.issue, p.pages]), [[2026, undefined, undefined, undefined], [2027, '30', '2', '100-110'], [2026, '14', '', '4321'], [2026, '', '', '1-6']]);
});

test('주제는 제목과 초록의 낱말로 여럿까지 붙이고, 지금 없는 주제에는 붙이지 않는다', async () => {
  abstracts = { '10.6/b': 'We propose a deep neural network for NOMA', '10.6/c': 'Cognitive radio and RIS', '10.6/e(1)?x#y': 'OTFS' };
  const papers = await finds(
    work('10.6/a', { title: ['Pilot Design for OTSM-Based ISAC'] }), work('10.6/b'), work('10.6/c'), work('10.6/d', { abstract: '<jats:title>Abstract</jats:title><jats:p>ISAC with non-orthogonal multiple access</jats:p>' }), work('10.6/e(1)?x#y'), work('10.6/f'),
  );
  assert.deepEqual(papers.map((p) => p.topics), [['otfs', 'isac'], ['deep-learning', 'noma'], [], ['noma', 'isac'], ['otfs'], []]);
  assert.equal(times('openalex'), 5); // 등록된 초록이 있으면 묻지 않는다
  answers.openalex = cut;
  assert.deepEqual((await finds(work('10.6/b')))[0]!.topics, []);
});

test('갓 등록된 논문은 초록이 올라올 때까지 사흘을 기다린다', async () => {
  const at = (days: number) => ({ created: { 'date-time': new Date(NOW - days * 86_400_000).toISOString() } });
  abstracts = { '10.7/new.read': 'OTFS' };
  assert.deepEqual((await finds(work('10.7/new', at(2.9)), work('10.7/new.read', at(0.1)), work('10.7/old', at(3)), work('10.1000/LISTED', at(0.1)))).map((p) => p.doi), ['10.7/old', '10.7/new.read', '10.1000/LISTED']);
});

test('사이트에 나온 것이 DB의 버전보다 앞의 것이면 다시 만들라고 한 번 알린다', async () => {
  for (const [id, site, hooks] of [[null, { id: 1 }, 0], [2, { id: 1 }, 1], [2, { id: 2 }, 0], [2, { id: 3 }, 0], [2, {}, 1]] as const) {
    [answers.report, answers.site] = [json(id), json(site)];
    assert.deepEqual([await call(), times('hook')], [200, hooks], JSON.stringify([id, site]));
  }
  // 사이트의 번호를 읽지 못해도 알린다
  answers.site = () => new Response('<!doctype html>', { status: 403 });
  assert.deepEqual([await call(), times('site'), times('hook')], [200, 1, 1]);
  const { url, init } = asked.find((x) => which(x.url) === 'hook')!;
  assert.deepEqual([String(url), init.method, init.body], [ENV.DEPLOY_HOOK, 'POST', undefined]);
  process.env.SITE_URL = 'https://lab.example.org';
  await call();
  assert.ok(asked.some((x) => String(x.url) === 'https://lab.example.org/admin/version.json'));
});

test('대답하지 않으면 두 번 더 해 보고 502. 찾지 못했으면 DB에 알리지 않으므로 확인한 때가 그대로다', async () => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
  answers.report = json(2);
  for (const [what, n, who] of [['live', 0, 'DB'], ['crossref', 0, 'Crossref'], ['report', 3, 'DB'], ['hook', 1, '호스팅']] as const) for (const [wrong, tries] of [[cut, 3], [json({}, 429), 3], [json({}, 503), 3], [json({}, 400), 1]] as const) {
    const { [what]: right } = answers;
    answers[what] = wrong;
    logs = '';
    assert.deepEqual([await call(), times(what), times('report')], [502, tries, what === 'report' ? tries : n], `${what} ${tries}`);
    assert.match(logs, new RegExp(`^${who}: (대답이 없습니다|HTTP \\d+)\\n$`));
    answers[what] = right;
  }
  // 한 번 끊겼다가 되었다
  let n = 0;
  const { crossref } = answers;
  answers.crossref = () => (n++ ? crossref() : cut());
  assert.deepEqual([await call(), times('crossref')], [200, 2]);
});

test('답의 모양이 다르거나 교수님의 논문이 하나도 없으면 찾는 방법이 달라진 것이다', async () => {
  for (const wrong of [found(), found(work('10.8/a', { author: [{ given: 'A.', family: 'Kim' }] })), json({}), () => new Response('<html>')]) {
    answers.crossref = wrong;
    assert.deepEqual([await call(), times('report')], [502, 0]);
  }
  answers.crossref = found(work('10.8/a'));
  answers.live = json([]);
  assert.deepEqual([await call(), times('report')], [502, 0]);
});

trial('찾는 것부터 반영까지: 두 번 돌아도 한 번만 들어가고, 나온 다음에는 다시 만들지 않는다', async () => {
  await turn(true);
  let out = (await latest()).id;
  answers.live = async () => Response.json((await db.query('select content from public.live()')).rows);
  answers.report = async () => { const { token, papers } = JSON.parse(String(asked.at(-1)!.init.body)); return Response.json(await report(papers, token)); };
  answers.site = () => Response.json({ id: out });
  answers.crossref = found(work('10.1000/LISTED.1'), work('10.1000/new', { title: ['OTFS'] }));
  assert.deepEqual([await call(), times('hook')], [200, 1]);
  const its = await latest();
  assert.deepEqual([its.by, its.note, its.content.papers.length, its.content.papers[2]!.topics], ['자동', '논문 추가: OTFS', 3, ['otfs']]);
  assert.deepEqual([await call(), times('hook'), (await latest()).id], [200, 1, its.id]); // 아직 나오지 않았다
  out = its.id;
  assert.deepEqual([await call(), times('hook'), (await latest()).id], [200, 0, its.id]);
});

// ---- 수정 화면
test('자동으로 추가한 논문만 최근 것부터 나오고, 방문자 화면에 아직 없는 것을 안다', () => {
  const at = ['2026-12-01T20:00:00Z', '2026-12-05T20:00:00Z'] as const, papers = [{ id: 'a', auto: at[0] }, { id: 'b' }, { id: 'c', auto: at[1] }, { id: 'd', auto: at[1] }, { id: 'e', auto: '' }];
  assert.deepEqual(autos(papers, [{ id: 'a' }, { id: 'c' }]).map((x) => [x.paper.id, x.at, x.left]), [['d', at[1], true], ['c', at[1], false], ['a', at[0], false]]);
  assert.deepEqual([autos([]), autos([{ id: 'a', auto: at[0] }]).map((x) => x.left)], [[], [true]]);
});

test('자동 추가 화면: 켜져 있는지, 마지막으로 확인한 때, 자동으로 추가한 논문이 나온다', () => {
  const at = '2026-12-31T20:05:00Z', papers = [{ id: 'a', order: 1, title: '논문', venue: 'IEEE Access', topics: ['t', 'gone'], auto: at }, { id: 'b', order: 2, title: '사람이 더한 논문' }, { id: 'c', order: 3, title: 'Paper', topics: [], auto: at }];
  const draw = (auto: Auto | null, list: typeof papers = papers) => {
    const value = { store: {}, content: { papers: list, topics: [{ id: 't', name: '주제' }] } } as unknown as Editing, state = { auto, live: { content: { papers: [{ id: 'a' }] }, at } } as unknown as State;
    const html = renderToStaticMarkup(createElement(Edit, { value }, createElement(AutoPapers, { state, back() {}, open() {} })));
    return [/aria-checked="(\w+)"/.exec(html)?.[1], html.replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]*>/g, '|').split('|').map((x) => x.trim()).filter(Boolean).slice(1)];
  };
  mock.timers.setTime(Date.parse(at) + 3 * 86_400_000);
  const [last, when1] = ['매일 새벽에 확인, 마지막 ' + when(at), day(at)], rest = ['국내 학술대회는 직접 추가', '자동으로 추가한 논문'];
  assert.deepEqual(draw({ on: true, at }), ['true', ['켜짐', '찾은 논문을 바로 사이트에 반영', last, ...rest, '2', 'Paper', `${when1} · 주제 없음`, '반영 전', '논문', `${when1} · IEEE Access · 주제`]]);
  mock.timers.tick(1);
  assert.deepEqual(draw({ on: false, at }, []), ['false', ['꺼짐', '찾은 논문을 확인하고 직접 반영', last, rest[0], '그 뒤로 확인하지 못했습니다.', rest[1], '0', '아직 없음']]);
  assert.deepEqual(draw({ on: false, at: null }, []), ['false', ['꺼짐', '찾은 논문을 확인하고 직접 반영', '매일 새벽에 확인', ...rest, '0', '아직 없음']]);
  assert.deepEqual(draw(null, [])[0], 'false');
});
