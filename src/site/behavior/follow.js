// What moves while the scroll page is scrolled: which part of the menu is marked, when the raised tab comes off the blue card,
// and how each part comes in once as it is reached. The menu also stands on the detail pages, which have no parts.
// The page carries this function as text, so nothing in it may come from outside.
// page: the outermost element. tell({ part, loose }): called whenever one of them changes.
export function follow(page, tell) {
  const view = page.ownerDocument.defaultView, whole = page.ownerDocument.scrollingElement, bar = page.querySelector('.top');
  const all = (q) => [...page.querySelectorAll(q)], top = (e) => e.getBoundingClientRect().top;
  const calm = view.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const edge = () => bar.offsetHeight + (parseFloat(view.getComputedStyle(bar).top) || 0); // the lower edge of the menu while it stands at the top of the window
  const by = (y, behavior = 'instant') => view.scrollBy({ top: y, behavior });
  let aim = null, held = false, frame = 0, rest = 0, told = JSON.stringify({ part: 0, loose: false }); // told: how the page opens

  // The part being read is the last one that has passed a line in the upper third of the window. Near the end of the page the line goes down
  // as fast as the page goes up, so the short parts there get their turn too.
  const line = () => {
    const low = edge(), y = low + Math.min(180, (view.innerHeight - low) * .35), more = whole.scrollHeight - whole.clientHeight - whole.scrollTop;
    return whole.scrollTop > 0 ? Math.max(y, view.innerHeight - more) : y;
  };
  const last = (list, y) => Math.max(0, list.filter((e) => top(e) <= y).length - 1);
  const read = () => {
    frame = 0; if (held) return;
    const now = { part: last(all('[data-part]'), line()), loose: page.querySelector('.hero').getBoundingClientRect().bottom < edge() + 28, ...aim?.now };
    const key = JSON.stringify(now);
    if (key !== told) { told = key; tell(now); }
  };
  // After a jump its target stays marked until the reader scrolls on.
  const moved = () => {
    if (aim?.there) aim = null;
    view.clearTimeout(rest); rest = view.setTimeout(() => { if (aim) aim.there = true; }, 160);
    frame ||= view.requestAnimationFrame(read);
  };
  const taken = () => { aim = null; };

  const left = () => (aim.now.part ? top(aim.e) - edge() + 1 : -whole.scrollTop); // the way that is left to the target of a jump
  // To a part of the menu. at once: without scrolling there, when the reader comes from a detail page.
  const go = (id, atOnce) => {
    const e = page.querySelector('#' + id), part = all('[data-part]').indexOf(e);
    aim = { e, now: { part, ...(part ? { loose: true } : {}) } };
    moved(); read();
    by(left(), calm || atOnce ? 'instant' : 'smooth');
    e.focus({ preventScroll: true });
  };
  // Puts an element where it stood before: y is its place in the window.
  const put = (e, y) => { aim = null; by(top(e) - y); read(); };
  // To the top of a detail page.
  const rise = () => { aim = null; by(-whole.scrollTop); read(); };
  // What is being read, and where it stands in the window. null: the page stands at its top.
  const reading = () => { const list = all('[data-part], [data-stay], .year, .entry'), e = whole.scrollTop > 0 && list[last(list, line())]; return e ? { e, y: top(e) } : null; };
  // A jump that is still on its way stops where it is, and hold() ends it. A browser that goes on scrolling by itself would add its way to every other one.
  const halt = () => { if (aim && !aim.there) { aim.cut = true; view.scrollTo({ top: whole.scrollTop, behavior: 'instant' }); } };
  // For a change that alters the height of the page. What this gives back is called right after it and puts what is being read back where it stood: the
  // first piece that is seen whole below the menu. After halt() the page goes to the target of the jump. In between nothing is told of where the page stands.
  // list: the pieces of the page. A heading that sticks to the window is none to go by.
  const hold = (list) => {
    const low = bar.getBoundingClientRect().bottom - 2, sticks = (e) => e !== page && (view.getComputedStyle(e).position === 'sticky' || sticks(e.parentElement));
    const seen = whole.scrollTop > 0 ? list.map((e) => ({ e, y: top(e) })).filter(({ y }) => y >= low && y < view.innerHeight).sort((a, b) => a.y - b.y).filter(({ e }) => !sticks(e)) : [];
    held = true;
    return () => {
      const at = seen.find(({ e }) => e.isConnected), way = aim?.cut ? left() : at ? top(at.e) - at.y : 0;
      held = false; if (aim) { aim.cut = aim.there = false; moved(); } by(way); read();
    };
  };

  // Everything stands finished on the page. What comes into the window for the first time moves into place: a line is drawn, a text rises.
  // It takes up its first position while it is still a little below the window, so it is never seen finished and then moving.
  // What only flies past on the way to the target of a jump stays as it is.
  // A sudden jump brings an element below the window and into it at the same moment, and then either of the two may be told first.
  const ready = new Map(), shown = new Set(), flies = (e) => aim && !aim.there && !aim.e.contains(e), wait = (n) => Math.min(n, 8) * 55;
  const enter = (e, n) => e.animate(e.dataset.in === 'line' ? [{ transform: 'scaleX(0)' }, { transform: 'none' }] : [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
    { duration: e.dataset.in === 'line' ? 1100 : 700, delay: wait(n), easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
  const prepare = (e) => { if (!shown.has(e) && !flies(e)) { const move = enter(e, 0); move.pause(); ready.set(e, move); } };
  const show = (e, n) => {
    const move = ready.get(e); ready.delete(e); shown.add(e);
    if (flies(e)) move?.cancel(); else if (move) { move.effect.updateTiming({ delay: wait(n) }); move.play(); } else enter(e, n);
  };
  const watch = (below, found) => {
    const told = (list, self) => list.filter((x) => x.isIntersecting).forEach((x, n) => { self.unobserve(x.target); found(x.target, n); });
    const make = (root) => new view.IntersectionObserver(told, { root, rootMargin: `0px 0px ${below}px` });
    try { return make(page.ownerDocument); } catch (e) { return make(null); } // older browsers know only the window itself
  };
  const watches = calm || !view.IntersectionObserver ? [] : [watch(400, prepare), watch(0, show)];
  if (watches.length) { let n = 2; for (const e of all('[data-in]')) if (top(e) >= view.innerHeight) watches.forEach((w) => w.observe(e)); else if (e.getBoundingClientRect().bottom > 0) enter(e, n++); }

  view.addEventListener('scroll', moved, { passive: true, capture: true });
  view.addEventListener('resize', moved);
  for (const kind of ['wheel', 'touchmove']) view.addEventListener(kind, taken, { passive: true });
  read();
  return {
    go, put, rise, halt, hold, read, reading,
    stop() {
      watches.forEach((w) => w.disconnect()); view.cancelAnimationFrame(frame); view.clearTimeout(rest);
      view.removeEventListener('scroll', moved, { capture: true }); view.removeEventListener('resize', moved);
      for (const kind of ['wheel', 'touchmove']) view.removeEventListener(kind, taken);
    },
  };
}
