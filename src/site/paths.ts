// 페이지의 주소. 영어는 앞에 아무것도 없고 한국어는 /ko가 붙는다.
import type { Page } from '../lab/pages.ts';
import type { Lang } from '../lab/types.ts';

const at = (lang: Lang, path: string) => (lang === 'ko' ? '/ko' + path : path || '/');
/** 연구 실적의 전체 목록. kind: 그 종류의 논문만 고른 채로 연다. 아래의 둘은 방문자가 받는 스크립트(behavior/choose.ts)도 쓴다 */
export const publications = (lang: Lang, kind = '') => at(lang, '/publications') + (kind && '?kind=' + kind);
/** 그 주소의 ? 뒤에서 고른 종류. 없으면 '' */
export const kindIn = (search: string) => new URLSearchParams(search).get('kind') ?? '';
export const paths = {
  home: (lang: Lang) => at(lang, ''),
  professor: (lang: Lang) => at(lang, '/professor'),
  publications,
  topic: (lang: Lang, id: string) => at(lang, '/research/' + id),
  member: (lang: Lang, id: string) => at(lang, '/members/' + id),
  /** 스크롤 페이지의 한 곳. id: 메뉴의 부분(professor), 주제의 카드(topic-otfs). 홈은 맨 위라서 #가 붙지 않는다 */
  part: (lang: Lang, id: string) => at(lang, '') + (id === 'home' ? '' : '#' + id),
  /** 있는 페이지(lab/pages.ts)의 주소 */
  of: (lang: Lang, page: Page) => ('id' in page ? paths[page.view](lang, page.id) : paths[page.view](lang)),
};
const WITH_ID = { research: 'topic', members: 'member' } as const;
/** paths.of의 반대: 주소의 경로가 가리키는 언어와 페이지. 이 사이트의 페이지가 될 수 없는 경로이면 null. id가 정말 있는지는 보지 않는다 */
export const pageAt = (path: string): { lang: Lang; page: Page } | null => {
  const found = path.match(/^(?=\/)(\/ko(?=\/|$))?((?:\/[^/]+)*)\/?$/);
  if (!found) return null;
  const [, ko, rest] = found, [, name = '', id, ...more] = rest!.split('/');
  const page: Page | null = more.length ? null
    : id ? (name === 'research' || name === 'members' ? { view: WITH_ID[name], id } : null)
    : name === '' ? { view: 'home' } : name === 'professor' || name === 'publications' ? { view: name } : null;
  return page && { lang: ko ? 'ko' : 'en', page };
};
