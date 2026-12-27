// 페이지의 주소. 영어는 앞에 아무것도 없고 한국어는 /ko가 붙는다.
import type { Page } from '../lab/pages.ts';
import type { Lang } from '../lab/types.ts';

const at = (lang: Lang, path: string) => (lang === 'ko' ? '/ko' + path : path || '/');
export const paths = {
  home: (lang: Lang) => at(lang, ''),
  professor: (lang: Lang) => at(lang, '/professor'),
  /** kind: 그 종류의 논문만 고른 채로 연다 */
  publications: (lang: Lang, kind = '') => at(lang, '/publications') + (kind && '?kind=' + kind),
  topic: (lang: Lang, id: string) => at(lang, '/research/' + id),
  member: (lang: Lang, id: string) => at(lang, '/members/' + id),
  /** 스크롤 페이지의 한 곳. id: 메뉴의 부분(professor), 주제의 카드(topic-otfs). 홈은 맨 위라서 #가 붙지 않는다 */
  part: (lang: Lang, id: string) => at(lang, '') + (id === 'home' ? '' : '#' + id),
  /** 있는 페이지(lab/pages.ts)의 주소 */
  of: (lang: Lang, page: Page) => (page.view === 'topic' ? paths.topic(lang, page.id) : paths[page.view](lang)),
};
