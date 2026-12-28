// 내용이 바뀌었을 때 화면에서 달라진 곳만 고친다. 앞의 내용으로 그린 HTML과 새로 그린 HTML을 나란히 따라가므로 동작이 바꿔 둔 상태는 그대로 남는다.
// behavior/translate.ts와 달리 목록에 하나가 더해지거나 빠지거나 차례가 바뀌어도 나머지 형제는 그대로 둔다: 사진이 다시 그려지지 않고 읽던 자리가 밀리지 않는다.
import { inside, same } from '../../site/behavior/translate.ts';

const at = (n: Node, name: string) => (n as Element).getAttribute(name);
const word = (n: Node) => at(n, 'class')?.split(' ')[0];
/** 연도마다 묶인 논문의 연도 */
const year = (n: Node) => (word(n) === 'year' ? n.firstChild?.firstChild?.textContent : null);
/** 앞뒤의 HTML에서 같은 것인지. 수정 화면과 방문자 화면을 오갈 때는 한쪽에만 data-edit가 있다 */
const kin = (a: Node, b: Node) => a.nodeName === b.nodeName && (a.nodeType === 3 || (['id', 'data-who'].every((k) => at(a, k) === at(b, k)) && word(a) === word(b) && year(a) === year(b)
  && (at(a, 'data-edit') === at(b, 'data-edit') || at(a, 'data-edit') === null || at(b, 'data-edit') === null)));
/** 떠오르는 차례만 다른 스타일은 고치지 않는다: 이미 나온 것이 다시 떠오른다 */
const calm = (name: string, v: string | null) => (name === 'style' ? (v ?? '').replace(/animation-delay:[^;]*;?/g, '') : v);

/**
 * live(화면의 요소)를 from(앞의 HTML)에서 to(새 HTML)로 고치는 일들. fresh(n): 새로 들어갈 것을 만든다.
 * 고칠 곳에서 화면의 구조가 from과 다르면 아무것도 고치지 않고 null
 */
export const patch = (live: Node, from: Node, to: Node, fresh: (n: Node) => Node): (() => void)[] | null => {
  const edits: (() => void)[] = [];
  const go = (live: Node, from: Node, to: Node): boolean => {
    if (same(from, to)) return true;
    if (from.nodeType === 3) { edits.push(() => { live.nodeValue = to.nodeValue; }); return true; }
    const [e, a, b] = [live, from, to] as [Element, Element, Element];
    for (const n of new Set([...a.getAttributeNames(), ...b.getAttributeNames()])) {
      const v = b.getAttribute(n);
      if (calm(n, v) !== calm(n, a.getAttribute(n))) edits.push(() => { if (v === null) e.removeAttribute(n); else e.setAttribute(n, v); });
    }
    return kids(inside(live), [...inside(from).childNodes], [...inside(to).childNodes]);
  };
  const kids = (box: Node, old: Node[], next: Node[]): boolean => {
    const most = Math.min(old.length, next.length);
    let head = 0, tail = 0; // 앞과 뒤에서부터 같은 것의 수
    while (head < most && same(old[head]!, next[head]!)) head++;
    while (tail < most - head && same(old[old.length - 1 - tail]!, next[next.length - 1 - tail]!)) tail++;
    if (head + tail === old.length && old.length === next.length) return true;
    const its = [...box.childNodes];
    if (its.length !== old.length || its.some((n, i) => n.nodeName !== old[i]!.nodeName)) return false;
    const left = old.slice(head, old.length - tail).map((from, i) => ({ from, live: its[head + i]! }));
    const now = next.slice(head, next.length - tail).map((to) => {
      const i = left.findIndex(({ from }) => kin(from, to));
      return { to, was: i < 0 ? null : left.splice(i, 1)[0]! };
    });
    if (!now.every(({ to, was }) => !was || go(was.live, was.from, to))) return false;
    const after = its[old.length - tail] ?? null;
    edits.push(() => {
      for (const { live } of left) box.removeChild(live);
      now.reduceRight<Node | null>((after, { to, was }) => {
        const n = was?.live ?? fresh(to);
        if (n.parentNode !== box || n.nextSibling !== after) box.insertBefore(n, after);
        return n;
      }, after);
    });
    return true;
  };
  return go(live, from, to) ? edits : null;
};
