// Supabase에 접속하는 곳. 주소와 키는 빌드할 때 astro.config.mjs가 확인한다. 둘 다 브라우저에 공개되는 값이다.
import { createClient } from '@supabase/supabase-js';
import { steady } from './fetch.ts';

const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env;
export const linked = Boolean(url && key);

/** 돌아온 주소는 login.ts가 읽는다 */
export const connect = () => createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: false }, global: { fetch: steady } });
