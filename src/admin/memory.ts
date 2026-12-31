// 저장하지 않는 창. 저장소를 연결하지 않고 개발용으로 띄웠을 때와 테스트에서 쓴다. 배포하는 것에는 넣지 않는다.
import type { RawContent } from '../lab/types.ts';
import type { Draft } from './drafts.ts';
import { split } from './edit.ts';
import type { Remote } from './remote.ts';
import type { Auto, Content, Past } from './types.ts';

const listed = <T extends object>(list: T[] = []) => list.map((x, i) => ({ order: i + 1, ...x }));
/** first: 처음 내용(content/*.json). 목록에 차례(order)가 없으면 적힌 차례대로다 */
export const memory = (first: RawContent): Remote => {
  let n = 0;
  const rows = new Map<string, Draft>(), photos = new Map<string, Blob>();
  const write = (path: string, data: object | null) => {
    const row = { path, data, updated_at: String(++n).padStart(9, '0') };
    rows.set(path, row);
    return row;
  };
  const start = { ...first, topics: listed(first.topics), papers: listed(first.papers), members: listed(first.members) } as Content;
  for (const [path, item] of split(start)) if (item) write(path, item);
  /** 반영한 것도 이 창 안에만 있고, 사이트에는 바로 나온 것으로 본다 */
  const versions: (Past & { content: RawContent })[] = [{ id: 1, at: null, name: '', note: '', content: start }];
  let auto: Auto = { on: false, at: null };
  const last = () => versions[0]!, about = ({ id, at }: Past) => ({ id, at: at ?? '', by: at ? '-' : '' });
  return {
    memory: true,
    read: async () => [...rows.values()],
    version: async (since) => (last().id > since ? { ...about(last()), content: last().content } : null),
    async publish(note, content) {
      versions.unshift({ id: last().id + 1, at: new Date().toISOString(), name: '', note, content });
      return about(last());
    },
    build: async () => {},
    site: async () => ({ id: last().id, now: Date.now() }),
    auto: async () => auto,
    turn: async (on) => (auto = { ...auto, on }),
    history: async () => versions.slice(0, 10),
    async past(id) {
      const its = versions.find((v) => v.id === id);
      if (!its) throw new Error(String(id));
      return its.content;
    },
    save: async (items) => items.map(([path, data]) => write(path, data)),
    listen: () => () => {},
    upload: async (name, blob) => { photos.set(name, blob); },
    async download(name) {
      const blob = photos.get(name);
      if (!blob) throw new Error(name);
      return blob;
    },
  };
};
