// 움직이는 도중을 비교한다. 시안과 사이트에서 같은 것을 누르고, 모든 움직임을 멈춰 같은 시각으로 옮겨 가며 창을 찍어 픽셀로 견준다.
//   npm run build && npm run film -- --cases open,back --widths 390,1440
//   npm run film -- --press "#to-professor .into > back" --langs ko --themes light
// 다른 픽셀의 비율이 --limit을 넘는 장면이 하나라도 있으면 종료 코드 1.
import path from 'node:path';
import { compare, list, options, read, run, save, stop } from './both.mjs';

// 누르는 것. >로 이으면 차례로 누르고 마지막 것만 찍는다. back과 forward는 브라우저의 뒤로, 앞으로 가기
const PAGE = '0,60,120,180,260,360,499', CASES = {
  open: ['#topic-noma .into', PAGE], back: ['#topic-noma .into > .back', PAGE], beside: ['#topic-noma .into > .way.next', PAGE],
  pop: ['#who-m03 .into', PAGE], shut: ['#who-m03 .into > .away', '0,60,120,180,260,299'], fade: ['.lamp', '0,60,120,180,260,319'],
  words: ['.swap', '0,60,120,180,260,360,449'],
};
const opt = options({ cases: { type: 'string', default: Object.keys(CASES).join() }, press: { type: 'string', default: '' }, at: { type: 'string', default: '' }, times: { type: 'string', default: '' }, limit: { type: 'string', default: '0.001' }, widths: { type: 'string', default: '390x844,1440' } }, {
  page: '시작하는 페이지',
  more: `--cases     ${Object.keys(CASES).join(', ')}(열기, 돌아오기, 옆 주제, 팝업 열기와 닫기, 테마, 언어)
--press     위의 경우 대신 누를 것: "#to-all > .back". >로 이으면 마지막 것만 찍음. back과 forward는 브라우저의 단추
--at        누르기 전에 창의 위에서 200px에 둘 요소. 비우면 처음 누를 것. top이면 맨 위 그대로
--times     찍을 시각(ms): ${PAGE}`,
});
const cases = opt.press ? [{ name: opt.press, press: opt.press, times: PAGE }] : list(opt.cases).map((name) => { const [press, times] = CASES[name] ?? stop(`모르는 경우: ${name}. --help`); return { name, press, times }; });

const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });
const press = (page, what, first) => page.evaluate((what, first) => {
  if (what === 'back' || what === 'forward') return first || history[what]();
  const e = [...document.querySelectorAll(what)].find((e) => e.checkVisibility());
  if (!e) throw new Error('누를 것이 없습니다: ' + what);
  if (first) e.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); // 사이트는 이때 다음 페이지를 미리 받는다
  else { e.click(); if (what !== '.away') window.asked = window.settled?.(); } // 바쁜 PC에서도 움직임이 끝나기 전에 멈추도록 여기서 부른다. 팝업은 기록이 옮겨진 다음에 닫힌다
}, what, first);
const film = (c, times) => async (page) => {
  const path = c.press.split('>').map((s) => s.trim()), at = opt.at || (['back', 'forward', '.lamp'].includes(path[0]) ? 'top' : path[0]);
  await sleep(300);
  // 떠오르는 중에는 보이는 자리가 매번 조금 달라서 배치된 자리로 맞춘다
  if (at !== 'top') await page.evaluate((at) => { let top = 0; for (let e = document.querySelector(at); e; e = e.offsetParent) top += e.offsetTop; scrollTo({ top: top - 200, behavior: 'instant' }); }, at);
  for (const [i, what] of path.entries()) {
    await sleep(1300); // 떠오르는 것이 끝날 때까지
    await press(page, what, true);
    await sleep(200);
    if (i < path.length - 1) await press(page, what);
  }
  // 움직임이 시작되는 장면에서 모두 멈춘다. 토글처럼 한 장면 늦게 시작하는 것이 있어서 한 번 더 모은다. 주제의 탭처럼 창 전체의 그림을 쓰지 않는 것은 다음 장면에서 멈춘다
  await page.evaluate(() => {
    const frame = () => new Promise((done) => { requestAnimationFrame(done); }), begin = document.startViewTransition.bind(document);
    let own = false;
    const halt = async () => {
      window.halted = document.getAnimations();
      for (let i = 0; i < 2; i++) { halted.forEach((a) => { a.pause(); a.currentTime = 0; }); await frame(); halted = document.getAnimations(); }
    };
    document.startViewTransition = (make) => { own = true; const move = begin(make); window.stopped = move.ready.then(halt); return move; };
    window.settled = async () => { await frame(); await frame(); if (!own) await halt(); await window.stopped; return halted.length; };
  });
  const last = path.at(-1);
  await press(page, last);
  if (/^(back|forward|\.away)$/.test(last)) await page.waitForFunction(() => Boolean(window.stopped));
  if (!(await page.evaluate(() => window.asked ?? settled()))) throw new Error('움직이는 것이 없습니다: ' + c.press);
  const shots = [];
  for (const t of times) {
    await page.evaluate((t) => new Promise((done) => { document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }); requestAnimationFrame(() => requestAnimationFrame(done)); }), t);
    shots.push(read(await page.screenshot()));
  }
  return shots;
};

const { count, failed } = await run(opt, cases, async (open, c, name) => {
  const times = list(opt.times || c.times).map(Number);
  // 다른 장면이 있으면 두 번까지 다시 찍고, 장면마다 가장 덜 다른 것을 센다. 반투명한 모서리의 색은 같은 페이지에서도 드물게 한 단계 흔들린다
  let b, found, again = -1;
  do {
    const a = await open('design', c, false, film(c, times));
    b = await open('site', c, false, film(c, times));
    const now = times.map((_, i) => compare(a.its[i], b.its[i]));
    found = now.map((f, i) => (found && found[i].count <= f.count ? found[i] : f)); again++;
  } while (found.some((f) => f.count) && again < 2);
  found.forEach((f, i) => save(opt, `${c.name.replace(/[^\w-]+/g, '_')}-${name}-${times[i]}`, f));
  const share = Math.max(...found.map((f) => f.share));
  return [{ 경우: c.name, '시각마다 다른 픽셀': times.map((t, i) => `${t}: ${found[i].count}`).join(', '), '가장 큰 비율(%)': Number(share.toFixed(4)), '색 차이': Math.max(...found.map((f) => f.most)), '첫 위치': found.find((f) => f.count)?.first.join(',') ?? '', '다시 찍음': again, 결과: share > opt.limit || b.errors.length ? '실패' : '통과', ...(b.errors.length ? { 오류: b.errors.join(' / ') } : {}) }];
});
console.log(`${opt.page || '스크롤 페이지'}에서 ${cases.map((c) => c.name).join(', ')}: ${count}가지 중 ${failed}가지 실패(기준 ${opt.limit}%). 그림: ${path.resolve(opt.out)}`);
