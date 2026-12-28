// robots.txt와 sitemap.xml. 사이트의 주소를 알고, 검색에 나오게 할 때만 만든다(astro.config.mjs).
// 검색에 나오지 않게 할 때 robots.txt로 막지 않는다: 로봇이 페이지를 읽어야 <head>의 noindex를 본다.
import type { APIRoute } from 'astro';
import { load } from '../lab/load.ts';
import { pagesOf } from '../lab/pages.ts';
import { robots, sitemap } from '../site/robots.ts';

export const getStaticPaths = () => {
  const { SITE, NOINDEX } = import.meta.env;
  return SITE && !NOINDEX ? Object.entries({ 'robots.txt': robots(SITE), 'sitemap.xml': sitemap(SITE, pagesOf(load())) }).map(([file, text]) => ({ params: { file }, props: { text } })) : [];
};
export const GET: APIRoute<{ text: string }> = ({ props }) => new Response(props.text);
