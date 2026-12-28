// 내용에 적힌 그림과 코드 파일을 이 창에서 열 주소로 바꾼다. 내용 자체는 바꾸지 않는다.
import type { RawContent } from '../lab/types.ts';
import type { Photos } from './types.ts';

/** 아직 받지 못한 그림의 자리. 투명한 점 하나 */
const NONE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
/** content/…: 이 사이트에 있는 파일, photos/…: 올린 그림 */
export const addressOf = (src: string, photos: Photos): string => (src.startsWith('content/') ? `/${src}` : src.startsWith('photos/') ? photos[src] ?? NONE : src);

const KEYS = /^(src|dark|code)$/; // 파일을 적는 칸의 이름. lab/load.ts와 같다
const made = new WeakMap<object, { photos: Photos; out: object }>();
const swap = <T>(v: T, photos: Photos): T => {
  if (!v || typeof v !== 'object') return v;
  const had = made.get(v);
  if (had?.photos === photos) return had.out as T;
  const next = Object.entries(v).map(([k, x]) => [k, KEYS.test(k) && typeof x === 'string' ? addressOf(x, photos) : swap(x, photos)] as const);
  const out = next.every(([k, x]) => x === (v as Record<string, unknown>)[k]) ? v : Array.isArray(v) ? next.map(([, x]) => x) : Object.fromEntries(next);
  made.set(v, { photos, out });
  return out as T;
};
/** 화면에 그릴 내용. 바뀌지 않은 항목은 앞에 만든 것을 그대로 준다 */
export const pictured = (content: RawContent, photos: Photos): RawContent => swap(content, photos);
