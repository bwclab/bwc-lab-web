// 논문 목록: 연도마다 묶이고, 놓인 자리의 폭에 맞춰 배치된다. 스크롤 페이지, 연구 실적의 세부 페이지, 주제의 세부 페이지가 함께 쓴다.
import { byYear } from '../lab/papers.ts';
import type { Lang, Pair, Paper } from '../lab/types.ts';
import { KINDS, WORDS } from './copy.ts';
import { marks, pick } from './view.tsx';

const say = (lang: Lang, v: string | Pair = '') => (typeof v === 'string' ? v : pick(lang, v));

const Entry = ({ paper: p, lang, edit }: { paper: Paper; lang: Lang; edit?: boolean }) => {
  const title = say(lang, p.title), venue = say(lang, p.venue), kind = KINDS.find((k) => k.id === p.kind);
  const its = { className: 'name', lang: /[가-힣]/.test(title) ? 'ko' : 'en' };
  return (
    <li className="entry in" {...marks(edit)('paper/' + p.id)}>
      <div>
        {p.link ? <a {...its} href={p.link}>{title}</a> : <span {...its}>{title}</span>}
        {p.authors && <p className="authors">{say(lang, p.authors)}</p>}
        <p className="where"><span>{venue}</span>{(venue && p.place ? ', ' : '') + (p.place ?? '')}</p>
      </div>
      <div className="side">
        {kind && <span>{pick(lang, kind.one)}</span>}
        {p.link && <a className="doi" href={p.link} tabIndex={-1}>{p.label}</a>}
        {p.code && <span><a className="code" href={p.code} aria-label={pick(lang, WORDS.codeOf(title))}>{pick(lang, WORDS.code)}</a></span>}
      </div>
    </li>
  );
};

/** papers: 최신 것부터. level: 연도의 제목 단계. first: 앞에서부터 이만큼만(해의 중간이어도 끊는다) */
export const Papers = ({ papers, level: Name, first, lang, edit }: { papers: Paper[]; level: 'h2' | 'h3'; first?: number; lang: Lang; edit?: boolean }) => (
  <div className="list">
    {byYear(papers, first).map((y) => (
      <section className="year" key={y.year}>
        <div className="when in">
          <Name>{y.year || pick(lang, WORDS.press)}</Name>
          <p>{pick(lang, WORDS.inYear(y.count))}</p>
        </div>
        <ul>{y.papers.map((p, i) => <Entry key={p.id ?? i} paper={p} lang={lang} edit={edit} />)}</ul>
      </section>
    ))}
  </div>
);
