// 시안(bwc-lab-handoff/preview.html)과 사이트를 같은 크롬, 같은 창 크기에서 찍어 견주는 두 도구(compare.mjs, film.mjs)가 함께 쓰는 것
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import puppeteer from 'puppeteer-core';

export const stop = (why) => { console.error(why); process.exit(2); };
export const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 명령의 옵션. 두 도구에 같은 것은 여기에 있고, own은 그 도구에만 있는 것, help는 그 설명이다 */
export const options = (own, help) => {
  const { values: opt } = parseArgs({
    options: {
      page: { type: 'string', default: '' },
      langs: { type: 'string', default: 'en,ko' },
      themes: { type: 'string', default: 'light,dark' },
      widths: { type: 'string', default: '390,768,1040,1440' },
      height: { type: 'string', default: '900' },
      limit: { type: 'string', default: '0.05' },
      out: { type: 'string', default: 'compare' },
      url: { type: 'string', default: '' },
      port: { type: 'string', default: '0' },
      pictures: { type: 'string', default: 'all' },
      help: { type: 'boolean', default: false },
      ...own,
    },
  });
  if (opt.help) {
    console.log(`--page      ${help.page}: 비우면 스크롤 페이지, professor, publications, research/<주제 id>, members/<구성원 id>
${help.more}
--langs     en,ko          --themes  light,dark          --widths  ${opt.widths}. 높이도 다르면 1440x900,390x844
--height    창의 높이(900)  --limit   넘으면 실패로 보는 비율, %(${opt.limit})
--out       그림을 둘 폴더(compare)  --pictures  all, 또는 different(다른 픽셀이 있는 경우만 그림을 저장)
--url       이미 띄운 사이트의 주소. 비우면 dist/를 직접 띄움  --port  그때의 포트(비우면 빈 포트)
환경 변수 CHROME: 크롬의 위치`);
    process.exit(0);
  }
  const langs = list(opt.langs), themes = list(opt.themes), height = Number(opt.height), limit = Number(opt.limit);
  const sizes = list(opt.widths).map((s) => { const [w, h = height, ...more] = s.split('x').map(Number); return { width: more.length ? NaN : w, height: h }; });
  if (langs.some((l) => !['en', 'ko'].includes(l)) || themes.some((t) => !['light', 'dark'].includes(t)) || [...sizes.flatMap((s) => [s.width, s.height]), limit].some((n) => !Number.isFinite(n))) stop('언어는 en, ko, 테마는 light, dark, 폭과 높이와 기준은 숫자여야 합니다(폭은 390, 높이도 적으면 390x844). --help');
  const [kind, id] = opt.page.split('/');
  const query = { '': {}, professor: { page: 'professor' }, publications: { page: 'papers' }, research: { page: 'topic', topic: id }, members: { who: id } }[kind];
  if (!query) stop(`모르는 페이지: ${opt.page}. --help`);
  return { ...opt, langs, themes, sizes, limit, kind, query };
};

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const serve = async (port) => {
  const dist = path.join(root, 'dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) stop('dist/가 없습니다. npm run build를 먼저 실행하세요.');
  const server = http.createServer((req, res) => {
    const file = path.join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const found = [file, path.join(file, 'index.html')].find((f) => f.startsWith(dist) && fs.statSync(f, { throwIfNoEntry: false })?.isFile());
    if (!found) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(found)] ?? 'application/octet-stream' }).end(fs.readFileSync(found));
  });
  await new Promise((done) => server.listen(Number(port), '127.0.0.1', done));
  return server;
};

/** 언어, 테마, 폭의 모든 경우를 세 개씩 나란히 한다. one(open, c, name): 한 경우를 하고 표의 줄들을 돌려준다. open(which, c, still, use): 'design'이나 'site'를 새로 열어 use(page)를 부른다 */
export const run = async (opt, cases, one) => {
  const design = path.join(root, 'bwc-lab-handoff', 'preview.html');
  if (!fs.existsSync(design)) stop(`시안이 없습니다: ${design}\nbwc-lab-handoff/는 저장소에 없는 폴더입니다. 저장소의 맨 위에 두고 다시 실행하세요.`);
  const chrome = [process.env.CHROME, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
  if (!chrome) stop('크롬을 찾지 못했습니다. 환경 변수 CHROME에 실행 파일의 위치를 적으세요.');
  const server = opt.url ? null : await serve(opt.port), base = (opt.url || `http://127.0.0.1:${server.address().port}`).replace(/\/$/, '');
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
  const open = async (which, { lang, theme, width, height }, still, use) => {
    const site = which === 'site', url = site ? base + (lang === 'ko' ? '/ko' : '') + (opt.page ? '/' + opt.page : lang === 'ko' ? '' : '/') : `${pathToFileURL(design)}?${new URLSearchParams({ lang, theme, ...opt.query })}`;
    const context = await browser.createBrowserContext(), page = await context.newPage(), errors = [];
    try {
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => m.type() === 'error' && !m.location().url?.endsWith('/favicon.ico') && errors.push(m.text())); // 파비콘은 브라우저가 스스로 찾는다
      await page.setViewport({ width, height });
      if (still) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      if (site) await page.evaluateOnNewDocument((t) => { try { localStorage.setItem('bwc-theme', t); } catch { /* 빈 페이지 */ } }, theme);
      const answer = await page.goto(url, { waitUntil: 'load' });
      if (answer && !answer.ok() && site) throw new Error(`${answer.status()} ${url}`);
      await page.waitForSelector('.foot');
      await page.evaluate(async () => {
        for (const i of document.images) i.loading = 'eager'; // 화면에 가까워질 때 받는 사진도 지금 받는다. 그러지 않으면 decode가 끝나지 않는다
        await document.fonts.ready;
        await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      if (!(await page.evaluate(() => [...document.fonts].some((f) => /BWC Sans/.test(f.family) && f.status === 'loaded')))) throw new Error('글꼴을 불러오지 못했습니다: ' + url);
      return { its: await use(page), errors };
    } finally { await context.close(); }
  };
  const rows = [], left = cases.flatMap((more) => opt.langs.flatMap((lang) => opt.themes.flatMap((theme) => opt.sizes.map((size) => ({ ...more, lang, theme, ...size }))))).map((c, i) => ({ ...c, i }));
  const twice = (c) => opt.sizes.some((s) => s.width === c.width && s.height !== c.height);
  const work = async () => {
    for (let c; (c = left.shift());) {
      const its = { 언어: c.lang, 테마: c.theme, 폭: twice(c) ? `${c.width}x${c.height}` : c.width }, name = [opt.page.replace('/', '-') || 'scroll', its.언어, its.테마, its.폭].join('-');
      try { rows.push(...(await one(open, c, name)).map((r) => ({ i: c.i, its, r }))); } catch (e) { rows.push({ i: c.i, its, r: { ...(c.name ? { 경우: c.name } : {}), 결과: '실패', 오류: e.message } }); }
    }
  };
  try { await Promise.all([1, 2, 3].map(work)); } finally { await browser.close(); server?.close(); }
  const table = rows.sort((x, y) => x.i - y.i).map(({ its, r }) => ({ ...its, ...r })), failed = table.filter((r) => r.결과 === '실패').length;
  console.table(table);
  process.exitCode = failed ? 1 : 0;
  return { count: table.length, failed };
};

export const read = (shot) => PNG.sync.read(Buffer.from(shot));
/** 두 그림의 다른 픽셀. 한쪽에만 있는 줄도 다른 픽셀로 센다. most: 가장 큰 색 차이(0~255). pair: 나란히 놓은 그림, diff: 다른 곳을 붉게 칠한 그림 */
export const compare = (a, b) => {
  const width = Math.max(a.width, b.width), high = Math.max(a.height, b.height), gap = 24;
  const diff = new PNG({ width, height: high }), pair = new PNG({ width: width * 2 + gap, height: high });
  let count = 0, first = null, most = 0;
  for (let y = 0; y < high; y++) for (let x = 0; x < width; x++) {
    const at = [a, b].map((p) => (x < p.width && y < p.height ? (y * p.width + x) * 4 : -1)), to = (y * width + x) * 4;
    const same = at[0] >= 0 && at[1] >= 0 && a.data.readUInt32BE(at[0]) === b.data.readUInt32BE(at[1]);
    if (!same) { count++; first ??= [x, y]; most = Math.max(most, ...[0, 1, 2].map((k) => (at[0] >= 0 && at[1] >= 0 ? Math.abs(a.data[at[0] + k] - b.data[at[1] + k]) : 255))); }
    const grey = at[1] >= 0 ? 200 + (b.data[at[1]] + b.data[at[1] + 1] + b.data[at[1] + 2]) / 3 * 0.2 : 255;
    diff.data.set(same ? [grey, grey, grey, 255] : [230, 0, 40, 255], to);
    [a, b].forEach((p, i) => { if (at[i] >= 0) p.data.copy(pair.data, (y * pair.width + x + i * (width + gap)) * 4, at[i], at[i] + 4); });
  }
  return { count, first, most, share: count / (width * high) * 100, diff, pair };
};
/** 나란히 놓은 그림과 다른 곳의 그림을 저장한다 */
export const save = (opt, name, { count, pair, diff }) => {
  if (opt.pictures !== 'all' && !count) return;
  fs.mkdirSync(path.resolve(opt.out), { recursive: true });
  for (const [end, png] of [['pair', pair], ['diff', diff]]) fs.writeFileSync(path.join(path.resolve(opt.out), `${name}-${end}.png`), PNG.sync.write(png, { deflateLevel: 6 }));
};
