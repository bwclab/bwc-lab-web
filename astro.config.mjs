import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

// 배포에 따라 달라지는 것. 빌드할 때의 환경 변수는 여기에서만 읽는다(시험용 내용의 CONTENT는 lab/load.ts, 수정 화면의 PUBLIC_SUPABASE_…는 admin/client.ts)
// SITE_URL: 사이트의 주소(https://example.org). VERCEL_PROJECT_PRODUCTION_URL: Vercel이 넣어 주는 대표 주소의 도메인. SITE_NOINDEX: 값이 있으면 검색에 나오지 않게 한다
const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL: domain, SITE_NOINDEX } = process.env;
// 앞에 https://를 붙이면 https://https/…가 되어, 틀린 주소로 빌드된다
if (!SITE_URL && domain?.includes('://')) throw new Error(`VERCEL_PROJECT_PRODUCTION_URL에는 도메인만 적습니다(example.org). 온 주소는 SITE_URL에 적으세요. 지금 값: ${domain}`);

/** 수정 화면이 쓰는 Supabase의 주소와 키(.env나 환경 변수). 브라우저에 나가므로 공개해도 되는 것인지 확인한다. 값은 오류에 적지 않는다: 비밀 키일 수 있다 */
const checked = {
  name: 'supabase-env',
  configResolved({ env: { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } }) {
    if (!url && !key) return; // 수정 화면은 연결되지 않은 모습이 된다
    if (!url || !key) throw new Error(`PUBLIC_SUPABASE_URL과 PUBLIC_SUPABASE_PUBLISHABLE_KEY는 함께 적거나 둘 다 비웁니다. 없는 것: ${url ? 'PUBLIC_SUPABASE_PUBLISHABLE_KEY' : 'PUBLIC_SUPABASE_URL'}`);
    if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/.test(url)) throw new Error('PUBLIC_SUPABASE_URL에는 프로젝트의 주소만 적습니다(https://example.supabase.co). 뒤에 경로를 붙이지 않고, DB에 접속하는 주소는 쓰지 않습니다.');
    // 값 전체가 공개 키 하나여야 한다. 뒤에 다른 키가 이어져 있으면 그것까지 브라우저에 나간다
    if (!/^sb_publishable_(?!.*sb_(secret|publishable)_)[A-Za-z0-9_-]+$/.test(key)) throw new Error('PUBLIC_SUPABASE_PUBLISHABLE_KEY에는 공개해도 되는 키(sb_publishable_…) 하나만 적습니다. 예전 방식의 키(anon, service_role)는 받지 않습니다. 비밀 키(sb_secret_…, service_role)를 적었다면 지우고, 이미 배포했다면 Supabase에서 그 키를 폐기하세요.');
  },
};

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
  integrations: [react()],
  devToolbar: { enabled: false },
  vite: {
    plugins: [checked, apart],
    define: { 'import.meta.env.NOINDEX': JSON.stringify(Boolean(SITE_NOINDEX)) },
    // 동작 스크립트(layouts/Page.astro)는 HTML 안에 넣는다: 따로 받으면 그동안 메뉴가 듣지 않고, 부분의 주소로 연 페이지가 늦게 보인다
    build: { assetsInlineLimit: (file) => /\/Page\.astro[^/]*\.js$/.test(file) || undefined },
  },
});
