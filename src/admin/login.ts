// 로그인의 상태를 정한다. 화면(Admin.tsx)은 이것을 보여 주기만 한다.
import type { SupabaseClient } from '@supabase/supabase-js';
import { readDrafts } from './drafts.ts';

export type State =
  /** loading: 확인하는 중, late: 응답 없음, out: 로그인 전, no: 권한 없음, failed: 로그인 실패 */
  | { at: 'loading' | 'late' | 'out' | 'no' | 'failed' }
  /** paths: 저장된 초안의 자리(drafts.path). 지운 것은 없다 */
  | { at: 'in'; email: string; paths: string[] };

/** 명단에 없는 이메일이면 hook(DB의 private.only_editors)이 하는 말 */
export const REFUSED = 'not an editor';

/** Google에 다녀온 주소에 붙은 것. 없으면 null. at: 로그인되지 않으면 보일 것 */
export const cameBack = (href: string): { code: string; at: 'out' | 'no' | 'failed' } | null => {
  const { searchParams: query, hash } = new URL(href), rest = new URLSearchParams(hash.slice(1));
  const [code, error, kind, text] = ['code', 'error', 'error_code', 'error_description'].map((k) => query.get(k) || rest.get(k) || '');
  if (text === REFUSED) return { code: '', at: 'no' };
  // 사람이 취소하면 error_code가 없다. 있으면 Supabase가 거절한 것이다
  if (error === 'access_denied' && !kind) return { code: '', at: 'out' };
  if (error || kind || text) return { code: '', at: 'failed' };
  return code ? { code, at: 'failed' } : null;
};

/** 이 탭에서 시작한 로그인의 id. 두 탭에서 함께 시작해도 서로 섞이지 않게 한다. 저장이 막힌 브라우저에서는 없는 것으로 본다 */
const FLOW = 'admin-flow';
const takeFlow = () => { try { const id = sessionStorage.getItem(FLOW); sessionStorage.removeItem(FLOW); return id; } catch { return null; } };
const keepFlow = (id: string) => { try { sessionStorage.setItem(FLOW, id); } catch { /* 없는 채로 간다 */ } };

/** 저장된 로그인의 사람(id) */
const personIn = (saved: string): string => { try { return JSON.parse(saved).user.id; } catch { return ''; } };

/** 로그인과 권한을 한 번 물어본다. about: 누구의 것을 묻는지 알린다. ended: 서버가 받지 않는 로그인 */
const ask = async (db: SupabaseClient, about: (id: string) => void): Promise<State | { at: 'ended' }> => {
  const { data: { session }, error } = await db.auth.getSession();
  if (error?.name === 'AuthRetryableFetchError') return { at: 'late' };
  if (!session) return { at: 'out' };
  about(session.user.id);
  const [editors, drafts] = await Promise.all([db.from('editors').select('email').limit(1).retry(false), readDrafts(db, ['path'], { kept: true }).catch(() => null)]);
  if (/^PGRST30[13]$/.test(editors.error?.code ?? '')) return { at: 'ended' };
  if (editors.error || !drafts) return { at: 'late' };
  return editors.data.length ? { at: 'in', email: session.user.email ?? '', paths: drafts.map((d) => d.path) } : { at: 'no' };
};

export const createLogin = (db: SupabaseClient) => {
  let state: State = { at: 'loading' }, without: State = { at: 'out' }; // without: 로그인이 없으면 보일 것
  let whose = ''; // 지금 보이거나 묻고 있는 사람의 id
  let turn = 0, tries = 0, timer: ReturnType<typeof setTimeout> | undefined;
  const heard = new Set<() => void>();
  const tell = (next: State) => { state = next; heard.forEach((f) => f()); };

  /** 새로 물어보면 앞의 물음은 버린다. 로그인된 화면은 대답이 올 때까지, 대답이 없어도 그대로 둔다 */
  const look = async () => {
    const mine = ++turn, open = state.at === 'in';
    clearTimeout(timer);
    if (!open) timer = setTimeout(() => tell({ at: 'late' }), 10_000);
    const next = await ask(db, (id) => { if (mine === turn) whose = id; }).catch((): State => ({ at: 'late' }));
    if (mine !== turn) return;
    clearTimeout(timer);
    if (next.at === 'late') timer = setTimeout(again, 1000 * 2 ** Math.min(tries++, 3)); else tries = 0;
    if (next.at === 'in') without = { at: 'out' };
    if (next.at === 'out') return end();
    if (next.at === 'no' || next.at === 'ended') {
      // 그사이 다른 탭에서 다른 사람이 로그인했으면 그 로그인을 지우지 않는다
      const { data: { session } } = await db.auth.getSession();
      if (mine !== turn) return;
      if (session?.user.id !== whose) return look();
      if (next.at === 'no') without = next;
      return void db.auth.signOut({ scope: 'local' }); // SIGNED_OUT이 온다
    }
    if (!(open && next.at === 'late')) tell(next);
  };
  /** 다시 물어본다. 로그인된 뒤에도 그사이 권한이 없어졌을 수 있다 */
  const again = () => { if ((state.at === 'late' || state.at === 'in') && !document.hidden) look(); };
  const end = () => {
    turn++;
    whose = '';
    clearTimeout(timer);
    tell(without);
    without = { at: 'out' };
  };

  return {
    get: () => state,
    subscribe: (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; },

    async start() {
      db.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') end(); });
      // 다른 탭에서 로그인했다. SIGNED_IN은 파이어폭스에서 저장된 것이 이 탭에 보이기 전에 온다
      // 같은 사람의 토큰이 바뀐 것이면 묻지 않는다: 시계가 빠른 PC에서는 물을 때마다 토큰이 바뀌어, 두 탭이 주고받다가 한쪽이 로그인 전이 된다
      addEventListener('storage', ({ key, newValue }) => { if (key?.endsWith('-auth-token') && newValue && personIn(newValue) !== whose) look(); });
      addEventListener('online', again);
      document.addEventListener('visibilitychange', again);
      // 뒤로 와서 되살아난 페이지는 떠날 때의 모습이다
      addEventListener('pageshow', ({ persisted }) => { if (persisted) { tell({ at: 'loading' }); look(); } });

      const back = cameBack(location.href);
      if (back) {
        history.replaceState(history.state, '', location.pathname);
        without = { at: back.at };
        const flowId = takeFlow();
        if (back.code) await db.auth.exchangeCodeForSession(back.code, flowId ? { flowId } : undefined).catch(() => {});
      }
      look();
    },
    /** Google로 간다. 여러 계정을 쓰는 사람이 다른 계정을 고를 수 있게 늘 고르게 한다 */
    async enter() {
      const { data } = await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/admin`, queryParams: { prompt: 'select_account' }, skipBrowserRedirect: true } });
      if (!data.url) return;
      if (data.flowId) keepFlow(data.flowId);
      location.assign(data.url);
    },
    /** 이 브라우저에서만 로그아웃한다 */
    leave: () => db.auth.signOut({ scope: 'local' }),
  };
};
