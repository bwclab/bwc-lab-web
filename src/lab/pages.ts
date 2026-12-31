// 이 사이트에 있는 페이지. src/pages/가 이 목록대로 두 언어의 HTML을 만든다. 주소는 site/paths.ts가 정한다.
import { NAV } from '../site/copy.ts';
import { hasPage } from './topics.ts';
import type { Lab, Professor } from './types.ts';

/** member: 그 사람의 팝업이 열린 스크롤 페이지 */
export type Page = { view: 'home' | 'professor' | 'publications' } | { view: 'topic'; id: string } | { view: 'member'; id: string };

/** 지도교수의 이력 가운데 내용이 있는 것. 세부 페이지에만 나오고, 하나도 없으면 그 페이지도 없다 */
export const historyOf = (p: Professor) => (['education', 'career', 'activities'] as const).filter((k) => p[k].length);
/** 연구실 소개에 보여 줄 글이 있는지. 하나도 없으면 그 부분과 메뉴가 없다(2026-12-31 사용자의 요청으로 비웠다) */
export const hasAbout = ({ about: a }: Lab) => Boolean(a.purpose || a.vision || a.goals.length || a.directions.length);
/** 이 내용으로 만든 사이트의 메뉴. 스크롤 페이지의 부분([data-part])과 수와 순서가 같아야 한다(behavior/follow.js) */
export const navOf = (lab: Lab) => NAV.filter((n) => n.id !== 'about' || hasAbout(lab));
/** 명단에 나오는 순서대로 모든 구성원 */
export const peopleOf = (lab: Lab) => lab.members.flatMap((l) => l.people);
/** 스크롤 페이지, 보여 줄 것이 있는 세부 페이지, 구성원 한 사람마다 하나 */
export const pagesOf = (lab: Lab): Page[] => [
  { view: 'home' },
  ...(historyOf(lab.professor).length ? [{ view: 'professor' } as const] : []),
  ...(lab.papers.length ? [{ view: 'publications' } as const] : []),
  ...lab.topics.filter((t) => hasPage(lab, t)).map(({ id }) => ({ view: 'topic', id }) as const),
  ...peopleOf(lab).map(({ id }) => ({ view: 'member', id }) as const),
];
