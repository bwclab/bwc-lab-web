// 적힌 내용(content/*.json, DB)을 화면이 쓰는 모양으로 정리한다. 화면은 적힌 그대로의 내용을 직접 읽지 않는다.
// - 한 언어만 적힌 글은 두 언어에서 같이 쓰고, 둘 다 없으면 그 항목이 빠진다.
// - 여기서는 글자만 다룬다. HTML로 안전하게 바꾸는 일은 React가 한다.
import { CLIPS, COURSES, DEEDS, DEGREES, SITES, WORDS } from '../site/copy.ts';
import { address, dial, FILE, onMap, placeOf, videoOf } from './rules.ts';
import type {
  Apply, Contact, Lab, Lang, Line, Link, Logo, Member, MemberList, Pair, PairOfLists, Paper, Picture, Position, Professor, Profile,
  RawAbout, RawApply, RawContact, RawContent, RawLine, RawMember, RawPaper, RawPicture, RawProfessor, RawSite, RawText, RawTold, RawTopic, Told, VideoList,
} from './types.ts';

const some = <T>(v: T | null | undefined | false | '' | 0): v is T => Boolean(v);
const clean = (v: unknown) => String(v ?? '').trim();
/** 두 언어로 적었으면 그 언어의 글, 하나로 적었으면 그 글 */
const said = (v: RawText, lang: Lang) => (typeof v === 'object' ? v?.[lang] : v);
export const pair = (v: RawText): Pair | null => {
  const en = clean(said(v, 'en')), ko = clean(said(v, 'ko'));
  return en || ko ? [en || ko, ko || en] : null;
};
const both = <T>(p: Pair, make: (s: string) => T): [T, T] => [make(p[0]), make(p[1])];
/** 긴 글. 빈 줄에서 문단이 나뉜다 */
const prose = (v: RawText): PairOfLists | null => {
  const p = pair(v);
  return p && both(p, (s) => s.split(/\n\s*\n/).map((x) => x.trim().replace(/\n/g, ' ')));
};
/** 한 줄에 하나씩 적은 글 */
const lined = (v: RawText): PairOfLists | undefined => {
  const p = pair(v);
  return p ? both(p, (s) => s.split('\n').map((x) => x.trim()).filter(Boolean)) : undefined;
};

// ---- 주소 ----
const web = (u: unknown) => (typeof u === 'string' && /^https?:\/\//.test(u) ? u : '');
const safe = (u: string) => encodeURI(u).replace(/%25(?=[0-9a-f]{2})/gi, '%'); // 브라우저에서 복사한 주소는 이미 바뀌어 있다
export const host = (u: unknown) => web(u).replace(/^https?:\/\/(www\.)?/, '').split('/')[0] ?? '';
/** 다른 사이트로 가는 링크. 주소는 하나, 또는 언어마다 하나. 이름이 없으면 사이트 이름, 주소가 없으면 링크도 없음 */
const linked = (name: RawText, url: RawText): Link | null => {
  const en = web(said(url, 'en')), ko = web(said(url, 'ko')), to: Pair = [en || ko, ko || en];
  return to[0] ? { name: pair(name) || both(to, host), to: both(to, safe) } : null;
};

// ---- 논문 ----
/** 주제의 논문과 코드. 최신 연도부터, 같은 해에서는 나중에 적은 것이 먼저 */
export const related = (papers: RawPaper[], id: string) =>
  papers.filter((p) => pair(p.title) && (p.topics || []).includes(id)).reverse().sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
const linkOf = (p: RawPaper) => (p.doi ? 'https://doi.org/' + safe(p.doi) : safe(web(p.url)));
/** 코드는 다른 사이트의 주소이거나 이 사이트에 올려 둔 파일 */
const codeOf = ({ code }: RawPaper) => safe(code && FILE.test(code) ? code : web(code));
const labelOf = (p: RawPaper) => p.doi || host(p.url);

/** 두 언어의 글이 같으면 글 하나로 */
const plain = (v: RawText): string | Pair => {
  const en = clean(said(v, 'en')), ko = clean(said(v, 'ko'));
  return !en || !ko || en === ko ? en || ko : [en, ko];
};
/** "vol. 25, no. 2, pp. 617–621". 쪽이 하나뿐인 학술지는 논문 번호 */
const place = ({ kind = '', volume, issue, pages }: RawPaper) => {
  const [from, to] = clean(said(pages, 'en') || said(pages, 'ko')).split(/\s*[-–~]\s*/);
  return [
    volume && `vol. ${volume}`,
    issue && `no. ${issue}`,
    from && (to ? `pp. ${from}–${to}` : `${kind.endsWith('conf') ? 'p.' : 'Art. no.'} ${from}`),
  ].filter(Boolean).join(', ').replace(/\. /g, '.\u00a0');
};
/** 연구 실적의 목록에 나오는 것. 논문 없이 공개한 코드는 주제의 세부 페이지에만 나온다 */
export const listed = (p: RawPaper) => plain(p.title) && p.kind !== 'code';
const entry = (p: RawPaper) =>
  Object.fromEntries(
    Object.entries({
      id: p.id, kind: p.kind, year: Number(p.year) || 0, topics: p.topics || [], title: plain(p.title), authors: plain(p.authors), venue: plain(p.venue),
      place: place(p), link: linkOf(p), label: labelOf(p), code: codeOf(p), video: videoOf(p.video) && safe(address(p.video)),
    } satisfies Paper).filter(([, v]) => v !== ''),
  ) as unknown as Paper;
/** 최신 연도부터, 같은 해에서는 나중에 적은 것이 먼저. 연도가 없으면(게재 예정) 맨 앞 */
export const entries = (papers: RawPaper[]) => papers.map(entry).reverse().sort((a, b) => (b.year || Infinity) - (a.year || Infinity) || 0);

// ---- 그림 ----
const figure = (f: RawPicture): Picture | null => (f === 'wanted' ? f : f && typeof f === 'object' && f.src ? { src: clean(f.src), alt: pair(f.alt) || ['', ''] } : null);
/** 학교 로고. 언어마다 파일 하나이고, 한쪽이 없으면 다른 쪽을 쓴다 */
const emblem = (v: RawSite['logo']): Lab['site']['logo'] => {
  const of = (f: RawPicture): Logo | null => (f && typeof f === 'object' && f.src ? { src: clean(f.src), w: Number(f.w) || 0, h: Number(f.h) || 0, dark: clean(f.dark) } : null);
  const en = of(v?.en), ko = of(v?.ko), first = en || ko, second = ko || en;
  return first && second ? [first, second] : v?.en === 'wanted' || v?.ko === 'wanted' ? 'wanted' : null;
};

// ---- 지도교수 ----
// 한 줄에는 연도 하나, 또는 기간(from, to)이 있다. 최근 것이 먼저, 끝이 없으면 지금까지, 연도가 없으면 맨 뒤, 같으면 나중에 적은 것이 먼저.
const until = (r: RawLine | null | undefined) => Number(r?.to || r?.year || (r?.from ? Infinity : 0));
export const newest = (list: (RawLine | null | undefined)[]) =>
  list.map((_, i) => i).reverse().sort((a, b) => until(list[b]) - until(list[a]) || Number(list[b]?.from || 0) - Number(list[a]?.from || 0) || 0);
/** "2000–2003", "2003–present", "2016" */
export const when = ({ year, from, to }: RawLine): Pair => {
  if (from && !to) return both(WORDS.now, (now) => `${from}–${now}`);
  const at = [...new Set([from, to, year].filter(Boolean).map(String))].join('–');
  return [at, at];
};
const lines = (list: RawProfessor['education']): Line[] =>
  newest(list || []).map((i) => {
    const r = list?.[i] || {}, what = pair(r.what), where = pair(r.where), name = what || where;
    return name && { i, when: when(r), what: name, where: what && where, link: safe(web(r.url)), kind: DEEDS.find((k) => k.id === r.kind && k.id !== 'other')?.one };
  }).filter(some);
const person = ({ name, title, email, photo, interests, education, career, activities }: RawProfessor): Professor => ({
  name: pair(name), title: pair(title), email: clean(email), photo: figure(photo), interests: (interests || []).map(pair).filter(some),
  education: lines(education), career: lines(career), activities: lines(activities),
});

// ---- 연구실 소개, 연구원 모집 ----
const told = (list: (RawTold | null | undefined)[] | null | undefined, topics: { id: string; name: Pair }[] = []): Told[] =>
  (list || []).map((r, i) => {
    const what = pair(r?.what), more = pair(r?.text), name = what || more;
    return name && { i, what: name, text: what && more, topics: topics.filter((t) => r?.topics?.includes(t.id)) };
  }).filter(some);
/** 종류마다 영상의 목록 하나. 유튜브의 영상을 가리키는 줄만, 영상이 있는 종류만 */
const videos = (a: RawAbout | null | undefined): VideoList[] =>
  CLIPS.map(({ id, many }) => ({
    id, name: many, videos: (a?.[id] || []).map((r, i) => {
      const its = videoOf(r?.url), what = pair(r?.what), more = pair(r?.text), name = what || more || pair('YouTube')!;
      return its && { i, what: name, text: what && more, still: `https://i.ytimg.com/vi/${its}/hqdefault.jpg`, link: safe(address(r?.url)) };
    }).filter(some),
  })).filter((l) => l.videos.length);
const positions = (list: (RawTold | null | undefined)[] | null | undefined): Position[] =>
  (list || []).map((r, i) => {
    const what = pair(r?.what) || undefined, needs = lined(r?.text);
    return (what || needs) && { i, what, needs };
  }).filter(some);
/** 이메일. 비우면 instead가 나오고, 뺐으면(false) 아무것도 나오지 않는다 */
const mail = (v: RawApply['email'], instead = '') => (v === false ? '' : clean(v) || instead);
/** 이메일을 비우면 연구실의 이메일이 나온다 */
const applying = (list: (RawApply | null | undefined)[] | null | undefined, email: string): Apply[] =>
  (list || []).map((r, i) => {
    const what = pair(r?.what) || undefined, send = lined(r?.send), until = lined(r?.until), own = mail(r?.email), link = linked(r?.link, r?.url);
    return (what || send || until || own || link) && { i, what, send, until, email: mail(r?.email, email), link };
  }).filter(some);

// ---- 연락처 ----
/** 한국어 화면에는 국내에서 거는 번호, 영어 화면에는 해외에서 거는 번호. 전화번호 모양이 아니면 적은 그대로 */
const phone = (v: unknown): Contact['phone'] => {
  const s = clean(v), n = dial(v);
  return s ? { shown: n ? [`+82-${n.join('-')}`, `0${n.join('-')}`] : [s, s], to: n && 'tel:+82' + n.join('') } : null;
};
/** 길 이름과 번호가 줄 끝에서 나뉘지 않게 한다: 대학로 280, 280 Daehak-ro */
const street = (v: RawText): Pair | undefined => {
  const p = pair(v);
  return p ? both(p, (s) => s.replace(/([로길]) (?=\d)/g, '$1\u00a0').replace(/(\d) (?=[A-Za-z-]+-(?:daero|ro|gil)\b)/g, '$1\u00a0')) : undefined;
};
/** 자리가 잘못되었으면 지도가 없다 */
const mapOf = (c: RawContact | null | undefined): Contact['map'] => {
  const place = placeOf(c?.map);
  return place ? (onMap(place) ? { lat: place.lat!, lng: place.lng!, name: pair(place.name) ?? pair(c?.room) } : null) : figure(c?.map as RawPicture);
};
const contacts = (c: RawContact | null | undefined, email: string): Contact => ({
  address: street(c?.address), room: pair(c?.room) || undefined, email: mail(c?.email, email), phone: phone(c?.phone), map: mapOf(c),
  links: (c?.links || []).map((r, i) => { const link = linked(r?.what, r?.url); return link && { i, ...link }; }).filter(some),
});

// ---- 구성원 ----
const siteOf = (u: string) => { const h = host(u); return Math.max(0, SITES.findIndex(({ at }) => at && (h === at || h.endsWith('.' + at) || h.startsWith(at + '.')))); };
/** 주소만 적은 링크에 사이트의 아이콘과 이름을 붙인다. 아이콘이 없는 사이트와 여러 개인 홈페이지는 이름이나 주소를 글자로도 적는다 */
export const profiles = (list: unknown[] | null | undefined): Profile[] => {
  const all = [...new Set((list || []).map(address).filter(Boolean))].map((u) => ({ site: SITES[siteOf(u)]!, n: siteOf(u), u, at: host(u) })).sort((a, b) => a.n - b.n);
  return all.map(({ site: { mark, one }, u, at }) => {
    const many = all.some((o) => o.site.one[0] === one[0] && o.at !== at);
    return { mark, name: many ? [at, at] : one, spelled: many || !mark, to: [safe(u), safe(u)] };
  });
};
/** 과정을 적지 않았거나 모르는 과정이면 학부연구생 */
const course = (m: RawMember) => COURSES.find((c) => c.id === m.course) || COURSES.find((c) => c.id === 'undergraduate')!;
export const listOf = (m: RawMember) => course(m).in || course(m).id;
export const isAlumni = (m: RawMember) => m.course === 'alumni';
/** 연구실을 떠난 사람: 졸업생과 전 연구교수, 전 박사후연구원 */
export const isFormer = (m: RawMember) => Boolean(course(m).former);
const member = (m: RawMember): Member | null => {
  const name = pair(m.name), en = pair(said(m.name, 'en')), ko = pair(typeof m.name === 'object' ? m.name?.ko : null);
  return name && {
    id: m.id, name, also: en && ko && en[0] !== ko[0] ? [ko[0], en[0]] : null, photo: figure(m.photo), course: course(m).one,
    department: pair(m.department) || undefined, email: clean(m.email), links: profiles(m.links),
    degree: isAlumni(m) ? DEGREES.find((d) => d.id === m.degree)?.one : undefined, affiliation: (isFormer(m) && pair(m.affiliation)) || undefined,
  };
};
/** 과정마다 명단 하나. 사람이 있는 과정만, 명단 안에서는 적힌 순서대로 */
const lists = (members: RawMember[]): MemberList[] =>
  COURSES.flatMap(({ id, former = false, many }) => (many ? [{ id, former, name: many, people: members.filter((m) => listOf(m) === id).map(member).filter(some) }] : [])).filter((l) => l.people.length);

// ---- 전체 ----
const about = (a: RawAbout | null | undefined, topics: { id: string; name: Pair }[]): Lab['about'] => ({
  purpose: pair(a?.purpose) || undefined, vision: pair(a?.vision) || undefined, goals: told(a?.goals), directions: told(a?.directions, topics),
});
const topic = (t: RawTopic, papers: RawPaper[]) => {
  const name = pair(t.name);
  return name && {
    id: t.id, name, full: pair(t.full) || name, line: pair(t.line) || pair(t.full) || undefined, parts: (t.parts || []).map(pair).filter(some),
    background: prose(t.background), method: prose(t.method), figure: figure(t.figure),
    codes: related(papers, t.id).filter((p) => p.kind === 'code').map((p) => ({ id: p.id, title: pair(p.title)!, link: linkOf(p), label: clean(labelOf(p)) })),
  };
};
export const prepare = ({ site, professor, about: lab, recruitment, contact, topics, papers, members = [] }: RawContent): Lab => {
  const email = clean(professor?.email), named = topics.map((t) => topic(t, papers)).filter(some), none: Pair = ['', ''];
  return {
    site: { name: pair(site.name) || none, school: pair(site.school) || none, university: pair(site.university) || none, logo: emblem(site.logo), areas: (site.areas || []).map(pair).filter(some) },
    professor: person(professor || {}),
    about: about(lab, named.map(({ id, name }) => ({ id, name }))),
    videos: videos(lab),
    recruitment: { positions: positions(recruitment?.positions), environment: told(recruitment?.environment), support: told(recruitment?.support), apply: applying(recruitment?.apply, mail(contact?.email) || email) },
    contact: contacts(contact, email),
    members: lists(members),
    topics: named,
    papers: entries(papers.filter(listed)),
  };
};
