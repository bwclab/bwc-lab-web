// 구성원의 팝업: 내용을 채우고(fill) 띄운다(show). 띄우는 틀은 popup.js, 언제 여닫고 주소가 무엇이 되는지는 ways.ts에 있다.
import { held } from './held.ts';
import { popup } from './popup.js';

/** page: 가장 바깥 요소(.bwc). leave: 방문자가 닫으려 한다. 팝업이 없는 페이지이거나 띄울 수 없는 브라우저이면 null: 이름은 그 사람의 주소로 가는 링크로 남는다. soft(): 뜨기만 하고 초점은 있던 곳에 둔다 */
export const members = (page: HTMLElement, leave: () => void, soft?: () => boolean) => {
  const doc = page.ownerDocument, view = doc.defaultView!, box = page.querySelector<HTMLDialogElement>('.pop');
  if (typeof box?.showModal !== 'function') return null;
  const panel = box.querySelector<HTMLElement>('.panel')!, shut = box.querySelector<HTMLAnchorElement>('.away')!;
  let now = ''; // 팝업에 나온 사람의 id

  // 문서에는 늘 한 사람의 것만 있다
  const fill = (made: DocumentFragment) => {
    made.querySelectorAll('img').forEach((e) => { e.loading = 'eager'; e.decoding = 'sync'; }); // 명단과 같은 주소의 사진이고, 화면에 가까워질 때까지 기다리지 않는다. 이미 받은 것이면 팝업과 같은 장면에 나온다
    panel.querySelector('.profile')?.remove();
    panel.prepend(made);
  };
  /** who: 그 사람의 id. ''이면 닫는다 */
  const show = (who: string) => {
    if (who === now) return;
    const its = [...page.querySelectorAll('template')].find((t) => t.dataset.who === who);
    pop.hide();
    now = its ? who : '';
    if (!its) return held(doc.documentElement);
    fill(doc.importNode(its.content, true));
    pop.show(!soft?.());
    held(doc.documentElement);
    box.scrollTop = 0; // 창보다 긴 팝업은 브라우저가 이름에 초점을 주면서 내려놓기도 한다
  };

  const pop = popup(box, leave, () => { if (now && !box.open) leave(); }); // 브라우저가 스스로 닫았을 때에도 주소를 맞춘다
  const ear = new view.AbortController(), { signal } = ear; // 떼고 나면 예약해 둔 것도 하지 않는다
  const stop = () => {
    const open = box.open || Boolean(now);
    ear.abort();
    pop.hide(); pop.stop();
    held(doc.documentElement);
    box.toggleAttribute('open', open); // HTML의 모습으로
    if (!open) panel.querySelector('.profile')?.remove();
    now = '';
    shut.removeAttribute('role');
  };
  try {
    shut.addEventListener('keydown', (e) => { if (e.key === ' ') { e.preventDefault(); leave(); } }, { signal }); // 버튼은 스페이스로도 눌린다
    shut.setAttribute('role', 'button');
  } catch (e) { stop(); throw e; }

  /** 구성원의 주소로 열었으면 HTML에 그 사람의 내용이 있고 열려 있다. 아래의 페이지에 닿지 않는 팝업으로 바꾼다. inner: 팝업 안에서 내려가 있던 만큼 */
  const begin = (who: string, inner = 0) => {
    if (!box.open) return;
    box.removeAttribute('open');
    now = who;
    pop.show(true);
    held(doc.documentElement);
    box.scrollTop = inner;
  };
  return { show, begin, stop, who: () => now };
};
