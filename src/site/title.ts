// <head>의 제목과 주소를 짓는 규칙. 빌드(head.ts)와 방문자가 받는 스크립트(behavior/heading.ts)가 함께 쓴다. 고정 문구(copy.ts)를 부르지 않는다: 스크립트에 딸려 간다.
import type { Page } from '../lab/pages.ts';
import type { Lang } from '../lab/types.ts';
import { paths } from './paths.ts';

/** 탭의 제목. name: 그 페이지의 h1과 같은 글. 스크롤 페이지는 ''이고 두 언어의 제목이 같다(2026-12-29 사용자 요청) */
export const titleOf = (name: string) => `${name || 'Kwonhue'} | BWC Lab.`;
/** 그 페이지의 온 주소. site: 사이트의 주소. ? 뒤와 # 뒤는 들어가지 않는다 */
export const addressOf = (site: string | URL, lang: Lang, page: Page) => new URL(paths.of(lang, page), site).href;
