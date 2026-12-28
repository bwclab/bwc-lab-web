# BWC Lab 홈페이지

영남대학교 무선통신 연구실 홈페이지. Astro가 빌드할 때 모든 페이지를 HTML로 만듭니다. 방문자는 미리 만든 HTML을 받습니다. 초기 설정과 화면 동작에 필요한 스크립트는 HTML에 들어 있습니다.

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

배포에 맞추는 환경 변수는 둘이고, 빌드할 때 읽습니다. 주지 않아도 빌드됩니다.

| 환경 변수 | 주면 | 주지 않으면 |
|---|---|---|
| `SITE_URL` | 사이트의 주소(`https://example.org`). 페이지마다 `<head>`에 `canonical`, `og:url`, 다른 언어의 주소(`hreflang`), 공유용 그림(`og:image`)이 들어가고, `robots.txt`와 `sitemap.xml`을 만듦 | Vercel에서는 대표 주소(`VERCEL_PROJECT_PRODUCTION_URL`)를 씀. 그것도 없으면 왼쪽의 것이 모두 빠짐 |
| `SITE_NOINDEX` | 값이 있으면(무엇이든) 검색에 나오지 않게 함. 404를 뺀 모든 페이지에 `noindex`가 들어가고, `robots.txt`와 `sitemap.xml`은 만들지 않음 | 검색에 나옴 |

`dist/_astro/`의 파일(스타일시트, 글꼴, 나중에 받는 스크립트와 자료)은 이름에 내용의 해시가 있어 오래 캐시해도 됩니다.

없는 주소에는 정적 호스팅이 `dist/404.html`을 돌려줍니다. 이 파일 하나에 두 언어의 화면이 있고, 주소가 `/ko`이거나 `/ko/`로 시작하면 한국어가 나옵니다. `npm run preview`에서도 볼 수 있습니다.

`npm run compare`와 `npm run film`에는 크롬과 `bwc-lab-handoff/` 폴더(저장소에 없음)가 필요합니다. 고를 수 있는 것은 `npm run compare -- --help`로 봅니다. 둘 다 시안의 내용으로 빌드한 `dist/`와 비교합니다. `content/`의 내용으로 다시 빌드하려면 `CONTENT` 없이 빌드합니다.

```
CONTENT=bwc-lab-handoff/site/content npm run build
```

```
npm run compare -- --scope "#home" --langs ko --themes light,dark --widths 390,1440
npm run compare -- --page members/m03 --widths 390x844,1440x900
```

구성원의 팝업은 창에 붙어 있으므로 페이지 전체가 아니라 창에 보이는 것을 비교합니다. 다른 페이지도 그렇게 하려면 `--window`를 붙입니다.

`npm run film`은 두 쪽에서 같은 것을 누르고 움직임을 같은 시각에 멈춰 찍습니다. 정해 둔 경우는 `--cases`로 고르고, 다른 것은 `--press`에 누를 차례대로 적습니다.

```
npm run film -- --cases open,back --langs ko --themes light --widths 390x844,1440
npm run film -- --press "#to-all > .back"
```

## 배포

사이트의 주소는 https://bwclab.vercel.app 입니다. 이 저장소의 `main`에 푸시하면 Vercel의 프로젝트 `bwclab`이 `npm run build`로 만들어 내보내고, 1분이 걸리지 않습니다. 다른 브랜치를 푸시하면 미리보기 주소가 따로 생기고, Vercel에 로그인해야 열립니다.

Vercel의 설정은 Framework Preset이 Astro, Node가 24.x이고, 환경 변수는 없습니다(사이트의 주소는 대표 주소에서 읽음).

잘못된 배포는 Vercel의 프로젝트 화면(Overview)의 Production Deployment에서 Instant Rollback으로 되돌립니다. 무료 플랜은 바로 앞의 배포로만 되돌릴 수 있습니다. 되돌린 뒤에는 `main`에 푸시해도 사이트에 나오지 않으므로, 고친 배포를 같은 자리의 Manage에서 골라 다시 내보냅니다.

## 폴더

| 위치 | 내용 |
|---|---|
| `content/` | 사이트의 내용(JSON 8개) |
| `public/` | 그림(`content/images/`), 논문의 코드 파일(`content/code/`), 탭의 아이콘(`favicon.svg`, `favicon.ico`)과 휴대폰 홈 화면의 아이콘(`apple-touch-icon.png`). 아이콘의 글자는 BWC Sans의 윤곽. 공유용 그림(`share-en.png`, `share-ko.png`, 아래) |
| `src/lab/` | 내용의 타입, 읽기, 정리, 길이와 형식 확인 |
| `src/site/` | 화면의 React 컴포넌트, 고정 문구(`copy.ts`), 주소(`paths.ts`), 페이지마다의 제목과 설명(`head.ts`), `robots.txt`와 `sitemap.xml`의 글(`robots.ts`) |
| `src/site/fonts/` | 글꼴(BWC Sans)과 라이선스(OFL) |
| `src/site/styles/` | CSS. 색은 `colors.css`에만 적음 |
| `src/site/campus.json` | 연락처의 지도에 쓰는 자료(아래) |
| `src/site/behavior/` | 완성된 HTML에 붙는 동작(메뉴 표시, 페이지 사이의 움직임, 보던 자리, 테마, 논문 고르기, 구성원 팝업, 지도) |
| `src/layouts/`, `src/pages/` | 페이지의 틀과 주소 |
| `tests/`, `tools/` | 테스트, 시안과 비교하는 도구, 지도의 자료를 만드는 도구, 공유용 그림을 만드는 도구 |

## 공유용 그림

메신저에 주소를 보내면 제목, 설명과 함께 나오는 그림입니다(1200×630, 언어마다 하나). `tools/share.mjs`가 `content/site.json`의 이름과 소속, `colors.css`의 색으로 그립니다. 이름이나 소속이 바뀌면 다시 만듭니다. 크롬이 필요합니다.

```
node tools/share.mjs
```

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
