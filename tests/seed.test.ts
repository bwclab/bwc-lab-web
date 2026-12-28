// tools/seed.mjs가 만든 SQL을 돌린 DB에서 다시 모은 내용이 content/나 받아 둔 폴더와 같은지 본다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { prepare } from '../src/lab/prepare.ts';
import type { RawContent } from '../src/lab/types.ts';
import { open } from './supabase.ts';

const ONES = ['site', 'professor', 'about', 'recruitment', 'contact'] as const, LISTS = ['topics', 'papers', 'members'] as const;
type Item = { id: string; order: number };

test('첫 내용: 초안과 첫 버전이 content/와 같고, 두 번째는 그만둔다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-')), file = path.join(dir, 'seed.sql');
  execFileSync(process.execPath, ['tools/seed.mjs', file]);
  const sql = fs.readFileSync(file, 'utf8');
  fs.rmSync(dir, { recursive: true });
  const raw = Object.fromEntries([...ONES, ...LISTS].map((name) => [name, JSON.parse(fs.readFileSync(`content/${name}.json`, 'utf8'))])) as unknown as RawContent;

  const db = await open();
  await db.exec(sql);
  const all = async () => [(await db.query<{ path: string; data: Item }>('select * from public.drafts order by path')).rows, (await db.query<{ by: string; note: string; content: Record<string, unknown> }>('select * from public.versions')).rows] as const;
  const [drafts, versions] = await all();

  // 순서만 더해졌다
  const of = (list: string) => drafts.filter((d) => d.path.startsWith(list + '/')).map((d) => d.data).sort((a, b) => a.order - b.order);
  const saved = Object.fromEntries([...ONES.map((name) => [name, drafts.find((d) => d.path === `site/${name === 'site' ? 'main' : name}`)?.data]), ...LISTS.map((list) => [list, of(list)])]);
  for (const list of LISTS) assert.deepEqual(saved[list].map((x: Item) => x.order), raw[list]!.map((_, i) => i + 1), list);
  const plain = { ...saved, ...Object.fromEntries(LISTS.map((list) => [list, saved[list].map(({ order, ...rest }: Item) => rest)])) } as unknown as RawContent;
  assert.deepEqual(plain, raw);
  assert.deepEqual(prepare(saved as unknown as RawContent), prepare(raw));
  assert.equal(drafts.length, ONES.length + LISTS.reduce((n, list) => n + raw[list]!.length, 0));

  assert.deepEqual(versions.map(({ by, note, content }) => ({ by, note, content })), [{ by: '', note: '처음 내용', content: saved }]);

  await assert.rejects(db.exec(sql), /이미 내용이 있어/);
  assert.deepEqual(await all(), [drafts, versions]);
  // 버전만, 또는 초안만 남아 있어도 넣지 않는다
  for (const [gone, left] of [['drafts', 'versions'], ['versions', 'drafts']]) {
    await db.exec(`begin; delete from public.${gone}`);
    await assert.rejects(db.exec(sql), /이미 내용이 있어/, left);
    await db.exec('rollback');
  }
  await db.close();
});

test('받아 둔 폴더의 내용으로 만들면 적힌 차례(order)까지 그대로다', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-')), file = path.join(dir, 'seed.sql');
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const content = { site: { name: '가' }, professor: { photo: { src: 'photos/a.png' } }, about: {}, recruitment: {}, contact: { map: { lat: 35.8301 } }, topics: [{ id: 't2', order: 2 }, { id: 't1', order: 5 }], papers: [], members: [{ id: 'm1', order: 1 }, { id: 'm2', order: 1 }] };
  for (const [name, v] of Object.entries(content)) fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(v));
  fs.writeFileSync(path.join(dir, 'version.json'), '{"id": 7}');
  execFileSync(process.execPath, ['tools/seed.mjs', file, dir]);
  const db = await open();
  await db.exec(fs.readFileSync(file, 'utf8'));
  assert.deepEqual((await db.query('select id, content from public.versions')).rows, [{ id: 1, content }]);
  assert.deepEqual((await db.query("select data from public.drafts where path = 'topics/t1'")).rows, [{ data: { id: 't1', order: 5 } }]);
  await db.close();
});
