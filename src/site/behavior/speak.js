// The page in the other language, without a jump: the old words fade while the new ones come up in their place, what both languages have in common stays,
// and what stands higher or lower in the other one, or is of another height there, goes over to it.
// The browser does it with two pictures of every single piece of the page, one before and one after. For that a piece has a name while the change lasts.
// The page carries this function as text, so nothing in it may come from outside.
// page: the outermost element. walk: what follow() gave back. moves, change: from travel().
// What it gives back is called with make(done), which changes the language and then calls done.
export function speak(page, walk, { moves, change }) {
  const view = page.ownerDocument.defaultView, css = (e) => view.getComputedStyle(e), place = (e) => e.getBoundingClientRect(), bar = page.querySelector('.top');

  // The pieces in and near the window: a block of words, a picture, and a surface or a line that other pieces stand on. A button is one piece with all that is
  // in it, and so is what lets every press through: the frame of the edit screen.
  // says: what there is to read or to see in it. bare: its words stand on nothing of their own.
  const paints = (s) => s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.backgroundImage !== 'none' || ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s[`border${side}Width`]));
  const look = (e) => {
    const s = css(e), at = place(e), box = s.display !== 'contents';
    if (box && (s.display === 'none' || s.visibility === 'hidden' || at.width < 2 || !at.height || at.bottom < -200 || at.top > view.innerHeight + 200)) return [];
    const all = [...e.children].map((x) => [x, css(x).display]), inner = all.some(([, d]) => !/^(inline|none)/.test(d)) ? all.filter(([, d]) => !/^(inline|none)$/.test(d)).map(([x]) => x) : [];
    if (!box) return inner.flatMap(look);
    const words = [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()), seen = [e, ...e.querySelectorAll('img, input')];
    if (words || !inner.length || s.overflowX !== 'visible' || s.pointerEvents === 'none' || e.matches('a, button')) return [{ e, at, says: e.textContent.trim() + seen.map((x) => x.src || x.placeholder || '').join(''), bare: !paints(s) && !seen.some((x) => x.matches('img')) }];
    return [...(paints(s) || e === bar ? [{ e, at, says: '' }] : []), ...inner.flatMap(look)];
  };
  const pieces = () => [...page.querySelector('.floor').children].flatMap(look);

  const named = new Set(), sheet = page.ownerDocument.createElement('style'), call = (e, n, kind = '') => { named.add(e); e.style.viewTransitionName = 'bwc-' + n; e.style.viewTransitionClass = kind; };
  const hush = () => { named.forEach((e) => { e.style.viewTransitionName = e.style.viewTransitionClass = ''; }); named.clear(); sheet.remove(); };

  // Names the pieces of the new page as they were called on the old one, and writes down the way of each that stands elsewhere now. An element that is another
  // one in each language takes the name of the one in its place. What the kinds mean stands in the style sheet (onepage.js).
  const meet = (old) => {
    const all = pieces(), size = place(page).width / page.offsetWidth || 1, ways = []; // size: the canvas may show the page smaller or larger than it is
    const go = (n, from, to) => { ways.push(`html::view-transition-image-pair(bwc-${n}) { --from: ${from}; --to: ${to}; animation: bwc-go .45s cubic-bezier(.16, 1, .3, 1) both }`); }, shift = (x, y) => `translate(${x / size}px, ${y / size}px)`;
    const dots = view.devicePixelRatio, whole = (v) => Math.round(v * dots) / dots; // a line of words is drawn at the height of a whole dot of the screen, so that is where its way begins and ends
    let next = 0, more = old.length, along = 0, cross = false; hush(); // next: the old piece after the last one that was found. along: how much higher that one stood
    for (const { e, at: b, says, bare } of all) {
      let n = old.findIndex((was) => was.e === e); if (n < 0 && next < old.length && !old[next].e.isConnected) n = next;
      const was = old[n], a = was?.at, same = says === was?.says, shape = same && !says; if (was) next = n + 1;
      const end = !shape && a && Math.abs(b.right - a.right) < Math.abs(b.left - a.left), x = a && (end ? a.right - b.right : a.left - b.left), y = a && whole(a.top) - whole(b.top);
      // What is new, or stands in another row now and would cross others on its way, comes up at its new place and goes along with what stands before it.
      cross = Math.abs(x) > 2 && !(same && bare) && (cross || Math.abs(y - along) > 2);
      if (!a?.width || cross) { if (along) go(more, shift(0, along), 'none'); call(e, more++); continue; }
      const grows = Math.abs(a.width - b.width) + Math.abs(a.height - b.height), stays = same && (bare || shape || grows < 1); was.up = along = y;
      call(e, n, (end ? 'bwc-end ' : '') + (stays ? 'bwc-stay' : bare && was.bare ? 'bwc-word' : ''));
      if (Math.abs(x) + Math.abs(y) + (shape ? grows : 0) > .5) go(n, shift(x, y) + (shape ? ` scale(${a.width / b.width}, ${a.height / b.height})` : ''), 'none');
    }
    // What is not there any more, or not near the window, fades at its old place in the same manner.
    along = 0; old.forEach(({ up }, n) => { if (up !== undefined) along = up; else if (along) go(n, 'none', shift(0, -along)); });
    sheet.textContent = ways.join('\n'); page.ownerDocument.head.append(sheet);
  };

  return (make) => {
    walk.halt(); const old = pieces(), hold = () => walk.hold(old.map(({ e }) => e).filter((e) => e.closest('main')));
    if (!moves) return make(hold());
    change('words', (done) => {
      old.forEach((was) => { was.at = place(was.e); }); const back = hold(); // measured again: the page may still have been on its way
      make(() => { back(); view.setTimeout(() => { meet(old); done(); }); }); // a moment later, because another part of the menu may be marked by then
    }, hush);
    old.forEach(({ e }, n) => call(e, n));
  };
}
