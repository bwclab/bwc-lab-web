// 사이트에 반영된 내용(DB의 가장 최근 버전)과 그 내용이 쓰는 사진을 폴더 하나로 받는다. 빌드(astro.config.mjs)와 tools/pull.mjs가 쓴다.
// 다 받지 못하면 던진다. 옛 내용으로 대신하지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { FILES } from './load.ts';
import { PHOTO } from './rules.ts';

export interface Db { url: string; key: string }

/** 환경 변수에 적힌 DB의 주소와 키. 둘 다 없으면 null. 브라우저에 나가므로 공개해도 되는 것인지 확인한다. 값은 오류에 적지 않는다: 비밀 키일 수 있다 */
export const dbOf = ({ PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key }: Record<string, string | undefined>): Db | null => {
  if (!url && !key) return null;
  if (!url || !key) throw new Error(`PUBLIC_SUPABASE_URL과 PUBLIC_SUPABASE_PUBLISHABLE_KEY는 함께 적거나 둘 다 비웁니다. 없는 것: ${url ? 'PUBLIC_SUPABASE_PUBLISHABLE_KEY' : 'PUBLIC_SUPABASE_URL'}`);
  if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/.test(url)) throw new Error('PUBLIC_SUPABASE_URL에는 프로젝트의 주소만 적습니다(https://example.supabase.co). 뒤에 경로를 붙이지 않고, DB에 접속하는 주소는 쓰지 않습니다.');
  // 값 전체가 공개 키 하나여야 한다. 뒤에 다른 키가 이어져 있으면 그것까지 브라우저에 나간다
  if (!/^sb_publishable_(?!.*sb_(secret|publishable)_)[A-Za-z0-9_-]+$/.test(key)) throw new Error('PUBLIC_SUPABASE_PUBLISHABLE_KEY에는 공개해도 되는 키(sb_publishable_…) 하나만 적습니다. 예전 방식의 키(anon, service_role)는 받지 않습니다. 비밀 키(sb_secret_…, service_role)를 적었다면 지우고, 이미 배포했다면 Supabase에서 그 키를 폐기하세요.');
  return { url, key };
};

/** ms. waits: 다시 하기 전에 쉬는 시간들. ask, photo: 내용과 사진의 대답을 기다리는 시간 */
const PATIENCE = { waits: [1000, 2000, 4000], ask: 15_000, photo: 30_000 };
/** 한꺼번에 받는 사진의 수 */
const HANDS = 6;

/** to에 받고 버전의 번호와, 저장소에 없는 사진을 돌려준다. to에 이미 있는 사진은 다시 받지 않는다: 이름이 같으면 내용도 같다 */
export const pull = async (to: string, { url, key }: Db, { waits, ask, photo } = PATIENCE): Promise<{ id: number; missing: string[] }> => {
  /** 본문까지 받은 대답. 끊김, 시간 초과, 429, 5xx는 다시 해 본다 */
  const get = async (at: string, ms: number) => {
    for (let i = 0; ; i++) {
      let why: string;
      try {
        const answer = await fetch(url + at, { headers: { apikey: key }, signal: AbortSignal.timeout(ms) }), body = Buffer.from(await answer.arrayBuffer());
        if (answer.status !== 429 && answer.status < 500) return { ok: answer.status === 200, status: answer.status, body };
        why = `HTTP ${answer.status}`;
      } catch (e) { why = (e as Error).name === 'TimeoutError' ? `${ms / 1000}초 동안 대답이 없음` : '접속이 되지 않거나 끊김'; }
      const wait = waits[i];
      if (wait === undefined) throw new Error(`DB에서 내용을 받지 못했습니다(${at}: ${why}). Supabase 대시보드에서 프로젝트가 멈춰 있는지 보세요.`);
      await sleep(wait);
    }
  };
  const live = async <T>(select: string): Promise<T> => {
    const { ok, status, body } = await get(`/rest/v1/rpc/live?select=${select}`, ask);
    if (!ok) throw new Error(`DB가 내용을 주지 않았습니다(HTTP ${status}). 키가 맞는지, supabase/migrations/를 모두 올렸는지 보세요.`);
    const [version] = JSON.parse(body.toString());
    if (!version) throw new Error('DB에 버전이 하나도 없습니다. tools/seed.mjs로 첫 내용을 넣거나, DB 없이 만들려면 CONTENT에 내용의 폴더를 주세요.');
    return version;
  };
  /** 저장소에 없으면 false */
  const take = async (src: string) => {
    const file = path.join(to, src);
    if (fs.existsSync(file)) return true;
    const { ok, status, body } = await get('/storage/v1/object/' + src, photo);
    if (!ok) {
      if (/"error":\s*"not_found"/.test(body.toString())) return false;
      throw new Error(`저장소가 ${src}를 주지 않았습니다(HTTP ${status}).`);
    }
    // 쓰다가 끊긴 것이 그 이름으로 남지 않게 한다
    fs.writeFileSync(file + '.part', body);
    fs.renameSync(file + '.part', file);
    return true;
  };

  fs.mkdirSync(path.join(to, 'photos'), { recursive: true });
  for (;;) {
    const { id, content } = await live<{ id: number; content: Record<string, unknown> }>('id,content');
    const odd = FILES.filter((f) => (['topics', 'papers', 'members'].includes(f) ? !Array.isArray(content[f]) : !content[f] || typeof content[f] !== 'object' || Array.isArray(content[f])));
    if (odd.length) throw new Error(`버전 ${id}의 내용에 ${odd.join(', ')}이 없거나 모양이 다릅니다.`);

    const found = new Set<string>(), missing: string[] = [];
    JSON.stringify(content, (k, v) => { if ((k === 'src' || k === 'dark') && typeof v === 'string' && PHOTO.test(v)) found.add(v); return v; });
    const left = [...found];
    await Promise.all(Array.from({ length: HANDS }, async () => {
      for (let src = left.pop(); src; src = left.pop()) if (!(await take(src))) missing.push(src);
    }));
    // 받는 동안 새 버전이 반영되면 앞의 버전만 쓰던 사진은 읽을 수 없게 된다. 그때는 새 버전으로 다시 한다
    if (missing.length && (await live<{ id: number }>('id')).id !== id) continue;

    for (const f of FILES) fs.writeFileSync(path.join(to, f + '.json'), JSON.stringify(content[f], null, 2) + '\n');
    fs.writeFileSync(path.join(to, 'version.json'), JSON.stringify({ id }) + '\n');
    return { id, missing };
  }
};
