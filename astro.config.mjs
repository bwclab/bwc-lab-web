import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

// 배포에 따라 달라지는 것. 빌드할 때의 환경 변수는 여기에서만 읽는다(시험용 내용의 CONTENT는 lab/load.ts)
// SITE_URL: 사이트의 주소(https://example.org). VERCEL_PROJECT_PRODUCTION_URL: Vercel이 넣어 주는 대표 주소의 도메인. SITE_NOINDEX: 값이 있으면 검색에 나오지 않게 한다
const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL: domain, SITE_NOINDEX } = process.env;
// 앞에 https://를 붙이면 https://https/…가 되어, 틀린 주소로 빌드된다
if (!SITE_URL && domain?.includes('://')) throw new Error(`VERCEL_PROJECT_PRODUCTION_URL에는 도메인만 적습니다(example.org). 온 주소는 SITE_URL에 적으세요. 지금 값: ${domain}`);

export default defineConfig({
  output: 'static',
  // 없으면 온 주소가 있어야 하는 것(<head>의 canonical, og:url, alternate, og:image와 robots.txt, sitemap.xml)이 빠진다
  site: SITE_URL || (domain ? `https://${domain}` : undefined),
  integrations: [react()],
  devToolbar: { enabled: false },
  vite: {
    define: { 'import.meta.env.NOINDEX': JSON.stringify(Boolean(SITE_NOINDEX)) },
    // 동작 스크립트(layouts/Page.astro)는 HTML 안에 넣는다: 따로 받으면 그동안 메뉴가 듣지 않고, 부분의 주소로 연 페이지가 늦게 보인다
    build: { assetsInlineLimit: (file) => /\/Page\.astro[^/]*\.js$/.test(file) || undefined },
  },
});
