// React가 그린 HTML(모든 태그가 닫혀 있다)을 읽는 작은 DOM. behavior/choose.ts의 read가 쓰는 것만 있다.
const VOID = /^(br|img|input|wbr|meta|link)$/, SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'" };
const plain = (s: string) => s.replace(/&(amp|lt|gt|quot|#x27);/g, (_, k: string) => SIGNS[k]!);

export class Node {
  readonly children: (Node | string)[] = [];
  readonly tag: string; readonly at: Record<string, string>; readonly parent: Node | null;
  constructor(tag: string, at: Record<string, string>, parent: Node | null) { this.tag = tag; this.at = at; this.parent = parent; }
  get id() { return this.at.id ?? ''; }
  get textContent(): string { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  get dataset() { return Object.fromEntries(Object.entries(this.at).filter(([k]) => k.startsWith('data-')).map(([k, v]) => [k.slice(5), v])); }
  get firstElementChild(): Node | null { return this.children.find((c): c is Node => typeof c !== 'string') ?? null; }
  /** 태그 하나나 클래스 하나 */
  is(q: string) { return q.startsWith('.') ? (this.at.class ?? '').split(' ').includes(q.slice(1)) : this.tag === q; }
  within(q: string): Node | null { return this.parent && (this.parent.is(q) ? this.parent : this.parent.within(q)); }
  closest(q: string) { return this.is(q) ? this : this.within(q); }
  /** ".entry"나 ".where span" */
  querySelectorAll(q: string): Node[] {
    const [last, above] = q.split(' ').reverse() as [string, string?];
    return this.children.flatMap((c) => (typeof c === 'string' ? [] : [...(c.is(last) && (!above || c.within(above)) ? [c] : []), ...c.querySelectorAll(q)]));
  }
  querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null; }
}
export const parse = (html: string) => {
  const root = new Node('', {}, null);
  let now = root;
  for (const [, end, tag, at, text] of html.matchAll(/<(\/?)([\w-]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/g)) {
    if (text !== undefined) now.children.push(plain(text));
    else if (end) now = now.parent!;
    else {
      const e = new Node(tag!, Object.fromEntries([...at!.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map((m) => [m[1], plain(m[2] ?? '')])), now);
      now.children.push(e);
      if (!VOID.test(tag!)) now = e;
    }
  }
  return root;
};
