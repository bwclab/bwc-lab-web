// 화면의 컴포넌트가 함께 쓰는 것. 모든 컴포넌트는 내용(lab), 언어(lang), 수정 화면인지(edit)만 받아 그린다.
import { Fragment, type ReactNode } from 'react';
import type { Lab, Lang, Site } from '../lab/types.ts';
import { pieces } from './words.ts';

export interface View {
  lab: Lab;
  lang: Lang;
  /** 수정 화면에서만 켠다. 켜면 고칠 곳마다 data-edit가 붙는다 */
  edit?: boolean;
}

/** 두 언어의 글 가운데 지금 언어의 것을 고른다 */
export const pick = <T,>(lang: Lang, both: readonly [T, T]): T => both[lang === 'ko' ? 1 : 0];
export const other = (lang: Lang): Lang => (lang === 'ko' ? 'en' : 'ko');
/** 화면의 이 자리가 내용의 어느 항목에서 왔는지: <h1 {...mark('site/name')}> */
export const marks = (edit = false) => (path: string) => (edit ? { 'data-edit': path } : {});

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** 짧은 낱말이 줄 가운데서 나뉘지 않게 그린다 */
export const whole = (s: string): ReactNode => pieces(s).map((p, i) => (p.whole ? <span className="whole" key={i}>{p.text}</span> : p.text));
/** 긴 이름이 좁은 칸에서 괄호 앞에서 나뉘게 그린다: ETRI(한국전자통신연구원) */
export const parted = (s: string): ReactNode => s.split(/(?=\()/).map((p, i) => <Fragment key={i}>{i > 0 && <wbr />}{p}</Fragment>);
/** 아주 좁은 칸의 글. 빗금으로 이은 긴 말은 빗금 뒤에서 나뉘고(LTE/5G/Wifi), 붙임표나 가운뎃점으로 이은 짧은 말은 whole처럼 두되 칸보다 길 때만 나뉜다(videos.css) */
export const narrow = (s: string): ReactNode => (s.match(/[^/]+\/*|\/+/g) ?? []).map((part, i) => (
  <Fragment key={i}>
    {i > 0 && <wbr />}
    {pieces(part).map((p, k) => (p.whole ? <span className="whole" key={k}>{p.text.split(/([-·])/).map((x, n) => <span key={n}>{x}</span>)}</span> : p.text))}
  </Fragment>
));

/**
 * 이어지는 글을 하나의 글로 합친다. {a} {b}처럼 따로 적으면 React가 그 사이에 주석을 넣어 글이 여러 조각이 되고,
 * 브라우저가 조각마다 따로 글자를 놓아 시안과 조금 어긋난다.
 */
export const joined = (...parts: ReactNode[]): ReactNode =>
  parts.reduce<ReactNode[]>((all, part) => {
    const last = all.at(-1);
    return typeof last === 'string' && typeof part === 'string' ? [...all.slice(0, -1), last + part] : [...all, part];
  }, []).map((part, i) => <Fragment key={i}>{part}</Fragment>);

/** 연구실이 있는 곳을 한 줄로: 학부, 대학(영어) 또는 대학 학부(한국어) */
export const home = (site: Site, lang: Lang, edit?: boolean): ReactNode => {
  const school = pick(lang, site.school), name = pick(lang, site.university);
  const university = edit && name ? <span {...marks(edit)('site/university')}>{name}</span> : name;
  return school && name ? (lang === 'ko' ? joined(university, ' ', school) : joined(school, ', ', university)) : school || university;
};

const ARROWS = { left: 'M16 10H4M9 5l-5 5 5 5', right: 'M4 10h12M11 5l5 5-5 5', out: 'M6 14l8-8M7.5 6H14v6.5' };
/** out: 다른 사이트로 가는 링크 */
export const Arrow = ({ way }: { way: keyof typeof ARROWS }) => (
  <svg className="arrow" aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={ARROWS[way]} />
  </svg>
);
