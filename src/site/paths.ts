// 페이지의 주소. 영어는 앞에 아무것도 없고 한국어는 /ko가 붙는다.
import type { Lang } from '../lab/types.ts';

const at = (lang: Lang, path: string) => (lang === 'ko' ? '/ko' + path : path || '/');
export const paths = {
  home: (lang: Lang) => at(lang, ''),
  professor: (lang: Lang) => at(lang, '/professor'),
  publications: (lang: Lang) => at(lang, '/publications'),
  topic: (lang: Lang, id: string) => at(lang, '/research/' + id),
  member: (lang: Lang, id: string) => at(lang, '/members/' + id),
};
