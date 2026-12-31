// 내용의 타입. Raw로 시작하는 것은 content/*.json이나 DB에 적힌 그대로이고, 나머지는 prepare가 정리한 것.
// 파일 8개와 그 가운데 site(객체), topics와 papers(목록)는 있어야 한다. 그 안의 항목은 비어 있을 수 있으므로 없을 수 있는 것으로 둔다.

export type Lang = 'en' | 'ko';
/** 두 언어의 글. [영어, 한국어] */
export type Pair = [en: string, ko: string];
/** 두 언어의 목록이나 문단. [영어, 한국어] */
export type PairOfLists = [en: string[], ko: string[]];

type Maybe<T> = T | null | undefined;
/** 글 하나, 또는 두 언어로 나누어 적은 글 */
export type RawText = Maybe<string | number | { en?: Maybe<string>; ko?: Maybe<string> }>;
export type RawPicture = Maybe<string | { src?: Maybe<string>; alt?: RawText; w?: Maybe<number>; h?: Maybe<number>; dark?: Maybe<string> }>;
/** 지도에 표시할 자리. name을 비우면 건물 및 호실(room)이 나온다 */
export interface RawPlace { lat?: Maybe<number>; lng?: Maybe<number>; name?: RawText }
type RawYear = Maybe<number | string>;

export interface RawSite {
  name?: RawText;
  school?: RawText;
  university?: RawText;
  logo?: Maybe<{ en?: RawPicture; ko?: RawPicture }>;
  areas?: Maybe<RawText[]>;
}
export interface RawLine {
  year?: RawYear;
  from?: RawYear;
  to?: RawYear;
  what?: RawText;
  where?: RawText;
  url?: Maybe<string>;
  kind?: Maybe<string>;
}
export interface RawProfessor {
  name?: RawText;
  title?: RawText;
  email?: Maybe<string>;
  photo?: RawPicture;
  interests?: Maybe<RawText[]>;
  education?: Maybe<Maybe<RawLine>[]>;
  career?: Maybe<Maybe<RawLine>[]>;
  activities?: Maybe<Maybe<RawLine>[]>;
}
export interface RawTold {
  what?: RawText;
  text?: RawText;
  topics?: Maybe<string[]>;
}
/** 유튜브의 영상 하나 */
export interface RawVideo {
  what?: RawText;
  text?: RawText;
  url?: Maybe<string>;
}
export interface RawAbout {
  purpose?: RawText;
  vision?: RawText;
  goals?: Maybe<Maybe<RawTold>[]>;
  directions?: Maybe<Maybe<RawTold>[]>;
  /** 영상의 종류(copy.ts의 CLIPS)마다 하나 */
  demos?: Maybe<Maybe<RawVideo>[]>;
  capstones?: Maybe<Maybe<RawVideo>[]>;
  exercises?: Maybe<Maybe<RawVideo>[]>;
}
/** 비우면 다른 이메일이 대신 나오는 자리. false: 일부러 뺐다. 대신 나오지도 않는다 */
export type RawReach = Maybe<string> | false;
export interface RawApply {
  what?: RawText;
  send?: RawText;
  until?: RawText;
  email?: RawReach;
  link?: RawText;
  url?: RawText;
}
export interface RawRecruitment {
  positions?: Maybe<Maybe<RawTold>[]>;
  environment?: Maybe<Maybe<RawTold>[]>;
  support?: Maybe<Maybe<RawTold>[]>;
  apply?: Maybe<Maybe<RawApply>[]>;
}
export interface RawContact {
  address?: RawText;
  room?: RawText;
  email?: RawReach;
  phone?: Maybe<string>;
  /** 움직이는 지도의 자리, 또는 그림 */
  map?: RawPlace | RawPicture;
  links?: Maybe<Maybe<{ what?: RawText; url?: RawText }>[]>;
}
export interface RawTopic {
  id: string;
  name?: RawText;
  full?: RawText;
  line?: RawText;
  parts?: Maybe<RawText[]>;
  background?: RawText;
  method?: RawText;
  figure?: RawPicture;
}
export interface RawPaper {
  id?: string;
  kind?: string;
  title?: RawText;
  authors?: RawText;
  venue?: RawText;
  volume?: Maybe<string | number>;
  issue?: Maybe<string | number>;
  pages?: RawText;
  year?: RawYear;
  doi?: Maybe<string>;
  url?: Maybe<string>;
  code?: Maybe<string>;
  /** 논문의 내용을 보여 주는 유튜브 영상의 주소 */
  video?: Maybe<string>;
  topics?: Maybe<string[]>;
  /** 자동으로 추가한 때(ISO). 사람이 더한 논문에는 없다 */
  auto?: Maybe<string>;
}
export interface RawMember {
  id: string;
  name?: RawText;
  course?: Maybe<string>;
  photo?: RawPicture;
  department?: RawText;
  /** 졸업생에게만 나온다 */
  degree?: Maybe<string>;
  /** 이전 구성원에게만 나온다 */
  affiliation?: RawText;
  email?: Maybe<string>;
  links?: Maybe<unknown[]>;
}
export interface RawContent {
  site: RawSite;
  professor?: Maybe<RawProfessor>;
  about?: Maybe<RawAbout>;
  recruitment?: Maybe<RawRecruitment>;
  contact?: Maybe<RawContact>;
  topics: RawTopic[];
  papers: RawPaper[];
  members?: RawMember[];
}

/** 'wanted': 그림이 아직 없어 빈 자리만 표시 */
export type Picture = 'wanted' | { src: string; alt: Pair };
/** 움직이는 지도와 그 위에 표시할 자리. 이름이 없으면 건물만 표시된다 */
export interface Place { lat: number; lng: number; name: Pair | null }
export interface Logo {
  src: string;
  /** 그림 파일의 크기. 모르면 0 */
  w: number;
  h: number;
  /** 다크 테마에서 대신 나올 흰색 로고. 없으면 '' */
  dark: string;
}
export interface Site {
  name: Pair;
  school: Pair;
  university: Pair;
  logo: 'wanted' | [en: Logo, ko: Logo] | null;
  areas: Pair[];
}
/** i: 내용에서 몇 번째 줄인지. 수정 화면이 고칠 곳을 찾을 때 쓴다(아래의 i도 같음) */
export interface Line {
  i: number;
  when: Pair;
  what: Pair;
  where: Pair | null;
  link: string;
  kind: Pair | undefined;
}
export interface Professor {
  name: Pair | null;
  title: Pair | null;
  email: string;
  photo: Picture | null;
  interests: Pair[];
  education: Line[];
  career: Line[];
  activities: Line[];
}
export interface Told {
  i: number;
  what: Pair;
  text: Pair | null;
  topics: { id: string; name: Pair }[];
}
export interface Video {
  i: number;
  what: Pair;
  text: Pair | null;
  /** 정지 화면의 주소 */
  still: string;
  link: string;
}
export interface VideoList {
  id: string;
  name: Pair;
  videos: Video[];
}
export interface Position {
  i: number;
  what: Pair | undefined;
  needs: PairOfLists | undefined;
}
export interface Link {
  name: Pair;
  to: Pair;
}
export interface Apply {
  i: number;
  what: Pair | undefined;
  send: PairOfLists | undefined;
  until: PairOfLists | undefined;
  email: string;
  link: Link | null;
}
export interface Contact {
  address: Pair | undefined;
  room: Pair | undefined;
  email: string;
  phone: { shown: Pair; to: string | null } | null;
  map: Place | Picture | null;
  links: (Link & { i: number })[];
}
export interface Profile extends Link {
  /** 사이트 아이콘의 이름. 아이콘이 없는 사이트는 '' */
  mark: string;
  /** 이름을 글자로도 적을지 */
  spelled: boolean;
}
export interface Member {
  id: string;
  name: Pair;
  /** 다른 언어의 이름. 같으면 없음 */
  also: Pair | null;
  photo: Picture | null;
  course: Pair;
  department: Pair | undefined;
  /** 졸업생의 학위 */
  degree: Pair | undefined;
  /** 이전 구성원의 소속 */
  affiliation: Pair | undefined;
  email: string;
  links: Profile[];
}
export interface MemberList {
  id: string;
  /** 이전 구성원의 명단 */
  former: boolean;
  name: Pair;
  people: Member[];
}
export interface Code {
  id: string | undefined;
  title: Pair;
  link: string;
  label: string;
}
export interface Topic {
  id: string;
  name: Pair;
  full: Pair;
  line: Pair | undefined;
  parts: Pair[];
  background: PairOfLists | null;
  method: PairOfLists | null;
  figure: Picture | null;
  codes: Code[];
}
/** 논문 한 편. 비어 있는 항목은 아예 없다. 두 언어의 글이 다를 때만 Pair */
export interface Paper {
  id?: string;
  kind?: string;
  year: number;
  topics: string[];
  title: string | Pair;
  authors?: string | Pair;
  venue?: string | Pair;
  place?: string;
  link?: string;
  label?: string;
  code?: string;
  video?: string;
}
export interface Lab {
  site: Site;
  professor: Professor;
  about: { purpose: Pair | undefined; vision: Pair | undefined; goals: Told[]; directions: Told[] };
  videos: VideoList[];
  recruitment: { positions: Position[]; environment: Told[]; support: Told[]; apply: Apply[] };
  contact: Contact;
  members: MemberList[];
  topics: Topic[];
  papers: Paper[];
}
