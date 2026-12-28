// 하루에 한 번 불려(vercel.json) DB에 말을 건다. 무료 프로젝트는 7일 동안 거의 쓰지 않으면 멈춘다.
// 누가 불러도 달라지는 것이 없으므로 부른 사람을 확인하지 않는다.

const TIMES = 3, WAIT = 10_000;

export const GET = async (): Promise<Response> => {
  const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key = '' } = process.env;
  let ok = false;
  for (let i = 0; i < TIMES; i++) {
    // 내용은 받지 않고 번호만 묻는다
    try { ok = (await fetch(`${url}/rest/v1/rpc/live?select=id`, { headers: { apikey: key }, signal: AbortSignal.timeout(WAIT) })).ok || ok; } catch { /* 다음에 다시 묻는다 */ }
  }
  return new Response(null, { status: ok ? 200 : 502 });
};
