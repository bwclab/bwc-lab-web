// 입력 칸에 보일 값과 적은 글을 읽는 계산. 화면과 상관없는 것만 있다.
import { entries, isAlumni, isFormer, listOf, pair } from '../../lab/prepare.ts';
import { FILE, onMap, urlIn, videoOf, WEB } from '../../lab/rules.ts';
import type { RawAbout, RawContact, RawMember, RawPaper, RawPlace, RawText, RawVideo } from '../../lab/types.ts';
import { library } from '../../site/behavior/library.js';
import { CLIPS, COURSES } from '../../site/copy.ts';
import { nameOf } from '../edit.ts';
import { MEMBER } from '../names.ts';

// ---- 두 언어의 글
/** 글 하나로 적힌 것은 그 글의 언어의 칸에 선다 */
export const both = (v: RawText): { en?: string | null; ko?: string | null } =>
  (typeof v === 'object' ? v ?? {} : v === undefined ? {} : { [/[가-힣]/.test(String(v)) ? 'ko' : 'en']: String(v) });
/** 한 줄에 하나씩 적은 글을 한 줄로 */
export const inOne = (v: RawText) => nameOf(v).split('\n').map((s) => s.trim()).filter(Boolean).join(', ');
export const notWeb = (text: string) => (text && !WEB.test(text) ? 'https://로 시작합니다.' : '');

/** 두 줄의 자리를 바꾼 목록 */
export const swapped = <T>(list: T[], i: number, k: number): T[] => list.map((x, n) => (n === i ? list[k]! : n === k ? list[i]! : x));

// ---- 지도의 자리
/** 적은 글에서 읽은 위도와 경도. 수 두 개가 아니면 null. 괄호는 한 쌍일 때만 걷어 낸다 */
export const pointOf = (text: string): { lat: number; lng: number } | null => {
  const [, a, b] = /^([+-]?\d+\.?\d*)(?:\s*,\s*|\s+)([+-]?\d+\.?\d*)$/.exec(text.trim().replace(/^\(\s*(.*?)\s*\)$/, '$1')) ?? [], lat = Number(a), lng = Number(b);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
};
/** 지도에 적힌 것. 그림이 적혀 있으면 없는 것으로 본다 */
export const placeIn = (map: RawContact['map']): RawPlace => (typeof map === 'object' && map && !('src' in map && map.src) ? map as RawPlace : {});
export const spelled = ({ lat, lng }: RawPlace) => (lat == null || lng == null ? '' : `${lat}, ${lng}`);
export const wrongPoint = (text: string) => {
  const at = pointOf(text);
  if (!text.trim() || (at && onMap(at))) return '';
  return at ? '지도 범위를 벗어났습니다.' : '위도와 경도를 쉼표로 구분합니다.';
};

/** 연도 칸에 적은 글. 네 자리가 다 있으면 저장할 수(비었으면 null)와 그 수대로의 글, 아니면 year가 없다 */
export const yearIn = (text: string): { text: string; year?: number | null } => {
  const v = text.replace(/\D/g, '').slice(0, 4), year = Number(v) || null;
  return v.length % 4 ? { text: v } : { text: year ? String(year) : '', year };
};

// ---- 논문
const NAMELESS = '제목 없는 논문';
/** 찾을 수 있는 논문의 목록. 방문자 화면과 같은 방법으로 찾되 코드와 제목 없는 논문도 나온다. topicsOf: 주제의 이름으로도 찾는다 */
export const finder = (papers: RawPaper[], topicsOf: (p: { topics?: string[] | null }) => string[]) =>
  library(entries(papers).map((p) => ({ ...p, title: p.title ?? NAMELESS, label: [p.label, p.kind === 'code' && '코드', ...topicsOf(p)].filter(Boolean).join(' ') })), [], []);
export const paperName = (p: RawPaper) => nameOf(p.title) || NAMELESS;
/** 이름 아래에 나올 학술지와 연도 */
export const source = (p: RawPaper) => [nameOf(p.venue), p.year].filter(Boolean).join(', ');
/** 자동으로 추가한 논문. 최근 것부터. left: 아직 방문자 화면(live)에 없다 */
export const autos = <P extends RawPaper>(papers: P[], live: RawPaper[] = []) => {
  const out = new Set(live.map((p) => p.id));
  return papers.flatMap((p) => (p.auto ? [{ paper: p, at: p.auto, left: !out.has(p.id) }] : [])).reverse().sort((a, b) => b.at.localeCompare(a.at));
};
export const amount = (papers: RawPaper[]) => {
  const codes = papers.filter((p) => p.kind === 'code').length;
  return `${papers.length - codes}편${codes ? `, 코드 ${codes}개` : ''}`;
};
/** 한 칸에 적은 DOI나 주소. DOI의 주소(https://doi.org/…)는 DOI로 읽는다 */
export const linkIn = (text: string): { doi: string; url: string } => {
  const v = text.trim().replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  return /^https?:/i.test(v) ? { doi: '', url: v } : { doi: v, url: '' };
};
export const wrongLink = (v: string) => (v && !/^10\.\d{4,}\/\S+$/.test(v) && !WEB.test(v) ? '10. 또는 https://로 시작합니다.' : '');
/** 코드의 주소: 다른 사이트이거나 이 사이트에 올려 둔 파일(content/code/…) */
export const isCode = (v: string) => WEB.test(v) || FILE.test(v) || FILE.test('/' + v);

// ---- 영상
/** 종류마다의 수. 하나도 없으면 '' */
export const reels = (about: RawAbout) => CLIPS.flatMap(({ id, many }) => (about[id]?.length ? [`${many[1]} ${about[id].length}`] : [])).join(', ');
export const notVideo = (url: unknown) => (urlIn(url) && !videoOf(url) ? '유튜브 영상 주소가 아닙니다.' : '');
/** 접힌 줄의 이름과 그 아래의 글. 화면에 나오는 영상은 그 카드와 같은 이름이다 */
export const clipRow = ({ what, text, url }: RawVideo): [name: string, more: string] => {
  const name = pair(what)?.[1], more = pair(text)?.[1] ?? '', on = videoOf(url);
  return [name || more || (on ? 'YouTube' : urlIn(url)), on ? name && more || '' : '유튜브 주소 필요'];
};

// ---- 반영한 때
export const day = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
export const when = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

// ---- 구성원
export const personName = (m: RawMember) => nameOf(m.name) || '이름 없음';
export const courseName = (id: RawMember['course']) => {
  const its = COURSES.find((c) => c.id === id);
  return its ? its.one[1] : '과정 없음';
};
/** 화면에 나오는 명단마다의 사람들. 사람이 있는 명단만. 현재와 이전의 큰 제목이 없으므로 명단의 이름으로 가린다(전 연구교수) */
export const crew = <M extends RawMember>(members: M[]) =>
  COURSES.flatMap(({ id, many }) => (many ? [{ id, name: courseName(id), people: members.filter((m) => listOf(m) === id) }] : [])).filter((l) => l.people.length);
/** 아직 적지 않은 것의 이름 */
export const lacking = (m: RawMember) =>
  (['photo', 'department', ...(isAlumni(m) ? ['degree'] as const : []), ...(isFormer(m) ? ['affiliation'] as const : []), 'email'] as const)
    .filter((k) => (k === 'department' || k === 'affiliation' ? !nameOf(m[k]) : !m[k])).map((k) => MEMBER[k]).join(', ');
