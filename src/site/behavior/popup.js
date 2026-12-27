// The popup of the scroll page. It is a dialog of the browser, so it lies above everything and is as large as the window; what looks like the popup is
// the panel inside it. Esc and a press beside the panel close it.
// The page carries this function as text, so nothing in it may come from outside.
// box: the dialog. leave(): the reader wants to close it. gone(): the browser has closed it by itself.
export function popup(box, leave, gone) {
  let from = null; // where the press began: marking a text on the panel may end beside it
  // The page below stays where it is. The room of its scroll bar is kept, where the bar takes up any, so that nothing moves to the side.
  const root = box.ownerDocument.documentElement, hold = (on) => {
    root.style.scrollbarGutter = on && box.ownerDocument.defaultView.innerWidth > root.clientWidth ? 'stable' : ''; root.style.overflow = on ? 'hidden' : '';
  };
  const loose = () => box.hasAttribute('popover'), on = {
    pointerdown: (e) => { from = e.target; },
    click: (e) => { if (e.target === box && from === box) leave(); },
    cancel: (e) => { e.preventDefault(); leave(); },
    close: () => { if (!loose()) gone(); }, // told a little later: it may stand there in the other form by then
  };
  const key = (e) => { if (e.key === 'Escape' && loose()) leave(); };
  for (const kind in on) box.addEventListener(kind, on[kind]);
  box.ownerDocument.addEventListener('keydown', key);
  return {
    // whole: the page below cannot be reached and the keyboard goes to the popup. Without it the popup only appears, and what is being typed elsewhere goes on.
    show(whole) {
      if (whole ? box.open : loose()) return;
      this.hide(); hold(true); box.scrollTop = 0;
      if (whole) { box.showModal(); box.querySelector('h2').focus({ preventScroll: true }); return; }
      // A dialog takes the keyboard for itself, except while nothing in it can be reached.
      box.setAttribute('popover', 'manual'); box.inert = true; box.showPopover(); box.inert = false;
    },
    hide() { if (loose()) { box.hidePopover(); box.removeAttribute('popover'); } else if (box.open) box.close(); hold(false); },
    stop() { hold(false); for (const kind in on) box.removeEventListener(kind, on[kind]); box.ownerDocument.removeEventListener('keydown', key); },
  };
}
