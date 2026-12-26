import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  integrations: [react()],
  devToolbar: { enabled: false },
  // 동작 스크립트(layouts/Page.astro)는 HTML 안에 넣는다: 따로 받으면 그동안 메뉴가 듣지 않고, 부분의 주소로 연 페이지가 늦게 보인다
  vite: { build: { assetsInlineLimit: (file) => /\/Page\.astro[^/]*\.js$/.test(file) || undefined } },
});
