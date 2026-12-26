// 페이지의 주소. 영어는 앞에 아무것도 없고 한국어는 /ko가 붙는다.
import type { Lang } from '../lab/types.ts';

const at = (lang: Lang, path: string) => (lang === 'ko' ? '/ko' + path : path || '/');
export const paths = {
  home: (lang: Lang) => at(lang, ''),
  professor: (lang: Lang) => at(lang, '/professor'),
  /** kind: 그 종류의 논문만 고른 채로 연다 */
  publications: (lang: Lang, kind = '') => at(lang, '/publications') + (kind && '?kind=' + kind),
  topic: (lang: Lang, id: string) => at(lang, '/research/' + id),
  member: (lang: Lang, id: string) => at(lang, '/members/' + id),
};
