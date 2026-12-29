// 논문 목록: 연도마다 묶이고, 놓인 자리의 폭에 맞춰 배치된다. 스크롤 페이지, 연구 실적의 세부 페이지, 주제의 세부 페이지가 함께 쓴다.
import type { CSSProperties, ReactNode } from 'react';
import { byYear } from '../lab/papers.ts';
import type { Lang, Pair, Paper } from '../lab/types.ts';
import { KINDS, WORDS } from './copy.ts';
import { marks, other, pick } from './view.tsx';

const say = (lang: Lang, v: string | Pair = '') => (typeof v === 'string' ? v : pick(lang, v));

/** behavior/choose.ts가 찾는 데 쓰는 것: 종류(copy.ts에 있는 것만), 주제, 이 언어의 글과 다를 때 다른 언어의 글. 나머지는 화면에 나온 글에서 읽는다 */
const sought = (p: Paper, kind: string | undefined, lang: Lang) => ({
  'data-kind': kind, 'data-topics': p.topics.join(' ') || undefined,
  'data-also': [p.title, p.authors, p.venue].filter((v) => typeof v === 'object').map((v) => pick(other(lang), v)).join(' ') || undefined,
});

const Entry = ({ paper: p, lang, edit, find, style }: { paper: Paper; lang: Lang; edit?: boolean; find?: boolean; style?: CSSProperties }) => {
  const title = say(lang, p.title), venue = say(lang, p.venue), kind = KINDS.find((k) => k.id === p.kind);
  const its = { className: 'name', lang: /[가-힣]/.test(title) ? 'ko' : 'en' };
  return (
    <li className="entry in" style={style} {...(find ? sought(p, kind?.id, lang) : {})} {...marks(edit)('paper/' + p.id)}>
      <div>
        {p.link ? <a {...its} href={p.link}>{title}</a> : <span {...its}>{title}</span>}
        {p.authors && <p className="authors">{say(lang, p.authors)}</p>}
        <p className="where"><span>{venue}</span>{(venue && p.place ? ', ' : '') + (p.place ?? '')}</p>
      </div>
      <div className="side">
        {kind && <span>{pick(lang, kind.one)}</span>}
        {p.link && <a className="doi" href={p.link} tabIndex={-1}>{p.label}</a>}
        {(p.code || p.video) && (
          <span>
            {p.code && <a className="code" href={p.code} aria-label={pick(lang, WORDS.codeOf(title))}>{pick(lang, WORDS.code)}</a>}
            {p.video && <a className="watch" href={p.video} aria-label={pick(lang, WORDS.videoOf(title))}>{pick(lang, WORDS.video)}</a>}
          </span>
        )}
      </div>
    </li>
  );
};

interface Props {
  /** 최신 것부터 */
  papers: Paper[];
  /** 연도의 제목 단계 */
  level: 'h2' | 'h3';
  /** 앞에서부터 이만큼만(해의 중간이어도 끊는다) */
  first?: number;
  /** 주면 처음 보일 때 위에서부터 차례로 떠오른다(papers.css) */
  turn?: 'a';
  /** 목록에서 찾을 수 있는 페이지에서만: 처음부터 보일 해의 수. 나머지 해는 HTML에는 있고 "더 보기" 뒤에 있다(kinds.css의 data-rest) */
  open?: number;
  /** 논문의 아래에 놓이는 것 */
  children?: ReactNode;
  lang: Lang;
  edit?: boolean;
}
export const Papers = ({ papers, level: Name, first, turn, open, children, lang, edit }: Props) => (
  <div className="list" data-turn={turn}>
    {byYear(papers, first).map((y, k, all) => {
      // 앞에 놓인 논문의 수가 차례다. 아홉째부터는 함께 떠오른다
      const rest = open !== undefined && k >= open, above = all.slice(0, k).reduce((n, a) => n + a.papers.length, 0), wait = (n: number) => (turn && !rest ? { animationDelay: Math.min(n, 8) * 40 + 'ms' } : undefined);
      return (
        <section className="year" key={y.year} data-rest={rest ? '' : undefined}>
          <div className="when in" style={wait(above)}>
            <Name>{y.year || pick(lang, WORDS.press)}</Name>
            <p>{pick(lang, WORDS.inYear(y.count))}</p>
          </div>
          <ul>{y.papers.map((p, i) => <Entry key={p.id ?? i} paper={p} lang={lang} edit={edit} find={open !== undefined} style={wait(above + i)} />)}</ul>
        </section>
      );
    })}
    {children}
  </div>
);
