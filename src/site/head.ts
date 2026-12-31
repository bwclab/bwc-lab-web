// 페이지마다의 <head>에 들어갈 글: 제목과 설명. 모두 내용에 있는 글과 copy.ts의 낱말로 짓고, 없는 것은 빠진다.
import { isValidElement, type ReactNode } from 'react';
import type { Page } from '../lab/pages.ts';
import { peopleOf } from '../lab/pages.ts';
import { kindsOf } from '../lab/papers.ts';
import type { Lab, Lang, Site } from '../lab/types.ts';
import { NAV, WORDS } from './copy.ts';
import { role } from './Professor.tsx';
import { titleOf } from './title.ts';
import { pick } from './view.tsx';

/** 연구실의 온 이름: 이름, 대학(영어) 또는 대학 이름(한국어) */
export const labName = (site: Site, lang: Lang) => {
  const its = [pick(lang, site.name), pick(lang, site.university)].filter(Boolean);
  return lang === 'ko' ? its.reverse().join(' ') : its.join(', ');
};

/** 화면의 한 줄에서 글만 */
const text = (n: ReactNode): string => (Array.isArray(n) ? n.map(text).join('') : isValidElement<{ children?: ReactNode }>(n) ? text(n.props.children) : typeof n === 'string' ? n : '');
/** 문장을 잇는다. 마침표로 끝난 문장에 또 찍지 않는다 */
const told = (...all: string[]) => all.filter(Boolean).map((s, i, its) => (i === its.length - 1 || /[.!?]$/.test(s) ? s : s + '.')).join(' ');

/** 그 페이지의 h1과 같은 글(구성원은 팝업의 이름)과 설명 */
const say = (lab: Lab, lang: Lang, page: Page): [name: string, description: string] => {
  const { professor: p, about } = lab;
  switch (page.view) {
    case 'home': {
      const why = about.purpose ?? about.vision, topics = lab.topics.map((t) => pick(lang, t.name)).join(', ');
      return ['', why ? pick(lang, why) : topics && told(labName(lab.site, lang), `${pick(lang, WORDS.interests)}: ${topics}`)]; // 연구실 소개를 비웠으면 이름과 연구 주제
    }
    case 'professor': {
      const interests = p.interests.map((a) => pick(lang, a)).join(', ');
      return [pick(lang, p.name ?? NAV.find((n) => n.id === 'professor')!.name), told(text(role({ lab, lang })), interests && `${pick(lang, WORDS.interests)}: ${interests}`)];
    }
    case 'publications': return [
      pick(lang, NAV.find((n) => n.id === 'publications')!.name),
      told(pick(lang, WORDS.count(lab.papers.length)), kindsOf(lab.papers).map((k) => `${pick(lang, k.many)} ${k.count}`).join(', ')),
    ];
    case 'topic': {
      const t = lab.topics.find((x) => x.id === page.id)!, name = pick(lang, t.name), full = pick(lang, t.full), first = t.background ?? t.method;
      return [name, first ? pick(lang, first)[0]! : [t.line ? pick(lang, t.line) : '', full].find((s) => s && s !== name) ?? '']; // 한 줄 설명이 없으면 prepare가 전체 이름을, 그것도 없으면 짧은 이름을 넣는다
    }
    case 'member': {
      const m = peopleOf(lab).find((x) => x.id === page.id)!;
      return [pick(lang, m.name), [pick(lang, m.course), m.department && pick(lang, m.department), labName(lab.site, lang)].filter(Boolean).join(', ')];
    }
  }
};

export interface Head { /** 탭의 제목 */ title: string; /** 공유할 때의 제목(og:title): 연구실의 온 이름까지 적는다 */ share: string; /** 연구실의 온 이름 */ lab: string; /** 없으면 '' */ description: string }
export const headOf = (lab: Lab, lang: Lang, page: Page): Head => {
  const [name, description] = say(lab, lang, page), whole = labName(lab.site, lang);
  return { title: titleOf(name), share: [name, whole].filter(Boolean).join(' | '), lab: whole, description: description.replace(/\s+/g, ' ') };
};
/** 없는 주소로 왔을 때의 제목 */
export const lostTitle = (lang: Lang) => titleOf(pick(lang, WORDS.lost));
