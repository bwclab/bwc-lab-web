// 논문의 목록과 찾기
import { useMemo } from 'react';
import type { RawPaper } from '../../lab/types.ts';
import { START } from '../../site/behavior/library.js';
import { nameOf } from '../edit.ts';
import { useEdit } from '../fields.tsx';
import { Add, Head, Row, type Open, type View } from './parts.tsx';
import { amount, finder } from './values.ts';

/** 찾는 글, 고른 빠진 것, "더 보기"를 눌렀는지. 논문을 보고 돌아와도 그대로다 */
export interface Find { word: string; lack: string; all: boolean }
const LACKS: [id: string, text: string, misses: (p: RawPaper) => boolean][] = [
  ['authors', '저자 없음', (p) => !nameOf(p.authors)],
  ['doi', 'DOI 없음', (p) => !p.doi && !p.url],
];

export const Papers = ({ find, setFind, back, open, addPaper }: { find: Find; setFind(find: Find): void; back(): void; open: Open; addPaper(topics: string[], from: View): void }) => {
  const { papers, topics } = useEdit().content, here: View = { name: 'papers', back: true };
  const own = useMemo(() => new Map(papers.map((p) => [p.id, p])), [papers]);
  const names = useMemo(() => new Map(topics.map((t) => [t.id, nameOf(t.name)])), [topics]);
  const topicsOf = (p: { topics?: string[] | null }) => (p.topics ?? []).map((id) => names.get(id) ?? '').filter(Boolean);
  const lacks = LACKS.map(([id, text, misses]) => ({ id, text, papers: papers.filter((p) => p.kind !== 'code' && misses(p)) })).filter((l) => l.papers.length);
  const lack = lacks.find((l) => l.id === find.lack);
  const look = useMemo(() => finder(lack?.papers ?? papers, topicsOf), [papers, names, lack?.id]);
  const now = look({ ...START, query: find.word, all: find.all }, () => {}, false);
  const change = (next: Partial<Find>) => setFind({ ...find, all: false, ...next });

  return (
    <>
      <Head title="논문" sub={amount(papers)} back={back} />
      <div className="find">
        <input type="search" id="find" aria-label="논문 찾기" placeholder="제목, 저자, 학술지, 연도, 주제" value={find.word} onChange={(e) => change({ word: e.target.value })} />
        <Add onClick={() => addPaper([], here)}>추가</Add>
      </div>
      {lacks.length > 0 && (
        <div className="chips" role="group" aria-label="빠진 내용이 있는 논문">
          {lacks.map(({ id, text, papers }) => <button key={id} type="button" aria-pressed={lack?.id === id} onClick={() => change({ lack: lack?.id === id ? '' : id })}>{text} <span>{papers.length}</span></button>)}
        </div>
      )}
      {now.years.map((y) => (
        <section className="papers" key={y.name}>
          <h3>{y.name} <span>{y.papers.length}</span></h3>
          {y.papers.map(({ id = '', title, venue }) => {
            const p = own.get(id);
            return p && <Row key={id} title={title} sub={[venue, p.kind === 'code' && '코드', topicsOf(p).join(', ')].filter(Boolean).join(' · ')} onClick={() => open({ name: 'paper', id: p.id, from: here }, 'paper/' + p.id)} />;
          })}
        </section>
      ))}
      {now.none && <p className="lead none">검색 결과가 없습니다.</p>}
      {now.shown && <button type="button" className="soft more" onClick={() => setFind({ ...find, all: true })}>{now.rest}</button>}
    </>
  );
};
