// 표의 권한. 사람마다 할 수 있는 일을 실제 migration으로 확인한다.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { PGlite } from '@electric-sql/pglite';
import { REFUSED } from '../src/admin/login.ts';
import { open } from './supabase.ts';

/** 권한이 있는 사람 하나와 없는 사람들. [auth.identities의 줄, 토큰의 이메일] */
const PEOPLE = {
  editor: [{ provider: 'google', email: 'Editor@Example.org', email_verified: true }, 'editor@example.org'],
  stranger: [{ provider: 'google', email: 'stranger@example.org', email_verified: true }, 'stranger@example.org'],
  notGoogle: [{ provider: 'email', email: 'editor@example.org', email_verified: true }, 'editor@example.org'],
  unverified: [{ provider: 'google', email: 'editor@example.org', email_verified: false }, 'editor@example.org'],
  tokenOnly: [{ provider: 'google', email: 'other@example.org', email_verified: true }, 'editor@example.org'],
  removed: [{ provider: 'google', email: 'removed@example.org', email_verified: true }, 'removed@example.org'],
} as const;
type Who = keyof typeof PEOPLE | 'anon';
const OUTSIDERS = Object.keys(PEOPLE).filter((who) => who !== 'editor') as Who[];
const idOf = (who: Who) => `00000000-0000-0000-0000-00000000000${Object.keys(PEOPLE).indexOf(who)}`;

let db: PGlite;
before(async () => {
  db = await open();
  await db.exec(`insert into public.editors (email) values ('editor@example.org'), ('second@example.org'), ('removed@example.org');
    insert into public.drafts (path, data) values ('site/main', '{}'), ('papers/p01', '{"id": "p01"}');
    insert into public.versions (by, content) values ('', '{}');
    insert into storage.buckets (id, name) values ('other', 'other');
    insert into storage.objects (bucket_id, name) values ('photos', 'a.png'), ('other', 'a.png');
    insert into realtime.messages (topic) values ('x');`);
  for (const [who, [{ provider, ...data }]] of Object.entries(PEOPLE)) await db.query('insert into auth.identities (user_id, provider, identity_data) values ($1, $2, $3)', [idOf(who as Who), provider, data]);
});
after(() => db.close());

/** 이 사람으로 한 문장을 돌린 결과: 보이거나 바뀐 줄의 수(rows를 주면 줄 그대로), 또는 오류의 코드. 끝나면 되돌린다 */
const run = async (who: Who, sql: string, rows = false) => {
  let out: number | string | unknown[] = '';
  await db.transaction(async (tx) => {
    const claims = who === 'anon' ? { role: 'anon' } : { role: 'authenticated', sub: idOf(who), email: PEOPLE[who][1], user_metadata: { email: PEOPLE[who][1], email_verified: true } };
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await tx.exec(`set local role ${claims.role}`);
    try {
      const its = await tx.query(sql);
      out = rows ? its.rows : its.affectedRows || its.rows.length;
    } catch (e) { out = (e as { code: string }).code; }
    await tx.rollback();
  });
  return out;
};
const DENIED = '42501';
/** [문장, 권한이 있는 사람의 결과, 로그인했지만 권한이 없는 사람의 결과]. 로그인하지 않은 사람은 표에 손댈 수 없다 */
const TABLES: [sql: string, editor: number | string, outsider: number | string][] = [
  ['select * from public.editors', 2, 0],
  ["insert into public.editors (email) values ('new@example.org')", DENIED, DENIED],
  ["update public.editors set name = 'x'", DENIED, DENIED],
  ['delete from public.editors', DENIED, DENIED],
  ['truncate public.editors', DENIED, DENIED],
  ['select * from public.drafts', 2, 0],
  [`insert into public.drafts (path, data) values ('papers/p02', '{"id": "p02"}')`, 1, DENIED],
  [`insert into public.drafts (path, data) values ('papers/p01', '{"id": "p01", "year": 2026}') on conflict (path) do update set path = excluded.path, data = excluded.data`, 1, DENIED],
  [`insert into public.drafts (path, data, sender, turn) values ('papers/p01', '{"id": "p01"}', '00000000-0000-0000-0000-00000000000a', 1) on conflict (path) do update set path = excluded.path, data = excluded.data, sender = excluded.sender, turn = excluded.turn`, 1, DENIED],
  [`update public.drafts set data = '{"id": "p01", "title": "x"}' where path = 'papers/p01'`, 1, 0],
  ["update public.drafts set data = null where path = 'papers/p01'", 1, 0],
  // 자리를 바꾸면 있던 자리에 아무것도 남지 않는다
  [`update public.drafts set path = 'papers/p02', data = '{"id": "p02"}' where path = 'papers/p01'`, '23514', 0],
  ["update public.drafts set path = 'topics/x', data = null where path = 'site/main'", '23514', 0],
  ["update public.drafts set path = 'site/about' where path = 'site/main'", '23514', 0],
  ["update public.drafts set path = 'papers/p02' where path = 'papers/p01'", '23514', 0],
  [`insert into public.drafts (path, data) values ('papers/p01', null), ('papers/p02', '{"id": "p02"}') on conflict (path) do update set path = excluded.path, data = excluded.data`, 2, DENIED],
  ['delete from public.drafts', DENIED, DENIED],
  ['truncate public.drafts', DENIED, DENIED],
  ['select * from public.versions', 1, 0],
  [`insert into public.versions (note, content) values ('x', '{}')`, 1, DENIED],
  [`insert into public.versions (at, content) values ('2000-01-01', '{}')`, DENIED, DENIED],
  [`insert into public.versions (by, content) values ('second@example.org', '{}')`, DENIED, DENIED],
  ["update public.versions set note = 'x'", DENIED, DENIED],
  ['delete from public.versions', DENIED, DENIED],
  ['truncate public.versions', DENIED, DENIED],
  ["select nextval('public.versions_id_seq')", DENIED, DENIED],
  [`select private.only_editors('{}')`, DENIED, DENIED],
  ['select * from public.auto', 1, 0],
  ['update public.auto set enabled = true where id = 1', 1, 0],
  ["update public.auto set checked_at = '2000-01-01' where id = 1", DENIED, DENIED],
  ['update public.auto set enabled = true, id = 1 where id = 1', DENIED, DENIED],
  ['insert into public.auto (enabled) values (true)', DENIED, DENIED],
  ['delete from public.auto', DENIED, DENIED],
  ['truncate public.auto', DENIED, DENIED],
  // 찾은 논문은 로그인하지 않은 함수(api/papers.ts)가 비밀값으로 알린다. 비밀값의 해시는 아무도 읽지 못한다
  [`select public.report('x', '[]')`, DENIED, DENIED],
  ['select * from private.reporters', DENIED, DENIED],
];
/** 사진과 채널의 표에는 Supabase가 모두에게 권한을 주므로 정책이 막는다. 로그인하지 않은 사람도 권한이 없는 사람과 같다 */
const SERVICES: typeof TABLES = [
  ['select * from storage.objects', 1, 0],
  ["insert into storage.objects (bucket_id, name) values ('photos', 'b.png')", 1, DENIED],
  ["insert into storage.objects (bucket_id, name) values ('other', 'b.png')", DENIED, DENIED],
  ["update storage.objects set name = 'c.png'", 0, 0],
  ['delete from storage.objects', 0, 0],
  ['select * from storage.buckets', 0, 0],
  ['select * from realtime.messages', 1, 0],
  ["insert into realtime.messages (topic) values ('x')", DENIED, DENIED],
];

test('명단에 있는 구글 계정만 읽고 고친다', async () => {
  await db.exec("delete from public.editors where email = 'removed@example.org'");
  for (const [sql, editor, outsider] of [...TABLES, ...SERVICES]) {
    assert.equal(await run('editor', sql), editor, `editor: ${sql}`);
    for (const who of OUTSIDERS) assert.equal(await run(who, sql), outsider, `${who}: ${sql}`);
  }
});

test('로그인하지 않으면 아무것도 되지 않는다', async () => {
  for (const [sql] of TABLES) assert.equal(await run('anon', sql), DENIED, sql);
  for (const [sql, , outsider] of SERVICES) assert.equal(await run('anon', sql), outsider, sql);
  assert.equal(await run('anon', 'select private.editor()'), DENIED);
});

test('로그인하지 않은 사람은 가장 최근 버전의 번호와 내용, 그 내용이 쓰는 사진만 읽는다', async () => {
  const LIVE = 'select * from public.live()', PHOTOS = 'select name from storage.objects order by name';
  const photos = (...names: string[]) => names.map((name) => ({ name }));
  const add = async (content: object) => (await db.query<{ id: number }>("insert into public.versions (by, note, content) values ('editor@example.org', '비밀', $1) returning id", [JSON.stringify(content)])).rows[0]!.id;
  await db.exec("insert into storage.objects (bucket_id, name) select 'photos', x || '.png' from unnest(array['b', 'c', 'd', 'e', 'f']) x; insert into storage.objects (bucket_id, name) values ('other', 'b.png')");
  const everyone = async (live: unknown[], ...names: string[]) => {
    assert.deepEqual([await run('anon', LIVE, true), await run('anon', PHOTOS, true)], [live, photos(...names)]);
    // 로그인하면 권한이 있어야 읽는다. 권한이 있는 사람은 버전의 표를 읽는다
    for (const who of OUTSIDERS) assert.deepEqual([await run(who, LIVE), await run(who, PHOTOS)], [DENIED, 0], who);
    assert.deepEqual([await run('editor', LIVE), await run('editor', PHOTOS)], [DENIED, 6]);
  };

  const first = { professor: { photo: { src: 'photos/a.png' } }, topics: [{ id: 't', figure: { src: 'photos/b.png' } }] };
  await everyone([{ id: await add(first), content: first }], 'a.png', 'b.png');
  // 로고의 다크 그림도 쓰는 것이다. 그림을 적는 칸이 아닌 곳의 글과 다른 폴더의 것은 아니다
  const second = { site: { logo: { ko: { src: 'content/images/f.png', dark: 'photos/c.png' } } }, members: [{ id: 'm', photo: { src: 'photos/d.png', alt: 'photos/e.png' } }], papers: [{ title: 'photos/f.png' }] };
  await everyone([{ id: await add(second), content: second }], 'c.png', 'd.png');
  await everyone([{ id: await add({}), content: {} }]);
  // 가장 최근 것은 번호로 정한다. 시각은 같거나 앞설 수 있다
  await db.exec("update public.versions set at = '2100-01-01' where id = (select min(id) from public.versions)");
  await everyone([{ id: (await db.query<{ id: number }>('select max(id) as id from public.versions')).rows[0]!.id, content: {} }]);

  for (const sql of ["update storage.objects set name = 'x.png'", 'delete from storage.objects']) assert.equal(await run('anon', sql), 0, sql);
  assert.equal(await run('anon', 'select private.live_photos()'), DENIED);
  // 줄마다가 아니라 한 문장마다 한 번만 계산한다
  const plan = JSON.stringify(await run('anon', 'explain select name from storage.objects', true));
  assert.match(plan, /InitPlan/);
  assert.doesNotMatch(plan, /live_photos\(\)\)::text\[\]|SubPlan/);

  await db.exec("begin; delete from public.versions");
  await db.exec('set local role anon');
  assert.deepEqual([(await db.query(LIVE)).rows, (await db.query(PHOTOS)).rows], [[], []]);
  await db.exec("rollback; delete from public.versions where note = '비밀'; delete from storage.objects where name not in ('a.png') or (bucket_id = 'other' and name <> 'a.png')");
});

test('명단에서 빼면 같은 로그인으로도 바로 막힌다', async () => {
  assert.equal(await run('editor', 'select * from public.drafts'), 2);
  await db.exec("delete from public.editors where email = 'editor@example.org'");
  assert.equal(await run('editor', 'select * from public.drafts'), 0);
  await db.exec("insert into public.editors (email) values ('editor@example.org')");
});

/** 소유자가 아닌 역할이 가진 권한의 전부. [무엇, 역할, 할 수 있는 일] */
const RIGHTS = [
  ['auto', 'authenticated', 'SELECT'], ['auto.enabled', 'authenticated', 'UPDATE'],
  ['drafts', 'authenticated', 'INSERT'], ['drafts', 'authenticated', 'SELECT'], ['drafts', 'authenticated', 'UPDATE'],
  ['editor()', 'authenticated', 'EXECUTE'],
  ['editors', 'authenticated', 'SELECT'],
  ['live()', 'anon', 'EXECUTE'], ['live_photos()', 'anon', 'EXECUTE'],
  ['only_editors()', 'supabase_auth_admin', 'EXECUTE'],
  ['private', 'authenticated', 'USAGE'], ['private', 'supabase_auth_admin', 'USAGE'],
  ['report()', 'anon', 'EXECUTE'],
  ['versions', 'authenticated', 'SELECT'],
  ['versions.content', 'authenticated', 'INSERT'], ['versions.note', 'authenticated', 'INSERT'],
];
test('역할마다 가진 권한은 적어 둔 것뿐이다. 새 표를 자동으로 드러내는 프로젝트에서도, 아닌 곳에서도', async () => {
  const rights = async (its: PGlite) => (await its.query<{ what: string; who: string; can: string }>(`
    select what, case a.grantee when 0 then 'public' else a.grantee::regrole::text end as who, a.privilege_type as can from (
      select relname::text as what, relowner as owner, coalesce(relacl, acldefault(case relkind when 'S' then 's' else 'r' end::"char", relowner)) as acl from pg_class where relnamespace in ('public'::regnamespace, 'private'::regnamespace) and relkind in ('r', 'v', 'm', 'S')
      union all select c.relname || '.' || t.attname, c.relowner, t.attacl from pg_attribute t join pg_class c on c.oid = t.attrelid where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
      union all select proname || '()', proowner, coalesce(proacl, acldefault('f', proowner)) from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
      union all select nspname::text, nspowner, coalesce(nspacl, acldefault('n', nspowner)) from pg_namespace where nspname = 'private'
    ) its cross join aclexplode(acl) a where a.grantee <> owner order by what collate "C", who, can`)).rows.map(({ what, who, can }) => [what, who, can]);
  const other = await open(false);
  assert.deepEqual(await rights(db), RIGHTS);
  assert.deepEqual(await rights(other), RIGHTS);
  await other.close();
});

test('알리는 것은 초안과 버전의 더하기와 고치기뿐이다', async () => {
  assert.deepEqual((await db.query('select schemaname, tablename from pg_publication_tables order by 2')).rows, ['drafts', 'versions'].map((tablename) => ({ schemaname: 'public', tablename })));
  // 줄을 지운 것은 정책을 거치지 않고 알려진다
  assert.deepEqual((await db.query('select pubname, puballtables, pubinsert, pubupdate, pubdelete, pubtruncate from pg_publication')).rows, [{ pubname: 'supabase_realtime', puballtables: false, pubinsert: true, pubupdate: true, pubdelete: false, pubtruncate: false }]);
});

test('버전의 시각과 사람, 초안의 시각은 서버가 적는다', async () => {
  await db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: idOf('editor') })]);
    await tx.exec('set local role authenticated');
    const { rows: [version] } = await tx.query<{ by: string; now: boolean }>(`insert into public.versions (note, content) values ('', '{}') returning by, at = now() as now`);
    assert.deepEqual(version, { by: 'editor@example.org', now: true });
    for (const sql of [`insert into public.drafts (path, data, updated_at) values ('topics/t1', '{"id": "t1"}', '2000-01-01')`, `update public.drafts set updated_at = '2000-01-01' where path = 'topics/t1'`]) {
      assert.deepEqual((await tx.query(`${sql} returning updated_at >= now() as now`)).rows, [{ now: true }]);
    }
    // 한 트랜잭션에서 다시 고쳐도 시각이 커진다. 안쪽의 select는 고치기 전의 줄을 본다
    await new Promise((done) => setTimeout(done, 20));
    const again = await tx.query(`update public.drafts set data = data where path = 'topics/t1' returning updated_at > (select updated_at from public.drafts where path = 'topics/t1') as later`);
    assert.deepEqual(again.rows, [{ later: true }]);
    await tx.rollback();
  });
});

test('한 브라우저가 보낸 것은 보낸 차례가 이기고, 다른 브라우저끼리는 나중에 닿은 것이 남는다', async () => {
  const [A, B] = ['a', 'b'].map((x) => `00000000-0000-0000-0000-00000000000${x}`) as [string, string];
  /** 수정 화면이 보내는 문장. 적힌 줄을 돌려준다. sender가 없으면 두 열이 없는 예전 화면의 것이다 */
  const send = async (sender: string | null, turn: number | null, ...items: [id: string, title: string | null][]) => {
    const keys = sender === null && turn === null ? ['path', 'data'] : ['path', 'data', 'sender', 'turn'];
    const rows = items.map(([id, title]) => ({ path: 'topics/' + id, data: title === null ? null : { id, title }, sender, turn }));
    const { rows: done } = await db.query<{ path: string }>(`insert into public.drafts (${keys}) select ${keys} from jsonb_to_recordset($1) as its (path text, data jsonb, sender uuid, turn bigint) on conflict (path) do update set ${keys.map((k) => `${k} = excluded.${k}`)} returning path`, [JSON.stringify(rows)]);
    return done.map(({ path }) => path.slice(7));
  };
  const now = async (id: string) => (await db.query<{ title: string | null; at: string }>("select data ->> 'title' as title, updated_at::text as at from public.drafts where path = $1", ['topics/' + id])).rows[0]!;
  const is = async (id: string, title: string | null) => assert.equal((await now(id)).title, title);

  // 차례대로. 같은 차례는 한 번 더 적힌다
  for (const [turn, title] of [[1, '하나'], [2, '둘'], [2, '둘째']] as const) { assert.deepEqual(await send(A, turn, ['q1', title]), ['q1']); await is('q1', title); }
  // 거꾸로. 시각도 그대로다
  const before = await now('q1');
  assert.deepEqual(await send(A, 1, ['q1', '늦음']), []);
  assert.deepEqual(await now('q1'), before);
  // 처음 더한 것이 늦었다
  await send(A, 5, ['q2', '다섯']);
  assert.deepEqual(await send(A, 4, ['q2', '넷']), []);
  await is('q2', '다섯');
  // 여러 줄 가운데 한 줄만 늦었다
  assert.deepEqual(await send(A, 3, ['q1', '셋'], ['q2', '셋'], ['q3', '셋']), ['q1', 'q3']);
  await is('q1', '셋');
  await is('q2', '다섯');
  // 지우기와 되살리기
  assert.deepEqual([await send(A, 7, ['q2', null]), await send(A, 6, ['q2', '여섯'])], [['q2'], []]);
  await is('q2', null);
  assert.deepEqual([await send(A, 9, ['q2', '아홉']), await send(A, 8, ['q2', null])], [['q2'], []]);
  await is('q2', '아홉');
  // 차례는 보낸 때(ms)다
  const at = Date.UTC(2026, 11, 28);
  assert.deepEqual([await send(A, at + 1, ['q3', '뒤']), await send(A, at, ['q3', '앞'])], [['q3'], []]);
  await is('q3', '뒤');
  // 다른 브라우저
  assert.deepEqual(await send(B, 1, ['q2', '다른 브라우저']), ['q2']);
  assert.deepEqual(await send(A, 2, ['q2', '먼저 브라우저']), ['q2']);
  await is('q2', '먼저 브라우저');
  // 두 열이 없는 것과 비어 있는 것
  assert.deepEqual(await send(null, null, ['q2', '예전 화면'], ['q4', '예전 화면']), ['q2', 'q4']);
  await is('q2', '예전 화면');
  assert.deepEqual([await send(null, null, ['q4', '또']), await send(A, 1, ['q4', '새 화면'])], [['q4'], ['q4']]);
  await db.exec(`update public.drafts set data = '{"id": "q4", "title": "대시보드"}' where path = 'topics/q4'`);
  await is('q4', '대시보드');
  assert.deepEqual(await send(A, 2, ['q4', '이어서']), ['q4']);
  await db.exec("delete from public.drafts where path like 'topics/q_'");
});

test('초안의 자리와 내용', async () => {
  const save = (path: string, data: unknown) => db.query('insert into public.drafts (path, data) values ($1, $2) on conflict (path) do update set data = excluded.data', [path, JSON.stringify(data)]);
  const long = 'a'.repeat(40);
  for (const path of ['main', 'professor', 'about', 'recruitment', 'contact']) await save('site/' + path, { name: 'x' });
  for (const list of ['topics', 'papers', 'members']) for (const id of ['otfs', 'deep-learning', long]) await save(`${list}/${id}`, { id, order: 1 });
  await save('papers/p01', { id: 'p01', title: 'a'.repeat(199_000) });
  // 지운 항목은 비우고, 다시 적으면 살아난다. 연구실 정보처럼 하나뿐인 것은 비울 수 없다
  await db.exec("update public.drafts set data = null where path in ('papers/p01', 'topics/otfs')");
  await save('papers/p01', { id: 'p01' });
  await assert.rejects(db.exec("update public.drafts set data = null where path = 'site/main'"), { code: '23514' });
  const wrong: [string, unknown][] = [
    ['', {}], ['site', {}], ['site/other', {}], ['versions/v1', { id: 'v1' }], ['papers/', { id: '' }], ['papers/P01', { id: 'P01' }], ['papers/a/b', { id: 'a/b' }], ['papers/p01\n', { id: 'p01\n' }], ['/papers/p01', { id: 'p01' }], [`papers/${long}a`, { id: long + 'a' }],
    ['papers/p01', { id: 'p02' }], ['papers/p01', {}], ['papers/p01', { id: null }], ['papers/1', { id: 1 }],
    ['papers/p01', []], ['papers/p01', null], ['site/main', 'x'], ['site/main', null],
    ['papers/p01', { id: 'p01', title: 'a'.repeat(200_000) }], ['papers/p01', { id: 'p01', title: '가'.repeat(67_000) }],
  ];
  for (const [path, data] of wrong) await assert.rejects(save(path, data), { code: '23514' }, `${path} ${JSON.stringify(data).slice(0, 40)}`);
});

test('버전의 내용은 객체다', async () => {
  for (const content of ['[]', '"x"', 'null', null]) await assert.rejects(db.query('insert into public.versions (by, content) values ($1, $2)', ['', content]), { code: content ? '23514' : '23502' }, String(content));
});

test('명단의 이메일은 소문자이고 빈칸이 없다', async () => {
  for (const email of ['Editor@example.org', ' editor@example.org', 'editor@example.org ', 'editor@example.org\n', 'editor', '']) await assert.rejects(db.query('insert into public.editors (email) values ($1)', [email]), { code: '23514' }, email);
});

test('hook: 명단에 없는 이메일은 계정을 만들지 않고, 돌려주는 글에 이메일이 없다', async () => {
  await db.exec('set role supabase_auth_admin');
  const answer = async (user: object) => (await db.query<{ its: { error?: { message: string } } }>('select private.only_editors($1) as its', [JSON.stringify({ metadata: {}, user })])).rows[0]!.its;
  assert.deepEqual(await answer({ email: 'Editor@Example.org' }), {});
  for (const user of [{ email: 'stranger@example.org' }, { email: '' }, { phone: '010' }]) assert.deepEqual(await answer(user), { error: { http_code: 403, message: REFUSED } });
  await db.exec('reset role');
});

test('사진은 공개하지 않고, 정한 종류와 크기만 받는다', async () => {
  assert.deepEqual((await db.query("select * from storage.buckets where id <> 'other'")).rows, [{ id: 'photos', name: 'photos', public: false, file_size_limit: 10 * 1024 * 1024, allowed_mime_types: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'] }]);
});
