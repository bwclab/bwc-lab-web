// 세부 페이지들이 함께 쓰는 조각: 돌아가는 링크, 둘째 탭 줄이 있는 파란 카드, 처음 열 때의 차례.
import type { CSSProperties, ReactNode } from 'react';
import type { Lang, Pair } from '../lab/types.ts';
import { Arrow, pick } from './view.tsx';

/** 위에서 n번째로 떠오르는 것(.rise)의 차례 */
export const wait = (n: number): CSSProperties => ({ animationDelay: (0.06 + n * 0.05).toFixed(2) + 's' });

/** 제목 위의 돌아가는 링크. say: 읽어 주는 이름 */
export const Back = ({ lang, to, name, say }: { lang: Lang; to: string; name: Pair; say: Pair }) => (
  <a className="back" href={to} aria-label={pick(lang, say)}><Arrow way="left" />{pick(lang, name)}</a>
);

/**
 * 둘째 탭 줄(.sub들)이 있는 파란 카드. cols: 탭이 한 줄에 다 놓이지 않는 폭에서 한 줄에 놓이는 수.
 * 그 폭은 탭의 수에 따라 다르고 page.css에 있다(data-tabs). 9개부터는 어느 폭에서도 한 줄에 놓이지 않는다.
 */
export const TabbedHero = ({ label, tabs, cols, children }: { label: string; tabs: ReactNode[]; cols: number; children: ReactNode }) => (
  <section className="hero" data-tabs={Math.min(9, tabs.length)} style={{ '--n': tabs.length, '--cols': cols } as CSSProperties}>
    {children}
    <nav className="subs" aria-label={label}>
      <span className="veil" aria-hidden="true" />
      <span className="sheet" aria-hidden="true" />
      {tabs}
    </nav>
  </section>
);
