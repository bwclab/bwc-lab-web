import { fileURLToPath } from 'node:url';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import { dbOf, pull } from './src/lab/pull.ts';

// 배포에 따라 달라지는 것. 빌드할 때의 환경 변수는 여기에서 읽는다(수정 화면의 PUBLIC_SUPABASE_…는 admin/client.ts도)
// SITE_URL: 사이트의 주소(https://example.org). VERCEL_PROJECT_PRODUCTION_URL: Vercel이 넣어 주는 대표 주소의 도메인. SITE_NOINDEX: 값이 있으면 검색에 나오지 않게 한다
const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL: domain, SITE_NOINDEX } = process.env;
// 앞에 https://를 붙이면 https://https/…가 되어, 틀린 주소로 빌드된다
if (!SITE_URL && domain?.includes('://')) throw new Error(`VERCEL_PROJECT_PRODUCTION_URL에는 도메인만 적습니다(example.org). 온 주소는 SITE_URL에 적으세요. 지금 값: ${domain}`);

/** 사이트를 만들 내용의 폴더를 정한다(.env나 환경 변수): CONTENT, 없으면 DB의 가장 최근 버전을 받은 것, DB도 연결하지 않았으면 content/ */
const content = {
  name: 'content',
  hooks: {
    async 'astro:config:setup'({ command, config, updateConfig, logger }) {
      if (command !== 'build' && command !== 'dev') return;
      const env = loadEnv(command === 'dev' ? 'development' : 'production', fileURLToPath(config.root), ['PUBLIC_', 'CONTENT']);
      const use = (dir) => { updateConfig({ vite: { define: { 'process.env.CONTENT': JSON.stringify(dir) } } }); };
      if (env.CONTENT) return use(env.CONTENT);
      const db = dbOf(env);
      if (!db) {
        // 환경 변수가 지워졌을 때 말없이 옛 내용이 나가지 않게 한다
        if (process.env.VERCEL_ENV === 'production') throw new Error('운영 배포인데 PUBLIC_SUPABASE_URL과 PUBLIC_SUPABASE_PUBLISHABLE_KEY가 없습니다. Vercel의 환경 변수에 적거나, DB 없이 만들려면 CONTENT에 내용의 폴더를 적으세요.');
        return use('content');
      }
      // 호스팅이 빌드 사이에 남겨 두는 곳이라, 받아 둔 사진을 다음 빌드가 다시 쓴다
      const to = fileURLToPath(new URL('content/', config.cacheDir)), { id } = await pull(to, db);
      logger.info(`DB의 버전 ${id}로 만듭니다.`);
      use(to);
    },
  },
};
/** 브라우저에 나가는 값은 Vite가 마지막에 정한 것으로 한 번 더 확인한다(CONTENT를 주면 위에서 보지 않는다) */
const checked = { name: 'supabase-env', configResolved: ({ env }) => { dbOf(env); } };

/** 수정 화면이 쓰는 사이트의 코드는 한 벌 더 묶는다. 함께 쓰면 번들러가 방문자의 동작 스크립트에서 그 부분을 파일로 떼어 내고, 그러면 HTML 안에 넣지 못한다 */
const apart = {
  name: 'apart',
  apply: 'build',
  enforce: 'pre',
  applyToEnvironment: ({ name }) => name === 'client',
  async resolveId(source, importer, options) {
    if (!importer || !/\/src\/admin\/|[?&]apart$/.test(importer.replaceAll('\\', '/'))) return;
    const its = await this.resolve(source, importer.replace(/[?&]apart$/, ''), { ...options, skipSelf: true });
    if (!its || its.external) return its;
    if (/[?&]url$/.test(its.id)) return { ...its, id: `${its.id}&apart` };
    return /\/src\/(site|lab)\/.+\.(js|tsx?)$/.test(its.id.replaceAll('\\', '/')) ? { ...its, id: `${its.id}?apart` } : its;
  },
};

export default defineConfig({
  output: 'static',
  // 없으면 온 주소가 있어야 하는 것(<head>의 canonical, og:url, alternate, og:image와 robots.txt, sitemap.xml)이 빠진다
  site: SITE_URL || (domain ? `https://${domain}` : undefined),
  integrations: [react(), content],
  devToolbar: { enabled: false },
  vite: {
    plugins: [checked, apart],
    define: { 'import.meta.env.NOINDEX': JSON.stringify(Boolean(SITE_NOINDEX)) },
    // 동작 스크립트(layouts/Page.astro)는 HTML 안에 넣는다: 따로 받으면 그동안 메뉴가 듣지 않고, 부분의 주소로 연 페이지가 늦게 보인다
    build: { assetsInlineLimit: (file) => /\/Page\.astro[^/]*\.js$/.test(file) || undefined },
  },
});
