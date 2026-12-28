// 사이트에 반영된 내용과 사진을 폴더 하나로 받아 둔다. DB에는 자동 백업이 없으므로 이것이 백업이다. DB의 주소와 키는 .env나 환경 변수에서 읽는다.
//   node tools/pull.mjs <폴더>
// 폴더에 있던 다른 파일은 지우지 않는다. 받아 둔 폴더로 CONTENT=<폴더> npm run build를 하면 DB 없이 같은 사이트가 나온다.
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { dbOf, pull } from '../src/lab/pull.ts';

const [to] = process.argv.slice(2);
if (!to) throw new Error('받을 폴더를 적으세요: node tools/pull.mjs <폴더>');
const db = dbOf(loadEnv('production', fileURLToPath(new URL('..', import.meta.url)), 'PUBLIC_'));
if (!db) throw new Error('.env나 환경 변수에 PUBLIC_SUPABASE_URL과 PUBLIC_SUPABASE_PUBLISHABLE_KEY를 적으세요.');

const { id, missing } = await pull(to, db);
for (const src of missing) console.warn(`저장소에 없음: ${src}`);
console.log(`${to}: 버전 ${id}`);
