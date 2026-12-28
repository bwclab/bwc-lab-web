// 사파리: 화면 전환(View Transition)이 도는 동안이나 끝나는 바로 그 장면에서 <html>의 overflow가 풀리면 탭이 죽는다.
// 팝업이 건 잠금(popup.js)을 <html data-held>로 이어 가다가(popup.css), 전환이 모두 끝난 다음 장면에서 푼다.

let turns = 0; // 도는 전환의 수
let broken = false; // 앞 화면의 그림을 뜨고 나서 움직임을 시작하지 못한 전환이 있었을 수 있다. 그 뒤로는 언제 풀어도 죽고, 다른 전환이 한 장면이라도 그려지고 나면 괜찮다
let fails = 0; // 그 뒤로 그려진 전환 없이 빈 전환만 실패한 수. 세 번이면 잠긴 채로 두지 않고 푼다
let empty: ViewTransition | undefined; // 낫게 하려고 돌린 빈 전환. 나으면 끝까지 돌리지 않고 끊는다

/** 이 창에서 시작하는 전환을 모두 지켜본다. 첫 전환보다 먼저 부른다. 사파리가 아니면 아무것도 하지 않는다 */
export const watch = (view: Window & typeof globalThis) => {
  const its = view.Document.prototype, start = its.startViewTransition as ((make: () => unknown) => ViewTransition) | undefined;
  if (!start || !view.CSS.supports('hanging-punctuation', 'first')) return;
  const late = (ms: number) => new Promise((done) => { view.setTimeout(done, ms); }), frame = () => new Promise((done) => { view.requestAnimationFrame(done); });
  its.startViewTransition = function (make) {
    const move = start.call(this, make as () => unknown);
    // 시작한 그 자리에서 끊은 것(ways.ts의 hand)은 아직 그림을 뜨지 않았다. 그 밖에는 언제 떴는지 알 수 없어 뜬 것으로 본다: 콜백은 뜬 뒤에 조금 늦게 불린다.
    // 그 자리에서 끊으면 ready의 거절이 아래의 두 번째 then보다 먼저 온다
    let shot = false, over = false;
    Promise.resolve().then(() => {}).then(() => { shot = true; });
    turns++;
    // ready 바로 뒤에 끊기면 그려지지 않아 낫지 않는다. 첫 장면은 아직 그리기 전일 수 있어 둘을 지나도록 돌고 있어야 나은 것으로 본다
    move.ready.then(frame).then(frame).then(() => { if (!over) { broken = false; fails = 0; empty?.skipTransition(); } }, () => {});
    // 콜백이 끝나지 않으면 finished도 끝나지 않는다. 움직임은 길어야 1초다
    const limit = move.ready.then(() => late(3000), () => { broken ||= shot; return late(1000); });
    Promise.race([move.finished, limit]).catch(() => {}).finally(() => { over = true; turns--; });
    return move;
  };
};

/** 팝업을 띄우거나 닫은 바로 뒤에 부른다. 닫은 것이면 표시를 떼는 일을 예약하고, 그 일은 페이지가 바뀌어도 끝까지 간다 */
export const held = (root: HTMLElement) => {
  const doc = root.ownerDocument, view = doc.defaultView!, open = () => root.style.overflow === 'hidden', size = () => `${view.innerWidth} ${view.innerHeight}`;
  let calm = 0, last = size(); // calm: 전환이 없고 창의 크기도 그대로인 장면이 이어진 수
  const next = () => { view.requestAnimationFrame(look); };
  const look = () => {
    if (open() || !('held' in root.dataset)) return; // 다시 띄웠거나 이미 풀었다
    const now = size();
    calm = turns || now !== last ? 0 : calm + 1;
    if (now !== last) { last = now; fails = 0; } // 창의 크기가 바뀌면 돌던 전환은 모두 끊긴다. 그것은 실패로 세지 않는다
    if (calm < 2) return next();
    if (!broken || fails === 3) { delete root.dataset.held; return; }
    calm = 0;
    fails++;
    next(); // 아래에서 예외가 나도 이어진다
    empty = doc.startViewTransition(() => {}); // 이것도 위에서 지켜본다
  };
  if (open()) root.dataset.held = '';
  else if ('held' in root.dataset) { fails = 0; next(); }
};
