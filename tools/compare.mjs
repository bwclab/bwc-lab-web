// 시안(bwc-lab-handoff/preview.html)과 사이트를 같은 크롬, 같은 창 크기에서 찍어 픽셀로 비교한다. 움직임이 없는 모습이다. 움직이는 도중은 film.mjs로 본다.
//   npm run build && npm run compare -- --scope "#home" --widths 390,1440
//   npm run compare -- --without "#members"
//   npm run compare -- --page members/m01 --widths 1440x900,390x844
// 다른 픽셀의 비율이 --limit을 넘는 경우가 하나라도 있으면 종료 코드 1.
import path from 'node:path';
import { compare, options, read, run, save, stop } from './both.mjs';

const opt = options({ scope: { type: 'string', default: '' }, without: { type: 'string', default: '' }, window: { type: 'boolean', default: false } }, {
  page: '비교할 페이지',
  more: `--scope     맨 위에서 이 요소의 아래 끝까지만 비교: "#home". 비우면 페이지 전체
--without   이 요소를 두 쪽에서 빼고 비교: "#members". 시안과 일부러 다르게 만든 부분에 쓴다
--window    페이지 전체가 아니라 창에 보이는 것만 비교. 구성원의 팝업은 창에 붙어 있으므로 늘 이렇게 한다`,
});
const windowed = opt.window || opt.kind === 'members';
if (windowed && opt.scope) stop('--scope는 창에 보이는 것만 비교할 때(--window, 구성원의 팝업) 함께 쓸 수 없습니다. --help');

const shoot = async (page, width, height) => {
  if (opt.without) await page.evaluate((what) => {
    const all = document.querySelectorAll(what);
    if (!all.length) throw new Error('뺄 것이 없습니다: ' + what);
    for (const e of all) e.style.display = 'none';
    scrollTo({ top: 0, behavior: 'instant' }); // 팝업 아래에 보이는 곳도 두 쪽이 같게
  }, opt.without);
  if (windowed) {
    if (opt.kind === 'members' && !(await page.evaluate(() => document.querySelector('.pop')?.matches(':modal, :popover-open')))) throw new Error('팝업이 열리지 않았습니다: ' + page.url());
    return read(await page.screenshot());
  }
  const full = await page.evaluate((scope) => {
    const e = scope ? document.querySelector(scope) : document.documentElement;
    return e && Math.ceil(scope ? e.getBoundingClientRect().bottom + scrollY : e.scrollHeight);
  }, opt.scope);
  if (!full) throw new Error(`${opt.scope}이(가) 없습니다: ${page.url()}`);
  return read(await page.screenshot({ clip: { x: 0, y: 0, width, height: full }, captureBeyondViewport: true }));
};

const { count, failed } = await run(opt, [{}], async (open, c, name) => {
  // 크롬은 같은 페이지도 드물게 모서리의 색을 1단계 다르게 그린다. 다르면 두 번까지 다시 찍고, 그 횟수를 표에 적는다
  let a, b, found, again = -1;
  do {
    [a, b] = [await open('design', c, true, (p) => shoot(p, c.width, c.height)), await open('site', c, true, (p) => shoot(p, c.width, c.height))];
    found = compare(a.its, b.its); again++;
  } while (found.count && again < 2);
  save(opt, name, found);
  return [{ '시안 높이': a.its.height, '사이트 높이': b.its.height, '다른 픽셀': found.count, '비율(%)': Number(found.share.toFixed(4)), '첫 위치': found.first?.join(',') ?? '', '다시 찍음': again, 결과: found.share > opt.limit || b.errors.length ? '실패' : '통과', ...(b.errors.length ? { 오류: b.errors.join(' / ') } : {}) }];
});
console.log(`${opt.page || '스크롤 페이지'}${opt.scope ? ` 맨 위부터 ${opt.scope}까지` : windowed ? ' 창에 보이는 것' : ' 전체'}: ${count}가지 중 ${failed}가지 실패(기준 ${opt.limit}%). 그림: ${path.resolve(opt.out)}`);
