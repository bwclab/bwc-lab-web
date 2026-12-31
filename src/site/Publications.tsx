// 연구 실적: 최신 논문 6편과 지도교수의 저서. 논문의 전체와 종류별 목록은 세부 페이지에 있다.
import { booksOf, kindsOf, range, type Book } from '../lab/papers.ts';
import { WORDS } from './copy.ts';
import { Papers } from './Papers.tsx';
import { Nothing, Part, Under } from './parts.tsx';
import { paths } from './paths.ts';
import { Arrow, marks, pick, type View } from './view.tsx';

const FIRST = 6;

/** 저서: 논문 목록의 한 해와 같은 모양(papers.css). 시안에는 없다. 지도교수의 주요 활동에 적은 것이라 거기서 고친다 */
const Books = ({ books, lang, edit }: Omit<View, 'lab'> & { books: Book[] }) => (
  <div className="year" id="books" data-in="">
    <div className="when"><h3>{pick(lang, WORDS.books)}</h3></div>
    <ul>
      {books.map((b) => {
        const title = pick(lang, b.what), its = { className: 'name', lang: /[가-힣]/.test(title) ? 'ko' : 'en' };
        return (
          <li className="entry" key={b.i} {...marks(edit)(`professor/activities/${b.i}`)}>
            <div>
              {b.link ? <a {...its} href={b.link}>{title}</a> : <span {...its}>{title}</span>}
              {b.where && <p className="where"><span>{pick(lang, b.where)}</span></p>}
            </div>
            <div className="side">
              {b.year > 0 && <span>{b.year}</span>}
              {b.link && <a className="doi" href={b.link} tabIndex={-1}>{b.label}</a>}
            </div>
          </li>
        );
      })}
    </ul>
  </div>
);

export const Publications = ({ lab: { papers, professor }, lang, edit }: View) => {
  const books = booksOf(professor), told = (n: number, count: string, years: string) => n > 0 && <Under>{[count, years].filter(Boolean).join(', ')}</Under>;
  if (!papers.length && !books.length) return <Part lang={lang} id="publications"><Nothing lang={lang} /></Part>;
  const more = (
    <>
      {told(papers.length, pick(lang, WORDS.count(papers.length)), range(papers))}
      {told(books.length, pick(lang, WORDS.bookCount(books.length)), range(books))}
      {papers.length > 0 && (
        <nav className="rows" aria-label={pick(lang, WORDS.kinds)}>
          {kindsOf(papers).map((k) => <a className="row" key={k.id} id={'to-' + k.id} data-in="" href={paths.publications(lang, k.id)}>{pick(lang, k.many) + ' '}<span>{k.count}</span></a>)}
        </nav>
      )}
    </>
  );
  return (
    <Part lang={lang} id="publications" more={more}>
      {papers.length > 0 && (
        <>
          <div data-in=""><Papers papers={papers} level="h3" first={FIRST} lang={lang} edit={edit} /></div>
          <a className="wide" id="to-all" data-in="" href={paths.publications(lang)}>{pick(lang, WORDS.whole(papers.length))}<Arrow way="right" /></a>
        </>
      )}
      {books.length > 0 && <Books books={books} lang={lang} edit={edit} />}
    </Part>
  );
};
