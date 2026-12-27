// Going from the scroll page to a detail page and back. What was pressed grows into the blue card of the detail page; on the way back the
// blue card returns to it, and the scroll page stands where it was left. The back button of the browser does the same.
// A person on the scroll page opens a popup above it in the same way: the photo grows into it and returns to its place.
// The page carries this function as text, so nothing in it may come from outside.
// page: the outermost element. walk: what follow() gave back. show(next, done): puts another page below the menu and then calls done.
// now(): { view, door, who }, the page that is shown ('' is the scroll page), the id of what leads to it on the scroll page, and the person in the
// popup ('': it is closed). A link elsewhere that leads to the same page says so with data-to.
export function travel(page, walk, show, now) {
  const doc = page.ownerDocument, view = doc.defaultView, root = doc.documentElement, going = root.dataset;
  const moves = !!doc.startViewTransition && !view.matchMedia('(prefers-reduced-motion: reduce)').matches, first = { ...now(), left: null };
  const find = (id) => (id ? page.querySelector('#' + id) : null), place = (e) => e.getBoundingClientRect();
  const write = (how, at) => { try { view.history[how]({ bwc: at }, ''); } catch (e) {} }; // a preview without a history of its own works all the same
  let left = null, card = null, move = null, tidy = () => {}; // left: what was pressed on the scroll page, and where it stood. move: the change that is under way, tidy: what it leaves to be done
  // What a page grows out of and returns to: its card, or the link to it in the part where a link was pressed.
  const source = (door, was) => (was?.dataset.to ? was.closest('[data-part]').querySelector(`[data-to="${door}"]`) || was : find(door) || was);

  // The browser draws the way between two elements of the same name, one on the old page and one on the new. A name it has from another change goes first.
  const name = (e) => { tidy(); if (card) card.style.viewTransitionName = ''; card = e; if (e) e.style.viewTransitionName = 'bwc-card'; };
  const turn = (next, way, land) => change(way, (done) => show(next, () => { land(); done(); }));
  // way: what the style sheet calls the movement. make(done): changes the page. after(): the movement is over, or another one begins.
  const change = (way, make, after = () => {}) => {
    const made = () => new Promise((done) => make(() => view.setTimeout(done)));
    if (!moves) return made();
    tidy(); tidy = after; going.going = way;
    const mine = move = doc.startViewTransition(made);
    mine.ready.catch(() => {}); // the window is hidden or the next turn has begun: the page changes, only the movement is left out
    mine.finished.finally(() => { if (mine === move) { delete going.going; name(null); tidy = () => {}; move = null; } });
  };
  // Nothing on the page can be pressed while it changes. Where it stays the same page, a press ends the change and goes where it was meant.
  const through = (e) => {
    if (e.target !== root || !/^(fade|words)$/.test(going.going)) return;
    move.skipTransition(); tidy(); // an element with a name lies above the link that covers its card
    const at = doc.elementFromPoint(e.clientX, e.clientY), to = at?.closest('a, button') || at;
    if (to && to !== root) { to.focus?.({ preventScroll: true }); to.click?.(); }
  };
  const arrive = () => { walk.rise(); const title = page.querySelector('h1'); title.tabIndex = -1; title.focus({ preventScroll: true }); };
  const enter = (next, door) => { name(door); turn(next, now().view ? 'on' : 'in', arrive); };
  // Back on the scroll page: at a part of the menu, or where it was left. What was pressed stands as it stood then. The card of another topic,
  // chosen in between, is brought into the window.
  const back = (at) => {
    const from = now().door;
    turn({ view: '' }, 'out', () => {
      if (at.part) return walk.go(at.part, true);
      const was = at.left && find(at.left.id), door = source(from, was);
      if (was) walk.put(was, at.left.y);
      if (!door) return walk.read();
      const { top, bottom, height } = place(door), high = view.innerHeight, some = Math.min(60, height / 2); // some of it is enough, should the window be another one now
      if (door === was ? bottom < 90 + some || top > high - some : top < 90 || bottom > high - 16) walk.put(door, Math.max(110, (high - height) / 2));
      name(door); (door.matches('a') ? door : door.querySelector('.into')).focus({ preventScroll: true });
    });
  };
  // The popup of a person. who: '' closes it.
  const meet = (who) => {
    const was = now().who, small = find('who-' + (who || was)), photo = (e) => e?.querySelector('.tile'), large = () => photo(page.querySelector('.pop'));
    name(who ? photo(small) : large());
    turn({ who }, who ? 'pop' : 'shut', () => { name(who ? large() : photo(small)); if (!who) small?.querySelector('.into').focus({ preventScroll: true }); });
  };
  const travelled = (e) => {
    const at = e.state?.bwc || first, { view: shown, who } = now();
    if (at.view === shown && (at.who || who)) return at.who !== who && meet(at.who || '');
    if (at.view) enter(at, now().view ? null : source(at.door, left && find(left.id))); else if (now().view) back(at); else if (at.left && find(at.left.id)) walk.put(find(at.left.id), at.left.y); else walk.go(at.part || 'home', true);
  };
  const before = view.history.scrollRestoration; view.history.scrollRestoration = 'manual'; // the place on the page is looked after here
  view.addEventListener('popstate', travelled); root.addEventListener('click', through);
  return {
    moves, change,
    // e: the press. next: { view, door, ... }, the detail page to show.
    open(e, next) {
      e.preventDefault();
      const door = e.currentTarget.closest('[id]'); (door.closest('[data-in]') || door).getAnimations().forEach((a) => a.finish()); // it may still be coming in
      left = { id: door.id, y: place(door).top };
      write('replaceState', { view: '', left }); write('pushState', next); enter(next, door);
    },
    // From one detail page to the one beside it: the way back stays the same.
    beside(e, next) { e.preventDefault(); write('replaceState', next); enter(next, null); },
    swap(next) { write('replaceState', next); show(next, () => {}); },
    // Opens the popup. Closing it goes back to the entry before, so that the back button of the browser does not open it again.
    meet(e, who) { e.preventDefault(); write('pushState', { ...(view.history.state?.bwc || first), who }); meet(who); },
    away() {
      const { who } = now(), at = view.history.state?.bwc || first, end = () => { write('replaceState', { ...at, who: '' }); meet(''); };
      if (view.history.state?.bwc?.who !== who) return end(); // the page began with it
      view.history.back(); view.setTimeout(() => { if (now().who === who) end(); }, 500); // a preview may have no history of its own
    },
    // The page stays where it is and only its colours change. make(done): changes them.
    fade(make) { change('fade', make); },
    // part: a part of the menu to go to. Without one the way leads to where the page was opened.
    close(e, part) { e.preventDefault(); const at = { view: '', left, part }; write('pushState', at); back(at); },
    stop() { view.removeEventListener('popstate', travelled); root.removeEventListener('click', through); view.history.scrollRestoration = before; },
  };
}
