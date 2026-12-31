// 새 논문 자동 추가: 켜고 끄는 단추, 마지막으로 찾아본 때, 자동으로 추가한 논문
import { useState } from 'react';
import { nameOf } from '../edit.ts';
import { useEdit } from '../fields.tsx';
import type { State } from '../types.ts';
import { Head, Row, type Open, type View } from './parts.tsx';
import { autos, day, paperName, when } from './values.ts';

const MOST = 10, LATE = 3 * 86_400_000;

export const AutoPapers = ({ state: { auto, live }, back, open }: { state: State; back(): void; open: Open }) => {
  const { store, content: { papers, topics } } = useEdit(), [going, setGoing] = useState<boolean | null>(null), [failed, setFailed] = useState(false);
  const on = going ?? auto?.on ?? false, found = autos(papers, live?.content.papers), here: View = { name: 'auto', back: true };
  const names = new Map(topics.map((t) => [t.id, nameOf(t.name)]));
  const press = () => {
    if (going !== null) return;
    setGoing(!on);
    setFailed(false);
    store.turn(!on).catch(() => setFailed(true)).finally(() => setGoing(null));
  };
  const late = auto?.at && Date.now() - Date.parse(auto.at) > LATE;
  return (
    <>
      <Head title="새 논문 자동 추가" back={back} />
      <button type="button" className="switch" role="switch" aria-checked={on} aria-label="자동 추가" aria-describedby="auto-what" onClick={press}>
        <span><b>{on ? '켜짐' : '꺼짐'}</b><small id="auto-what">{on ? '찾은 논문을 바로 사이트에 반영' : '찾은 논문을 확인하고 직접 반영'}</small></span><i />
      </button>
      {failed && <p className="note block" role="alert">바꾸지 못했습니다.</p>}
      <p className="lead checked">매일 새벽에 확인{auto?.at && `, 마지막 ${when(auto.at)}`}<br />국내 학술대회는 직접 추가</p>
      {late && <p className="note" role="alert">그 뒤로 확인하지 못했습니다.</p>}
      <section className="papers">
        <h3>자동으로 추가한 논문 <span>{found.length}</span></h3>
        {found.slice(0, MOST).map(({ paper: p, at, left }) => (
          <div className="pairrow" key={p.id}>
            <Row
              title={paperName(p)} sub={[day(at), nameOf(p.venue), (p.topics ?? []).map((id) => names.get(id)).filter(Boolean).join(', ') || '주제 없음'].filter(Boolean).join(' · ')}
              onClick={() => open({ name: 'paper', id: p.id, from: here }, `paper/${p.id}`)}
            />
            {left && <span className="now">반영 전</span>}
          </div>
        ))}
        {!found.length && <p className="lead">아직 없음</p>}
      </section>
    </>
  );
};
