// 탭의 제목과 <head>의 주소(canonical, alternate). 짓는 규칙은 title.ts에 있다. 설명과 나머지 og:*는 로봇이 처음 받은 HTML에서만 읽으므로 고치지 않는다.
import type { Page } from '../../lab/pages.ts';
import type { Lang } from '../../lab/types.ts';
import { addressOf, titleOf } from '../title.ts';

/** 연구실의 온 이름이 적힌 태그. 언어를 바꾸면 words.ts가 그 언어의 것으로 바꾼다 */
export const LAB = 'meta[property="og:site_name"]';
/** html의 <head>를 그 페이지의 것으로 고친다. name: 그 페이지의 h1이나 팝업의 이름. 스크롤 페이지는 '' */
export const heading = (html: Document, lang: Lang, page: Page, name: string) => {
  const title = titleOf(name, html.querySelector<HTMLMetaElement>(LAB)?.content ?? '');
  if (html.title === title) html.title = ''; // 같은 글을 다시 적으면 브라우저가 지금 항목의 제목을 고치지 않는다. 항목만 바뀌었을 때 앞의 제목이 남는다
  html.title = title;
  // 사이트의 주소를 모르고 빌드했으면 하나도 없다
  for (const e of html.querySelectorAll<HTMLLinkElement>('link[rel="canonical"], link[rel="alternate"]')) e.setAttribute('href', addressOf(e.getAttribute('href')!, e.hreflang ? (e.hreflang === 'ko' ? 'ko' : 'en') : lang, page));
};
