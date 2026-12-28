// 사이트를 다시 만들라고 호스팅에 알린다. 수정 권한이 있는 사람만 할 수 있고, 권한은 DB가 정한다.
// 202: 알렸다, 401: 로그인이 없거나 끝났다, 403: 권한이 없다, 502: DB나 호스팅이 대답하지 않거나 거절했다, 503: 환경 변수가 없다
// DEPLOY_HOOK은 비밀값이다. 주소도 그 대답도 돌려주거나 기록에 남기지 않는다. 오류의 글에 주소가 있을 수 있으므로 오류도 적지 않는다.

/** ms. DB와 호스팅의 대답을 저마다 이만큼 기다린다 */
const WAIT = 10_000;
const say = (status: number, note?: string) => {
  if (note) console.error(note);
  return new Response(null, { status });
};

export const POST = async (request: Request): Promise<Response> => {
  const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, DEPLOY_HOOK: hook } = process.env;
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return say(401);
  if (!url || !key || !hook) return say(503, '환경 변수가 없습니다: PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY, DEPLOY_HOOK');

  try {
    // 그 사람으로 명단을 읽어 본다. 권한이 없으면 한 줄도 나오지 않는다
    const answer = await fetch(`${url}/rest/v1/editors?select=email&limit=1`, { headers: { apikey: key, authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(WAIT) });
    if (answer.status === 401) return say(401);
    if (!answer.ok) return say(502, `DB가 거절했습니다: HTTP ${answer.status}`);
    const [row] = await answer.json();
    if (!row?.email) return say(403);
  } catch { return say(502, 'DB가 대답하지 않습니다.'); }

  try {
    const { ok } = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(WAIT) });
    return ok ? say(202) : say(502, '호스팅이 거절했습니다.');
  } catch { return say(502, '호스팅이 대답하지 않습니다.'); }
};
