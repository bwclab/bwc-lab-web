// 저장하는 곳. store.ts는 Remote만 알고, Supabase에 잇는 일은 모두 여기에 있다.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { RawContent } from '../lab/types.ts';
import { type Draft, readDrafts } from './drafts.ts';
import { steady } from './fetch.ts';
import type { Auto, Past } from './types.ts';

/** 항목 하나와 그 자리(drafts.path). null이면 지운 것이다 */
export type Item = readonly [path: string, data: object | null];
/** why가 있으면 DB가 받지 않는 항목이다. 고치기 전에는 다시 보내도 같다. long: 너무 김 */
export type Saved = { path: string; updated_at: string; why?: undefined } | { path: string; why: 'long' | 'odd' };
export interface Version { id: number; at: string; by: string; content: RawContent }
/** changed: 한 항목이 바뀌었다. stale: 놓친 것이 있을 수 있어 모두 다시 읽어야 한다 */
export interface Ears { changed(draft: Draft): void; stale(): void }

/** 하지 못한 일은 던진다. 권한이 없어서이면 Refused */
export interface Remote {
  /** 저장하지 않는 창 */
  memory?: boolean;
  /** 초안을 모두 읽는다. 지운 것도 있다 */
  read(): Promise<Draft[]>;
  /** id가 since보다 큰 것 가운데 가장 최근 버전 */
  version(since: number): Promise<Version | null>;
  /** 한 브라우저가 보낸 것은 보낸 차례가 이긴다: 이 창이나 다른 창이 뒤에 보낸 것이 먼저 적힌 항목은 건너뛰고, 대답에도 없다 */
  save(items: Item[]): Promise<Saved[]>;
  /** 다른 창의 변경을 듣는다. 그만둘 때 부를 것을 돌려준다 */
  listen(ears: Ears): () => void;
  /** 버전을 하나 남긴다. 대답이 끊기면 남았는지 모른다 */
  publish(note: string, content: RawContent): Promise<Omit<Version, 'content'>>;
  /** 가장 최근 버전으로 사이트를 다시 만들라고 알린다 */
  build(): Promise<void>;
  /** 지금 사이트에 나온 버전의 번호와 그때 서버의 시계(ms) */
  site(): Promise<{ id: number; now: number }>;
  /** 새 논문 자동 추가의 설정. turn은 켜고 끄고, 바뀐 설정을 돌려준다 */
  auto(): Promise<Auto>;
  turn(on: boolean): Promise<Auto>;
  /** 최근 것부터 10개. 내용은 없다 */
  history(): Promise<Past[]>;
  past(id: number): Promise<RawContent>;
  upload(name: string, blob: Blob): Promise<void>;
  download(name: string): Promise<Blob>;
}
export class Refused extends Error {}

type Wrong = { message: string; code?: string | undefined; statusCode?: string | undefined };
const wrong = ({ message, code = '', statusCode = '' }: Wrong, status = 0) =>
  (status === 401 || status === 403 || statusCode === '403' || /^(42501|PGRST30[13])$/.test(code) ? new Refused(message) : new Error(message));

/** 페이지가 사라져도 끝까지 보낼 수 있는 양. 브라우저의 한도는 보내고 있는 것을 모두 합해 64KB다 */
const LIGHT = 60_000;
let held = 0;
const lasting: typeof fetch = async (to, init) => {
  const size = new TextEncoder().encode(String(init?.body ?? '')).length, keepalive = held + size <= LIGHT;
  if (!keepalive) return steady(to, init);
  held += size;
  try { return await steady(to, { ...init, keepalive }); } finally { held -= size; }
};

const DAY = 86_400_000;
interface Ticket { sender: string; turn: number }
/** 이 브라우저의 이름과 마지막으로 보낸 차례를 적는 자리 */
const KEY = 'bwc-sender', KEPT = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}) (\d{1,15})$/;
/** 저장소를 쓸 수 없는 브라우저에서는 이 창 안에서만 이어 간다 */
const tickets = () => {
  let mine: Ticket = { sender: crypto.randomUUID(), turn: 0 };
  /** 모양이 다르거나 하루 넘게 앞선 차례가 적혀 있으면 없는 것으로 본다 */
  const read = (): Ticket => {
    const [, sender = '', last] = KEPT.exec(localStorage.getItem(KEY) ?? '') ?? [];
    return sender && Number(last) <= Date.now() + DAY ? { sender, turn: Math.max(mine.turn, Number(last)) } : mine;
  };
  const keep = (its: Ticket) => { localStorage.setItem(KEY, `${its.sender} ${its.turn}`); mine = its; };
  const after = ({ sender, turn }: Ticket): Ticket => ({ sender, turn: Math.max(Date.now(), turn + 1) });
  return {
    /** 보낼 때마다 이름과 차례를 준다. 차례는 보낸 때이고, 시계가 뒤로 가도 커진다 */
    next(): Ticket { try { keep(after(read())); } catch { mine = after(mine); } return mine; },
    /** turn이 뒤의 것에 밀렸다. 이 브라우저가 뒤에 보낸 것이 없으면 이름이 다른 곳과 겹쳤다. 새로 짓지 않으면 앞으로도 밀린다 */
    lost(turn: number) {
      let last = mine;
      try { last = read(); } catch { /* 이 창의 것만 본다 */ }
      if (last.turn > turn) return;
      const its = { sender: crypto.randomUUID(), turn };
      try { keep(its); } catch { mine = its; }
    },
  };
};

/** 설정은 늘 한 줄이다. 줄이 오지 않으면 읽을 권한이 없는 것이다 */
const autoOf = ({ data, error, status }: { data: { enabled: boolean; checked_at: string | null } | null; error: Wrong | null; status: number }): Auto => {
  if (error) throw wrong(error, status);
  if (!data) throw new Refused('auto');
  return { on: data.enabled, at: data.checked_at };
};

export const supabase = (db: SupabaseClient): Remote => {
  const photos = db.storage.from('photos');
  const ticket = tickets();
  /** 한 줄이라도 거절되면 모두 취소된다. 그때는 반씩 나누어 되는 것을 저장한다. 나누어도 같은 차례다: 그사이에 보낸 새 글을 이기면 안 된다 */
  const save = async (items: Item[], its: Ticket): Promise<Saved[]> => {
    // data가 빠진 줄은 지워지므로 줄마다 적는다
    const rows = items.map(([path, data]) => ({ path, data, ...its }));
    const { data, error, status } = await db.from('drafts', { fetch: lasting }).upsert(rows).select('path, updated_at').retry(false);
    if (!error) return data;
    if (error.code !== '23514') throw wrong(error, status);
    if (items.length === 1) return items.map(([path]) => ({ path, why: error.message.includes('drafts_size_check') ? 'long' : 'odd' }));
    const half = items.length >> 1;
    return [...await save(items.slice(0, half), its), ...await save(items.slice(half), its)];
  };
  return {
    read: () => readDrafts(db).catch((e) => { throw wrong(e, e.status); }),
    async version(since) {
      const { data, error, status } = await db.from('versions').select('id, at, by, content').gt('id', since).order('id', { ascending: false }).limit(1).retry(false).overrideTypes<Version[], { merge: false }>();
      if (error) throw wrong(error, status);
      return data[0] ?? null;
    },
    // 늘 같은 차례로 보낸다: 두 사람이 같은 줄들을 다른 차례로 쓰면 서로 기다리다 취소된다
    async save(items) {
      const its = ticket.next(), all = await save([...items].sort(([a], [b]) => (a < b ? -1 : 1)), its);
      if (all.length < items.length) ticket.lost(its.turn);
      return all;
    },
    listen({ changed, stale }) {
      let over = false, timer: ReturnType<typeof setTimeout> | undefined;
      // 끊기거나 거절되면 라이브러리가 다시 들어간다. 서버가 채널을 닫으면 새로 만들어야 한다
      const join = () => db.channel('drafts', { config: { private: true } })
        .on<Draft>('postgres_changes', { event: '*', schema: 'public', table: 'drafts' }, ({ new: its, errors }) => {
          // 너무 큰 줄은 내용이 빠진 채로 온다
          if (errors?.length || !('data' in its) || !its.updated_at) stale(); else changed({ path: its.path, data: its.data, updated_at: its.updated_at });
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'versions' }, stale)
        // 들어간 것만으로는 아직 DB의 변경이 오지 않는다. 이것이 온 뒤에 읽어야 틈이 없다
        .on('system', {}, ({ status }: { status: string }) => { if (status === 'ok') stale(); })
        .subscribe((status) => { if (status === 'CLOSED' && !over) timer = setTimeout(() => { channel = join(); }, 5000); });
      let channel = join();
      return () => {
        over = true;
        clearTimeout(timer);
        db.removeChannel(channel);
      };
    },
    async publish(note, content) {
      const { data, error, status } = await db.from('versions').insert({ note, content }).select('id, at, by').single().retry(false).overrideTypes<Omit<Version, 'content'>, { merge: false }>();
      if (error) throw wrong(error, status);
      return data;
    },
    async build() {
      const { data: { session } } = await db.auth.getSession();
      // 함수가 DB와 호스팅을 차례로 기다리므로 다른 것보다 오래 기다리고, 창이 닫혀도 끝까지 보낸다
      const { status } = await steady('/api/publish', { method: 'POST', headers: { authorization: `Bearer ${session?.access_token ?? ''}` }, keepalive: true, signal: AbortSignal.timeout(30_000) });
      if (status !== 202) throw wrong({ message: `publish ${status}` }, status);
    },
    async site() {
      const answer = await steady('/admin/version.json', { cache: 'no-store' }), its: unknown = answer.ok ? (await answer.json()).id : null;
      if (!Number.isInteger(its)) throw new Error(`version ${answer.status}`);
      return { id: Number(its), now: Date.parse(answer.headers.get('date') ?? '') || Date.now() };
    },
    auto: async () => autoOf(await db.from('auto').select('enabled, checked_at').maybeSingle().retry(false)),
    turn: async (on) => autoOf(await db.from('auto').update({ enabled: on }).eq('id', 1).select('enabled, checked_at').maybeSingle().retry(false)),
    async history() {
      const [versions, editors] = await Promise.all([
        db.from('versions').select('id, at, by, note').order('id', { ascending: false }).limit(10).retry(false).overrideTypes<(Omit<Version, 'content'> & { note: string })[], { merge: false }>(),
        db.from('editors').select('email, name').retry(false).overrideTypes<{ email: string; name: string }[], { merge: false }>(),
      ]);
      if (versions.error) throw wrong(versions.error, versions.status);
      if (editors.error) throw wrong(editors.error, editors.status);
      const names = new Map(editors.data.map(({ email, name }) => [email, name]));
      return versions.data.map(({ id, at, by, note }) => ({ id, at: by ? at : null, name: names.get(by) || by, note }));
    },
    async past(id) {
      const { data, error, status } = await db.from('versions').select('content').eq('id', id).single().retry(false).overrideTypes<Pick<Version, 'content'>, { merge: false }>();
      if (error) throw wrong(error, status);
      return data.content;
    },
    async upload(name, blob) {
      const { error } = await photos.upload(name, blob, { contentType: blob.type, upsert: false });
      if (error) throw wrong(error);
    },
    async download(name) {
      const { data, error } = await photos.download(name);
      if (error) throw wrong(error);
      return data;
    },
  };
};
