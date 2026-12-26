// 연구원 모집: 모집 대상과 지원 자격, 연구 환경, 지원 혜택, 지원 방법. 모두 스크롤 페이지에 나온다.
import type { CSSProperties } from 'react';
import type { Apply } from '../lab/types.ts';
import { WORDS } from './copy.ts';
import { Columns, Entries, Lines, Mail, Outside, Part, Table } from './parts.tsx';
import { marks, pick, whole, type View } from './view.tsx';

export const Recruitment = ({ lab: { recruitment: q }, lang, edit }: View) => {
  const at = (k: string) => marks(edit)('recruitment/' + k);
  const way = (r: Apply) => {
    const its = (k: string) => at(`apply/${r.i}/${k}`);
    const facts = [
      ...(r.send ? [{ name: WORDS.send, at: its('send'), value: <Lines items={pick(lang, r.send)} /> }] : []),
      ...(r.until ? [{ name: WORDS.until, at: its('until'), value: <Lines items={pick(lang, r.until)} /> }] : []),
      ...(r.email ? [{ name: WORDS.email, at: its('email'), value: <Mail address={r.email} /> }] : []),
    ];
    return (
      <li className="apply" key={r.i} data-in="" {...at('apply/' + r.i)}>
        {r.what && <h4 className="what">{whole(pick(lang, r.what))}</h4>}
        {facts.length > 0 && <Table inside lang={lang} rows={facts} />}
        {r.link && <p className="further"><Outside lang={lang} link={r.link} {...its('link')} /></p>}
      </li>
    );
  };
  const rows = [
    ...(q.positions.length ? [{
      name: WORDS.positions, at: at('positions'),
      body: (
        <ul className="offers">
          {q.positions.map((r) => (
            <li className="offer" key={r.i} data-in="" {...at('positions/' + r.i)}>
              {r.what && <h4 className="what">{whole(pick(lang, r.what))}</h4>}
              {r.needs && <p className="needs"><Lines items={pick(lang, r.needs)} /></p>}
            </li>
          ))}
        </ul>
      ),
    }] : []),
    ...(['environment', 'support'] as const).flatMap((k) => (q[k].length ? [{ name: WORDS[k], at: at(k), body: <Columns lang={lang} items={q[k]} at={(r) => at(`${k}/${r.i}`)} /> }] : [])),
    ...(q.apply.length ? [{ name: WORDS.apply, at: at('apply'), body: <ul className="applies" style={{ '--cols': Math.min(2, q.apply.length) } as CSSProperties}>{q.apply.map(way)}</ul> }] : []),
  ];
  return <Part lang={lang} id="recruitment"><Entries lang={lang} rows={rows} /></Part>;
};
