// React가 그린 HTML(모든 태그가 닫혀 있다)을 읽는 작은 DOM. behavior/choose.ts의 read와 behavior/translate.ts가 쓰는 것만 있다.
const VOID = /^(br|img|input|wbr|meta|link)$/, SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'" };
const plain = (s: string) => s.replace(/&(amp|lt|gt|quot|#x27);/g, (_, k: string) => SIGNS[k]!);

export class Text {
  readonly nodeType = 3; readonly nodeName = '#text'; readonly childNodes = []; nodeValue: string;
  constructor(value: string) { this.nodeValue = value; }
  get textContent() { return this.nodeValue; }
  isEqualNode(o: Node | Text) { return o instanceof Text && o.nodeValue === this.nodeValue; }
  clone() { return new Text(this.nodeValue); }
}
export class Node {
  readonly nodeType = 1; childNodes: (Node | Text)[] = [];
  /** <template>의 내용. 브라우저처럼 자식으로 세지 않는다 */
  readonly content?: Node;
  readonly tag: string; readonly at: Record<string, string>; parent: Node | null;
  readonly ownerDocument = { importNode: (n: Node) => n.clone(null) };
  constructor(tag: string, at: Record<string, string>, parent: Node | null) { this.tag = tag; this.at = at; this.parent = parent; if (tag === 'template') this.content = new Node('', {}, null); }
  get nodeName() { return this.tag.toUpperCase(); }
  get children() { return this.childNodes.filter((c) => c instanceof Node); }
  get id() { return this.at.id ?? ''; }
  get textContent(): string { return this.childNodes.map((c) => c.textContent).join(''); }
  get dataset() { return Object.fromEntries(Object.entries(this.at).filter(([k]) => k.startsWith('data-')).map(([k, v]) => [k.slice(5), v])); }
  get firstElementChild(): Node | null { return this.children[0] ?? null; }
  getAttributeNames() { return Object.keys(this.at); }
  getAttribute(k: string) { return this.at[k] ?? null; }
  setAttribute(k: string, v: string) { this.at[k] = v; }
  removeAttribute(k: string) { delete this.at[k]; }
  replaceChildren(...its: (Node | Text)[]) { this.childNodes = its; for (const c of its) if (c instanceof Node) c.parent = this; }
  isEqualNode(o: Node | Text): boolean {
    return o instanceof Node && o.tag === this.tag && Object.keys({ ...this.at, ...o.at }).every((k) => this.at[k] === o.at[k])
      && o.childNodes.length === this.childNodes.length && this.childNodes.every((c, i) => c.isEqualNode(o.childNodes[i]!));
  }
  clone(parent: Node | null): Node {
    const e = new Node(this.tag, { ...this.at }, parent);
    e.childNodes = this.childNodes.map((c) => c.clone(e));
    if (this.content) e.content!.childNodes = this.content.childNodes.map((c) => c.clone(e.content!));
    return e;
  }
  /** 태그 하나나 클래스 하나 */
  is(q: string) { return q.startsWith('.') ? (this.at.class ?? '').split(' ').includes(q.slice(1)) : this.tag === q; }
  within(q: string): Node | null { return this.parent && (this.parent.is(q) ? this.parent : this.parent.within(q)); }
  closest(q: string) { return this.is(q) ? this : this.within(q); }
  /** ".entry"나 ".where span" */
  querySelectorAll(q: string): Node[] {
    const [last, above] = q.split(' ').reverse() as [string, string?];
    return this.children.flatMap((c) => [...(c.is(last) && (!above || c.within(above)) ? [c] : []), ...c.querySelectorAll(q)]);
  }
  querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null; }
}
export const parse = (html: string) => {
  const root = new Node('', {}, null), open = [root];
  for (const [, end, tag, at, text] of html.matchAll(/<(\/?)([\w-]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/g)) {
    const now = open.at(-1)!;
    if (text !== undefined) now.childNodes.push(new Text(plain(text)));
    else if (end) open.pop();
    else {
      const e = new Node(tag!, Object.fromEntries([...at!.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((m) => [m[1], plain(m[2] ?? '')])), now);
      now.childNodes.push(e);
      if (!VOID.test(tag!)) open.push(e.content ?? e);
    }
  }
  return root;
};
