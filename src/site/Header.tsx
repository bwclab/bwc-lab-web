// 메뉴 줄: 메뉴의 수만큼의 탭(lab/pages.ts의 navOf), 언어 버튼, 테마 토글, 좁은 화면의 메뉴 버튼과 펼친 메뉴.
// 상태는 속성에만 있고(data-loose, data-now, aria-current, aria-checked, aria-expanded) behavior/가 바꾼다. 여기서는 처음 모습을 그린다.
import type { CSSProperties } from 'react';
import { navOf, type Page } from '../lab/pages.ts';
import type { Lab, Lang } from '../lab/types.ts';
import { WORDS } from './copy.ts';
import { paths } from './paths.ts';
import { other, pick } from './view.tsx';

const Icon = ({ name, d }: { name: string; d: string }) => (
  <svg className={name} aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d={d} />
  </svg>
);

const Lamp = ({ lang }: { lang: Lang }) => (
  <button className="lamp" type="button" role="switch" aria-checked="false" aria-label={pick(lang, WORDS.dark)}>
    <span className="track">
      <span className="knob">
        <svg className="sun" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <circle cx="8" cy="8" r="2.9" fill="currentColor" stroke="none" />
          <path d="M8 1.3v1.3M8 13.4v1.3M1.3 8h1.3M13.4 8h1.3M3.3 3.3l.9.9M11.8 11.8l.9.9M12.7 3.3l-.9.9M4.2 11.8l-.9.9" />
        </svg>
        <svg className="moon" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <path d="M13.6 9.7A6 6 0 0 1 6.3 2.4a6 6 0 1 0 7.3 7.3z" fill="currentColor" stroke="none" />
        </svg>
      </span>
    </span>
  </button>
);

// 세부 페이지가 속한 메뉴
const PART = { home: 'home', topic: 'home', professor: 'professor', publications: 'publications' };

/** page: 없는 주소의 화면이면 없다. 홈에 속하고, 언어 버튼은 다른 언어의 홈으로 간다(pages/404.astro가 지금 주소의 것으로 고친다) */
export const Header = ({ lab, lang, page }: { lab: Lab; lang: Lang; page?: Page }) => {
  const at = !page || page.view === 'member' ? { view: 'home' as const } : page; // 메뉴와 언어 버튼은 팝업을 닫은 뒤에 쓰므로 구성원의 주소에서도 스크롤 페이지의 것이다
  const nav = navOf(lab), part = nav.findIndex((n) => n.id === PART[at.view]), current = (i: number) => (i === part ? 'true' : 'false');
  const to = (id: string) => (page && at.view === 'home' ? '#' + id : paths.part(lang, id));
  return (
    <header className="top" data-loose="no">
      <nav className="tabs" data-now={part} aria-label="Main" style={{ '--n': nav.length } as CSSProperties}>
        <span className="ghost" aria-hidden="true" />
        <span className="mark" aria-hidden="true"><i /></span>
        {nav.map(({ id, name }, i) => <a className="tab" key={id} href={to(id)} aria-current={current(i)}>{pick(lang, name)}</a>)}
      </nav>
      <a className="swap" href={paths.of(other(lang), at)} hrefLang={other(lang)} lang={other(lang)}>{pick(lang, WORDS.swap)}</a>
      <Lamp lang={lang} />
      <button className="menu" type="button" aria-expanded="false" aria-label={pick(lang, WORDS.openMenu)} data-open-label={pick(lang, WORDS.openMenu)} data-close-label={pick(lang, WORDS.closeMenu)}>
        <Icon name="shut" d="M4 4l14 14M18 4L4 18" />
        <Icon name="open" d="M2 7h18M2 15h18" />
      </button>
      <nav className="menu" aria-label="Main" hidden>
        {nav.map(({ id, name }, i) => <a key={id} href={to(id)} aria-current={current(i)}>{pick(lang, name)}</a>)}
      </nav>
    </header>
  );
};
