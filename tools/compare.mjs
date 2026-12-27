// 시안(bwc-lab-handoff/preview.html)과 사이트를 같은 크롬, 같은 창 크기에서 찍어 픽셀로 비교한다.
//   npm run build && npm run compare -- --scope "#home" --widths 390,1440
//   npm run compare -- --page members/m01 --widths 1440x900,390x844
// 다른 픽셀의 비율이 --limit을 넘는 경우가 하나라도 있으면 종료 코드 1.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import puppeteer from 'puppeteer-core';

const { values: opt } = parseArgs({
  options: {
    page: { type: 'string', default: '' },
    scope: { type: 'string', default: '' },
    langs: { type: 'string', default: 'en,ko' },
    themes: { type: 'string', default: 'light,dark' },
    widths: { type: 'string', default: '390,768,1040,1440' },
    height: { type: 'string', default: '900' },
    limit: { type: 'string', default: '0.05' },
    out: { type: 'string', default: 'compare' },
    url: { type: 'string', default: '' },
    port: { type: 'string', default: '0' },
    pictures: { type: 'string', default: 'all' },
    window: { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
});
if (opt.help) {
  console.log(`--page      비교할 페이지: 비우면 스크롤 페이지, professor, publications, research/<주제 id>, members/<구성원 id>
--scope     맨 위에서 이 요소의 아래 끝까지만 비교: "#home". 비우면 페이지 전체
--langs     en,ko          --themes  light,dark          --widths  390,768,1040,1440. 높이도 다르면 1440x900,390x844
--window    페이지 전체가 아니라 창에 보이는 것만 비교. 구성원의 팝업은 창에 붙어 있으므로 늘 이렇게 한다
--height    창의 높이(900)  --limit   넘으면 실패로 보는 비율, %(0.05)
--out       그림을 둘 폴더(compare)  --pictures  all, 또는 different(다른 픽셀이 있는 경우만 그림을 저장)
--url       이미 띄운 사이트의 주소. 비우면 dist/를 직접 띄움  --port  그때의 포트(비우면 빈 포트)
환경 변수 CHROME: 크롬의 위치`);
  process.exit(0);
}
const stop = (why) => { console.error(why); process.exit(2); };
const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const langs = list(opt.langs), themes = list(opt.themes), height = Number(opt.height), sizes = list(opt.widths).map((s) => { const [w, h = height, ...more] = s.split('x').map(Number); return { width: more.length ? NaN : w, height: h }; }), limit = Number(opt.limit);
if (langs.some((l) => !['en', 'ko'].includes(l)) || themes.some((t) => !['light', 'dark'].includes(t)) || [...sizes.flatMap((s) => [s.width, s.height]), limit].some((n) => !Number.isFinite(n))) stop('언어는 en, ko, 테마는 light, dark, 폭과 높이와 기준은 숫자여야 합니다(폭은 390, 높이도 적으면 390x844). --help');

const design = path.join(root, 'bwc-lab-handoff', 'preview.html');
if (!fs.existsSync(design)) stop(`시안이 없습니다: ${design}\nbwc-lab-handoff/는 저장소에 없는 폴더입니다. 저장소의 맨 위에 두고 다시 실행하세요.`);
const chrome = [process.env.CHROME, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (!chrome) stop('크롬을 찾지 못했습니다. 환경 변수 CHROME에 실행 파일의 위치를 적으세요.');

// ---- 두 페이지의 주소 ----
const [kind, id] = opt.page.split('/');
const query = { '': {}, professor: { page: 'professor' }, publications: { page: 'papers' }, research: { page: 'topic', topic: id }, members: { who: id } }[kind];
if (!query) stop(`모르는 페이지: ${opt.page}. --help`);
const windowed = opt.window || kind === 'members';
if (windowed && opt.scope) stop('--scope는 창에 보이는 것만 비교할 때(--window, 구성원의 팝업) 함께 쓸 수 없습니다. --help');
const designAt = (lang, theme) => `${pathToFileURL(design)}?${new URLSearchParams({ lang, theme, ...query })}`;
const siteAt = (base, lang) => base.replace(/\/$/, '') + (lang === 'ko' ? '/ko' : '') + (opt.page ? '/' + opt.page : lang === 'ko' ? '' : '/');

// ---- dist/ 띄우기 ----
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const serve = async () => {
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) stop('dist/가 없습니다. npm run build를 먼저 실행하세요.');
  const server = http.createServer((req, res) => {
    const file = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const found = [file, path.join(file, 'index.html')].find((f) => f.startsWith(dist) && fs.statSync(f, { throwIfNoEntry: false })?.isFile());
    if (!found) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(found)] ?? 'application/octet-stream' }).end(fs.readFileSync(found));
  });
  await new Promise((done) => server.listen(Number(opt.port), '127.0.0.1', done));
  return server;
};

// ---- 찍기 ----
const shoot = async (browser, url, { width, height, theme, stored }) => {
  const context = await browser.createBrowserContext(), page = await context.newPage(), errors = [];
  try {
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && !m.location().url?.endsWith('/favicon.ico') && errors.push(m.text())); // 파비콘은 브라우저가 스스로 찾는다
    await page.setViewport({ width, height });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    if (stored) await page.evaluateOnNewDocument((t) => { try { localStorage.setItem('bwc-theme', t); } catch { /* 빈 페이지 */ } }, theme);
    const answer = await page.goto(url, { waitUntil: 'load' });
    if (answer && !answer.ok() && url.startsWith('http')) throw new Error(`${answer.status()} ${url}`);
    await page.waitForSelector('.foot');
    await page.evaluate(async () => {
      for (const i of document.images) i.loading = 'eager'; // 화면에 가까워질 때 받는 사진도 지금 받는다. 그러지 않으면 decode가 끝나지 않는다
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    if (!(await page.evaluate(() => [...document.fonts].some((f) => /BWC Sans/.test(f.family) && f.status === 'loaded')))) throw new Error('글꼴을 불러오지 못했습니다: ' + url);
    if (windowed) {
      if (kind === 'members' && !(await page.evaluate(() => document.querySelector('.pop')?.matches(':modal, :popover-open')))) throw new Error('팝업이 열리지 않았습니다: ' + url);
      return { image: PNG.sync.read(Buffer.from(await page.screenshot())), errors };
    }
    const full = await page.evaluate((scope) => {
      const e = scope ? document.querySelector(scope) : document.documentElement;
      return e && Math.ceil(scope ? e.getBoundingClientRect().bottom + scrollY : e.scrollHeight);
    }, opt.scope);
    if (!full) throw new Error(`${opt.scope}이(가) 없습니다: ${url}`);
    return { image: PNG.sync.read(Buffer.from(await page.screenshot({ clip: { x: 0, y: 0, width, height: full }, captureBeyondViewport: true }))), errors };
  } finally { await context.close(); }
};

// ---- 비교. 한쪽에만 있는 줄도 다른 픽셀로 센다 ----
const compare = (a, b) => {
  const width = Math.max(a.width, b.width), high = Math.max(a.height, b.height), gap = 24;
  const diff = new PNG({ width, height: high }), pair = new PNG({ width: width * 2 + gap, height: high });
  let count = 0, first = null;
  for (let y = 0; y < high; y++) for (let x = 0; x < width; x++) {
    const at = [a, b].map((p) => (x < p.width && y < p.height ? (y * p.width + x) * 4 : -1)), to = (y * width + x) * 4;
    const same = at[0] >= 0 && at[1] >= 0 && a.data.readUInt32BE(at[0]) === b.data.readUInt32BE(at[1]);
    if (!same) { count++; first ??= [x, y]; }
    const grey = at[1] >= 0 ? 200 + (b.data[at[1]] + b.data[at[1] + 1] + b.data[at[1] + 2]) / 3 * 0.2 : 255;
    diff.data.set(same ? [grey, grey, grey, 255] : [230, 0, 40, 255], to);
    [a, b].forEach((p, i) => { if (at[i] >= 0) p.data.copy(pair.data, (y * pair.width + x + i * (width + gap)) * 4, at[i], at[i] + 4); });
  }
  return { count, first, share: count / (width * high) * 100, diff, pair };
};

const server = opt.url ? null : await serve(), base = opt.url || `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
const out = path.resolve(opt.out), cases = langs.flatMap((lang) => themes.flatMap((theme) => sizes.map((size) => ({ lang, theme, ...size })))), rows = [];
fs.mkdirSync(out, { recursive: true });
let failed = 0;
const work = async () => {
  for (let c; (c = cases.shift());) {
    const name = [opt.page.replace('/', '-') || 'scroll', c.lang, c.theme, sizes.some((s) => s.width === c.width && s.height !== c.height) ? `${c.width}x${c.height}` : c.width].join('-');
    try {
      // 크롬은 같은 페이지도 드물게 모서리의 색을 1단계 다르게 그린다. 다르면 두 번까지 다시 찍고, 그 횟수를 표에 적는다
      let a, b, found, again = -1;
      do {
        a = await shoot(browser, designAt(c.lang, c.theme), c); b = await shoot(browser, siteAt(base, c.lang), { ...c, stored: true });
        found = compare(a.image, b.image); again++;
      } while (found.count && again < 2);
      const { count, first, share, diff, pair } = found, bad = share > limit || b.errors.length > 0;
      if (opt.pictures === 'all' || count) for (const [end, png] of [['pair', pair], ['diff', diff]]) fs.writeFileSync(path.join(out, `${name}-${end}.png`), PNG.sync.write(png, { deflateLevel: 6 }));
      if (bad) failed++;
      rows.push({ 언어: c.lang, 테마: c.theme, 폭: c.width, '시안 높이': a.image.height, '사이트 높이': b.image.height, '다른 픽셀': count, '비율(%)': Number(share.toFixed(4)), '첫 위치': first ? first.join(',') : '', '다시 찍음': again, 결과: bad ? '실패' : '통과', ...(b.errors.length ? { 오류: b.errors.join(' / ') } : {}) });
    } catch (e) { failed++; rows.push({ 언어: c.lang, 테마: c.theme, 폭: c.width, 결과: '실패', 오류: e.message }); }
  }
};
try { await Promise.all([1, 2, 3, 4].map(work)); } finally { await browser.close(); server?.close(); }

const place = (r) => langs.indexOf(r.언어) * 1e6 + themes.indexOf(r.테마) * 1e5 + r.폭;
console.table(rows.sort((x, y) => place(x) - place(y)));
console.log(`${opt.page || '스크롤 페이지'}${opt.scope ? ` 맨 위부터 ${opt.scope}까지` : windowed ? ' 창에 보이는 것' : ' 전체'}: ${rows.length}가지 중 ${failed}가지 실패(기준 ${limit}%). 그림: ${out}`);
process.exitCode = failed ? 1 : 0;
