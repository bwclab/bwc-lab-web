// 연구 실적: 최신 논문 6편. 전체와 종류별 목록은 세부 페이지에 있다.
import { kindsOf, range } from '../lab/papers.ts';
import { WORDS } from './copy.ts';
import { Papers } from './Papers.tsx';
import { Nothing, Part, Under } from './parts.tsx';
import { paths } from './paths.ts';
import { Arrow, pick, type View } from './view.tsx';

const FIRST = 6;

export const Publications = ({ lab: { papers }, lang, edit }: View) => {
  if (!papers.length) return <Part lang={lang} id="publications"><Nothing lang={lang} /></Part>;
  const more = (
    <>
      <Under>{`${pick(lang, WORDS.count(papers.length))}, ${range(papers)}`}</Under>
      <nav className="rows" aria-label={pick(lang, WORDS.kinds)}>
        {kindsOf(papers).map((k) => <a className="row" key={k.id} id={'to-' + k.id} data-in="" href={paths.publications(lang, k.id)}>{pick(lang, k.many) + ' '}<span>{k.count}</span></a>)}
      </nav>
    </>
  );
  return (
    <Part lang={lang} id="publications" more={more}>
      <div data-in=""><Papers papers={papers} level="h3" first={FIRST} lang={lang} edit={edit} /></div>
      <a className="wide" id="to-all" data-in="" href={paths.publications(lang)}>{pick(lang, WORDS.whole(papers.length))}<Arrow way="right" /></a>
    </Part>
  );
};
