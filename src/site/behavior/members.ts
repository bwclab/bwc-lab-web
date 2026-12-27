// 구성원의 팝업: 이름을 누르면 열리고 주소가 그 사람의 것이 된다. 주소가 그 사람의 것인 동안 팝업이 열려 있다.
// 여닫는 것은 popup.js, 내용을 채우는 것은 fill, 주소와 순서는 아래의 "주소"에 있다.
import type { follow } from './follow.js';
import { popup } from './popup.js';

const TOP = 70; // 구성원의 주소로 바로 열면 뒤의 페이지는 구성원 부분이 창의 이 높이에 있는 자리에 선다

/** page: 가장 바깥 요소(.bwc). walk: follow가 돌려준 것. 돌려주는 함수는 붙인 것을 모두 뗀다 */
export const members = (page: HTMLElement, walk: ReturnType<typeof follow>) => {
  const doc = page.ownerDocument, view = doc.defaultView!, { history, location } = view;
  const box = page.querySelector<HTMLDialogElement>('.pop');
  if (typeof box?.showModal !== 'function') return () => {}; // 구성원이 없거나, 세부 페이지이거나, 팝업을 띄울 수 없는 브라우저. 이름은 그 사람의 주소로 가는 링크로 남는다
  const panel = box.querySelector<HTMLElement>('.panel')!, shut = box.querySelector<HTMLAnchorElement>('.away')!;
  const part = page.querySelector<HTMLElement>('#members')!, top = () => part.getBoundingClientRect().top;
  const links = [...page.querySelectorAll<HTMLAnchorElement>('.peer .into')];
  const idOf = (link: Element) => link.closest('.peer')!.id.slice('who-'.length);
  let now: HTMLAnchorElement | null = null; // 팝업에 나온 사람의 링크

  // ---- 내용. 문서에는 늘 한 사람의 것만 있다 ----
  const fill = (link: Element) => {
    const made = doc.importNode([...page.querySelectorAll('template')].find((t) => t.dataset.who === idOf(link))!.content, true);
    made.querySelectorAll('img').forEach((e) => { e.loading = 'eager'; e.decoding = 'sync'; }); // 명단과 같은 주소의 사진이고, 화면에 가까워질 때까지 기다리지 않는다. 이미 받은 것이면 팝업과 같은 장면에 나온다
    panel.querySelector('.profile')?.remove();
    panel.prepend(made);
  };

  // ---- 여닫기 ----
  const show = (link: HTMLAnchorElement | null, filled = false) => {
    const was = now;
    if (link === was) return;
    now = link; leaving = false; turned = true;
    if (was) pop.hide();
    if (link) {
      if (!filled) fill(link);
      pop.show(true);
      box.scrollTop = 0; // 창보다 긴 팝업은 브라우저가 이름에 초점을 주면서 내려놓기도 한다
    } else was!.focus({ preventScroll: true });
    walk.read();
  };

  // ---- 주소. 눌러서 연 것은 기록에 그 사람과 보던 자리(top)가 있다. 그때는 앞의 항목으로 돌아가서 닫아야 뒤로 가기로 다시 열리지 않는다 ----
  let leaving = false, wait = 0; // 뒤로 가는 중에 또 누르면 더 뒤로 가 버린다
  const read = () => { const at = location.pathname.replace(/\/$/, ''); return links.find((e) => e.pathname === at) ?? null; };
  const meet = (link: HTMLAnchorElement) => { history.pushState({ bwc: { who: idOf(link), top: top() } }, '', link.href); show(link); };
  const away = () => {
    if (!now || leaving) return;
    if (history.state?.bwc?.who !== idOf(now)) { history.replaceState(null, '', shut.pathname); show(null); return; }
    leaving = true;
    wait = view.setTimeout(() => { leaving = false; }, 1000);
    history.back();
  };
  // 여닫아도 뒤의 페이지는 움직이지 않는다. 브라우저는 이 뒤에 그 항목의 자리로 옮기고, #members가 붙은 주소이면 그 부분으로 가서 초점까지 준다. 그리기 전에 되돌린다
  const travelled = () => {
    const link = read(), was = now, y = top();
    if (link === was) return;
    const { state } = history;
    if (link && state?.bwc) history.replaceState({ ...state, bwc: { ...state.bwc, top: y } }, ''); // 새로 고치면 처음 열 때가 아니라 지금 보던 자리다
    show(link);
    view.requestAnimationFrame(() => { if (ear.signal.aborted || now !== link) return; walk.put(part, y); if (!link) was!.focus({ preventScroll: true }); });
  };

  // ---- 누르기. 보통의 누름만 받고 새 탭으로 여는 것은 브라우저에 맡긴다 ----
  let turned = false; // 이번에 누른 것으로 팝업이 열리거나 닫혔다. 두 번 누른 것의 두 번째는 방금 바뀐 화면을 누르려던 것이 아니다
  const again = (e: MouseEvent) => { if (turned && e.detail > 1) { e.preventDefault(); e.stopPropagation(); } else turned = false; };
  const press = (e: MouseEvent) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('.peer .into, .away');
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (link === shut) away(); else if (link !== now) meet(link);
    e.preventDefault();
  };
  const key = (e: KeyboardEvent) => { if (e.key === ' ') { e.preventDefault(); away(); } }; // 버튼은 스페이스로도 눌린다

  const pop = popup(box, away, () => { if (!box.open) away(); }); // 브라우저가 스스로 닫았을 때에도 주소를 맞춘다
  const ear = new view.AbortController(), { signal } = ear; // 떼고 나면 예약해 둔 것도 하지 않는다
  const stop = () => {
    const open = box.open || Boolean(now);
    ear.abort();
    pop.hide(); pop.stop();
    box.toggleAttribute('open', open); // HTML의 모습으로
    now = null;
    view.clearTimeout(wait);
    shut.removeAttribute('role');
  };
  try {
    page.addEventListener('mousedown', again, { capture: true, signal }); // 초점도 옮기지 않는다
    page.addEventListener('click', again, { capture: true, signal });
    page.addEventListener('click', press, { signal });
    shut.addEventListener('keydown', key, { signal });
    shut.setAttribute('role', 'button');
    view.addEventListener('popstate', travelled, { signal });

    // 구성원의 주소로 열었으면 HTML에 그 사람의 내용이 있고 열려 있다. 아래의 페이지에 닿지 않는 팝업으로 바꾼다
    const first = box.open ? read() : null;
    if (first) {
      // 새로 고침과 뒤로 가기에서는 눌러서 열 때 보던 자리. 브라우저가 스스로 되돌리는 자리는 떠오르는 움직임만큼 어긋난다
      const y = history.state?.bwc?.top ?? TOP, stand = () => { if (!signal.aborted && now === first) walk.put(part, y); };
      box.removeAttribute('open');
      walk.put(part, y);
      show(first, true);
      doc.fonts.ready.then(stand); // 글꼴이 와서 글의 높이가 달라졌을 수 있다
      if (doc.readyState !== 'complete') view.addEventListener('load', () => view.requestAnimationFrame(stand), { once: true, signal }); // 브라우저가 자리를 되돌리는 것은 늦으면 이때다
    }
  } catch (e) { stop(); throw e; }
  return stop;
};
