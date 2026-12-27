// 세부 페이지들이 함께 쓰는 조각: 돌아가는 링크, 둘째 탭 줄이 있는 파란 카드, 처음 열 때의 차례.
import type { CSSProperties, ReactNode } from 'react';
import type { Lang, Pair } from '../lab/types.ts';
import { Arrow, pick } from './view.tsx';

/** 위에서 n번째로 떠오르는 것(.rise)의 차례 */
export const wait = (n: number): CSSProperties => ({ animationDelay: (0.06 + n * 0.05).toFixed(2) + 's' });

/** 제목 위의 돌아가는 링크. say: 읽어 주는 이름. from: 이 페이지를 연 부분의 id마다 링크가 따로 있을 때 그 id(behavior/ways.ts가 하나만 보인다) */
export const Back = ({ lang, to, name, say, from, hidden }: { lang: Lang; to: string; name: Pair; say: Pair; from?: string; hidden?: boolean }) => (
  <a className="back" href={to} aria-label={pick(lang, say)} data-from={from} hidden={hidden}><Arrow way="left" />{pick(lang, name)}</a>
);

/**
 * 둘째 탭 줄(.sub들)이 있는 파란 카드. 탭은 다른 페이지로 가는 링크들(주제)이고, list를 켜면 이 페이지의 목록을 고르는 버튼들(연구 실적)이다.
 * cols: 탭이 아래와 이어진 한 줄이 되지 않는 폭에서 한 줄에 놓이는 버튼의 수. 그 폭은 주제에서는 탭의 수에 따라 다르고 page.css에 있다(data-tabs. 9개부터는 늘 버튼이다).
 * 연구 실적에서는 kinds.css에 있다: 1200px보다 좁으면 버튼이고, cols는 820px부터의 수다(그보다 좁으면 두 개씩).
 */
export const TabbedHero = ({ label, tabs, cols, list, children }: { label: string; tabs: ReactNode[]; cols: number; list?: boolean; children: ReactNode }) => {
  const Subs = list ? 'div' : 'nav';
  return (
    <section className="hero" data-tabs={Math.min(9, tabs.length)} style={{ '--n': tabs.length, '--cols': cols } as CSSProperties}>
      {children}
      <Subs className="subs" role={list ? 'tablist' : undefined} aria-label={label}>
        <span className="veil" aria-hidden="true" />
        <span className="sheet" aria-hidden="true" />
        {tabs}
      </Subs>
    </section>
  );
};
