// 고치고 있는 내용을 지니고, 저장하고, 다른 창의 변경을 받는다. 화면은 types.ts의 Store만 안다.
// 항목마다 저장소에 마지막으로 있던 것(known)을 기억한다. 그것과 다른 항목이 아직 저장하지 않은 것이고, 무엇이 먼저인지는 서버가 적은 때(updated_at)로 정한다.
import type { Draft } from './drafts.ts';
import { exact, patch, split } from './edit.ts';
import { fit, HEAVY, KINDS } from './photo.ts';
import { type Item, Refused, type Remote } from './remote.ts';
import type { Content, State, Status, Store } from './types.ts';

const PAUSE = 700, AGAIN = 4, ROUNDS = 10, STEPS = 100, SLOW = 10_000;
const EMPTY: Content = { site: {}, professor: {}, about: {}, recruitment: {}, contact: {}, topics: [], papers: [], members: [] };

/** 항목은 고쳐 쓰지 않고 새로 만드므로, 항목마다 한 번만 계산하면 된다 */
const once = <T>(make: (item: object) => T) => {
  const made = new WeakMap<object, { is: T }>();
  return (item: object): T => {
    const had = made.get(item) ?? { is: make(item) };
    made.set(item, had);
    return had.is;
  };
};
const written = once(exact);
/** 견줄 글. 없는 항목과 지운 항목은 같다 */
const textOf = (item: object | null | undefined) => (item ? written(item) : 'null');
/** 항목에 적힌 올린 그림(photos/…) */
const photosIn = once((item) => {
  const found: string[] = [];
  JSON.stringify(item, (k, v) => { if ((k === 'src' || k === 'dark') && typeof v === 'string' && v.startsWith('photos/')) found.push(v); return v; });
  return found;
});

/** DB가 받지 않는 글자(NUL과 짝 없는 서로게이트)를 뺀다. 하나라도 있으면 그 항목이 저장되지 않는다 */
const clean = (v: unknown): unknown => {
  if (typeof v === 'string') return v.replace(/[\0\p{Cs}]/gu, '');
  if (!v || typeof v !== 'object') return v;
  const all = Object.entries(v).map(([k, x]) => [k, x, clean(x)] as const);
  if (all.every(([, x, its]) => x === its)) return v;
  return Array.isArray(v) ? all.map(([, , its]) => its) : Object.fromEntries(all.map(([k, , its]) => [k, its]));
};

/** refused: 저장소가 권한이 없다고 할 때마다 부른다. 로그인에게 다시 묻게 한다 */
export const createStore = (remote: Remote, refused: () => void = () => {}) => {
  let state: State = { status: remote.memory ? 'memory' : 'loading', content: null, live: null, undo: 0, photos: {} };
  let late = false, failed = false, closed = false, uploads = 0; // uploads: 올리고 있는 그림의 수
  const heard = new Set<() => void>();

  // ---- 저장된 것과 견주기
  const known = new Map<string, Draft>();
  /** DB가 받지 않은 항목. 그 글 그대로면 다시 보내지 않는다 */
  const stuck = new Map<string, { text: string; why: 'long' | 'odd' }>();
  const savedText = (path: string) => { const its = known.get(path); return its ? textOf(its.data) : path.startsWith('site/') ? '{}' : 'null'; };
  /** 보내고 대답을 기다리는 것. 자리마다의 글 */
  const sending = new Set<Map<string, string>>();
  /** 자리마다 마지막으로 보낸 것. 그것이 먼저 끝나도, 아직 가고 있는 앞의 것이 마지막이 되지는 않는다 */
  const latest = new Map<string, Map<string, string>>();
  /** 대답 없이 끊긴 것. 저장되었는지 모르고, 늦게 적힐 수도 있다. 자리마다 마지막 것의 차례와 글 */
  const unsure = new Map<string, { turn: number; text: string }>();
  let turns = 0;
  const isOpen = (path: string) => unsure.has(path) || [...sending].some((all) => all.has(path));
  /** 아직 저장되지 않은 것. 보냈고 대답을 모르는 것도 그렇다: 그사이 앞의 것으로 되돌렸어도 다시 저장해야 한다 */
  const unsaved = (content = state.content): Item[] => {
    if (!content) return [];
    const now = split(content), paths = new Set([...now.keys(), ...known.keys(), ...unsure.keys(), ...[...sending].flatMap((all) => [...all.keys()])]);
    return [...paths].filter((path) => textOf(now.get(path)) !== savedText(path) || isOpen(path)).map((path) => [path, now.get(path) ?? null]);
  };
  /** 마지막으로 보낸 것이 아직 가고 있고 이 글이다 */
  const isSent = ([path, item]: Item) => { const its = latest.get(path); return its !== undefined && sending.has(its) && its.get(path) === textOf(item); };
  const isStuck = ([path, item]: Item) => stuck.get(path)?.text === textOf(item);

  const statusOf = (content: Content | null, left: Item[]): Status => {
    if (remote.memory) return 'memory';
    if (!content) return late ? 'late' : 'loading';
    if (uploads) return 'saving';
    if (!left.length) return 'saved';
    if (failed) return 'error';
    if (!left.every(isStuck)) return 'saving';
    return left.some(([path]) => stuck.get(path)?.why === 'odd') ? 'error' : 'long';
  };
  const askFirst = (e: Event) => e.preventDefault();
  const tell = (change: Partial<State> = {}) => {
    if (closed) return;
    const next = { ...state, ...change }, left = unsaved(next.content);
    next.status = statusOf(next.content, left);
    // 늘 걸어 두면 뒤로 가기 캐시를 끄는 브라우저가 있다
    if (left.length || uploads) addEventListener('beforeunload', askFirst); else removeEventListener('beforeunload', askFirst);
    if ((Object.keys(next) as (keyof State)[]).every((k) => next[k] === state[k])) return;
    const { content, live } = state;
    state = next;
    if (state.content !== content || state.live !== live) findPhotos();
    heard.forEach((f) => f());
  };

  // ---- 받기
  /** 저장소에 있는 것을 알게 되었다. 내가 저장하지 않은 변경이 있거나 저장하고 있는 항목은 내 것을 둔다 */
  const learn = (drafts: Draft[]) => {
    const now = state.content && split(state.content), news: Item[] = [];
    for (const its of drafts) {
      const { path, data, updated_at } = its, had = known.get(path);
      if (had && had.updated_at >= updated_at) continue;
      const mine = textOf(now?.get(path)), keep = mine !== savedText(path) || isOpen(path);
      known.set(path, its);
      if (mine === textOf(data) && unsure.get(path)?.text === mine) unsure.delete(path);
      if (!keep && mine !== textOf(data)) news.push([path, data]);
    }
    return state.content && news.length ? patch(state.content, news) : state.content;
  };

  let reading = false, stale = false, missed = 0, newest = 0, wait: ReturnType<typeof setTimeout> | undefined;
  /** 모두 다시 읽는다. 읽는 동안 또 부르면 끝난 뒤에 한 번 더 읽는다 */
  const read = async (): Promise<void> => {
    if (reading) { stale = true; return; }
    reading = true;
    stale = false;
    clearTimeout(wait);
    try {
      const [drafts, version] = await Promise.all([remote.read(), remote.version(newest)]);
      if (closed) return;
      const content = learn(drafts) ?? patch(EMPTY, [...known].map(([path, { data }]) => [path, data]));
      if (version) newest = version.id;
      missed = 0;
      for (const src of lost.splice(0)) asked.delete(src);
      tell({ content, live: version ? { content: version.content, at: version.by ? version.at : null } : state.live });
      findPhotos();
      send();
    } catch (e) {
      if (closed) return;
      if (e instanceof Refused) refused();
      wait = setTimeout(() => { if (!document.hidden) read(); }, 1000 * 2 ** Math.min(missed++, 3));
    } finally { reading = false; }
    if (stale) return read();
  };

  // ---- 보내기
  let tries = 0, work = Promise.resolve(true), timer: ReturnType<typeof setTimeout> | undefined;
  const later = (ms = PAUSE) => { clearTimeout(timer); timer = setTimeout(() => { timer = undefined; send(); }, ms); };
  const push = async (items: Item[]) => {
    const texts = new Map(items.map(([path, item]) => [path, textOf(item)])), data = new Map(items);
    const turn = ++turns;
    let done = false;
    sending.add(texts);
    for (const path of texts.keys()) latest.set(path, texts);
    failed = false;
    tell();
    try {
      const all = await remote.save(items);
      learn(all.flatMap((its) => (its.why ? [] : [{ path: its.path, data: data.get(its.path) ?? null, updated_at: its.updated_at }])));
      for (const { path, why } of all) {
        if ((unsure.get(path)?.turn ?? 0) < turn) unsure.delete(path);
        if (why) stuck.set(path, { text: texts.get(path) ?? '', why });
      }
      // 대답에 없는 항목은 그 뒤에 보낸 것이 이미 적혔다. 이 창의 것이면 그것의 대답이 정하고, 이 브라우저의 다른 창의 것이면 아직 저장되지 않은 것으로 남아 다시 보낸다
      done = true;
    } catch (e) { if (e instanceof Refused && !closed) refused(); }
    sending.delete(texts);
    if (closed) return done;
    if (done) {
      tries = 0;
      if (!timer && unsaved().some((x) => !isStuck(x))) later();
    } else {
      for (const [path, text] of texts) if ((unsure.get(path)?.turn ?? 0) < turn) unsure.set(path, { turn, text });
      if (tries < AGAIN) later(1000 * 2 ** tries++); else { tries = 0; failed = true; }
    }
    tell();
    return done;
  };
  /** 저장하지 않은 것을 보낸다. 보내는 중이면 끝난 뒤에 이어진다. now: 기다리지 않고, 그사이 달라진 것을 바로 보낸다 */
  const send = (now = false): Promise<boolean> => {
    if (closed || (sending.size && !now)) return work;
    const items = unsaved().filter((x) => !isStuck(x) && !isSent(x));
    if (!items.length) return work;
    clearTimeout(timer);
    timer = undefined;
    return (work = Promise.all([work, push(items)]).then(([, done]) => done));
  };

  // ---- 되돌리기. 한 걸음은 그 변경이 건드린 항목의 앞의 것이다
  const steps: { docs: Map<string, object | null>; spot: string }[] = [];
  let last: string | null = null;
  const changed = (content: Content) => { failed = false; tell({ content, undo: steps.length }); later(); };

  // ---- 그림
  const asked = new Set<string>(), lost: string[] = [];
  const show = (src: string, blob: Blob) => { if (!closed) tell({ photos: { ...state.photos, [src]: URL.createObjectURL(blob) } }); };
  const findPhotos = () => {
    const all = [...(state.content ? split(state.content).values() : []), ...(state.live ? [state.live.content] : [])];
    for (const src of new Set(all.flatMap(photosIn))) {
      if (asked.has(src) || state.photos[src]) continue;
      asked.add(src);
      remote.download(src.slice('photos/'.length)).then((blob) => show(src, blob), () => { lost.push(src); });
    }
  };

  // ---- 창
  /** 잠들었거나 끊겨 있던 동안의 것을 놓쳤을 수 있다 */
  const wake = () => { tries = 0; read(); };
  const seen = () => { if (document.hidden) send(true); else wake(); };
  const shown = (e: PageTransitionEvent) => { if (e.persisted) wake(); };
  let slow: ReturnType<typeof setTimeout> | undefined, stop = () => {};

  const store: Store & { open(): void; wake(): void; settle(): Promise<boolean>; close(): void } = {
    get: () => state,
    subscribe: (f) => { heard.add(f); return () => { heard.delete(f); }; },
    edit(change, key, spot) {
      const { content } = state;
      if (!content) return;
      const before = split(content);
      let next = change(content), after = split(next);
      const cleaned = [...after].filter(([path, item]) => item !== before.get(path)).map(([path, item]) => [path, clean(item) as object] as const);
      if (cleaned.some(([path, item]) => item !== after.get(path))) after = split(next = patch(next, cleaned));
      const turned = [...new Set([...before.keys(), ...after.keys()])].filter((path) => textOf(before.get(path)) !== textOf(after.get(path)));
      if (!turned.length) return;
      if (!key || key !== last) steps.push({ docs: new Map(), spot });
      const { docs } = steps.at(-1)!;
      for (const path of turned) if (!docs.has(path)) docs.set(path, before.get(path) ?? null);
      if (steps.length > STEPS) steps.shift();
      last = key;
      changed(next);
    },
    pause: () => { last = null; },
    undo() {
      const step = steps.pop();
      if (!step || !state.content) return null;
      last = null;
      changed(patch(state.content, step.docs));
      return step.spot;
    },
    retry() { stuck.clear(); tries = 0; send(); },
    async upload(file, most = 2400) {
      if (!KINDS.has(file.type)) return { why: 'kind' };
      const one = remote.memory ? 0 : 1; // 저장하지 않는 창에서는 세지 않는다
      uploads += one;
      tell();
      try {
        const { blob, w, h } = await fit(file, most);
        if (blob.size > HEAVY) return { why: 'large' };
        const name = `${crypto.randomUUID()}.${KINDS.get(blob.type)}`, src = `photos/${name}`;
        await remote.upload(name, blob);
        show(src, blob);
        return { src, w, h };
      } catch (e) {
        if (closed) return { why: 'closed' };
        if (e instanceof Refused) refused();
        return { why: 'failed' };
      } finally {
        // 부른 쪽이 그림을 내용에 넣은 다음에 푼다. 그 사이에 저장된 것으로 보이지 않게
        setTimeout(() => { uploads -= one; tell(); }, 0);
      }
    },

    /** 불러오기 시작한다 */
    open() {
      slow = setTimeout(() => { late = true; tell(); }, SLOW);
      stop = remote.listen({ changed: (draft) => tell({ content: learn([draft]) }), stale: read });
      document.addEventListener('visibilitychange', seen);
      addEventListener('pageshow', shown);
      addEventListener('online', wake);
      read();
    },
    /** 다시 읽고, 저장하지 못한 것을 다시 보낸다 */
    wake,
    /** 남은 것을 모두 저장해 본다. 다 저장되었으면 true. 올리고 있는 그림은 기다리지 않고 false. 대답에 자꾸 빠지는 것이 있어도 끝난다 */
    async settle() {
      for (let i = 0; i < ROUNDS && unsaved().some((x) => !isStuck(x)) && await send(); i++);
      return !unsaved().length && !uploads;
    },
    /** 듣는 것을 모두 떼고 그림을 놓는다. 다시 열 수 없다 */
    close() {
      closed = true;
      for (const t of [slow, wait, timer]) clearTimeout(t);
      stop();
      document.removeEventListener('visibilitychange', seen);
      removeEventListener('pageshow', shown);
      removeEventListener('online', wake);
      removeEventListener('beforeunload', askFirst);
      Object.values(state.photos).forEach((url) => URL.revokeObjectURL(url));
      heard.clear();
    },
  };
  return store;
};
