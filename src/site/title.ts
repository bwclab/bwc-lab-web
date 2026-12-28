// <head>의 제목과 주소를 짓는 규칙. 빌드(head.ts)와 방문자가 받는 스크립트(behavior/heading.ts)가 함께 쓴다. 고정 문구(copy.ts)를 부르지 않는다: 스크립트에 딸려 간다.
import type { Page } from '../lab/pages.ts';
import type { Lang } from '../lab/types.ts';
import { paths } from './paths.ts';

/** name: 그 페이지의 h1과 같은 글. 스크롤 페이지는 ''. lab: 연구실의 온 이름 */
export const titleOf = (name: string, lab: string) => [name, lab].filter(Boolean).join(' | ');
/** 그 페이지의 온 주소. site: 사이트의 주소. ? 뒤와 # 뒤는 들어가지 않는다 */
export const addressOf = (site: string | URL, lang: Lang, page: Page) => new URL(paths.of(lang, page), site).href;
