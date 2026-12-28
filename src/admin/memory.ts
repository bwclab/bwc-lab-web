// 저장하지 않는 창. 저장소를 연결하지 않고 개발용으로 띄웠을 때와 테스트에서 쓴다. 배포하는 것에는 넣지 않는다.
import type { RawContent } from '../lab/types.ts';
import type { Draft } from './drafts.ts';
import { split } from './edit.ts';
import type { Remote } from './remote.ts';
import type { Content } from './types.ts';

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
  return {
    memory: true,
    read: async () => [...rows.values()],
    version: async (since) => (since < 1 ? { id: 1, at: '', by: '', content: start } : null),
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
