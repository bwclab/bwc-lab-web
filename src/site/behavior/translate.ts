// 화면의 요소를 그대로 둔 채 다른 언어의 글과 속성만 옮겨 적는다. speak.js는 앞뒤에 같은 요소가 있어야 그 조각을 이어서 움직인다.
// 손대지 않은 두 언어의 HTML(pages.ts)을 나란히 따라가며 둘이 다른 곳만 적으므로, 동작이 바꿔 둔 상태(aria-checked, hidden, 요소에 적힌 스타일)는 그대로 남는다.

export const inside = (n: Node) => (n as HTMLTemplateElement).content ?? n; // <template>의 내용은 자식이 아니다
const templates = (n: Node) => (n.nodeName === 'TEMPLATE' ? [n] : [...((n as Element).querySelectorAll?.('template') ?? [])]);
export const same = (a: Node, b: Node): boolean => a.isEqualNode(b) && templates(a).every((t, i) => same(inside(t), inside(templates(b)[i]!)));
const alike = (a: Node, b: Node) => a.childNodes.length === b.childNodes.length && [...a.childNodes].every((n, i) => n.nodeName === b.childNodes[i]!.nodeName);

/**
 * live(화면의 요소)를 from(지금 언어의 HTML)에서 to(다른 언어의 HTML)로 고치는 일들. 두 HTML의 구조가 다르면 그것을 담은 요소는 두고 그 안을 새것으로 바꾼다.
 * 고칠 곳에서 화면의 구조가 from과 다르면 아무것도 고치지 않고 null
 */
export const translate = (live: Node, from: Node, to: Node): (() => void)[] | null => {
  const edits: (() => void)[] = [];
  const go = (live: Node, from: Node, to: Node): boolean => {
    if (same(from, to)) return true;
    if (from.nodeType === 3) { edits.push(() => { live.nodeValue = to.nodeValue; }); return true; }
    const [e, a, b] = [live, from, to] as [Element, Element, Element];
    for (const n of new Set([...a.getAttributeNames(), ...b.getAttributeNames()])) {
      const v = b.getAttribute(n);
      if (v !== a.getAttribute(n)) edits.push(() => { if (v === null) e.removeAttribute(n); else e.setAttribute(n, v); });
    }
    const [its, old, next] = [inside(live) as ParentNode, inside(from), inside(to)];
    if (!alike(its, old)) return false;
    if (alike(old, next)) return [...old.childNodes].every((n, i) => go(its.childNodes[i]!, n, next.childNodes[i]!));
    edits.push(() => its.replaceChildren(...its.ownerDocument!.importNode(next, true).childNodes));
    return true;
  };
  return live.nodeName === from.nodeName && go(live, from, to) ? edits : null;
};
