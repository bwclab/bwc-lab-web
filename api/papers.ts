// 하루에 한 번 불려(vercel.json) 교수님의 이름이 저자에 있는 최근 논문을 찾고, 찾은 것을 모두 DB에 알린다.
// 모르는 논문인지, 사이트에 바로 반영할지는 DB가 정한다(public.report). 찾는 규칙은 README.md의 "새 논문 자동 추가"에도 적는다.
// 200: 찾아보고 알렸다, 401: 비밀값이 다르다, 502: 찾는 곳이나 DB나 호스팅이 대답하지 않거나 거절했다, 503: 환경 변수가 없다
// CRON_SECRET과 DEPLOY_HOOK은 비밀값이다. 돌려주거나 기록에 남기지 않는다. 오류의 글에 주소가 있을 수 있으므로 여기에서 지은 글(Stop)만 적는다.

type Text = string | { en?: string | null; ko?: string | null } | null | undefined;
interface Paper { kind: string; year: number; title: Text; authors?: Text; venue?: Text; volume?: string; issue?: string; pages?: string; doi: string; topics: string[] }
/** 사이트에 나온 내용에서 보는 것 */
interface Content { topics?: { id: string }[]; papers?: Partial<Paper>[]; members?: { name?: Text }[] }
interface When { 'date-parts'?: (number | null)[][] }
/** Crossref에 등록된 논문에서 보는 것 */
interface Work {
  DOI: string; type: string; title?: string[]; 'original-title'?: string[]; abstract?: string; author?: { given?: string; family?: string; name?: string }[];
  'container-title'?: string[]; volume?: string; issue?: string; page?: string; 'article-number'?: string; published?: When; 'published-print'?: When; created?: { 'date-time'?: string };
}

/** 찾을 이름과, 저자의 이름에서 글자만 남겼을 때 교수님인 것. 줄여 적은 이름(K. Choi)은 다른 사람일 수 있어 보지 않는다 */
const NAME = 'Kwonhue Choi', HIM = ['kwonhuechoi', 'choikwonhue'];
/** 찾는 종류. 사전 공개본, 책의 장 등은 찾지 않는다 */
const TYPES: Record<string, string> = { 'journal-article': 'journal', 'proceedings-article': 'conf' };
/** 정오표나 철회를 알리는 글. 앞의 논문과 저자가 같다 */
const NOTICE = /^(?:(?:author|publisher) corrections?|corrections?(?=:| to\b)|corrigend(?:um|a)|errat(?:um|a)|retract(?:ed|ion)|withdrawn|expression of concern|addend(?:um|a))\b/i;
/** 제목이나 초록에 있으면 그 주제인 낱말. 주제의 id마다 하나. 지금 있는 주제에만 붙인다 */
const WORDS: Record<string, RegExp> = {
  'deep-learning': /deep[- ]learning|machine[- ]learning|neural[- ]network|reinforcement learning|federated learning|transfer learning|supervised learning|\bDNNs?\b|\bCNNs?\b|\bLSTM\b|\bDQN\b|\bDRL\b|autoencoder|random forest|gradient boost|catboost|xgboost|support vector|classifier|retrieval[- ]augmented|language model|딥러닝|심층\s*(?:학습|신경망)|(?:기계|강화|연합)\s*학습|머신\s*러닝|신경망/i,
  'spectrum-sharing': /spectrum[- ]shar|cognitive radio|spectrum sensing|underlay|(?:주파수|스펙트럼)\s*(?:공유|센싱)|인지\s*무선|무선\s*인지/i,
  otfs: /OTFS|OTSM|AFDM|orthogonal time[- ,]+frequency[- ]space|orthogonal time sequency|affine frequency|직교\s*시간\s*주파수/i,
  irs: /\bIRSs?\b|\bRISs?\b|reflecting surface|intelligent (?:meta)?surface|지능형\s*(?:반사|표면)|반사\s*(?:표면|평면)/i,
  noma: /\bNOMA\b|\bSCMA\b|\bRSMA\b|non[- ]?orthogonal multiple|sparse code multiple|rate[- ]splitting|비직교\s*다중/i,
  isac: /\bISAC\b|integrated sensing|joint (?:radar|communication and sensing)|dual[- ]functional radar|통신.?센싱|센싱.?통신/i,
};

const DAY = 86_400_000;
/** ms. WAIT: 대답 하나를 기다리는 시간, SEARCH: 찾는 데에, ABSTRACTS: 초록을 모두 읽는 데에, PAUSES: 다시 하기 전에 쉬는 시간 */
const WAIT = 10_000, SEARCH = 40_000, ABSTRACTS = 60_000, PAUSES = [2000, 10_000];
/** 등록된 지 이만큼 지날 때까지는 초록을 기다린다. 제목만 보면 주제가 자주 빠진다 */
const FRESH = 3 * DAY;

/** 기록에 남겨도 되는 오류 */
class Stop extends Error {}
const say = (status: number, note?: string) => {
  if (note) console.error(note);
  return new Response(null, { status });
};
/** 대답의 본문. 끊김, 시간 초과, 429, 5xx는 쉬었다가 다시 해 본다 */
const ask = async (who: string, to: string, init: RequestInit = {}, ms = WAIT): Promise<string> => {
  for (let i = 0; ; i++) {
    let why = '대답이 없습니다', again = true;
    try {
      const answer = await fetch(to, { ...init, signal: AbortSignal.timeout(ms) });
      if (answer.ok) return await answer.text();
      why = `HTTP ${answer.status}`;
      again = answer.status === 429 || answer.status >= 500;
    } catch { /* 끊겼다 */ }
    const pause = PAUSES[i];
    if (!again || !pause) throw new Stop(`${who}: ${why}`);
    await new Promise((done) => setTimeout(done, pause));
  }
};

const SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const sign = (all: string, dec?: string, hex?: string, name = '') => {
  const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : 0;
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : SIGNS[name.toLowerCase()] ?? all;
};
/** 태그와 문자 참조를 푼 글. &가 &amp;amp;로 오기도 하므로 더 풀 것이 없을 때까지 푼다 */
const plain = (v: string | undefined): string => {
  let s = String(v ?? ''), was = '';
  while (s !== was) [was, s] = [s, s.replace(/<\/?[a-z][^<>]*>/gi, '').replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, sign)];
  return s.replace(/[\p{Cc}\p{Cs}\s]+/gu, ' ').trim();
};
/** 견줄 때는 글자와 숫자만 본다 */
const bare = (s: string) => s.toLowerCase().replace(/^the /, '').replace(/[^\p{L}\p{N}]+/gu, '');
const isKorean = (s: string) => /[가-힣]/.test(s);
const nameOf = ({ given, family, name }: NonNullable<Work['author']>[number]) => plain([given, family].filter(Boolean).join(' ') || name);
/** 학술대회의 이름에서 그해에만 맞는 것을 뺀다: "2026 14th International Conference on …", "ICC 2026 - IEEE International Conference on …" */
const meeting = (v: string) => v
  .replace(/^(?:the )?proceedings of (?:the )?/i, '')
  .replace(/^(?:IEEE )?(\S+) (?:19|20)\d\d ?[-–—:] ?(.+)$/, (_, short: string, long: string) => (long.includes(`(${short}`) ? long : `${long} (${short})`))
  .replace(/\b\d+(?:st|nd|rd|th)\b|(?:19|20)\d\d/gi, '')
  .replace(/\([\s\-–—]+/g, '(').replace(/[\s\-–—]+\)/g, ')').replace(/ +/g, ' ').trim();

/** OpenAlex에 있는 초록. 낱말마다 나오는 자리를 적은 것을 글로 되돌린다. 없거나 읽지 못하면 '' */
const abstractOf = async (doi: string, signal: AbortSignal): Promise<string> => {
  const words: string[] = [];
  try {
    const answer = await fetch(`https://api.openalex.org/works/doi:${encodeURI(doi).replace(/[?#]/g, encodeURIComponent)}?select=abstract_inverted_index`, { signal });
    const places: Record<string, number[]> = (await answer.json()).abstract_inverted_index ?? {};
    for (const [word, at] of Object.entries(places)) for (const i of at) words[i] = word;
  } catch { /* 없는 것과 같다 */ }
  return words.join(' ');
};

/** 찾은 논문을 목록에 적는 모양으로 바꾼다. 먼저 등록된 것부터. 이름의 표기는 사이트에 나온 내용을 따른다 */
const compose = async (works: Work[], { topics = [], papers = [], members = [] }: Content): Promise<Paper[]> => {
  const known = new Set(papers.map((p) => p.doi?.toLowerCase())), late = AbortSignal.timeout(ABSTRACTS), found: Paper[] = [];
  /** 목록에 있는 학술지와 학술대회. 국내인지도 여기에서 안다 */
  const venues = new Map(papers.flatMap(({ kind = '', venue }) =>
    (venue && typeof venue === 'object' ? [venue.en, venue.ko] : [venue]).filter((v) => v).map((v) => [`${kind.split('-')[1]} ${bare(v!)}`, { kind, venue }] as const)));
  /** 영문 이름마다 한글 이름. 구성원과, 두 언어로 적힌 논문의 저자에서 안다. 둘 이상이면 누구인지 모르는 것이다 */
  const korean = new Map<string, Set<string>>();
  for (const both of [...members.map((m) => m.name), ...papers.map((p) => p.authors)]) {
    if (!both || typeof both !== 'object' || !both.en || !both.ko) continue;
    const en = both.en.split(','), ko = both.ko.split(',');
    if (en.length === ko.length) en.forEach((name, i) => korean.set(bare(name), new Set(korean.get(bare(name))).add(ko[i]!.trim())));
  }

  const since = (w: Work) => w.created?.['date-time'] ?? '';
  for (const w of works.sort((a, b) => since(a).localeCompare(since(b)))) {
    const type = TYPES[w.type]!, titles = [w.title?.[0], w['original-title']?.[0]].map(plain).filter(Boolean), en = titles.find((s) => !isKorean(s)), ko = titles.find(isKorean);
    const year = (w['published-print'] ?? w.published)?.['date-parts']?.[0]?.[0];
    if (!year || !titles.length || titles.some((s) => NOTICE.test(s))) continue;

    const isNew = !known.has(w.DOI.toLowerCase()), abstract = isNew ? plain(w.abstract?.replace(/<[^>]*>/g, ' ')) || await abstractOf(w.DOI, late) : '';
    if (isNew && !abstract && Date.now() - Date.parse(since(w)) < FRESH) continue;
    const text = [...titles, abstract].join('\n');

    const place = plain(w['container-title']?.[0]), name = type === 'conf' ? meeting(place) || place : place, listed = venues.get(`${type} ${bare(name)}`);
    const people = (w.author ?? []).map(nameOf).filter(Boolean), theirs = people.map((n) => { const all = [...korean.get(bare(n)) ?? []]; return all.length === 1 ? all[0]! : ''; });
    // 저널 논문에 권이 없으면 아직 정해지지 않은 것이고, 그때의 쪽은 자리만 채운 것이다("1-1")
    const isSet = type === 'conf' || Boolean(w.volume);
    found.push({
      kind: listed?.kind ?? (type === 'journal' && ko ? 'dom-journal' : `intl-${type}`), year,
      title: en && ko ? { en, ko } : titles[0],
      authors: ko && people.length && theirs.every(Boolean) ? { en: people.join(', '), ko: theirs.join(', ') } : people.join(', '),
      venue: listed?.venue ?? name,
      ...(isSet && { volume: plain(w.volume), issue: plain(w.issue), pages: plain(w.page || w['article-number']) }),
      doi: w.DOI, topics: Object.keys(WORDS).filter((id) => WORDS[id]!.test(text) && topics.some((t) => t.id === id)),
    });
  }
  return found;
};

export const GET = async (request: Request): Promise<Response> => {
  const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, CRON_SECRET: secret, DEPLOY_HOOK: hook, SITE_URL, VERCEL_PROJECT_PRODUCTION_URL: domain } = process.env;
  if (!url || !key || !secret || !hook) return say(503, '환경 변수가 없습니다: PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY, CRON_SECRET, DEPLOY_HOOK');
  if (request.headers.get('authorization') !== `Bearer ${secret}`) return say(401);

  try {
    const [row] = JSON.parse(await ask('DB', `${url}/rest/v1/rpc/live?select=content`, { headers: { apikey: key } }));
    if (!row) throw new Stop('DB에 버전이 하나도 없습니다.');
    // 찾을 수 있는 이름과 비슷한 이름이 함께 오고, 똑같은 이름이 앞에 온다
    const search = new URLSearchParams({
      'query.author': NAME, filter: `from-pub-date:${new Date().getUTCFullYear() - 2}`, rows: '200',
      select: 'DOI,type,title,original-title,author,container-title,volume,issue,page,article-number,published,published-print,created,abstract',
    });
    const { message } = JSON.parse(await ask('Crossref', `https://api.crossref.org/works?${search}`, {}, SEARCH)) as { message: { items: Work[] } };
    const works = message.items.filter((w) => TYPES[w.type] && w.author?.some((a) => HIM.includes(bare(nameOf(a)))));
    if (!works.length) throw new Stop('Crossref: 교수님의 논문이 하나도 없습니다. 찾는 방법이 달라졌는지 보세요.');

    const body = JSON.stringify({ token: secret, papers: await compose(works, row.content) });
    const id: number | null = JSON.parse(await ask('DB', `${url}/rest/v1/rpc/report`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body }, SEARCH));
    if (id === null) return say(200);

    // 사이트에 나온 것이 그 버전보다 앞의 것이면 다시 만들라고 알린다. 어제 알리지 못했거나 만들다 멈춘 것도 이때 다시 한다. 번호를 읽지 못하면 앞의 것으로 본다
    const out: number = await ask('사이트', `${SITE_URL || `https://${domain}`}/admin/version.json`).then((text) => JSON.parse(text).id).catch(() => 0);
    if (!(out >= id)) await ask('호스팅', hook, { method: 'POST' });
    return say(200);
  } catch (e) { return say(502, e instanceof Stop ? e.message : '답의 모양이 다릅니다.'); }
};
