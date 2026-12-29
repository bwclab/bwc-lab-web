// 글마다의 권장 길이와 형식 확인. 넘어도 화면은 깨지지 않으므로 알려 주기만 한다. 빌드가 쓰고, 나중에 수정 화면도 같은 기준을 쓴다.
import { CLIPS, COURSES, DEEDS, DEGREES, KINDS } from '../site/copy.ts';
import { RANGE, within } from './campus.ts';
import type { RawAbout, RawContact, RawContent, RawMember, RawPaper, RawPlace, RawProfessor, RawRecruitment, RawText } from './types.ts';

/** 글자 수. [영어, 한국어] */
type Most = [en: number, ko: number];
const VIDEOS = { most: 12, what: [90, 60], text: [90, 45] } as const;
/** most: 목록에 담을 수 있는 개수 */
export const LIMITS = {
  topics: { most: 8, name: [20, 10], full: [48, 24], line: [60, 32], parts: { most: 4, each: [56, 30] }, background: [480, 260], method: [480, 260] },
  papers: { title: [250, 250], authors: [300, 150], venue: [120, 60] },
  site: { areas: { most: 3, each: [60, 30] } },
  // what, where: 학력, 경력, 주요 활동의 한 줄에 있는 두 글
  professor: { name: [30, 12], title: [40, 20], interests: { most: 8, each: [60, 30] }, what: [120, 60], where: [90, 45], education: 6, career: 12, activities: 30 },
  about: { purpose: [160, 80], vision: [160, 80], goals: { most: 4, what: [40, 20], text: [150, 70] }, directions: { most: 6, what: [50, 24], text: [110, 50] }, demos: VIDEOS, capstones: VIDEOS, exercises: VIDEOS },
  // 모집 대상의 text, 지원 방법의 send와 until은 한 줄에 하나씩
  recruitment: {
    positions: { most: 6, what: [50, 24], text: [120, 60] },
    environment: { most: 6, what: [40, 20], text: [110, 50] },
    support: { most: 6, what: [40, 20], text: [150, 60] },
    apply: { most: 4, what: [50, 24], send: [160, 80], until: [80, 40], link: [30, 16] },
  },
  // links.what은 지도에 표시할 이름의 길이이기도 하다
  contact: { address: [90, 45], room: [50, 24], links: { most: 3, what: [24, 12] } },
  members: { name: [40, 20], department: [50, 25], affiliation: [60, 30], links: 6 },
} as const satisfies Record<string, Record<string, unknown>>;

export const MAIL = /^\S+@\S+\.\S+$/, WEB = /^https?:\/\/\S+\.\S+$/;
const ID = /^[a-z0-9-]+$/;
/** 국내 전화번호를 0을 뺀 세 부분으로 나눈다. 053-810-0000, (053)810-0000, 0538100000, +82 53 810 0000을 모두 읽고, 전화번호가 아니면 null */
export const dial = (v: unknown): string[] | null =>
  /^(?:\+?820?|0)(2|[1-9]\d)(\d{3,4})(\d{4})$/.exec(String(v ?? '').replace(/[\s().-]/g, ''))?.slice(1) || null;
/** 구성원의 링크. https:// 없이 적은 주소도 읽고, 주소가 아니면 '' */
export const address = (u: unknown): string => {
  const s = String(u ?? '').trim();
  return /^https?:\/\/[^\s/]+\.\S/.test(s) ? s : /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(s) ? 'https://' + s : '';
};
/** 영상의 주소로 적힌 글. 영상의 url은 여기로만 읽는다: 내용에는 글이 아닌 것도 들어 있을 수 있다 */
export const urlIn = (url: unknown): string => (typeof url === 'string' ? url.trim() : '');
/** v가 아닌 항목. 브라우저는 %76도 v로 읽는다. v가 둘이면 어느 영상인지 알 수 없다 */
const OTHER = String.raw`(?!(?:v|%76)(?:[=&#]|$))[^\s&#]*`;
const WATCH = new RegExp(String.raw`^https?://(?:www\.|m\.)?youtube\.com/watch/?\?(?:${OTHER}&)*v=([\w-]{11})(?:&${OTHER})*(?:#\S*)?$`);
const SHORT = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:shorts|live)|youtu\.be)\/([\w-]{11})\/?(?:[?#]\S*)?$/;
/** 유튜브의 영상 하나를 가리키는 주소에서 읽은 그 영상의 id. 채널, 재생목록, 다른 사이트의 주소이면 ''. 링크가 적은 글자 그대로이므로 URL로 풀지 않고 본다. 대소문자는 호스트에서만 가리지 않는다. 짝 없는 서로게이트가 있으면 링크로 만들 수 없다 */
export const videoOf = (u: unknown): string => {
  const s = address(urlIn(u)).replace(/^https?:\/\/[^/?#]+/, (host) => host.toLowerCase());
  return (!/\p{Cs}/u.test(s) && (WATCH.exec(s) ?? SHORT.exec(s))?.[1]) || '';
};

/** 논문의 코드로 이 사이트에 올려 둔 파일의 주소. 내용에는 앞의 / 없이 적고 load.ts가 붙인다 */
export const FILE = /^\/content\/code\/[^/\\?#%]*[^/\\?#%.]$/;

/** 수정 화면에서 올린 그림. 내용에 적힌 그대로다. 이름은 올릴 때 짓는다(admin/store.ts): 이 모양이 아니면 받지도 쓰지도 않는다 */
export const PHOTO = /^photos\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(png|jpg|webp|gif|svg)$/;

/** 연락처의 지도에 그림이 아니라 자리를 적었으면 그것 */
export const placeOf = (map: RawContact['map']): RawPlace | null => {
  const m = typeof map === 'object' && map && !('src' in map && map.src) ? map as RawPlace : null;
  return m && (m.lat ?? m.lng ?? null) !== null ? m : null;
};
/** 지도에 그릴 수 있는 자리인지: 수이고 지도의 범위 안이다 */
export const onMap = ({ lat, lng }: RawPlace): boolean => typeof lat === 'number' && typeof lng === 'number' && within([lat, lng]);

/** both: 두 언어로 모두 적어야 하는 글인지 */
const over = (where: string, v: RawText | undefined, [en, ko]: Readonly<Most>, both = true) => {
  const t = typeof v === 'object' && v ? v : { en: v as string | null | undefined, ko: undefined }, out: string[] = [];
  if ((t.en || '').length > en) out.push(`${where} (English): ${t.en!.length} characters, at most ${en}`);
  if ((t.ko || '').length > ko) out.push(`${where} (Korean): ${t.ko!.length} characters, at most ${ko}`);
  if (both && typeof v === 'object' && v && !t.en !== !t.ko) out.push(`${where}: written in one language only, so both pages show it in that language`);
  return out;
};
const list = (where: string, items: RawText[] | null | undefined, { most, each }: { most: number; each: Readonly<Most> }) => [
  ...((items || []).length > most ? [`${where}: ${items!.length} items, at most ${most}`] : []),
  ...(items || []).flatMap((x, i) => over(`${where} ${i + 1}`, x, each)),
];
/** 한 줄에 글이 여러 개인 목록. most 말고는 모두 그 글의 길이 */
const lines = (where: string, items: (object | null | undefined)[] | null | undefined, { most, ...texts }: { most: number } & Record<string, unknown>, both = true) => [
  ...((items || []).length > most ? [`${where}: ${items!.length}, at most ${most}`] : []),
  ...(items || []).flatMap((r, i) => Object.entries(texts).flatMap(([f, max]) => over(`${where} ${i + 1}.${f}`, (r as Record<string, RawText> | null)?.[f], max as Most, both))),
];
const mail = (where: string, v: string | null | undefined) => (v && !MAIL.test(v) ? [`${where}.email: "${v}" is not an address`] : []);
/** 주소 하나, 또는 언어마다 하나 */
const urls = (where: string, url: RawText) =>
  Object.values(typeof url === 'object' ? url || {} : { en: url }).filter((u) => u && !WEB.test(String(u))).map((u) => `${where}.url: "${u}" must start with https://`);
const ids = (what: string, all: { id?: string }[]) =>
  all.flatMap(({ id }, i) => (ID.test(id || '') && all.findIndex((x) => x.id === id) === i ? [] : [`${what} ${i + 1}.id: "${id}" must be its own word in small letters, numbers and hyphens`]));

const person = (p: RawProfessor, L = LIMITS.professor) => [
  ...(['name', 'title'] as const).flatMap((k) => over('professor.' + k, p[k], L[k])),
  ...list('professor.interests', p.interests, L.interests),
  ...mail('professor', p.email),
  ...(['education', 'career', 'activities'] as const).flatMap((k) => [
    ...((p[k] || []).length > L[k] ? [`professor.${k}: ${p[k]!.length} lines, at most ${L[k]}`] : []),
    ...(p[k] || []).flatMap((line, i) => {
      const r = line || {}, at = `professor.${k} ${i + 1}`;
      return [
        ...(['what', 'where'] as const).flatMap((f) => over(`${at}.${f}`, r[f], L[f], false)),
        ...(r.from && r.to && r.to < r.from ? [`${at}: it ends before it begins`] : []),
        ...(r.url && !WEB.test(r.url) ? [`${at}.url: "${r.url}" must start with https://`] : []),
        ...(r.kind && !DEEDS.some((d) => d.id === r.kind) ? [`${at}.kind: "${r.kind}" is not a kind of activity`] : []),
      ];
    }),
  ]),
];

const lab = (a: RawAbout, topics: { id: string }[], L = LIMITS.about) => [
  ...(['purpose', 'vision'] as const).flatMap((k) => over('about.' + k, a[k], L[k])),
  ...(['goals', 'directions'] as const).flatMap((k) => lines('about.' + k, a[k], L[k])),
  ...(a.directions || []).flatMap((r, i) => (r?.topics || []).filter((id) => !topics.some((t) => t.id === id)).map((id) => `about.directions ${i + 1}.topics: there is no topic "${id}"`)),
  ...CLIPS.flatMap(({ id: k }) => [
    ...lines('about.' + k, a[k], L[k], false),
    ...(a[k] || []).map((r) => urlIn(r?.url)).flatMap((url, i) => (videoOf(url) ? [] : [`about.${k} ${i + 1}.url${url ? `: "${url}" is not a video on YouTube` : ' is missing'}, so the video is not shown`])),
  ]),
];

const joining = (r: RawRecruitment, L = LIMITS.recruitment) => [
  ...(['positions', 'environment', 'support', 'apply'] as const).flatMap((k) => lines('recruitment.' + k, r[k], L[k])),
  ...(r.apply || []).flatMap((w, i) => [...mail(`recruitment.apply ${i + 1}`, w?.email), ...urls(`recruitment.apply ${i + 1}`, w?.url)]),
];

const spot = (m: RawPlace | null, L = LIMITS.contact) => (m ? [
  ...over('contact.map.name', m.name, L.links.what),
  ...(onMap(m) ? [] : [`contact.map: lat ${m.lat}, lng ${m.lng} must be numbers inside the map (lat ${RANGE.south} to ${RANGE.north}, lng ${RANGE.west} to ${RANGE.east}), so the map is not shown`]),
] : []);
const office = (c: RawContact, L = LIMITS.contact) => [
  ...(['address', 'room'] as const).flatMap((k) => over('contact.' + k, c[k], L[k])),
  ...mail('contact', c.email),
  ...(c.phone && !dial(c.phone) ? [`contact.phone: "${c.phone}" is not a phone number of Korea, so it is shown as it is`] : []),
  ...spot(placeOf(c.map)),
  ...lines('contact.links', c.links, L.links),
  ...(c.links || []).flatMap((r, i) => (r?.url ? urls(`contact.links ${i + 1}`, r.url) : [`contact.links ${i + 1}.url is missing, so the link is not shown`])),
];

const people = (members: RawMember[], L = LIMITS.members) => members.flatMap((m, i) => [
  ...(ID.test(m.id || '') && members.findIndex((x) => x.id === m.id) === i ? [] : [`member ${i + 1}.id: "${m.id}" must be its own word in small letters, numbers and hyphens`]),
  ...over(`member ${m.id}.name`, m.name, L.name, false),
  ...over(`member ${m.id}.department`, m.department, L.department),
  ...over(`member ${m.id}.affiliation`, m.affiliation, L.affiliation),
  ...mail(`member ${m.id}`, m.email),
  ...((m.links || []).length > L.links ? [`member ${m.id}.links: ${m.links!.length}, at most ${L.links}`] : []),
  ...(m.links || []).filter((u) => u && !address(u)).map((u) => `member ${m.id}.links: "${u}" is not an address, so it is not shown`),
  ...(COURSES.some((c) => c.id === m.course) ? [] : [`member ${m.id}.course: "${m.course || ''}" is not a course`]),
  ...(m.degree && !DEGREES.some((d) => d.id === m.degree) ? [`member ${m.id}.degree: "${m.degree}" is not a degree`] : []),
]);

const paper = (p: RawPaper) => [
  ...(p.kind === 'code' || KINDS.some((k) => k.id === p.kind) ? [] : [`paper ${p.id}.kind: "${p.kind || ''}" is not a kind of paper`]),
  ...(p.year ? [] : [`paper ${p.id}.year is missing, so it is listed as in press`]),
  ...(p.doi && !/^10\.\d{4,}\/\S+$/.test(p.doi) ? [`paper ${p.id}.doi: "${p.doi}" is not a DOI`] : []),
  ...(['url', 'code'] as const).filter((k) => p[k] && !/^https?:\/\//.test(p[k]!) && !(k === 'code' && FILE.test(p[k]!))).map((k) => `paper ${p.id}.${k}: "${p[k]}" must start with https://`),
  ...[urlIn(p.video)].filter((url) => url && !videoOf(url)).map((url) => `paper ${p.id}.video: "${url}" is not a video on YouTube, so the link is not shown`),
];

export const check = ({ site, professor, about, recruitment, contact, topics, papers, members = [] }: RawContent, L = LIMITS): string[] => [
  ...person(professor || {}),
  ...lab(about || {}, topics),
  ...joining(recruitment || {}),
  ...office(contact || {}),
  ...people(members),
  ...ids('topic', topics),
  ...ids('paper', papers),
  ...papers.flatMap((p) => (p.topics || []).filter((id) => !topics.some((t) => t.id === id)).map((id) => `paper ${p.id}.topics: there is no topic "${id}"`)),
  ...list('site.areas', site.areas, L.site.areas),
  ...(topics.length > L.topics.most ? [`topics: ${topics.length}, at most ${L.topics.most}`] : []),
  ...topics.flatMap((t) => [
    ...(['name', 'full', 'line', 'background', 'method'] as const).flatMap((k) => over(`${t.id}.${k}`, t[k], L.topics[k])),
    ...list(`${t.id}.parts`, t.parts, L.topics.parts),
  ]),
  ...papers.flatMap((p) => (['title', 'authors', 'venue'] as const).flatMap((k) => over(`paper ${p.id}.${k}`, p[k], L.papers[k]))),
  ...papers.flatMap(paper),
];
