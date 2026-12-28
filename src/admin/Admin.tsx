// /admin: 로그인하고 내용이 오면 수정 화면(Editor)이 된다. 그 전에는 왼쪽에 홈의 파란 카드에 있는 글을 보인다.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { RawContent, Site } from '../lab/types.ts';
import { connect, linked } from './client.ts';
import { createDesk, type Shown } from './desk.ts';
import { Editor } from './Editor.tsx';
import google from './google.png?inline';
import { createLogin } from './login.ts';
import { supabase } from './remote.ts';
import { createStore } from './store.ts';

const TEXT = {
  loading: { text: '불러오는 중입니다.' },
  late: { text: '저장소가 응답하지 않습니다. 연결되면 자동으로 이어집니다.' },
  unset: { title: '로그인', text: '저장소가 연결되어 있지 않습니다.' },
  out: { title: '로그인', text: '수정 권한이 있는 Google 계정으로 로그인하세요.' },
  no: { title: '로그인', note: '수정 권한이 없는 계정입니다.', text: '권한이 있는 다른 Google 계정으로 로그인하세요.' },
  failed: { title: '로그인', note: '로그인하지 못했습니다.', text: '다시 로그인하세요.' },
} satisfies Record<Exclude<Shown['at'], 'in'> | 'unset', { title?: string; note?: string; text: string }>;

// 브라우저에서만 만든다
let desk: ReturnType<typeof createDesk> | undefined, login: ReturnType<typeof createLogin> | undefined;
const start = async (first: RawContent | undefined) => {
  if (linked) {
    const db = connect(), its = login = createLogin(db);
    desk = createDesk(its, () => createStore(supabase(db), its.again));
    its.start();
  } else if (import.meta.env.DEV && first) {
    const { memory } = await import('./memory.ts');
    desk ??= createDesk({ get: () => ({ at: 'in', email: '' }), subscribe: () => () => {}, leave: async () => ({ error: null }) }, () => createStore(memory(first)));
  }
};
const LOADING: Shown = { at: 'loading' };
const useDesk = (first: RawContent | undefined) => {
  const [its, setIts] = useState(desk);
  useEffect(() => { if (!desk) start(first).then(() => setIts(desk)); }, []);
  return useSyncExternalStore(its?.subscribe ?? (() => () => {}), its?.get ?? (() => LOADING), () => LOADING);
};

/** 단추의 모습은 Google의 지침을 따른다. 로고는 Google이 나눠 주는 그림 그대로다 */
const Enter = () => {
  const [going, setGoing] = useState(false);
  useEffect(() => {
    if (!going) return;
    const t = setTimeout(() => setGoing(false), 10_000); // 가다가 멈추면 다시 누를 수 있다
    return () => clearTimeout(t);
  }, [going]);
  return (
    <button type="button" className="google" disabled={going} onClick={() => { setGoing(true); login!.enter(); }}>
      <img src={google} alt="" width={20} height={20} />Google 계정으로 로그인
    </button>
  );
};

/** first: 저장소를 연결하지 않고 개발용으로 띄웠을 때의 처음 내용. 저장하지 않는 창으로 열린다 */
export const Admin = ({ site: { name, school, university }, first }: { site: Pick<Site, 'name' | 'school' | 'university'>; first?: RawContent | undefined }) => {
  const now = useDesk(first);
  if (now.at === 'in') return <Editor store={now.store} email={now.email} leaving={now.leaving} leave={() => { void desk?.leave(); }} />;
  const at = linked || first ? now.at : 'unset';
  const { title, note, text }: { title?: string; note?: string; text: string } = TEXT[at];
  return (
    <div className="app login">
      <header className="bar"><h1>홈페이지 수정</h1></header>
      <main className="board">
        <div className="card">
          <div>
            <p className="title">{name[1]}</p>
            <div>
              <p className="also" lang="en">{name[0]}</p>
              <p className="school">{[university[1], school[1]].filter(Boolean).join(' ')}</p>
            </div>
          </div>
        </div>
        <div className="panel">
          {/* 상태가 바뀐 것을 알리는 자리. 글 하나가 그대로 있고 내용만 바뀌어야 한 번만 읽힌다 */}
          <p className="said" role="status">{[title && `${title}.`, note, text].filter(Boolean).join(' ')}</p>
          <div className="view" key={at}>
            {title && <header><h2>{title}</h2></header>}
            {note && <p className="note">{note}</p>}
            <p className="lead">{text}</p>
            {at === 'loading' && <noscript><style>{'.said, .view > .lead { display: none }'}</style><p className="lead">자바스크립트를 켜야 쓸 수 있습니다.</p></noscript>}
            {(at === 'out' || at === 'no' || at === 'failed') && <Enter />}
          </div>
          <footer><a className="text" href="/ko">방문자 화면 보기</a></footer>
        </div>
      </main>
    </div>
  );
};
