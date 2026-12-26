// 줄이 바뀔 때 가운데서 나뉘지 않을 짧은 낱말을 찾는다: 붙임표로 이은 영어(multi-user), 가운뎃점으로 이은 한국어(시간·주파수).
export interface Piece {
  text: string;
  /** 한 줄에 붙여 둘 낱말인지 */
  whole: boolean;
}
export const pieces = (s: string): Piece[] => {
  const out: Piece[] = [];
  let at = 0;
  for (const { 0: word, index } of s.matchAll(/[A-Za-z]+(?:-[A-Za-z]+)+|[가-힣]+(?:·[가-힣]+)+/g)) {
    if (word.length > (word.includes('·') ? 10 : 20)) continue; // 긴 낱말은 나뉘어야 칸에 들어간다
    if (index > at) out.push({ text: s.slice(at, index), whole: false });
    out.push({ text: word, whole: true });
    at = index + word.length;
  }
  if (at < s.length) out.push({ text: s.slice(at), whole: false });
  return out;
};
