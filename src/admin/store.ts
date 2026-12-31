// 고치고 있는 내용을 지니고, 저장하고, 다른 창의 변경을 받는다. 화면은 types.ts의 Store만 안다.
// 항목마다 저장소에 마지막으로 있던 것(known)을 기억한다. 그것과 다른 항목이 아직 저장하지 않은 것이고, 무엇이 먼저인지는 서버가 적은 때(updated_at)로 정한다.
import type { Draft } from './drafts.ts';
import { changes, exact, once, patch, split } from './edit.ts';
import { fit, HEAVY, KINDS } from './photo.ts';
import { type Item, Refused, type Remote, type Version } from './remote.ts';
import type { Content, Published, State, Status, Store, Upload } from './types.ts';

const PAUSE = 700, AGAIN = 4, ROUNDS = 10, STEPS = 100, SLOW = 10_000;
/** 사이트에 나왔는지 다시 보는 사이, 멈췄거나 MISSES번 넘게 잇달아 읽지 못했을 때의 사이, 나오지 않으면 멈춘 것으로 보는 때 */
const LOOK = 3000, REST = 30_000, MISSES = 3, STUCK = 180_000;
const EMPTY: Content = { site: {}, professor: {}, about: {}, recruitment: {}, contact: {}, topics: [], papers: [], members: [] };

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
  let state: State = { status: remote.memory ? 'memory' : 'loading', content: null, live: null, auto: null, undo: 0, photos: {}, publishing: false, site: 'unknown', said: '', arrived: 0 };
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
    if (uploads || going) return 'saving';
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
    next.publishing = Boolean(going);
    next.site = siteNow();
    if (next.site !== state.site || next.live !== state.live) fresh = true;
    // 반영하는 동안에는 화면도 반영하는 중이다. 그사이 멈춘 것은 끝난 다음에 읽어 준다
    if (fresh && !(next.publishing && next.site === 'stuck')) {
      const { site, live, content } = next, waited = ours || state.site === 'making' || state.site === 'stuck';
      const its = ours || !(live && content && changes(live.content, content).length);
      said = !its || site === 'unknown' ? '' : site !== 'out' ? site : waited ? 'done' : '';
      if (said === 'done') next.arrived++;
      if (site === 'out') ours = false;
      fresh = false;
    }
    next.said = said;
    // 늘 걸어 두면 뒤로 가기 캐시를 끄는 브라우저가 있다
    if (left.length || uploads || going) addEventListener('beforeunload', askFirst); else removeEventListener('beforeunload', askFirst);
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

  /** 새 논문 자동 추가를 켜거나 끄기 시작한 때와 끝난 때마다 는다. 그사이에 읽기 시작한 것은 바꾸기 전의 설정일 수 있다 */
  let flips = 0;
  /** 버전과 초안을 읽어 한 번에 바꾼다. 버전을 먼저 읽는다: 그것을 반영한 사람이 고친 글이 초안에 빠져 있으면 내 변경처럼 보인다. found: 이미 읽은 버전 */
  const take = async (found?: Version) => {
    const version = found ?? await remote.version(newest), before = flips, [drafts, auto] = closed ? [[], null] : await Promise.all([remote.read(), remote.auto()]);
    if (closed) return;
    const content = learn(drafts) ?? patch(EMPTY, [...known].map(([path, { data }]) => [path, data]));
    const live = version ? meet(version) : state.live, isNew = live !== state.live;
    tell({ content, live, auto: flips === before ? auto : state.auto });
    if (isNew) look();
  };
  let reading = false, stale = false, missed = 0, wait: ReturnType<typeof setTimeout> | undefined;
  /** 모두 다시 읽는다. 읽는 동안 또 부르면 끝난 뒤에 한 번 더 읽는다 */
  const read = async (): Promise<void> => {
    if (reading) { stale = true; return; }
    reading = true;
    stale = false;
    clearTimeout(wait);
    try {
      await take();
      if (closed) return;
      missed = 0;
      for (const src of lost.splice(0)) asked.delete(src);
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

  /** 남은 것을 모두 저장해 본다. seen을 주면 그 내용에 있던 것만 보고, 그 뒤에 또 고친 항목은 기다리지 않는다. 대답에 자꾸 빠지는 것이 있어도 끝난다 */
  const saveAll = async (seen?: Content) => {
    const then = seen && split(seen), left = () => unsaved().filter(([path, item]) => !then || textOf(item) === textOf(then.get(path)));
    for (let i = 0; i < ROUNDS && left().some((x) => !isStuck(x)) && await send(); i++);
    return !left().length;
  };

  // ---- 반영하기. 가장 최근 버전의 번호(newest)와 사이트에 나온 것의 번호(out)만으로 어디까지 되었는지 안다.
  // newest와 live는 초안과 함께 읽었을 때(take)와 이 창이 버전을 남겼을 때(record)만 바뀌고, 그 뒤에는 나올 때까지 본다(look)
  let newest = 0, out: number | undefined, going: Promise<Published> | undefined;
  /** since: 사이트에 나오기를 기다리기 시작한 때, skew: 서버의 시계가 이 PC보다 앞선 만큼(ms), unsaid: 다시 만들라고 알리지 못한 버전, denied: 권한이 없다고 했다, blind: 사이트의 번호를 잇달아 읽지 못한 횟수, ahead: 모르는 번호여서 버전을 다시 읽게 한 것, adrift: 남았는지 모르는 채로 그만둔 내용 */
  let since = 0, skew = 0, unsaid = 0, denied = false, blind = 0, ahead = 0, adrift: string | null = null, watch: ReturnType<typeof setTimeout> | undefined;
  /** ours: 이 창이 반영한 것이 나오기를 기다린다, said: 읽어 줄 것, fresh: 그것을 새로 정해야 한다. site나 ours가 바뀌거나 새 버전을 알게 될 때만 그렇고, 고치는 것으로는 바뀌지 않는다. 남이 반영했고 여기에 반영할 것이 남아 있으면 읽어 주지 않는다 */
  let ours = false, fresh = false, said: State['said'] = '';
  const siteNow = (): State['site'] => {
    if (out === undefined) return 'unknown';
    if (out >= newest) return 'out';
    return unsaid === newest || Date.now() + skew - since > STUCK ? 'stuck' : 'making';
  };
  /** 새 버전을 알게 되었다 */
  const meet = ({ id, at, by, content }: Version): State['live'] => {
    if (id <= newest) return state.live;
    newest = id;
    since = Date.parse(at);
    if (adrift !== null && exact(content) === adrift) [adrift, unsaid, out] = [null, id, out ?? 0];
    return { content, at: by ? at : null };
  };
  /** 사이트의 번호를 본다. 아직 나오지 않았으면 나올 때까지, 한 번도 읽지 못했으면 읽을 때까지 다시 본다. 읽지 못했거나 모르는 번호이면 앞의 상태 그대로다 */
  const look = async () => {
    clearTimeout(watch);
    if (closed || !newest || (out ?? 0) >= newest) return;
    try {
      const { id, now } = await remote.site();
      skew = now - Date.now();
      if (id <= newest) [out, blind] = [Math.max(out ?? 0, id), 0];
      else {
        // 저장소를 옛것으로 되살린 곳에서는 계속 이럴 수 있다
        blind++;
        if (id !== ahead) { ahead = id; read(); }
      }
    } catch { blind++; }
    if (closed) return;
    tell();
    clearTimeout(watch);
    if (state.site === 'out') return;
    const ms = state.site === 'stuck' || blind > MISSES ? REST : LOOK, left = since + STUCK - Date.now() - skew;
    // 천천히 보고 있어도 멈춘 것은 제때 보인다
    watch = setTimeout(() => { if (!document.hidden) look(); }, state.site === 'making' ? Math.min(ms, left + 1) : ms);
  };
  /** 다시 만들라고 알린다. 알리지 못한 것은 멈춘 것으로 보인다 */
  const build = async () => {
    const id = newest;
    unsaid = blind = 0;
    out ??= 0; // 방금 남긴 것은 아직 나오지 않았다
    since = Date.now() + skew;
    ours = fresh = true;
    tell();
    await remote.build().catch((e) => { unsaid = id; denied = e instanceof Refused; });
    look();
  };
  /** 버전을 남긴다. 남기기 전과, 대답이 끊긴 뒤에 3초까지 이미 남았는지 본다: 같은 것을 두 번 남기지 않는다. base: 누른 때의 newest */
  const record = async (content: Content, note: string, base: number): Promise<Published> => {
    const mine = exact(content);
    // 알림으로 먼저 알았으면 읽지 않아도 안다
    const isKnown = () => newest > base && state.live !== null && exact(state.live.content) === mine;
    const check = async (): Promise<Published | null> => {
      if (isKnown()) return 'done';
      const last = await remote.version(base);
      if (!last) return null;
      if (exact(last.content) !== mine) { await take(last); return 'newer'; }
      tell({ live: meet(last) });
      return 'done';
    };
    adrift = null;
    const had = await check();
    if (had) return had;
    if (closed) return 'failed';
    try {
      const made = await remote.publish(note, content);
      skew = Date.parse(made.at) - Date.now();
      tell({ live: meet({ ...made, content }) });
      return 'done';
    } catch (e) { if (e instanceof Refused) throw e; }
    let no: Refused | undefined;
    for (const ms of [0, 1000, 2000]) {
      if (ms) await new Promise((done) => setTimeout(done, ms));
      try { const late = await check(); if (late) return late; } catch (e) { if (e instanceof Refused) { no = e; break; } }
    }
    // 마지막 확인이 끊기는 사이에 알았을 수 있다
    if (isKnown()) return 'done';
    adrift = mine;
    if (no) throw no;
    return 'failed';
  };
  /** 한 번에 하나만 하고, 끝날 때까지 저장하는 중으로 둔다. 권한이 없다는 것은 끝난 다음에 알린다 */
  const alone = (work: () => Promise<Published>) => {
    going ??= (async () => {
      let done: Published = 'failed';
      denied = false;
      try { done = await work(); } catch (e) { denied = e instanceof Refused; }
      going = undefined;
      tell();
      if (denied && !closed) refused();
      return done;
    })();
    tell();
    return going;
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
  const wake = () => { tries = blind = 0; read(); look(); };
  const seen = () => { if (document.hidden) send(true); else wake(); };
  const shown = (e: PageTransitionEvent) => { if (e.persisted) wake(); };
  let slow: ReturnType<typeof setTimeout> | undefined, stop = () => {};

  const told = (e: unknown): never => { if (e instanceof Refused && !closed) refused(); throw e; };

  const store: Store & { open(): void; wake(): void; isLeft(): boolean; settle(): Promise<boolean>; close(): void } = {
    get: () => state,
    subscribe: (f) => { heard.add(f); return () => { heard.delete(f); }; },
    edit(change, key, spot) {
      const { content } = state;
      if (!content) return false;
      const before = split(content);
      let next = change(content), after = split(next);
      const cleaned = [...after].filter(([path, item]) => item !== before.get(path)).map(([path, item]) => [path, clean(item) as object] as const);
      if (cleaned.some(([path, item]) => item !== after.get(path))) after = split(next = patch(next, cleaned));
      const turned = [...new Set([...before.keys(), ...after.keys()])].filter((path) => textOf(before.get(path)) !== textOf(after.get(path)));
      if (!turned.length) return false;
      if (!key || key !== last) steps.push({ docs: new Map(), spot });
      const { docs } = steps.at(-1)!;
      for (const path of turned) if (!docs.has(path)) docs.set(path, before.get(path) ?? null);
      if (steps.length > STEPS) steps.shift();
      last = key;
      changed(next);
      return true;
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
    publish: (note) => alone(async () => {
      const { content } = state, base = newest; // 누른 때에 보이던 것
      [ours, said] = [false, ''];
      if (!content) return 'failed';
      if (!await saveAll(content)) return 'unsaved';
      const done = await record(content, note, base);
      // 남이 같은 내용을 먼저 반영해서 이미 나왔으면 다시 만들 것이 없다
      if (done === 'done' && siteNow() !== 'out') await build();
      return done;
    }),
    remake() { alone(async () => { await build(); return 'done'; }); },
    turn(on) {
      flips++;
      return remote.turn(on).finally(() => { flips++; }).then((auto) => tell({ auto }), told);
    },
    history: () => remote.history().then((all) => { if ((all[0]?.id ?? 0) > newest) read(); return all; }, told),
    past: (id) => remote.past(id).catch(told),
    async upload(file, most = 2400) {
      if (!KINDS.has(file.type)) return { why: 'kind' };
      const one = remote.memory ? 0 : 1; // 저장하지 않는 창에서는 세지 않는다
      const end = () => { uploads -= one; tell(); }, fail = (why: Extract<Upload, { why: string }>['why']) => { end(); return { why }; };
      uploads += one;
      tell();
      try {
        const { blob, w, h } = await fit(file, most);
        if (blob.size > HEAVY) return fail('large');
        const name = `${crypto.randomUUID()}.${KINDS.get(blob.type)}`, src = `photos/${name}`;
        await remote.upload(name, blob);
        show(src, blob);
        // 부른 쪽이 그림을 내용에 넣은 다음에 푼다. 그 사이에 저장된 것으로 보이지 않게
        setTimeout(end, 0);
        return { src, w, h };
      } catch (e) {
        if (closed) return fail('closed');
        // 먼저 뺀 다음에 알린다: 실패한 그림이 저장하지 못한 변경으로 남아 한 번 더 알려지지 않게
        const its = fail('failed');
        if (e instanceof Refused) refused();
        return its;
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
    /** 저장하지 않은 항목이나 올리고 있는 그림이 있다 */
    isLeft: () => Boolean(uploads) || unsaved().length > 0,
    /** 반영하고 있으면 끝난 뒤에, 남은 것을 모두 저장해 본다. 다 저장되었으면 true. 올리고 있는 그림은 기다리지 않고 false */
    async settle() {
      await going;
      return await saveAll() && !uploads;
    },
    /** 듣는 것을 모두 떼고 그림을 놓는다. 다시 열 수 없다 */
    close() {
      closed = true;
      for (const t of [slow, wait, timer, watch]) clearTimeout(t);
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
