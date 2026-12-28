/**
 * Supabase에 보내는 모든 요청. 멈춘 프로젝트는 대답하지 않은 채로 있을 수 있어서, 10초(그림은 크므로 2분)가 지나면 끊는다.
 * 바쁘거나(429) 고장 난(5xx) 대답은 끊긴 것과 같게 다룬다: 그대로 넘기면 supabase-js가 로그인을 지우는 것이 있다
 */
export const steady: typeof fetch = async (to, init) => {
  const long = String(to instanceof Request ? to.url : to).includes('/storage/v1/');
  const answer = await fetch(to, { ...init, signal: init?.signal ?? AbortSignal.timeout(long ? 120_000 : 10_000) });
  if (answer.status === 429 || answer.status >= 500) throw new TypeError(`HTTP ${answer.status}`);
  return answer;
};
