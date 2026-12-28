// 주소를 메신저에 보낼 때 함께 나오는 그림(public/share-en.png, share-ko.png)을 만든다. 연구실의 이름이나 소속이 바뀌면 다시 돌린다.
//   node tools/share.mjs
// 홈의 파란 카드(Cover.tsx, cover.css)와 같은 모양이다: 이름, 다른 언어의 이름, 소속. 글은 content/site.json, 색은 colors.css에서 온다.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { load } from '../src/lab/load.ts';

const [WIDTH, HEIGHT] = [1200, 630], at = (file) => new URL('../' + file, import.meta.url), { site } = load();
const css = `${fs.readFileSync(at('src/site/styles/colors.css'), 'utf8')}
@font-face { font-family: 'BWC Sans'; src: url(data:font/woff2;base64,${fs.readFileSync(at('src/site/fonts/bwc-sans.woff2'), 'base64')}) format('woff2'); font-weight: 400 1000; }
* { box-sizing: border-box; margin: 0; }
body { display: flex; flex-direction: column; justify-content: space-between; height: ${HEIGHT}px; padding: 72px 80px; background: var(--bwc-fill); color: var(--bwc-white); font-family: 'BWC Sans', sans-serif; word-break: keep-all; -webkit-font-smoothing: antialiased; }
h1 { font-size: 112px; font-weight: 600; line-height: 1.12; letter-spacing: -.028em; text-wrap: balance; }
h1:lang(ko) { font-size: 148px; }
div { display: flex; align-items: flex-end; justify-content: space-between; gap: 48px; }
.also { font-size: 38px; font-weight: 500; line-height: 1.2; letter-spacing: -.01em; text-wrap: balance; }
.school { flex: none; margin-left: auto; font-size: 30px; line-height: 1.45; text-align: right; white-space: pre; color: var(--bwc-mist); }`;
const text = (s) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
const draw = (lang) => {
  const [i, other] = lang === 'ko' ? [1, 'en'] : [0, 'ko'], school = [site.school[i], site.university[i]].filter(Boolean);
  return `<!doctype html><html lang="${lang}"><style>${css}</style><h1>${text(site.name[i])}</h1>
<div><p class="also" lang="${other}">${text(site.name[1 - i])}</p><p class="school">${text((lang === 'ko' ? school.reverse() : school).join('\n'))}</p></div></html>`;
};

// 크롬을 찾는 자리는 both.mjs와 같다
const chrome = [process.env.CHROME, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((f) => f && fs.existsSync(f));
if (!chrome) throw new Error('크롬을 찾지 못했습니다. 환경 변수 CHROME에 실행 파일의 위치를 적으세요.');
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
try {
  const page = await browser.newPage(), shots = [];
  await page.setViewport({ width: WIDTH, height: HEIGHT });
  for (const lang of ['en', 'ko']) {
    await page.setContent(draw(lang));
    const fits = await page.evaluate(async () => { await document.fonts.ready; const { scrollWidth, scrollHeight } = document.documentElement; return scrollWidth <= innerWidth && scrollHeight <= innerHeight; });
    if (!fits) throw new Error(`글이 그림보다 큽니다(${lang}). 글자의 크기를 줄이세요.`);
    shots.push([lang, await page.screenshot()]);
  }
  // 두 장이 다 된 뒤에 쓴다. 하나라도 넘치면 앞의 그림이 둘 다 남는다
  for (const [lang, shot] of shots) fs.writeFileSync(at(`public/share-${lang}.png`), shot);
} finally { await browser.close(); }
