// 논문 목록의 계산. 논문(lab.papers)은 prepare가 이미 최신 연도부터 놓았고, 연도가 없는 논문(게재 예정, year 0)이 맨 앞이다.
import { KINDS } from '../site/copy.ts';
import type { Paper } from './types.ts';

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
export const range = (papers: Paper[]) => {
  const all = papers.map((p) => p.year).filter(Boolean);
  return all.length ? [...new Set([Math.min(...all), Math.max(...all)])].join('–') : '';
};
/** 논문이 있는 종류와 그 수 */
export const kindsOf = (papers: Paper[]) => KINDS.map((k) => ({ ...k, count: papers.filter((p) => p.kind === k.id).length })).filter((k) => k.count);
