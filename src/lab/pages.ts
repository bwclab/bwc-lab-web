// 이 사이트에 있는 페이지. src/pages/가 이 목록대로 두 언어의 HTML을 만든다. 주소는 site/paths.ts가 정한다.
import { hasPage } from './topics.ts';
import type { Lab, Professor } from './types.ts';

export type Page = { view: 'home' | 'professor' } | { view: 'topic'; id: string };

/** 지도교수의 이력 가운데 내용이 있는 것. 세부 페이지에만 나오고, 하나도 없으면 그 페이지도 없다 */
export const historyOf = (p: Professor) => (['education', 'career', 'activities'] as const).filter((k) => p[k].length);
/** 스크롤 페이지, 그리고 보여 줄 것이 있는 세부 페이지 */
export const pagesOf = (lab: Lab): Page[] => [
  { view: 'home' },
  ...(historyOf(lab.professor).length ? [{ view: 'professor' } as const] : []),
  ...lab.topics.filter((t) => hasPage(lab, t)).map(({ id }) => ({ view: 'topic', id }) as const),
];
