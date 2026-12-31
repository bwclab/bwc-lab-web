// 논문과 책 목록의 계산. 논문(lab.papers)은 prepare가 이미 최신 연도부터 놓았고, 연도가 없는 논문(게재 예정, year 0)이 맨 앞이다.
import { DEEDS, KINDS } from '../site/copy.ts';
import type { Line, Paper, Professor } from './types.ts';

export interface Year {
  /** 0: 게재 예정 */
  year: number;
  /** 그 해의 논문 수. 목록이 해의 중간에서 끊겨도 그 해 전체의 수 */
  count: number;
  papers: Paper[];
}
/** 연도별로 묶는다. first를 주면 앞에서부터 그만큼만 남기고, 해의 중간이어도 거기서 끊는다 */
export const byYear = (papers: Paper[], first = Infinity): Year[] => {
  const years: Year[] = [];
  papers.forEach((p, i) => {
    let last = years.at(-1);
    if (last?.year !== p.year) {
      if (i >= first) return;
      years.push((last = { year: p.year, count: 0, papers: [] }));
    }
    last.count++;
    if (i < first) last.papers.push(p);
  });
  return years;
};
/** 가장 이른 연도부터 가장 늦은 연도까지: "1996–2026". 연도가 하나면 그 연도, 없으면 '' */
export const range = (papers: { year: number }[]) => {
  const all = papers.map((p) => p.year).filter(Boolean);
  return all.length ? [...new Set([Math.min(...all), Math.max(...all)])].join('–') : '';
};
/** 논문이 있는 종류와 그 수 */
export const kindsOf = (papers: Paper[]) => KINDS.map((k) => ({ ...k, count: papers.filter((p) => p.kind === k.id).length })).filter((k) => k.count);

export interface Book extends Line {
  /** 0: 연도를 적지 않음 */
  year: number;
  /** 링크 옆에 적는 것: DOI, 아니면 사이트 이름 */
  label: string;
}
const BOOK = DEEDS.find((d) => d.id === 'book')!.one;
/** 지도교수의 주요 활동 가운데 저서. 따로 적지 않고 그 목록에서 고른다. 연도와 상관없이 나중에 적은 것부터 */
export const booksOf = ({ activities }: Professor): Book[] =>
  activities.filter((a) => a.kind === BOOK).sort((a, b) => b.i - a.i).map((a) => ({ ...a, year: Number(a.when[0]) || 0, label: a.link.replace(/^https?:\/\/((dx\.)?doi\.org\/|(www\.)?([^/]+).*)/, '$4') }));
