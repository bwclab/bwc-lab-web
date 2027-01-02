# BWC Lab 홈페이지

영남대학교 무선통신 연구실 홈페이지. Astro가 빌드할 때 모든 페이지를 HTML로 만듭니다. 내용은 수정 화면에서 사이트에 반영한 것이고, 빌드가 DB(Supabase)에서 읽습니다. 방문자는 미리 만든 HTML을 받으므로 DB가 멈춰도 사이트는 그대로 나옵니다. 초기 설정과 화면 동작에 필요한 스크립트는 HTML에 들어 있습니다.

## 실행

Node 24가 필요합니다.

```
npm ci
npm run dev       # 고치면서 보기. http://localhost:4321 (한국어는 /ko)
npm run build     # dist/에 사이트를 만듦
npm run preview   # 만든 사이트 보기
npm run check     # 타입 검사와 테스트
npm run compare   # 만든 사이트를 시안과 픽셀로 비교(아래)
npm run film      # 움직이는 도중을 시안과 픽셀로 비교(아래)
```

빌드와 개발 서버가 읽는 내용은 아래에서 먼저 맞는 것입니다.

| 조건 | 내용 |
|---|---|
| `CONTENT`에 폴더를 주면(`.env`나 환경 변수) | 그 폴더 |
| DB의 주소와 키가 있으면(`.env`나 환경 변수, 아래의 "수정 화면") | DB의 가장 최근 버전 |
| 둘 다 없으면 | `content/`(처음 내용). Vercel의 운영 배포에서는 이때 빌드가 멈춤 |

DB의 내용은 `node_modules/.astro/content/`에 받아서 만듭니다. 받아 둔 사진은 다시 받지 않습니다. 끊기거나 DB가 바쁘면 세 번 더 해 보고, 그래도 안 되면 빌드가 멈춥니다. `content/`로 대신 만들지 않습니다. 저장소에 없는 사진은 빼고 만들고 경고를 적습니다. 사이트를 만든 버전의 번호는 `/admin/version.json`에 있습니다(DB에서 받은 내용이 아니면 0).

배포에 맞추는 환경 변수는 둘이고, 빌드할 때 읽습니다. 주지 않아도 빌드됩니다. 수정 화면의 환경 변수는 따로 있습니다(아래의 "수정 화면").

| 환경 변수 | 주면 | 주지 않으면 |
|---|---|---|
| `SITE_URL` | 사이트의 주소(`https://example.org`). 페이지마다 `<head>`에 `canonical`, `og:url`, 다른 언어의 주소(`hreflang`), 공유용 그림(`og:image`)이 들어가고, `robots.txt`와 `sitemap.xml`을 만듦 | Vercel에서는 대표 주소(`VERCEL_PROJECT_PRODUCTION_URL`)를 씀. 그것도 없으면 왼쪽의 것이 모두 빠짐 |
| `SITE_NOINDEX` | 값이 있으면(무엇이든) 검색에 나오지 않게 함. 404를 뺀 모든 페이지에 `noindex`가 들어가고, `robots.txt`와 `sitemap.xml`은 만들지 않음 | 검색에 나옴 |

`dist/_astro/`의 파일(스타일시트, 글꼴, 나중에 받는 스크립트와 자료)은 이름에 내용의 해시가 있어 오래 캐시해도 됩니다.

없는 주소에는 정적 호스팅이 `dist/404.html`을 돌려줍니다. 이 파일 하나에 두 언어의 화면이 있고, 주소가 `/ko`이거나 `/ko/`로 시작하면 한국어가 나옵니다. `npm run preview`에서도 볼 수 있습니다.

`npm run compare`와 `npm run film`에는 크롬과 `bwc-lab-handoff/` 폴더(저장소에 없음)가 필요합니다. 고를 수 있는 것은 `npm run compare -- --help`로 봅니다. 둘 다 시안의 내용으로 빌드한 `dist/`와 비교합니다. 비교가 끝나면 `CONTENT` 없이 다시 빌드합니다.

```
CONTENT=bwc-lab-handoff/site/content npm run build
```

```
npm run compare -- --scope "#home" --langs ko --themes light,dark --widths 390,1440
npm run compare -- --without "#members"
npm run compare -- --page members/m03 --without "#members, .tile" --widths 390x844,1440x900
```

구성원 명단의 배치는 시안과 다릅니다(2026-12-29 사용자 요청: 제목이 위에 있고 명단이 페이지의 폭을 다 쓰며, 넓은 화면에서 한 줄에 세 명씩 사진 옆에 정보가 놓임. 2026-12-31 사용자 요청: 현재 구성원과 이전 구성원으로 나뉨). 사진이 없는 사람에게 나오는 기본 그림도 시안에는 없는 것입니다(시안은 이름의 글자). 그래서 스크롤 페이지 전체는 `--without "#members"`로, 구성원의 팝업은 `--without "#members, .tile"`로 그 부분을 빼고 비교합니다.

구성원의 팝업은 창에 붙어 있으므로 페이지 전체가 아니라 창에 보이는 것을 비교합니다. 다른 페이지도 그렇게 하려면 `--window`를 붙입니다.

`npm run film`은 두 쪽에서 같은 것을 누르고 움직임을 같은 시각에 멈춰 찍습니다. 정해 둔 경우는 `--cases`로 고르고, 다른 것은 `--press`에 누를 차례대로 적습니다. 팝업을 여닫는 `pop`과 `shut`은 뒤에 구성원 명단이 보여서 시안과 다르게 나옵니다.

```
npm run film -- --cases open,back --langs ko --themes light --widths 390x844,1440
npm run film -- --press "#to-all > .back"
```

## 수정 화면

주소는 `/admin`입니다. 수정 권한이 있는 Google 계정으로 로그인합니다. 내용, 로그인, 사진은 Supabase에 둡니다. 왼쪽의 페이지에서 고칠 곳을 누르면 오른쪽에 그 입력 칸이 열리고, 적으면 페이지에 바로 나오면서 저장됩니다. 고친 내용은 `사이트에 반영`을 눌러야 방문자 화면에 나옵니다.

- 저장: 마지막으로 고치고 0.7초 뒤에 저절로 저장합니다. 창을 가리거나 닫을 때는 바로 보냅니다. 저장하지 못하면 1, 2, 4, 8초 뒤에 다시 하고, 저장하지 못한 것이 있는 채로 창을 닫거나 로그아웃하면 묻습니다.
- 함께 고치기: 다른 사람이 고친 것은 열어 둔 창에도 바로 나옵니다. 같은 항목을 함께 고치면 나중에 저장한 것이 남습니다.
- 되돌리기: 이 창에서 고친 것을 100번까지 되돌립니다. 한 칸에 이어서 적은 것은 한 번입니다. 창을 새로 열면 되돌릴 수 없습니다.
- 반영: `사이트에 반영`을 누르면 방문자 화면과 다른 곳이 나오고, 하나씩 취소할 수 있습니다. `반영하기`를 누르면 저장하지 않은 것을 저장하고, 누를 때의 내용을 기록에 남기고, 사이트를 다시 만들게 합니다. 1분쯤 걸리고 창을 닫아도 계속됩니다. 3분이 지나도 나오지 않으면 `다시 반영하기`가 나옵니다. 저장하지 못한 것이 있거나 그사이 다른 사람이 반영했으면 멈추고 알립니다.
- 기록: 최근에 반영한 10개가 나옵니다. 예전 내용을 불러와서 다시 반영하면 그때의 화면으로 돌아갑니다. 불러온 것은 되돌리기 한 번으로 취소됩니다.

| `src/admin/`의 파일 | 내용 |
|---|---|
| `Admin.tsx`, `desk.ts`, `login.ts` | 로그인 화면. `desk.ts`는 로그인한 사람의 저장소를 열고 닫음 |
| `Editor.tsx`, `names.ts` | 수정 화면의 틀(위쪽 줄, 패널, 알림)과 칸의 이름 |
| `fields.tsx`, `forms/` | 입력 칸과 화면마다의 칸. 반영과 기록의 화면은 `forms/Publish.tsx` |
| `Page.tsx`, `page/` | 왼쪽의 페이지. 고치고 있는 내용으로 그림. 틀 안의 문서는 `src/pages/admin/page.astro` |
| `store.ts`, `remote.ts`, `memory.ts` | 저장, 되돌리기, 다른 사람의 변경, 반영. `remote.ts`는 Supabase에, `memory.ts`는 메모리에만 저장 |
| `edit.ts`, `pictures.ts`, `photo.ts` | 내용을 바꾸는 함수와 방문자 화면과 다른 곳을 찾는 함수, 그림의 주소, 올릴 그림을 줄이는 것 |

| 환경 변수 | 내용 |
|---|---|
| `PUBLIC_SUPABASE_URL` | 프로젝트의 주소(`https://example.supabase.co`) |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 공개해도 되는 키(`sb_publishable_…`) |

둘 다 브라우저에 공개되는 값이고 빌드할 때 들어갑니다. `.env.example`을 `.env`로 복사해서 적습니다. 둘 다 없으면 수정 화면이 저장소에 연결되지 않은 모습으로 빌드되고, 방문자 화면은 `content/`로 만듭니다. 하나만 있거나, 키 자리에 공개 키 하나가 아닌 것(비밀 키 `sb_secret_…`, 예전 방식의 `anon`과 `service_role`, 이어 붙인 키 여러 개)을 적으면 빌드가 멈춥니다.

### 로컬에서 돌려 보기

환경 변수 없이 `npm run dev`로 띄우면 로그인 없이 `content/`의 내용으로 열립니다. 고친 것은 저장되지 않고 창을 닫거나 새로 고치면 사라집니다.

로그인과 저장까지 보려면 로컬 Supabase를 띄웁니다. Docker와 [Supabase CLI](https://supabase.com/docs/guides/local-development)가 필요합니다. 설정은 `supabase/config.jsonc`에 있습니다.

```
npx supabase start                        # 표와 권한까지 만들어짐. 주소(API_URL)와 키(PUBLISHABLE_KEY)를 .env에 적음
node tools/seed.mjs seed.sql              # 첫 내용의 SQL
npx supabase db query -f seed.sql
npx supabase db query "insert into public.editors (email, name) values ('someone@example.org', '이름')"
npm run dev                               # http://localhost:4321/admin
npx supabase stop
```

DB를 연결하면 방문자 화면도 `content/`가 아니라 DB의 가장 최근 버전으로 나옵니다. 내용은 띄울 때 한 번 받습니다. 사이트를 다시 만드는 함수(`api/`)는 배포된 곳에만 있으므로, 로컬에서 반영한 것을 보려면 `npm run dev`를 다시 띄우거나 다시 빌드합니다.

로그인까지 해 보려면 Google Cloud에서 OAuth 클라이언트를 만들어 승인된 리디렉션 URI에 `http://127.0.0.1:54321/auth/v1/callback`을 넣고, `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID`와 `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`을 환경 변수로 준 뒤 `supabase start`를 합니다.

로컬 Supabase는 Docker가 이 컴퓨터의 모든 네트워크 주소로 엽니다. 믿을 수 있는 망에서만 쓰고, 끝나면 `npx supabase stop`으로 끕니다.

### 새 논문 자동 추가

하루에 한 번 `api/papers.ts`가 [Crossref](https://www.crossref.org)에서 지도교수의 최근 논문을 찾고, 목록에 없는 것을 초안에 넣습니다. 수정 화면의 "새 논문 자동 추가"에서 켜고 끕니다. 처음에는 꺼져 있습니다.

| | 찾은 논문 |
|---|---|
| 켜짐 | 바로 사이트에 반영함. 가장 최근에 반영한 내용에 그 논문만 더하므로 고치다 만 다른 글은 나가지 않음. 기록의 이름은 "자동" |
| 꺼짐 | 초안에만 넣음. `사이트에 반영`을 눌러야 나옴 |

- 찾는 것: 재작년부터 나온 저널과 학술대회 논문 가운데 저자에 `Kwonhue Choi`가 있는 것입니다. 띄어쓰기, 붙임표, 성과 이름의 차례는 달라도 됩니다. 사전 공개본, 정오표, 철회를 알리는 글은 넣지 않습니다.
- 이미 있는 것: DOI가 같거나, 제목이 같고 둘 다 저널이거나 둘 다 학술대회이면 같은 논문입니다. 지운 논문은 다시 넣지 않습니다.
- 적는 것: 제목, 저자, 학술지, 권, 호, 쪽, 연도는 등록된 대로 적습니다. 학술지의 표기와 국내인지는 목록에 있는 같은 학술지를 따릅니다. 온라인에 먼저 나온 논문은 권, 호, 쪽을 비워 두었다가 정해지면 채웁니다. 적혀 있는 값과 사람이 더한 논문은 고치지 않습니다.
- 주제: 제목과 초록에 있는 낱말로 정합니다(`api/papers.ts`의 `WORDS`). 초록이 Crossref에 없으면 [OpenAlex](https://openalex.org)에서 읽습니다. 거기에도 없으면 등록되고 사흘이 지날 때까지 기다렸다가 제목만 보고 넣습니다. 연구 주제를 더하면 그 id의 낱말도 `WORDS`에 더해야 자동으로 붙습니다.
- 한꺼번에 많을 때: 반영을 기다리는 것이 열 편보다 많으면 켜져 있어도 반영하지 않습니다. 사람이 보고 반영합니다.
- 찾지 못하는 것: DOI가 없는 논문(국내 학술대회)과 이름을 줄여 적은 논문(K. Choi)은 사람이 넣습니다. 이름이 같은 다른 연구자의 논문은 섞여 들어올 수 있으므로, 그때는 지웁니다.

### 표

| 표 | 내용 | 수정 권한이 있는 사람이 할 수 있는 일 |
|---|---|---|
| `editors` | 수정 권한이 있는 사람 | 읽기 |
| `drafts` | 고치고 있는 내용. 항목마다 한 줄(`site/main`, `topics/<id>`, `papers/<id>`, `members/<id>` 등). 지운 항목은 줄을 남기고 `data`를 비움(NULL) | 읽기, 더하기, 고치기 |
| `versions` | 사이트에 반영한 내용 전체의 기록. 가장 최근 것이 방문자 화면 | 읽기, 더하기 |
| `auto` | 새 논문 자동 추가가 켜져 있는지, 마지막으로 찾아본 때. 한 줄 | 읽기, 켜고 끄기 |
| 저장소의 `photos` | 올린 사진. 공개하지 않음. 10MB까지, PNG, JPEG, WebP, GIF, SVG | 읽기, 올리기 |

로그인하지 않은 사람은 사이트에 이미 나오는 둘만 읽습니다: 가장 최근 버전의 번호와 내용(함수 `public.live()`), 그 내용이 쓰는 사진. 빌드가 이것으로 읽습니다. 누가 언제 반영했는지, 예전 버전, 초안, 명단, 반영하지 않은 사진은 읽을 수 없습니다.

찾은 논문은 `api/papers.ts`가 로그인 없이 함수 `public.report()`로 알립니다. 비밀값(`CRON_SECRET`, 아래의 "배포")이 맞아야 하고, 할 수 있는 일은 논문을 더하는 것뿐입니다. DB에는 비밀값이 아니라 그 SHA-256이 있습니다(`private.reporters`).

그 밖에는 로그인했더라도 수정 권한이 없으면 아무것도 읽거나 고칠 수 없습니다. 누가 수정 권한이 있는지는 DB의 함수 `private.editor()` 한 곳에서 정하고, `tests/db.test.ts`가 확인합니다.

표나 권한을 바꾸려면 `supabase/migrations/`에 새 파일을 더합니다(`npx supabase migration new <이름>`). 이미 실제 프로젝트에 올린 파일은 고치지 않습니다. 로컬에서는 `npx supabase db reset`으로 처음부터 다시 만들고, 실제 프로젝트에는 `npx supabase link`로 연결한 뒤 `npx supabase db push --remote`로 올립니다(`--remote`가 없으면 로컬에 올림). 화면이나 빌드가 새 열이나 함수를 쓰면 DB에 먼저 올리고 배포합니다.

첫 내용은 `node tools/seed.mjs <파일>`이 `content/`로 만든 SQL을 대시보드의 SQL Editor에서 돌려 넣습니다. 이미 내용이 있으면 넣지 않고 그만둡니다.

### 수정 권한을 더하고 빼기

Supabase 대시보드의 Table Editor에서 `editors`에 줄을 더하거나 지웁니다. `email`에는 그 사람의 Google 계정에 적힌 이메일을 소문자로 적습니다. 지우면 로그인해 있던 사람도 바로 읽거나 고칠 수 없게 됩니다.

### 실제 프로젝트의 설정

`supabase/config.jsonc`는 로컬에만 쓰입니다. 실제 프로젝트는 `supabase/migrations/`를 먼저 올리고(위의 "표") 대시보드에서 아래와 같게 맞춥니다. Hooks에서 고를 함수를 migration이 만듭니다.

| 자리 | 값 |
|---|---|
| Authentication → URL Configuration | Site URL은 `<사이트의 주소>/admin`. Redirect URLs에 `<사이트의 주소>/admin`, 로컬에서도 쓰려면 `http://localhost:4321/admin` |
| Authentication → Sign In / Providers | Google만 켬(OAuth 클라이언트의 id와 secret). Email과 익명 로그인은 끔. 새 사용자의 가입(Allow new users to sign up)은 켬: 끄면 명단에 있는 사람도 처음 로그인할 수 없음 |
| Authentication → Hooks | Before User Created에 Postgres 함수 `private.only_editors`. 명단에 없는 사람의 계정을 만들지 않음 |
| Realtime → Settings | Allow public access를 끔. 켜 두면 누구나 공개 채널에 들어와 초안이 바뀌었다는 신호를 받음(내용은 가지 않음) |
| Google Cloud의 OAuth 클라이언트 | 승인된 리디렉션 URI는 `<프로젝트의 주소>/auth/v1/callback` |

Google은 여섯 달 동안 쓰이지도 설정이 바뀌지도 않은 OAuth 클라이언트를 지웁니다. 지우기 30일 전에 메일을 보내고, 지운 뒤 30일 안에는 되살릴 수 있습니다([설명](https://support.google.com/cloud/answer/15549257)의 Unused Client Deletion). 로그인해 둔 채로 쓰는 것은 Google을 거치지 않으므로, 가끔 로그아웃하고 새로 로그인합니다.

## 배포

사이트의 주소는 https://bwclab.vercel.app 입니다. 이 저장소의 `main`에 푸시하면 Vercel의 프로젝트 `bwclab`이 `npm run build`로 만들어 내보내고, 1분이 걸리지 않습니다. 다른 브랜치를 푸시하면 미리보기 주소가 따로 생기고, Vercel에 로그인해야 열립니다.

수정 화면에서 반영하면 DB의 `versions`에 새 버전이 더해지고, 화면이 `/api/publish`를 부릅니다. 이 함수가 Vercel에 알리면(deploy hook) 같은 프로젝트가 `main`과 그 버전의 내용으로 사이트를 다시 만듭니다. 빌드가 멈추면 앞의 사이트가 그대로 남습니다. 무료 플랜의 배포는 푸시한 것까지 합쳐 하루 100번입니다.

| 함수(`api/`) | 하는 일 |
|---|---|
| `POST /api/publish` | 로그인한 사람의 토큰으로 `editors`를 읽어 수정 권한을 확인하고, 사이트를 다시 만들라고 알림. 대답의 뜻은 파일 맨 위 |
| `GET /api/wake` | DB에 가장 최근 버전의 번호를 물음. 무료 프로젝트는 7일 동안 거의 쓰지 않으면 멈추므로 하루에 한 번 한국의 새벽 4시대에 저절로 불림 |
| `GET /api/papers` | 새 논문을 찾아 DB에 알리고, 사이트에 반영할 것이 생겼으면 사이트를 다시 만들라고 알림(위의 "새 논문 자동 추가"). 하루에 한 번 새벽 5시대에 저절로 불리고, 비밀값이 맞아야 함. 대답의 뜻은 파일 맨 위 |

함수의 지역(서울), 예약 실행, 머리글(올린 사진 `/photos/`에서 스크립트를 막는 것, 수정 화면 `/admin`을 다른 사이트의 틀에 넣지 못하게 하는 것)은 `vercel.json`에 있습니다. 함수의 파일은 하나씩 따로 묶이므로 저장소의 다른 파일을 부르지 않습니다.

Vercel의 설정은 Framework Preset이 Astro, Node가 24.x이고, 환경 변수는 넷입니다(사이트의 주소는 대표 주소에서 읽음). 모두 Production에 넣고, 바꾼 뒤에는 다시 배포해야 쓰입니다.

| 환경 변수 | 내용 |
|---|---|
| `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 수정 화면의 둘과 같음. 빌드와 함수도 씀 |
| `DEPLOY_HOOK` | **비밀값.** 사이트를 다시 만들라고 알리는 주소이고, 아는 사람은 누구나 부를 수 있음. 프로젝트의 Settings → Git → Deploy Hooks에서 `main`으로 만들고, Settings → Environment Variables에 Sensitive로 넣음. 저장소와 `.env`에는 적지 않음. 새어 나갔으면 그 자리에서 지우고 새로 만듦 |
| `CRON_SECRET` | **비밀값.** 예약 실행이 `/api/papers`를 부를 때 Vercel이 붙이는 값이고, 아는 사람은 누구나 논문을 더할 수 있음. 아래처럼 만들어 Sensitive로 넣음. 저장소와 `.env`에는 적지 않음 |

`CRON_SECRET`은 비밀값과 그 SHA-256을 함께 만듭니다. 첫 줄은 Vercel에 넣고, 둘째 줄은 SQL Editor에서 DB에 넣습니다. 둘이 맞지 않으면 새 논문을 넣지 못합니다. 새어 나갔으면 새로 만들어 둘 다 바꾸고, `private.reporters`에서 앞의 줄을 지웁니다.

```
node -e "const c = require('node:crypto'), s = c.randomBytes(32).toString('hex'); console.log(s + '\n' + c.createHash('sha256').update(s).digest('hex'))"
```

```sql
insert into private.reporters (hash) values ('<둘째 줄>');
```

잘못된 배포는 Vercel의 프로젝트 화면(Overview)의 Production Deployment에서 Instant Rollback으로 되돌립니다. 무료 플랜은 바로 앞의 배포로만 되돌릴 수 있습니다. 되돌린 뒤에는 `main`에 푸시해도 사이트에 나오지 않으므로, 고친 배포를 같은 자리의 Manage에서 골라 다시 내보냅니다. 수정 화면에서 반영한 것도 그때까지는 사이트에 나오지 않습니다.

### 방문 통계

방문자 화면에 Vercel의 방문 통계(Web Analytics)가 있고, Vercel 프로젝트의 Analytics에서 봅니다. 주소를 열 때와, 사이트 안에서 다른 페이지로 가거나 구성원의 팝업을 열거나 언어를 바꿀 때 그 페이지를 한 번씩 셉니다(뒤로, 앞으로 가기로 다시 나온 것도). 메뉴로 같은 페이지의 다른 부분에 가는 것, 연구 실적의 종류를 고르는 것, 팝업을 닫고 이미 센 페이지로 돌아오는 것, 수정 화면은 세지 않습니다.

### 백업

Supabase의 무료 플랜에는 자동 백업이 없습니다. 사이트에 반영된 내용과 사진을 가끔 받아 둡니다. 받을 때마다 새 폴더를 씁니다: 있던 백업에 덮어쓰다가 끊기면 두 버전이 섞입니다. 초안, 예전 버전, 명단은 들어가지 않습니다. `.env`에 실제 프로젝트의 주소와 키를 적고 돌립니다.

```
node tools/pull.mjs backup-2026-12-28          # JSON 8개, photos/, version.json
CONTENT=backup-2026-12-28 npm run build        # 받아 둔 것으로 같은 사이트를 만듦
```

### 문제가 생겼을 때

- **DB가 멈췄을 때**: 수정 화면이 열리지 않고 반영한 것이 나오지 않습니다. 방문자 화면은 그대로입니다. Supabase 대시보드에서 프로젝트를 열어 되살립니다. 멈춘 지 1년 안에 할 수 있습니다. 되살아나면 수정 화면에서 다시 반영하거나 Vercel에서 다시 배포합니다.
- **DB가 오래 안 되는데 사이트를 고쳐야 할 때**: 받아 둔 폴더를 저장소에 넣고(예: `backup-2026-12-28/`), Vercel의 환경 변수에 `CONTENT`를 그 폴더의 이름으로 넣은 뒤 `main`에 푸시합니다. 그동안에는 수정 화면에서 반영해도 사이트에 나오지 않습니다. DB가 돌아오면 `CONTENT`를 지우고 다시 배포합니다.
- **새 논문을 찾지 못할 때**: 수정 화면의 "새 논문 자동 추가"에서 마지막으로 확인한 때를 봅니다. 사흘이 지나면 알림도 나옵니다. 까닭은 Vercel의 프로젝트 화면(Logs)에서 `/api/papers`의 기록에 있습니다. `DB: HTTP 401`이면 `CRON_SECRET`과 `private.reporters`가 맞지 않는 것입니다. 하루이틀은 다음 날 저절로 다시 찾습니다.
- **새 DB에 되살릴 때**:
  1. Supabase에 프로젝트를 만들어 `supabase/migrations/`를 올리고, 그다음에 위의 "실제 프로젝트의 설정"대로 맞춥니다.
  2. `node tools/seed.mjs <파일> <받아 둔 폴더>`가 만든 SQL을 SQL Editor에서 돌립니다. 버전의 번호는 1부터 다시 시작합니다.
  3. 받아 둔 `photos/`의 사진을 대시보드의 Storage에서 `photos` 저장소에 같은 이름으로 올립니다.
  4. `editors`에 수정 권한이 있는 사람을 넣습니다.
  5. `private.reporters`에 `CRON_SECRET`의 SHA-256을 넣습니다(위의 "배포"). 새 논문 자동 추가는 꺼진 채로 시작하고, 예전에 지운 논문도 재작년부터 나온 것이면 다시 들어옵니다.
  6. Vercel의 `PUBLIC_SUPABASE_URL`과 `PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 새 프로젝트의 것으로 바꾸고 다시 배포합니다.

## 폴더

| 위치 | 내용 |
|---|---|
| `content/` | 처음 내용(JSON 8개). DB를 연결하지 않았을 때와 새 DB의 첫 내용을 만들 때 씀. 수정 화면에서 고친 것은 들어오지 않음 |
| `api/`, `vercel.json` | 서버 쪽 함수 셋과 Vercel의 설정 |
| `public/` | 그림(`content/images/`), 논문의 코드 파일(`content/code/`), 탭의 아이콘(`favicon.svg`, `favicon.ico`)과 휴대폰 홈 화면의 아이콘(`apple-touch-icon.png`). 아이콘의 글자는 BWC Sans의 윤곽. 공유용 그림(`share-en.png`, `share-ko.png`, 아래) |
| `src/lab/` | 내용의 타입, DB에서 받기(`pull.ts`), 읽기, 정리, 길이와 형식 확인 |
| `src/site/` | 화면의 React 컴포넌트, 고정 문구(`copy.ts`), 주소(`paths.ts`), 페이지마다의 제목과 설명(`head.ts`), `robots.txt`와 `sitemap.xml`의 글(`robots.ts`) |
| `src/site/fonts/` | 글꼴(BWC Sans)과 라이선스(OFL) |
| `src/site/styles/` | CSS. 색은 `colors.css`에만 적음 |
| `src/site/campus.json` | 연락처의 지도에 쓰는 자료(아래) |
| `src/site/behavior/` | 완성된 HTML에 붙는 동작(메뉴 표시, 페이지 사이의 움직임, 보던 자리, 테마, 논문 고르기, 구성원 팝업, 지도) |
| `src/layouts/`, `src/pages/` | 페이지의 틀과 주소 |
| `src/admin/` | 수정 화면(`/admin`). 방문자 화면과 스타일과 스크립트를 나누어 씀 |
| `supabase/` | 로컬 Supabase의 설정과 표, 권한(`migrations/`) |
| `tests/`, `tools/` | 테스트, 시안과 비교하는 도구, 지도의 자료를 만드는 도구, 공유용 그림을 만드는 도구, DB의 첫 내용을 만드는 도구, 반영된 내용을 받아 두는 도구 |

## 공유용 그림

메신저에 주소를 보내면 제목, 설명과 함께 나오는 그림입니다(1200×630, 언어마다 하나). `tools/share.mjs`가 `content/site.json`의 이름과 소속, `colors.css`의 색으로 그립니다. 이름이나 소속이 바뀌면 다시 만듭니다. 크롬이 필요합니다.

```
node tools/share.mjs
```

## 연구실 소개

2026-12-31 사용자 요청으로 글을 모두 비웠습니다(주요 연구 방향은 홈의 연구 분야와 겹침). 글이 하나도 없으면 이 부분과 메뉴의 "연구실 소개"가 함께 나오지 않고, 수정 화면의 연구실 소개에서 하나라도 적으면 다시 나옵니다. 비어 있는 동안 검색 결과의 설명에는 설립 목적 대신 연구실의 이름과 연구 주제가 들어갑니다.

## 저서

연구 실적의 논문 아래에 저서가 나옵니다. 지도교수의 주요 활동에서 종류가 저서인 것을 그대로 쓰므로 거기서 고칩니다. 순서는 연도와 상관없이 나중에 적은 것이 먼저입니다. 하나도 없으면 나오지 않습니다. 시안에는 없는 부분입니다.

## 영상

연구 실적의 바로 아래에 연구실의 유튜브 영상이 나옵니다(연구 시연, 종합설계, 교재 실습). 수정 화면의 연구실 소개에서 넣고, 유튜브의 영상 하나를 가리키는 주소만 받습니다. 채널, 재생목록, 다른 사이트의 주소를 적은 줄은 화면에 나오지 않습니다. 영상이 하나도 없으면 이 부분 전체가 나오지 않습니다.

메뉴에는 없지만 주소는 있습니다(`/ko#videos`, `/#videos`). 시안에는 없는 부분입니다. 시안의 내용에는 영상이 없어서 `npm run compare`에는 나오지 않습니다.

카드를 누르면 유튜브로 가고, 사이트 안에서는 재생하지 않습니다. 정지 화면은 저장소에 두지 않고 방문자의 브라우저가 유튜브(`i.ytimg.com`)에서 받습니다.

논문에도 영상을 달 수 있습니다. 수정 화면의 논문에서 영상 주소를 적으면 논문 목록의 그 논문 옆에 "영상" 링크가 나옵니다(코드가 있으면 코드의 옆). 받는 주소는 위와 같습니다. 이 링크도 시안에는 없습니다.

## 지도

연락처의 지도는 `content/contact.json`의 `map`에 적은 자리(위도, 경도, 이름)를 표시합니다. 자리 대신 그림(`{ "src": … }`)이나 `"wanted"`(빈 자리)를 적을 수 있고, 지우면 지도 없이 나옵니다. 지도를 그리는 코드와 자료는 모두 이 사이트의 파일이며, 방문자가 연락처에 가까워질 때 받습니다.

자료(`src/site/campus.json`)는 `tools/campus.mjs`가 만듭니다. 건물이나 길이 바뀌면 다시 만듭니다. 지금 것은 2026-12-28의 자료입니다. 지도의 범위는 `src/lab/campus.ts`의 `RANGE`에 있습니다.

```
node tools/campus.mjs                                                   # 받아서
node tools/campus.mjs <osm.json>… <campus-map.do> <영문 campus-map.do>    # 받아 둔 파일로
```

| 쓰는 것 | 출처 | 라이선스 |
|---|---|---|
| 건물, 길, 물, 숲, 주차장, 정류장, 역 | [OpenStreetMap](https://www.openstreetmap.org/copyright) 기여자 | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `campus.json`도 같음 |
| 건물의 번호와 이름, 문 | 영남대학교 캠퍼스맵([한국어](https://www.yu.ac.kr/main/intro/campus-map.do), [영어](https://www.yu.ac.kr/english/about/campus-map.do)) | |
| 아이콘(`tools/maki.mjs`) | [Maki](https://github.com/mapbox/maki) 8.2.0 | CC0 1.0 |
| 지도를 움직이는 코드 | [Leaflet](https://leafletjs.com) 1.9.4 | BSD-2-Clause |
