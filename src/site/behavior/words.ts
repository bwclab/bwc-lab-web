// 같은 페이지를 다른 언어로 바꾼다. 앞뒤를 이어서 그리고 읽던 자리를 지키는 것은 speak.js, 글과 속성을 옮겨 적는 것은 translate.ts가 한다.
// 다른 언어의 글은 그 언어의 HTML에서만 온다. 언제 부르는지와 주소는 ways.ts에 있다.
import type { follow } from './follow.js';
import { LAB } from './heading.ts';
import type { Chosen } from './library.js';
import { speak } from './speak.js';
import { translate } from './translate.ts';
import type { travel } from './travel.js';

/** 시안에서 언어마다 다른 요소인 블록. 새것으로 바꾸어, 시안처럼 읽던 자리의 기준(follow.js의 hold)이 되지 않게 한다 */
const ANEW = '#home .hero > *, .one-of, .whole-topic section > p';

/** 본문의 동작(ways.ts의 body). off가 돌려준 것(목록에서 고른 것)을 choose에 넘기면 그대로 이어진다 */
interface Body { off(): Chosen | undefined; meet(): unknown; choose(kind?: string, kept?: Chosen): void }

/** 돌려주는 함수의 from, to: 지금 언어와 다른 언어의 손대지 않은 HTML. changed(ok): 바꾼 순간. 화면이 HTML과 어긋나 바꾸지 못했으면 ok가 거짓. ready(): 새 화면이 다 정해졌다 */
export const words = (page: HTMLElement, walk: ReturnType<typeof follow>, trip: ReturnType<typeof travel>, body: Body) => {
  const doc = page.ownerDocument, view = doc.defaultView!, root = doc.documentElement;
  let hush = () => {}; // speak가 붙인 이름과 스타일을 뗀다
  const change = speak(page, walk, { moves: trip.moves, change(way: string, make: (done: () => void) => void, after: () => void) { hush = after; trip.change(way, make, after); } });

  const write = (from: Document, to: Document) => {
    const edits = translate(page, from.querySelector('.bwc')!, to.querySelector('.bwc')!);
    if (!edits) return false;
    edits.forEach((edit) => edit());
    root.lang = to.documentElement.lang;
    doc.querySelector(LAB)?.replaceWith(doc.importNode(to.querySelector(LAB)!, true)); // 제목은 바꾼 뒤에 ways.ts가 이 이름으로 짓는다
    page.querySelector('#home')?.setAttribute('data-still', 'yes'); // 다시 떠오르지 않는다
    const its = to.querySelectorAll(ANEW);
    page.querySelectorAll(ANEW).forEach((e, i) => e.replaceWith(doc.importNode(its[i]!, true)));
    const button = page.querySelector<HTMLElement>('button.menu')!;
    if (button.getAttribute('aria-expanded') === 'true') button.setAttribute('aria-label', button.dataset.closeLabel!); // 펼친 메뉴는 펼친 채로 둔다
    return true;
  };
  return (from: Document, to: Document, changed: (ok: boolean) => void, ready: () => void) => change((done: () => void) => {
    const kept = body.off(), ok = write(from, to);
    body.meet();
    body.choose('', kept);
    changed(ok);
    done();
    view.setTimeout(() => { // speak가 새 조각에 이름을 붙인 바로 뒤
      if (root.dataset.going !== 'words') hush(); // 그 전에 다른 움직임이 시작되었으면 그 움직임은 이 이름을 모른다
      ready();
    });
  });
};
