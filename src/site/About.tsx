// 연구실 소개: 설립 목적, 연구 비전, 연구 목표, 주요 연구 방향. 모두 스크롤 페이지에 나온다. 하나도 없으면 다른 부분과 달리 "작성 예정" 없이 메뉴와 함께 빠진다.
import { hasAbout } from '../lab/pages.ts';
import { WORDS } from './copy.ts';
import { Columns, Entries, Part, Told, TopicLinks } from './parts.tsx';
import { marks, pick, whole, type View } from './view.tsx';

export const About = ({ lab, lang, edit }: View) => {
  if (!hasAbout(lab)) return null;
  const { goals, directions } = lab.about, at = (k: string) => marks(edit)('about/' + k);
  const rows = [
    ...(['purpose', 'vision'] as const).flatMap((k) => { const both = lab.about[k]; return both ? [{ k, body: <p className="say" data-in="">{whole(pick(lang, both))}</p> }] : []; }),
    ...(goals.length ? [{ k: 'goals' as const, body: <Columns lang={lang} items={goals} at={(r) => at('goals/' + r.i)} /> }] : []),
    ...(directions.length ? [{
      k: 'directions' as const,
      body: (
        <ul className="directions">
          {directions.map((r) => (
            <li className="topic-of" key={r.i} data-in="" {...at('directions/' + r.i)}>
              <div><Told lang={lang} item={r} /></div>
              {r.topics.length > 0 && <TopicLinks lab={lab} lang={lang} topics={r.topics} from={r.i} />}
            </li>
          ))}
        </ul>
      ),
    }] : []),
  ];
  return (
    <Part lang={lang} id="about">
      <Entries lang={lang} rows={rows.map(({ k, body }) => ({ name: WORDS[k], at: at(k), body }))} />
    </Part>
  );
};
