// 연구 주제의 논문과, 세부 페이지가 있는 주제.
import type { Lab, Topic } from './types.ts';

/** 그 주제의 논문. 최신 것부터 */
export const papersOf = (lab: Lab, id: string) => lab.papers.filter((p) => p.topics.includes(id));
/** 세부 페이지에 보여 줄 것이 하나라도 있는 주제. 없는 주제의 카드는 눌리지 않는다 */
export const hasPage = (lab: Lab, t: Topic) => Boolean(t.background || t.method || t.figure || t.parts.length || t.codes.length || papersOf(lab, t.id).length);
