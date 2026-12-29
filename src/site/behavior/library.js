// What Publications shows for a kind, a topic and search words, and what its buttons do.
// The page carries this function as text and the edit screen imports it, so nothing in it may come from outside.
export function library(papers, kinds, topics) {
  const FIRST = 12; // whole years are shown until there are at least this many papers; a button brings the rest
  // Searching ignores case, accents and punctuation. Hangul is compared letter by letter, so a word is found while it is still being typed.
  const lead = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'];
  const vowel = 'ㅏ,ㅐ,ㅑ,ㅒ,ㅓ,ㅔ,ㅕ,ㅖ,ㅗ,ㅗㅏ,ㅗㅐ,ㅗㅣ,ㅛ,ㅜ,ㅜㅓ,ㅜㅔ,ㅜㅣ,ㅠ,ㅡ,ㅡㅣ,ㅣ'.split(',');
  const tail = ',ㄱ,ㄲ,ㄱㅅ,ㄴ,ㄴㅈ,ㄴㅎ,ㄷ,ㄹ,ㄹㄱ,ㄹㅁ,ㄹㅂ,ㄹㅅ,ㄹㅌ,ㄹㅍ,ㄹㅎ,ㅁ,ㅂ,ㅂㅅ,ㅅ,ㅆ,ㅇ,ㅈ,ㅊ,ㅋ,ㅌ,ㅍ,ㅎ'.split(',');
  const letters = (c) => { const n = c.charCodeAt(0) - 44032; return lead[Math.floor(n / 588)] + vowel[Math.floor((n % 588) / 28)] + tail[n % 28]; };
  const plain = (s) => s.normalize('NFC').replace(/[가-힣]/g, letters).replace(/[\u00C0-\u024F\u1E00-\u1EFF]/g, (c) => c.normalize('NFD').replace(/[\u0300-\u036F]/g, '')).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const texts = papers.map((p) => plain([p.title, p.authors, p.venue, p.year, p.label, p.code && 'code 코드', p.video && 'video 영상'].flat().join(' ')));

  // now: { kind, topic, query, all, turn } as chosen so far. set(next) changes it.
  return (now, set, en) => {
    const say = (v) => (Array.isArray(v) ? v[en ? 0 : 1] : v) || '', many = (n) => (en ? n + (n === 1 ? ' paper' : ' papers') : n + '편');
    const words = plain(now.query.replace(/^\s*(https?:\/\/)?(dx\.)?doi\.org\//i, '')).split(' ');
    const found = papers.filter((p, i) => (!now.topic || p.topics.includes(now.topic)) && words.every((w) => texts[i].includes(w)));
    const list = now.kind ? found.filter((p) => p.kind === now.kind) : found, years = [];
    for (const p of list) { if (years.at(-1)?.at !== p.year) years.push({ at: p.year, papers: [] }); years.at(-1).papers.push(p); }
    let shown = 0;
    const open = years.filter((y) => { const on = now.all || shown < FIRST || list.length - shown < 4; if (on) shown += y.papers.length; return on; });

    const ids = ['', ...kinds.map((k) => k.id)], tab = Math.max(0, ids.indexOf(now.kind));
    const turn = now.turn === 'a' ? 'b' : 'a'; // a new choice brings the list in again; typing and "more" leave it still
    const pick = (i) => set({ kind: ids[i], all: false, turn });
    let n = 0;
    return {
      years: open.map((y) => ({
        name: y.at || (en ? 'In press' : '게재 예정'), count: many(y.papers.length), wait: Math.min(n, 8) * 40 + 'ms',
        papers: y.papers.map((p) => ({
          id: p.id, title: say(p.title), tongue: /[가-힣]/.test(say(p.title)) ? 'ko' : 'en', authors: say(p.authors), venue: say(p.venue), place: (p.venue && p.place ? ', ' : '') + (p.place || ''),
          link: p.link, bare: !p.link, label: p.label, code: p.code, codeLabel: en ? 'Code of ' + say(p.title) : say(p.title) + ' 코드', kind: now.kind ? '' : say(kinds.find((k) => k.id === p.kind)?.one), wait: Math.min(n++, 8) * 40 + 'ms',
        })),
      })),
      none: !list.length, turn: now.turn, query: now.query, shown: list.length > shown, rest: en ? `Show ${list.length - shown} earlier papers` : `이전 논문 ${list.length - shown}편 더 보기`,
      kindsLabel: en ? 'Kinds of papers' : '논문 종류', topicsLabel: en ? 'Research topics' : '연구 주제', findLabel: en ? 'Title, author, journal, year' : '제목, 저자, 학술지, 연도', result: many(list.length), tabId: 'kind-' + (ids[tab] || 'all'),
      find: (e) => set({ query: e.target.value, all: false, turn: '' }),
      clear: () => set({ kind: '', topic: '', query: '', all: false, turn }),
      more: (e) => {
        const page = e.currentTarget.closest('main'), before = page.querySelectorAll('.entry').length;
        set({ all: true, turn: '' });
        requestAnimationFrame(() => [...page.querySelectorAll('.entry')].slice(before).find((x) => x.querySelector('a'))?.querySelector('a').focus({ preventScroll: true }));
      },
      keys: (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], to = step ? (tab + step + ids.length) % ids.length : { Home: 0, End: ids.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        e.currentTarget.querySelectorAll('[role="tab"]')[to].focus();
        pick(to);
      },
      ...Object.fromEntries(ids.flatMap((id, i) => [['n' + i, id ? found.filter((p) => p.kind === id).length : found.length], ['s' + i, String(i === tab)], ['f' + i, i === tab ? 0 : -1], ['pick' + i, () => pick(i)]])),
      ...Object.fromEntries(['', ...topics].flatMap((id, i) => [['c' + i, String(id === (now.topic || ''))], ['choose' + i, () => set({ topic: id, all: false, turn })]])),
    };
  };
}
// Nothing chosen yet.
export const START = { kind: '', topic: '', query: '', all: false, turn: 'a' };
