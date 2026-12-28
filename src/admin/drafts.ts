// DB의 초안(public.drafts)
import type { SupabaseClient } from '@supabase/supabase-js';

/** data가 null이면 지운 항목이다 */
export type Draft = { path: string; data: object | null; updated_at: string };

/** 서버가 한 번에 주는 줄의 수. 넘는 것은 말없이 빠진다 */
const PAGE = 1000;
/** 초안을 path의 순서대로 끝까지 읽는다. 다 읽지 못하면 던진다. kept: 지운 항목은 뺀다 */
export const readDrafts = async <K extends keyof Draft>(db: SupabaseClient, columns: K[], { kept = false } = {}) => {
  type Row = Pick<Draft, K | 'path'>;
  const all: Row[] = [];
  for (;;) {
    let ask = db.from('drafts').select(['path', ...columns.filter((c) => c !== 'path')].join()).order('path').limit(PAGE);
    if (all.length) ask = ask.gt('path', all.at(-1)!.path);
    if (kept) ask = ask.not('data', 'is', null);
    const { data, error } = await ask.retry(false).overrideTypes<Row[], { merge: false }>();
    if (error) throw error;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
};
