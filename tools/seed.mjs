// content/*.json이나 받아 둔 폴더(tools/pull.mjs)의 내용으로 빈 DB에 넣을 첫 내용의 SQL을 만든다. DB에는 접속하지 않는다.
//   node tools/seed.mjs <파일> [폴더]
// 한 문장이어서 중간에 실패하면 아무것도 남지 않고, 이미 내용이 있는 DB에서는 그만둔다.
import fs from 'node:fs';
import path from 'node:path';

const [file, dir = path.join(import.meta.dirname, '../content')] = process.argv.slice(2);
if (!file) throw new Error('SQL을 쓸 파일을 적으세요: node tools/seed.mjs <파일> [폴더]');

const ONES = ['site', 'professor', 'about', 'recruitment', 'contact'], LISTS = ['topics', 'papers', 'members'];
const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
/** 받아 둔 내용에는 차례(order)가 이미 있다 */
const lab = Object.fromEntries([...ONES.map((name) => [name, read(name)]), ...LISTS.map((name) => [name, read(name).map((x, i) => ({ ...x, order: x.order ?? i + 1 }))])]);

// 한 줄에 항목 하나씩
const list = (items) => `[\n${items.map((x) => JSON.stringify(x)).join(',\n')}\n]`;
const json = `{\n${Object.entries(lab).map(([name, v]) => `${JSON.stringify(name)}: ${Array.isArray(v) ? list(v) : JSON.stringify(v)}`).join(',\n')}\n}`;
const names = (all) => all.map((x) => `'${x}'`).join(', ');
if (/\$(seed|json)\$/.test(json)) throw new Error('내용에 $seed$나 $json$이 있어 SQL에 담을 수 없습니다.');

fs.writeFileSync(file, `do $seed$
declare
  lab jsonb := $json$${json}$json$;
begin
  if exists (select from public.drafts) or exists (select from public.versions) then
    raise exception '이미 내용이 있어 넣지 않았습니다.';
  end if;
  insert into public.drafts (path, data)
    select case name when 'site' then 'site/main' else 'site/' || name end, lab -> name from unnest(array[${names(ONES)}]) name
    union all
    select name || '/' || (item ->> 'id'), item from unnest(array[${names(LISTS)}]) name, jsonb_array_elements(lab -> name) item;
  insert into public.versions (by, note, content) values ('', '처음 내용', lab);
end
$seed$;
`);
console.log(`${file}: 초안 ${ONES.length + LISTS.reduce((n, name) => n + lab[name].length, 0)}개와 첫 버전`);
