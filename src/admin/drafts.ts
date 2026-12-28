// DB의 초안(public.drafts)
import type { SupabaseClient } from '@supabase/supabase-js';

/** data가 null이면 지운 항목이다. updated_at은 서버가 적고, 글자 그대로 견주면 앞뒤가 맞다 */
export type Draft = { path: string; data: object | null; updated_at: string };

/** 서버가 한 번에 주는 줄의 수. 넘는 것은 말없이 빠진다 */
const PAGE = 1000;
/** 초안을 path의 순서대로 끝까지 읽는다. 다 읽지 못하면 던진다 */
export const readDrafts = async (db: SupabaseClient) => {
  const all: Draft[] = [];
  for (;;) {
    let ask = db.from('drafts').select('path, data, updated_at').order('path').limit(PAGE);
    if (all.length) ask = ask.gt('path', all.at(-1)!.path);
    const { data, error, status } = await ask.retry(false).overrideTypes<Draft[], { merge: false }>();
    if (error) throw Object.assign(error, { status });
    all.push(...data);
    if (data.length < PAGE) return all;
  }
};
