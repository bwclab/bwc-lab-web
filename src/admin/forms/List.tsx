// 패널의 첫 화면: 고칠 수 있는 것의 목록
import { useEffect, useRef } from 'react';
import { LIMITS } from '../../lab/rules.ts';
import { nameOf } from '../edit.ts';
import { useEdit } from '../fields.tsx';
import { ABOUT, CONTACT, RECRUITMENT } from '../names.ts';
import { Add, Head, Order, Row, type Open } from './parts.tsx';
import type { State } from '../types.ts';
import { amount, autos, crew, day, reels, when } from './values.ts';

export const List = ({ open, openPapers, addTopic, addPaper, addMember, state: { auto, live }, email, leaving, leave }: {
  /** 논문이 나오는 화면을 연다. 페이지에는 연구 실적이 나온다 */
  open: Open; openPapers(name: 'papers' | 'auto'): void; addTopic(): void; addPaper(topics: string[]): void; addMember(): void;
  state: State;
  /** 로그인한 사람. 저장하지 않는 창에서는 '' */
  email: string; leaving: boolean; leave(): void;
}) => {
  const { content: { topics, papers, members, professor, about }, jump } = useEdit(), out = useRef<HTMLButtonElement>(null), was = useRef(leaving);
  const at = live?.at, found = autos(papers, live?.content.papers), left = found.filter((x) => x.left).length;
  // 로그아웃하는 동안에는 초점을 둘 수 없다. 그만두면 단추로 돌려놓는다
  useEffect(() => {
    if (was.current && !leaving) out.current?.focus();
    was.current = leaving;
  }, [leaving]);
  return (
    <>
      <Head title="내용" />
      <section><Row title="연구실 정보" sub="이름, 소속, 학교 로고, 연구 분야" onClick={() => open({ name: 'site' })} /></section>
      <section>
        <h3>연구 주제 <span>{topics.length}</span></h3>
        {topics.map((t, i) => (
          <div className="pairrow" key={t.id}>
            <Row title={nameOf(t.name) || '이름 없는 주제'} sub={nameOf(t.full)} onClick={() => open({ name: 'topic', id: t.id }, `topic/${t.id}/name`)} />
            <Order kind="topic" id={t.id} name={nameOf(t.name)} at={`topic/${t.id}/name`} first={!i} last={i === topics.length - 1} />
          </div>
        ))}
        {topics.length < LIMITS.topics.most ? <Add onClick={addTopic}>주제 추가</Add> : <p className="hint">최대 {LIMITS.topics.most}개</p>}
      </section>
      <section>
        <h3>지도교수</h3>
        <Row title={nameOf(professor.name) || '이름 없음'} sub="사진, 학력, 경력, 연구 분야, 주요 활동" onClick={() => open({ name: 'professor' }, 'professor/name')} />
      </section>
      <section>
        <h3>연구실 소개</h3>
        <Row title="소개 글" sub={Object.values(ABOUT).join(', ')} onClick={() => open({ name: 'about' }, 'about/purpose')} />
        <Row title="영상" sub={reels(about) || '아직 없음'} onClick={() => jump('about/demos')} />
      </section>
      <section>
        <h3>논문</h3>
        <Row title="논문 목록" sub={amount(papers)} onClick={() => openPapers('papers')} />
        <Row title="새 논문 자동 추가" sub={auto ? [auto.on ? '켜짐' : '꺼짐', left ? `반영 전 ${left}편` : found[0] && `최근 ${day(found[0].at)}`].filter(Boolean).join(', ') : ''} onClick={() => openPapers('auto')} />
        <Add onClick={() => addPaper([])}>논문 추가</Add>
      </section>
      <section>
        <h3>구성원</h3>
        <Row title="구성원 명단" sub={crew(members).map(({ name, people }) => `${name} ${people.length}`).join(', ') || '아직 없음'} onClick={() => open({ name: 'members' }, 'members')} />
        <Add onClick={addMember}>구성원 추가</Add>
      </section>
      <section>
        <h3>연구원 모집</h3>
        <Row title="모집 안내" sub={Object.values(RECRUITMENT).join(', ')} onClick={() => open({ name: 'recruitment' }, 'recruitment/positions')} />
      </section>
      <section>
        <h3>연락처</h3>
        <Row title="주소와 연락 방법" sub={Object.values(CONTACT).join(', ')} onClick={() => open({ name: 'contact' }, 'contact/address')} />
      </section>
      <section>
        <h3>기록</h3>
        <Row title="반영한 기록" sub={at ? `최근 ${when(at)}` : '아직 없음'} onClick={() => open({ name: 'history' })} />
      </section>
      {email && <footer><p className="who"><span>{email}</span><button type="button" className="text" ref={out} onClick={leave}>{leaving ? '로그아웃 중' : '로그아웃'}</button></p></footer>}
    </>
  );
};
