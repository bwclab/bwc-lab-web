// 연구 분야: 주제마다 카드 하나. 카드 전체를 누르면 그 주제의 세부 페이지로 간다.
import type { CSSProperties } from 'react';
import type { Topic } from '../lab/types.ts';
import { hasPage, papersOf } from '../lab/topics.ts';
import { WORDS } from './copy.ts';
import { Beside, Under } from './parts.tsx';
import { paths } from './paths.ts';
import { Arrow, marks, pick, whole, type View } from './view.tsx';

const Door = ({ topic: t, lab, lang, edit }: View & { topic: Topic }) => {
  const mark = marks(edit), open = hasPage(lab, t), papers = papersOf(lab, t.id).length, name = pick(lang, t.name);
  const sum = papers ? WORDS.count(papers) : t.codes.length ? WORDS.codes(t.codes.length) : null;
  return (
    <article className={open ? 'door gate' : 'door'} id={'topic-' + t.id} data-in="" data-stay="">
      <div className="lead">
        <h3 {...mark(`topic/${t.id}/name`)}>{open ? <a className="into" href={paths.topic(lang, t.id)}>{name}</a> : name}</h3>
        {t.line && <p className="line-of" {...mark(`topic/${t.id}/line`)}>{whole(pick(lang, t.line))}</p>}
      </div>
      <div className="points">
        {t.parts.length > 0 && (
          <ul {...mark(`topic/${t.id}/parts`)}>
            {/* 글을 블록 요소에 담아야 언어가 바뀔 때 줄은 그대로 있고 글만 바뀐다 */}
            {t.parts.map((p, i) => <li key={i}><span>{whole(pick(lang, p))}</span></li>)}
          </ul>
        )}
      </div>
      <p className="sum"><span>{sum && pick(lang, sum)}</span>{open && <Arrow way="right" />}</p>
    </article>
  );
};

export const Research = (view: View) => {
  const { lab: { site, topics }, lang, edit } = view;
  if (!topics.length) return null;
  const cols = Math.min(3, topics.length === 4 ? 2 : topics.length); // 한 줄에 놓이는 카드 수
  return (
    <Beside first title={pick(lang, WORDS.research)} more={site.areas.length > 0 && <Under {...marks(edit)('site/areas')}>{site.areas.map((a) => pick(lang, a)).join(', ')}</Under>}>
      <div className="doors" style={{ '--cols': cols, '--cols-narrow': Math.min(2, cols) } as CSSProperties}>
        {topics.map((t) => <Door key={t.id} topic={t} {...view} />)}
      </div>
    </Beside>
  );
};
