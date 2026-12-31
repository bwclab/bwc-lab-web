// 사이트의 고정된 낱말. 교수님과 학생이 고치는 글은 모두 내용(content/)에 있다.
// 모든 짝은 [영어, 한국어].
import type { Pair } from '../lab/types.ts';

/** 메뉴. 스크롤 페이지의 부분도 이 순서로 놓인다(영상만 메뉴에 없다). id는 그 부분의 주소(#professor)가 된다. 연구실 소개는 글이 없으면 빠진다(lab/pages.ts의 navOf) */
export const NAV: { id: string; name: Pair }[] = [
  { id: 'home', name: ['Home', '홈'] },
  { id: 'professor', name: ['Professor', '지도교수'] },
  { id: 'about', name: ['About', '연구실 소개'] },
  { id: 'publications', name: ['Publications', '연구 실적'] },
  { id: 'members', name: ['Members', '구성원'] },
  { id: 'recruitment', name: ['Recruitment', '연구원 모집'] },
  { id: 'contact', name: ['Contact', '연락처'] },
];

const pairs = <K extends string>(all: Record<K, Pair>) => all;
export const WORDS = {
  ...pairs({
    research: ['Research', '연구 분야'],
    background: ['Background', '연구 배경'],
    method: ['Method', '연구 방법'],
    parts: ['Specific topics', '세부 연구 주제'],
    figure: ['Concept figure', '개념도'],
    papers: ['Related papers', '관련 논문'],
    releases: ['Open code', '공개 코드'],
    code: ['Code', '코드'],
    video: ['Video', '영상'],
    all: ['All', '전체'],
    topics: ['All topics', '전체 주제'],
    noneFound: ['No papers found', '검색 결과가 없습니다'],
    showAll: ['Show all papers', '전체 논문 보기'],
    /** 주제의 세부 페이지에서 읽어 주는 이름: 위의 탭 줄과, 맨 아래의 이전·다음 주제 */
    subjects: ['Research topics', '연구 주제'],
    others: ['Other research topics', '다른 연구 주제'],
    kinds: ['Kinds of papers', '논문 종류'],
    press: ['In press', '게재 예정'],
    books: ['Books', '저서'],
    photo: ['Photo', '사진'],
    purpose: ['Purpose', '설립 목적'],
    vision: ['Vision', '연구 비전'],
    goals: ['Goals', '연구 목표'],
    directions: ['Research directions', '주요 연구 방향'],
    positions: ['Positions and requirements', '모집 대상 및 지원 자격'],
    videos: ['Videos', '영상'],
    environment: ['Research environment', '연구 환경'],
    support: ['Support', '지원 혜택'],
    apply: ['How to apply', '지원 방법'],
    send: ['Documents', '서류'],
    until: ['Deadline', '기한'],
    course: ['Position', '구분'],
    department: ['Department', '학과'],
    degree: ['Degree', '학위'],
    affiliation: ['Affiliation', '소속'],
    email: ['Email', '이메일'],
    links: ['Links', '링크'],
    address: ['Address', '주소'],
    room: ['Building and room', '건물 및 호실'],
    phone: ['Phone', '전화번호'],
    map: ['Map', '지도'],
    zoomIn: ['Zoom in', '확대'],
    zoomOut: ['Zoom out', '축소'],
    logo: ['University logo', '학교 로고'],
    education: ['Education', '학력'],
    career: ['Experience', '경력'],
    interests: ['Research interests', '연구 분야'],
    activities: ['Activities', '주요 활동'],
    now: ['present', '현재'],
    later: ['To be added', '작성 예정'],
    /** 언어 버튼에 나오는 것은 다른 언어의 이름 */
    swap: ['한국어', 'English'],
    dark: ['Dark theme', '다크 테마'],
    openMenu: ['Open menu', '메뉴 열기'],
    closeMenu: ['Close menu', '메뉴 닫기'],
    close: ['Close', '닫기'],
    backHome: ['Back to Home', '홈으로 돌아가기'],
    backToResearch: ['Back to Research', '연구 분야로 돌아가기'],
    backToAbout: ['Back to About', '연구실 소개로 돌아가기'],
    /** 없는 주소로 왔을 때 */
    lost: ['Page not found', '페이지를 찾을 수 없습니다'],
    lostWhy: ['The address is wrong, or the page has been removed.', '주소가 잘못되었거나 삭제된 페이지입니다.'],
  }),
  codes: (n: number): Pair => [`${n} code release${n === 1 ? '' : 's'}`, `공개 코드 ${n}건`],
  whole: (n: number): Pair => [`All ${n} papers`, `논문 ${n}편 전체 보기`],
  count: (n: number): Pair => [`${n} paper${n === 1 ? '' : 's'}`, `논문 ${n}편`],
  bookCount: (n: number): Pair => [`${n} book${n === 1 ? '' : 's'}`, `저서 ${n}권`],
  /** 연도 아래에 나오는 그 해의 논문 수 */
  inYear: (n: number): Pair => [`${n} paper${n === 1 ? '' : 's'}`, `${n}편`],
  /** 논문의 "코드" 링크를 읽어 주는 이름 */
  codeOf: (title: string): Pair => [`Code of ${title}`, `${title} 코드`],
  /** 논문의 "영상" 링크를 읽어 주는 이름 */
  videoOf: (title: string): Pair => [`Video of ${title}`, `${title} 영상`],
  /** 있는 것만 이어 적는다: "Education, experience and activities", "학력, 경력, 주요 활동 보기" */
  see: (names: Pair[]): Pair => [
    names.map(([en], i) => (i ? (i === names.length - 1 ? ' and ' : ', ') + en.toLowerCase() : en)).join(''),
    names.map(([, ko]) => ko).join(', ') + ' 보기',
  ],
};

/** 지도교수의 활동 종류. one은 그 줄의 오른쪽에 나오고, other는 아무것도 나오지 않는다 */
export const DEEDS: { id: string; one: Pair }[] = [
  { id: 'book', one: ['Book', '저서'] },
  { id: 'award', one: ['Award', '수상'] },
  { id: 'society', one: ['Society', '학회'] },
  { id: 'talk', one: ['Talk', '강연'] },
  { id: 'other', one: ['Other', '기타'] },
];

/** 구성원의 두 묶음. 큰 제목이 되고 그 아래에 과정마다의 명단이 놓인다. former: 연구실을 떠난 사람 */
export const ERAS: { former: boolean; name: Pair }[] = [
  { former: false, name: ['Current members', '현재 구성원'] },
  { former: true, name: ['Former members', '이전 구성원'] },
];

/**
 * 구성원의 과정. many는 명단의 이름이고 명단은 이 순서로 놓인다. one은 한 사람 옆에 나온다.
 * 명단이 따로 없는 과정의 사람은 다른 과정(in)의 명단에 들어간다. former: 이전 구성원의 과정
 */
export const COURSES: { id: string; in?: string; former?: true; many?: Pair; one: Pair }[] = [
  { id: 'research-professor', many: ['Research assistant professors', '연구교수'], one: ['Research assistant professor', '연구교수'] },
  { id: 'postdoc', many: ['Postdoctoral researchers', '박사후연구원'], one: ['Postdoctoral researcher', '박사후연구원'] },
  { id: 'phd', many: ['PhD students', '박사과정'], one: ['PhD student', '박사과정'] },
  { id: 'ms-phd', in: 'phd', one: ['Joint MS/PhD student', '석박사통합과정'] },
  { id: 'ms', many: ['Master’s students', '석사과정'], one: ['Master’s student', '석사과정'] },
  { id: 'bs-ms', in: 'ms', one: ['Joint BS/MS student', '학석사연계과정'] },
  { id: 'undergraduate', many: ['Undergraduate researchers', '학부연구생'], one: ['Undergraduate researcher', '학부연구생'] },
  { id: 'former-research-professor', former: true, many: ['Research assistant professors', '연구교수'], one: ['Former research assistant professor', '전 연구교수'] },
  { id: 'former-postdoc', former: true, many: ['Postdoctoral researchers', '박사후연구원'], one: ['Former postdoctoral researcher', '전 박사후연구원'] },
  { id: 'alumni', former: true, many: ['Alumni', '졸업생'], one: ['Former member', '졸업생'] },
];

/** 졸업생이 연구실에서 받은 학위 */
export const DEGREES: { id: string; one: Pair }[] = [
  { id: 'bs', one: ['BS', '학사'] },
  { id: 'ms', one: ['MS', '석사'] },
  { id: 'phd', one: ['PhD', '박사'] },
];

/** 구성원의 링크가 가는 사이트. 링크도 이 순서로 놓인다. 맨 위는 여기에 없는 모든 주소. mark가 없는 사이트는 이름을 글자로 적는다 */
export const SITES: { at: string; mark: string; one: Pair }[] = (
  [
    ['', 'home', 'Homepage', '홈페이지'],
    ['scholar.google', 'scholar', 'Google Scholar'],
    ['orcid.org', 'orcid', 'ORCID'],
    ['researchgate.net', 'researchgate', 'ResearchGate'],
    ['ieeexplore.ieee.org', '', 'IEEE Xplore'],
    ['dblp.org', 'dblp', 'DBLP'],
    ['linkedin.com', 'linkedin', 'LinkedIn'],
    ['github.com', 'github', 'GitHub'],
    ['velog.io', 'velog', 'Velog'],
    ['tistory.com', 'tistory', 'Tistory', '티스토리'],
    ['blog.naver.com', 'naver', 'Naver Blog', '네이버 블로그'],
    ['medium.com', 'medium', 'Medium'],
    ['youtube.com', 'youtube', 'YouTube'],
    ['x.com', 'x', 'X'],
    ['twitter.com', 'x', 'X'],
    ['instagram.com', 'instagram', 'Instagram'],
    ['facebook.com', 'facebook', 'Facebook'],
  ] as [string, string, string, string?][]
).map(([at, mark, en, ko = en]) => ({ at, mark, one: [en, ko] }));

/** 영상의 종류. 화면에도 이 순서로 놓인다. id는 연구실 소개(RawAbout)에서 그 목록의 이름이다 */
export const CLIPS: { id: 'demos' | 'capstones' | 'exercises'; many: Pair }[] = [
  { id: 'demos', many: ['Research demonstrations', '연구 시연'] },
  { id: 'capstones', many: ['Capstone design', '종합설계'] },
  { id: 'exercises', many: ['Textbook labs', '교재 실습'] },
];

/** 논문의 종류. 연구 실적의 탭 순서. one은 논문 한 편 옆에 나온다 */
export const KINDS: { id: string; many: Pair; one: Pair }[] = [
  { id: 'intl-journal', many: ['International journals', '국제저널'], one: ['International journal', '국제저널'] },
  { id: 'dom-journal', many: ['Korean journals', '국내저널'], one: ['Korean journal', '국내저널'] },
  { id: 'intl-conf', many: ['International conferences', '국제학술대회'], one: ['International conference', '국제학술대회'] },
  { id: 'dom-conf', many: ['Korean conferences', '국내학술대회'], one: ['Korean conference', '국내학술대회'] },
];
