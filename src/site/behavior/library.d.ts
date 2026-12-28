// library.js(시안의 원본 그대로)의 타입
import type { Pair } from '../../lab/types.ts';

/** 지금까지 고른 것. all: "더 보기"를 눌렀는지. turn: 목록이 다시 떠오를 때마다 a와 b가 번갈아 온다. ''이면 가만히 있는다 */
export interface Chosen { kind: string; topic: string; query: string; all: boolean; turn: '' | 'a' | 'b' }
/** 찾고 묶는 데 쓰는 것. lab/types.ts의 Paper도 된다 */
export interface Listed { id?: string | number; kind?: string; year: number; topics: string[]; title: string | Pair; authors?: string | Pair; venue?: string | Pair; label?: string; code?: string }
type Id<P extends Listed> = { id: P['id']; title: string; venue: string; kind: string; wait: string };
/** 고른 것에 맞춰 화면에 나올 것과, 누를 때 할 일. 숫자가 붙은 것은 종류(n, s, f, pick)와 주제(c, choose)의 순서이고 0은 전체다 */
export interface Look<P extends Listed> {
  years: { name: number | string; count: string; wait: string; papers: Id<P>[] }[];
  none: boolean; turn: Chosen['turn']; shown: boolean; rest: string; result: string; tabId: string;
  kindsLabel: string; topicsLabel: string; findLabel: string;
  find(e: { target: { value: string } }): void; clear(): void; more(e: Event): void; keys(e: KeyboardEvent): void;
  [n: `n${number}`]: number; [s: `s${number}`]: 'true' | 'false'; [f: `f${number}`]: 0 | -1; [pick: `pick${number}`]: () => void;
  [c: `c${number}`]: 'true' | 'false'; [choose: `choose${number}`]: () => void;
}
export function library<P extends Listed>(papers: P[], kinds: { id: string; one: string | Pair }[], topics: string[]): (now: Chosen, set: (next: Partial<Chosen>) => void, en: boolean) => Look<P>;
export const START: Chosen;
