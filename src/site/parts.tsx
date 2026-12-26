// 스크롤 페이지의 부분들이 함께 쓰는 조각.
import type { ReactNode } from 'react';
import type { Lang, Pair } from '../lab/types.ts';
import { NAV, WORDS } from './copy.ts';
import { pick } from './view.tsx';

/** 내용이 아직 없는 곳 */
export const Later = ({ lang }: { lang: Lang }) => <span className="later">{pick(lang, WORDS.later)}</span>;
/** 그림이 들어갈 빈 자리 */
export const Slot = ({ lang, label }: { lang: Lang; label: Pair }) => <div className="slot">{pick(lang, label)}</div>;
/** 부분의 제목 아래에 놓이는 짧은 글 */
export const Under = ({ children, ...at }: { children: ReactNode }) => <p className="under" {...at}>{children}</p>;

/** 왼쪽에 제목, 오른쪽에 내용. more: 제목 아래에 놓이는 것. first: 파란 카드 바로 아래의 부분(선이 없음) */
export const Beside = ({ title, more, first, children }: { title: string; more?: ReactNode; first?: boolean; children: ReactNode }) => (
  <div className={first ? 'part first' : 'part'} {...(first ? { 'data-stay': '' } : {})}>
    <div className="left">
      <h2 data-in="">{title}</h2>
      {more}
    </div>
    <div className="right">{children}</div>
  </div>
);

/** 메뉴의 한 부분. n: 메뉴에서 몇 번째인지 */
export const Part = ({ lang, n, more, children }: { lang: Lang; n: number; more?: ReactNode; children: ReactNode }) => (
  <section id={NAV[n]!.id} data-part="" tabIndex={-1}>
    <div className="line" data-in="line" />
    <Beside title={pick(lang, NAV[n]!.name)} more={more}>{children}</Beside>
  </section>
);
