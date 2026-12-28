// 수정 화면의 틀과 로그인. 왼쪽은 실제 페이지가 들어갈 자리이고, 지금은 홈의 파란 카드에 있는 글을 보인다.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Site } from '../lab/types.ts';
import { connect, linked } from './client.ts';
import google from './google.png?inline';
import { createLogin, type State } from './login.ts';

const TEXT = {
  loading: { text: '불러오는 중입니다.' },
  late: { text: '저장소가 응답하지 않습니다. 연결되면 자동으로 이어집니다.' },
  unset: { title: '로그인', text: '저장소가 연결되어 있지 않습니다.' },
  out: { title: '로그인', text: '수정 권한이 있는 Google 계정으로 로그인하세요.' },
  no: { title: '로그인', note: '수정 권한이 없는 계정입니다.', text: '권한이 있는 다른 Google 계정으로 로그인하세요.' },
  failed: { title: '로그인', note: '로그인하지 못했습니다.', text: '다시 로그인하세요.' },
  in: { title: '내용', text: '저장된 내용입니다. 수정 기능은 준비 중입니다.' },
} satisfies Record<State['at'] | 'unset', { title?: string; note?: string; text: string }>;
/** 이름과 초안의 자리. /로 끝나면 목록 */
const LIST = [
  ['연구실 정보', 'site/main'], ['연구 주제', 'topics/'], ['지도교수', 'site/professor'], ['연구실 소개', 'site/about'],
  ['논문', 'papers/'], ['구성원', 'members/'], ['연구원 모집', 'site/recruitment'], ['연락처', 'site/contact'],
] as const;

let login: ReturnType<typeof createLogin> | undefined; // 브라우저에서만 만든다
const LOADING: State = { at: 'loading' };
const useLogin = () => {
  const [its, setIts] = useState(login);
  useEffect(() => {
    if (!linked || login) return;
    login = createLogin(connect());
    setIts(login);
    login.start();
  }, []);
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

const Contents = ({ paths }: { paths: string[] }) => (
  <div className="rows">
    {LIST.map(([name, at]) => {
      const n = paths.filter((p) => (at.endsWith('/') ? p.startsWith(at) : p === at)).length;
      return <p className="row" key={at}><b>{name}</b><small>{at.endsWith('/') ? `${n}개` : n ? '저장됨' : '없음'}</small></p>;
    })}
  </div>
);

export const Admin = ({ site: { name, school, university } }: { site: Pick<Site, 'name' | 'school' | 'university'> }) => {
  const state = useLogin(), at = linked ? state.at : 'unset';
  const { title, note, text }: { title?: string; note?: string; text: string } = TEXT[at];
  return (
    <div className="app">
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
            {state.at === 'in' && <Contents paths={state.paths} />}
          </div>
          <footer>
            {state.at === 'in' && <p className="who"><span>{state.email}</span><button type="button" className="text" onClick={() => login!.leave()}>로그아웃</button></p>}
            <a className="text" href="/ko">방문자 화면 보기</a>
          </footer>
        </div>
      </main>
    </div>
  );
};
