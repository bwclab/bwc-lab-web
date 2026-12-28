// 검색 로봇이 읽는 파일의 글. 주소는 <head>의 canonical, alternate(layouts/Page.astro)와 같은 규칙(addressOf)으로 짓는다.
import type { Page } from '../lab/pages.ts';
import { addressOf } from './title.ts';

const xml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const robots = (site: string) => `User-agent: *
Allow: /

Sitemap: ${new URL('/sitemap.xml', site).href}
`;
/** 모든 페이지의 두 언어. 항목마다 그 페이지의 다른 언어의 주소가 함께 있다 */
export const sitemap = (site: string, pages: Page[]) => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${(['en', 'ko'] as const).flatMap((lang) => pages.map((page) => {
  const to = { en: xml(addressOf(site, 'en', page)), ko: xml(addressOf(site, 'ko', page)) };
  const others = Object.entries({ ...to, 'x-default': to.en }).map(([l, href]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${href}"/>\n`);
  return `  <url>\n    <loc>${to[lang]}</loc>\n${others.join('')}  </url>\n`;
})).join('')}</urlset>
`;
