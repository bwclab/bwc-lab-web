// 칸의 이름. 입력 칸의 제목과, 왼쪽의 페이지에서 마우스가 있는 곳에 나온다.
export const PARTS = { name: '짧은 이름', line: '한 줄 설명', full: '전체 이름', parts: '세부 주제', background: '연구 배경', method: '연구 방법', figure: '개념도' };
export const SITE = { name: '연구실 이름', school: '학부', university: '대학교', logo: '학교 로고', areas: '연구 분야' };
export const PROFESSOR = { photo: '사진', name: '이름', title: '직위', email: '이메일', education: '학력', career: '경력', interests: '연구 분야', activities: '주요 활동' };
export const MEMBER = { name: '이름', course: '과정', photo: '사진', department: '학과', degree: '학위', affiliation: '소속', email: '이메일', links: '홈페이지' };
export const ABOUT = { purpose: '설립 목적', vision: '연구 비전', goals: '연구 목표', directions: '주요 연구 방향' };
/** 연구실 소개에서 고치는 영상. 페이지에서는 소개의 아래에 따로 나온다 */
export const VIDEOS = { demos: '연구 시연 영상', capstones: '종합설계 영상', exercises: '교재 실습 영상' };
export const RECRUITMENT = { positions: '모집 대상 및 지원 자격', environment: '연구 환경', support: '지원 혜택', apply: '지원 방법' };
/** 지원 방법의 카드 하나에 있는 것 */
export const APPLY = { send: '서류', until: '기한', email: '이메일', link: '링크' };
export const CONTACT = { address: '주소', room: '건물 및 호실', email: '이메일', phone: '전화번호', map: '지도', links: '지도 링크' };

const of = (names: Record<string, string>, key = ''): string | undefined => names[key];
/** 페이지의 한 곳(path)을 부르는 이름 */
export const name = (path: string): string | undefined => {
  const [kind, id, part, field] = path.split('/');
  switch (kind) {
    case 'paper': return '논문';
    case 'members': return '구성원 명단';
    case 'member': return of(MEMBER, part) ?? '구성원';
    case 'professor': return of(PROFESSOR, id);
    case 'about': return of(ABOUT, id) ?? of(VIDEOS, id);
    case 'recruitment': return of(APPLY, field) ?? of(RECRUITMENT, id);
    case 'contact': return of(CONTACT, id);
    case 'site': return id === 'school' ? '소속' : of(SITE, id); // 화면에는 학부와 대학교가 함께 나온다
    default: return part === 'papers' ? '관련 논문' : of(PARTS, part);
  }
};
