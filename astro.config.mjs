import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  // 사이트의 주소(https://example.org). 없으면 <head>에 canonical, og:url, alternate가 빠진다(layouts/Page.astro)
  site: process.env.SITE_URL || undefined,
  integrations: [react()],
  devToolbar: { enabled: false },
  // 동작 스크립트(layouts/Page.astro)는 HTML 안에 넣는다: 따로 받으면 그동안 메뉴가 듣지 않고, 부분의 주소로 연 페이지가 늦게 보인다
  vite: { build: { assetsInlineLimit: (file) => /\/Page\.astro[^/]*\.js$/.test(file) || undefined } },
});
