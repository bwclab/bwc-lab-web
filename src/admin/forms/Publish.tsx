// 사이트에 반영하기 전에 보는 달라진 곳, 반영한 것이 나오기까지, 반영한 기록
import { useEffect, useRef, useState } from 'react';
import type { RawContent } from '../../lab/types.ts';
import { useEdit } from '../fields.tsx';
import type { Change, Past, Published, State } from '../types.ts';
import { Head, Row } from './parts.tsx';
import { when } from './values.ts';

const MAKING = '방문자 화면을 새로 만들고 있습니다. 1분쯤 걸리고, 이 창을 닫아도 계속됩니다.';
const STUCK = '반영한 내용이 아직 방문자 화면에 나오지 않았습니다. 잠시 뒤 다시 해 보세요.';
const DONE = '반영했습니다';
const WHY: Record<Exclude<Published, 'done'>, string> = {
  unsaved: '저장하지 못한 변경이 있어 반영하지 못했습니다.',
  newer: '그사이 새로 반영된 것이 있습니다. 목록을 다시 확인하세요.',
  failed: '반영하지 못했습니다. 잠시 뒤 다시 해 보세요.',
};
const UNREAD = '불러오지 못했습니다. 잠시 뒤 다시 해 보세요.';

/** 화면이 바뀔 때 읽어 주는 글 */
export const spoken = ({ said }: State) => ({ '': '', making: MAKING, stuck: STUCK, done: DONE })[said];
/** 위쪽 줄의 단추. count: 달라진 곳의 수 */
export const Go = ({ count, state: { publishing, site }, onClick }: { count: number; state: State; onClick(): void }) => {
  const making = publishing || site === 'making', settled = !making && site !== 'stuck';
  return (
    <button type="button" className="main" disabled={!count && settled} onClick={onClick}>
      {count || settled ? '사이트에 반영' : making ? '반영하는 중' : '다시 반영하기'}{count > 0 && <b>{count}</b>}
    </button>
  );
};

/** failed: 방금 누른 것이 반영되지 못한 까닭, done: 이 화면에 있는 동안 사이트에 나왔다 */
export const Publish = ({ diff, state: { publishing, site }, failed, done, back, go, visit }: {
  diff: Change[]; state: State; failed: Published | null; done: boolean; back(): void; go(): void; visit(): void;
}) => {
  const { store, jump } = useEdit(), busy = publishing || (!diff.length && site === 'making'), stuck = !diff.length && !busy && site === 'stuck';
  if (done && !diff.length && !busy && !stuck) {
    return (
      <>
        <Head title={DONE} back={back} />
        <p className="lead">방문자 화면이 지금 내용으로 바뀌었습니다.</p>
        <div className="act"><button type="button" className="main" onClick={visit}>방문자 화면 보기</button></div>
      </>
    );
  }
  return (
    <>
      <Head title="사이트에 반영" back={back} />
      <p className="lead">{diff.length ? `방문자 화면과 다른 곳이 ${diff.length}건 있습니다.` : busy ? MAKING : stuck ? STUCK : '방문자 화면과 다른 곳이 없습니다.'}</p>
      {diff.length > 0 && (
        <section>
          {diff.map(({ path, text, back: cancel }, i) => (
            <div className="pairrow" key={text + i}>
              {path ? <Row title={text} onClick={() => jump(path)} /> : <p className="row"><b>{text}</b></p>}
              <button type="button" className="text" aria-label={`${text} 취소`} onClick={() => store.edit(cancel, null, path ?? '')}>취소</button>
            </div>
          ))}
        </section>
      )}
      {(diff.length > 0 || busy || stuck) && (
        <div className="act"><button type="button" className="main" disabled={busy} onClick={stuck ? () => store.remake() : go}>{busy ? '반영하는 중' : stuck ? '다시 반영하기' : '반영하기'}</button></div>
      )}
      {diff.length > 0 && failed && failed !== 'done' && <p className="note block" role="alert">{WHY[failed]}</p>}
    </>
  );
};

const NOW = { out: '지금 화면', making: '반영하는 중', stuck: '반영 안 됨', unknown: '' };
/** list: 받은 기록. 아직이면 null. failed: 누른 것을 가져오지 못했다 */
export const Records = ({ list, state: { live, site }, failed, back, press }: { list: Past[] | 'failed' | null; state: State; failed: boolean; back(): void; press(id: number): void }) => (
  <>
    <Head title="반영한 기록" back={back} />
    <p className="lead">예전 내용을 불러온 뒤 다시 반영하면 그때 화면으로 돌아갑니다.</p>
    <section>
      {!Array.isArray(list) ? <p className="lead" role="status">{list ? UNREAD : '불러오는 중입니다.'}</p> : list.map(({ id, at, name, note }, i) => (
        <div className="pairrow" key={id}>
          <p className="row"><span><b>{at ? when(at) : '처음 내용'}</b><small>{[name, at && note].filter(Boolean).join(' · ')}</small></span></p>
          {i ? <button type="button" className="text" onClick={() => press(id)}>불러오기</button> : <span className="now">{at === live?.at && NOW[site]}</span>}
        </div>
      ))}
    </section>
    {failed && <p className="note block" role="alert">{UNREAD}</p>}
  </>
);
/** 새로 반영되면 목록을 다시 받는다 */
export const History = ({ state, back, load }: { state: State; back(): void; load(old: RawContent): void }) => {
  const { store } = useEdit(), [list, setList] = useState<Past[] | 'failed' | null>(null), [failed, setFailed] = useState(false), pressed = useRef(0);
  useEffect(() => {
    let on = true;
    store.history().then((all) => { if (on) setList(all); }, () => { if (on) setList('failed'); });
    return () => { on = false; };
  }, [store, state.live]);
  useEffect(() => () => { pressed.current = 0; }, []);
  /** 마지막에 누른 것만 가져온다. 그사이 이 화면을 떠났으면 가져오지 않는다 */
  const press = (id: number) => {
    pressed.current = id;
    setFailed(false);
    store.past(id).then((old) => { if (pressed.current === id) load(old); }, () => { if (pressed.current === id) setFailed(true); });
  };
  return <Records {...{ list, state, failed, back, press }} />;
};
