// 수정 화면: 위쪽 줄, 왼쪽의 실제 페이지, 오른쪽의 입력 칸. 저장은 Store가, 페이지는 Page가 맡는다.
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { RawContent } from '../lab/types.ts';
import { add, byId, changes, drop, get, LINE, nameOf, put, recall, summary, type Item, type Kind } from './edit.ts';
import { Edit, Icon, type Editing } from './fields.tsx';
import { AboutForm } from './forms/About.tsx';
import { AutoPapers } from './forms/Auto.tsx';
import { ContactForm } from './forms/Contact.tsx';
import { List } from './forms/List.tsx';
import { MemberForm, Members } from './forms/Members.tsx';
import { PaperForm } from './forms/Paper.tsx';
import { Papers, type Find } from './forms/Papers.tsx';
import type { Open, Single, View } from './forms/parts.tsx';
import { ProfessorForm } from './forms/Professor.tsx';
import { Go, History, Publish, spoken } from './forms/Publish.tsx';
import { RecruitmentForm } from './forms/Recruitment.tsx';
import { SiteForm } from './forms/Site.tsx';
import { TopicForm } from './forms/Topic.tsx';
import { when } from './forms/values.ts';
import { name } from './names.ts';
import { Page } from './Page.tsx';
import { pictured } from './pictures.ts';
import type { Hand, PageProps, Published, Status, Store } from './types.ts';

const STATUS: Record<Status, string> = {
  loading: '불러오는 중', late: '저장소가 응답하지 않습니다', saved: '저장됨', saving: '저장 중', error: '저장하지 못했습니다',
  long: '너무 긴 글이 있어 저장하지 못했습니다', memory: '저장되지 않는 창',
};
const MODES = [['edit', '수정'], ['visit', '방문자 화면']] as const, DEVICES = [['wide', '컴퓨터'], ['phone', '휴대폰']] as const;
const LIST: View = { name: 'list' };
/** 페이지에서 누른 곳(path의 앞부분)이 그대로 화면의 이름인 것 */
const isSingle = (kind: string): kind is Single => /^(site|professor|about|recruitment|contact|members)$/.test(kind);
/** 새 논문과 구성원에서 이 가운데 하나라도 적었으면 남긴다 */
const TEXTS = ['title', 'authors', 'venue', 'doi', 'url', 'code', 'video', 'name', 'department', 'affiliation', 'email'] as const;
const isEmpty = (x: Partial<Item<'paper'> & Item<'member'>>) => !TEXTS.some((k) => nameOf(x[k])) && !x.photo && !x.links?.length;

const fresh = () => Math.random().toString(36).slice(2, 10);
const matches = (query: string) => matchMedia(query).matches;

/** 초점을 옮길 칸. all: 글을 모두 고른다, still: 패널이 열리는 것을 기다린 뒤 보이는 데까지만 스크롤한다 */
interface Aim { path: string; all?: boolean; still?: boolean }

export const Editor = ({ store, email, leaving, leave }: { store: Store; email: string; leaving: boolean; leave(): void }) => {
  const state = useSyncExternalStore(store.subscribe, store.get, store.get), { content, live, photos, status, undo: steps, arrived } = state;
  const [mode, setMode] = useState<'edit' | 'visit'>('edit'), [device, setDevice] = useState<PageProps['device']>('wide');
  const [view, setView] = useState<View>(LIST), [line, setLine] = useState<string | null>(null), [aim, setAim] = useState<Aim | null>(null);
  const [up, setUp] = useState(false), [toast, setToast] = useState<{ text: string; n: number; undo: boolean } | null>(null); // up: 좁은 화면에서 패널이 펼쳐졌는지
  const [find, setFind] = useState<Find>({ word: '', lack: '', all: false });
  const [failed, setFailed] = useState<Published | null>(null), diff = useMemo(() => (content && live ? changes(live.content, content) : []), [content, live]);
  const panel = useRef<HTMLElement>(null), page = useRef<Hand>(null);
  /** 지금의 화면과, 화면마다 떠날 때 스크롤된 자리 */
  const now = useRef<{ view: View; tops: Partial<Record<View['name'], number>> }>({ view: LIST, tops: {} });
  const editing = mode === 'edit', shown = useDeferredValue(content);

  // 주제에서 연 논문은 그 주제의 페이지에서 보인다
  const show = useCallback<Editing['show']>((path, topic) => {
    const { from } = now.current.view;
    page.current?.show(path, topic !== undefined ? topic : from?.name === 'topic' ? from.id : null);
  }, []);
  const open = useCallback<Open>((next, path) => {
    const { view, tops } = now.current;
    if (view.name === 'publish') setFailed(null); // 떠나 있는 동안 알게 된 까닭은 돌아왔을 때 보인다
    tops[view.name] = panel.current?.scrollTop;
    now.current.view = next;
    store.pause();
    setView(next);
    setLine(null);
    setUp(true);
    if (path) show(path); else page.current?.show(null);
  }, [store, show]);
  useLayoutEffect(() => { panel.current?.scrollTo(0, (view.back && now.current.tops[view.name]) || 0); }, [view.name, view.id, view.done]);
  useEffect(() => {
    if (arrived && now.current.view.name === 'publish') setView(now.current.view = { name: 'publish', done: store.get().live });
  }, [store, arrived]);

  const jump = useCallback((path: string): void => {
    const [kind = '', id = ''] = path.split('/'), { view } = now.current, { content } = store.get();
    if (!content) return;
    if (!isSingle(kind) && !byId(content, kind as Kind, id)) return open({ name: kind === 'member' ? 'members' : 'list' });
    const at = LINE.exec(path)?.[0];
    if (at && !get(content, at)) return jump(`${kind}/${id}`); // 그 줄은 없어졌다
    if (isSingle(kind)) open({ name: kind }, path);
    else if (kind === 'topic') open({ name: 'topic', id }, path);
    else if (kind === 'member') open({ name: 'member', id, from: { name: 'members', back: true } }, path);
    else open({ name: 'paper', id, from: view.name === 'paper' ? view.from : view.name === 'topic' || view.name === 'auto' ? { ...view, back: true } : { name: 'papers', back: true } }, path);
    setLine(at ?? null);
    setAim({ path });
  }, [store, open]);
  useEffect(() => {
    if (!aim) return;
    // 구성원 한 사람 전체에는 칸이 없다: 첫 칸인 이름으로 간다
    const to = CSS.escape(aim.path), box = panel.current?.querySelector(`[data-field="${to}"], [data-field="${to}/name"]`);
    if (!box) return;
    const first = box.querySelector('textarea'), own = first?.lang ? first.closest('fieldset')?.querySelector<HTMLTextAreaElement>(`textarea[lang="${page.current?.lang() || 'ko'}"]`) : null;
    const text = own ?? first, input = text ?? box.querySelector('button');
    if (input && !matches('(pointer: coarse)')) {
      input.focus({ preventScroll: true });
      if (aim.all) text?.select(); else text?.setSelectionRange(text.value.length, text.value.length);
    }
    const into = (block: ScrollLogicalPosition) => box.scrollIntoView({ block, behavior: matches('(prefers-reduced-motion: reduce)') ? 'auto' : 'smooth' });
    if (aim.still) setTimeout(into, 450, 'nearest'); else into('start');
  }, [aim]);

  const say = useCallback((text: string, undo = true) => setToast({ text, n: Date.now(), undo }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const undo = useCallback(() => {
    const path = store.undo(), { view } = now.current, { content } = store.get();
    setToast(null);
    if (path) jump(path);
    else if (path === '' && content && view.id && !byId(content, view.name, view.id)) open(LIST);
  }, [store, jump, open]);
  const keys = useCallback((e: KeyboardEvent) => {
    // 한글 상태에서는 key가 z가 아니다. inert는 창에 건 키를 막지 않는다
    if (leaving || !(e.ctrlKey || e.metaKey) || e.shiftKey || (e.key !== 'z' && e.code !== 'KeyZ') || /^(TEXTAREA|INPUT)$/.test((e.target as Element).tagName)) return;
    e.preventDefault();
    undo();
  }, [undo, leaving]);
  useEffect(() => {
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, [keys]);
  const set = useCallback<Editing['set']>((path, value, key) => store.edit((c) => put(c, path, value), key ?? null, path), [store]);

  if (!content) return null;

  // 새로 만든 것은 다시 그려진 뒤에 연다
  const addTopic = () => {
    const id = 't' + fresh(), path = `topic/${id}/name`;
    store.edit((c) => add(c, 'topic', { id, name: { ko: '새 주제', en: 'New topic' }, parts: [], figure: 'wanted' }), null, '');
    setTimeout(() => { jump(path); setAim({ path, all: true }); });
  };
  const addPaper = (topics: string[], from?: View) => {
    const id = 'p' + fresh(), path = `paper/${id}`;
    store.edit((c) => add(c, 'paper', { id, title: '', authors: '', venue: '', year: new Date().getFullYear(), doi: '', kind: 'intl-journal', topics }), null, '');
    if (!topics.length) page.current?.papers();
    setTimeout(() => { open({ name: 'paper', id, from }, path); setAim({ path: `${path}/title`, still: true }); });
  };
  const addMember = (from?: View) => {
    const id = 'm' + fresh(), path = `member/${id}`;
    store.edit((c) => add(c, 'member', { id, name: { ko: '', en: '' }, course: 'undergraduate' }), null, '');
    setTimeout(() => { open({ name: 'member', id, from }, path); setAim({ path: `${path}/name`, still: true }); });
  };
  const remove = (kind: Kind, id: string, text: string) => {
    open(view.from ?? LIST);
    store.edit((c) => drop(c, kind, id), null, kind === 'topic' ? `topic/${id}/name` : `${kind}/${id}`);
    say(text);
  };
  const toList = () => open(LIST);
  /** 논문과 구성원에서 뒤로. 새로 만들고 비워 둔 것은 남기지 않는다 */
  const back = () => {
    if (view.id !== undefined) {
      const { name, id } = view, x = byId(content, name, id);
      if (x && isEmpty(x)) store.edit((c) => drop(c, name, id), null, '');
    }
    open(view.from ?? LIST);
  };
  const publish = () => {
    setFailed(null);
    store.publish(summary(diff)).then(setFailed);
  };
  const load = (old: RawContent) => {
    say('불러왔습니다.', store.edit((c) => recall(c, old), null, '')); // 지금 것과 같으면 되돌릴 것이 없다
    open({ name: 'publish' });
  };
  const body = () => {
    const topic = view.name === 'topic' && byId(content, 'topic', view.id), paper = view.name === 'paper' && byId(content, 'paper', view.id), member = view.name === 'member' && byId(content, 'member', view.id);
    if (topic) return <TopicForm topic={topic} back={toList} open={open} addPaper={addPaper} remove={() => remove('topic', topic.id, `${nameOf(topic.name)} 주제를 지웠습니다.`)} />;
    if (paper) return <PaperForm paper={paper} back={back} remove={() => remove('paper', paper.id, paper.kind === 'code' ? '코드를 지웠습니다.' : '논문을 지웠습니다.')} />;
    if (member) return <MemberForm member={member} back={back} remove={() => remove('member', member.id, '구성원을 지웠습니다.')} />;
    switch (view.name) {
      case 'site': return <SiteForm back={toList} />;
      case 'professor': return <ProfessorForm back={toList} />;
      case 'about': return <AboutForm back={toList} />;
      case 'recruitment': return <RecruitmentForm back={toList} />;
      case 'contact': return <ContactForm back={toList} />;
      case 'papers': return <Papers find={find} setFind={setFind} back={toList} open={open} addPaper={addPaper} />;
      case 'auto': return <AutoPapers state={state} back={toList} open={open} />;
      case 'members': return <Members back={toList} open={open} addMember={addMember} />;
      case 'publish': return <Publish diff={diff} state={state} failed={failed} done={view.done === live} back={toList} go={publish} visit={() => keep(() => setMode('visit'))} />;
      case 'history': return <History state={state} back={toList} load={load} />;
      default: return <List open={open} openPapers={(name) => { open({ name }); page.current?.papers(); }} addTopic={addTopic} addPaper={addPaper} addMember={addMember} state={state} email={email} leaving={leaving} leave={leave} />;
    }
  };
  /** 창의 모습이 바뀌어도 읽고 있던 곳이 그 자리에 있게 한다 */
  const keep = (change: () => void) => (page.current ? page.current.keep(change) : change());

  return (
    <Edit value={{ store, content, photos, set, show, line, setLine, jump, say }}>
      <div className={`app ${mode}${up ? ' up' : ''}`} inert={leaving}>
        <p className="said" role="status">{spoken(state)}</p>
        <header className="bar">
          <h1>홈페이지 수정</h1>
          <div className="modes" role="tablist" aria-label="화면">
            {MODES.map(([m, text]) => <button key={m} type="button" role="tab" id={`mode-${m}`} aria-selected={mode === m} aria-controls="stage" onClick={() => keep(() => setMode(m))}>{text}</button>)}
          </div>
          <div className="device" role="group" aria-label="화면 크기">
            {DEVICES.map(([d, text]) => <button key={d} type="button" aria-pressed={device === d} onClick={() => keep(() => setDevice(d))}>{text}</button>)}
          </div>
          <div className="tools">
            {editing ? (
              <>
                <p className={`status ${status}`} role="status">{STATUS[status]}{status === 'error' && <button type="button" className="text" onClick={() => store.retry()}>다시 저장</button>}</p>
                <button type="button" className="soft undo" aria-label="되돌리기" disabled={!steps} onClick={undo}><Icon of="undo" /><span>되돌리기</span></button>
                <Go count={diff.length} state={state} onClick={() => open({ name: 'publish' })} />
              </>
            ) : <p className="status">{live?.at ? `${when(live.at)}에 반영한 화면` : '처음 내용'}</p>}
          </div>
        </header>
        <div className="board">
          <main className="stage" id="stage" role="tabpanel" aria-labelledby={`mode-${mode}`}>
            <Page hand={page} content={pictured(editing || !live ? shown ?? content : live.content, photos)} editing={editing} device={device} name={name} pick={jump} keys={keys} />
          </main>
          {editing && (
            <aside className="panel" aria-label="입력 칸" ref={panel}>
              <button type="button" className="grip" aria-expanded={up} onClick={() => setUp(!up)}>{up ? '접기' : '내용 펼치기'}</button>
              <div className="view" key={view.name + (view.id ?? '') + (view.done ? 'done' : '')}>{body()}</div>
            </aside>
          )}
          {toast && <div className="toast" key={toast.n} role="status">{toast.text}{toast.undo && <button type="button" onClick={undo}>되돌리기</button>}</div>}
        </div>
      </div>
    </Edit>
  );
};
