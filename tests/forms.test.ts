// 수정 화면의 입력 칸이 보이고 읽는 것. 화면은 그리지 않는다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amount, both, clipRow, courseName, crew, finder, inOne, isCode, lacking, linkIn, notVideo, notWeb, paperName, personName, placeIn, pointOf, reels, source, spelled, swapped, wrongLink, wrongPoint, yearIn } from '../src/admin/forms/values.ts';
import { name } from '../src/admin/names.ts';
import { START } from '../src/site/behavior/library.js';

test('페이지의 한 곳을 부르는 이름', () => {
  const names: [string, string | undefined][] = [
    ['site/name', '연구실 이름'], ['site/school', '소속'], ['site/logo', '학교 로고'],
    ['topic/a/name', '짧은 이름'], ['topic/a/figure', '개념도'], ['topic/a/papers', '관련 논문'], ['topic/a', undefined],
    ['paper/a', '논문'], ['paper/a/title', '논문'], ['members', '구성원 명단'], ['members/phd', '구성원 명단'],
    ['member/a', '구성원'], ['member/a/all', '구성원'], ['member/a/department', '학과'], ['member/a/degree', '학위'], ['member/a/affiliation', '소속'],
    ['professor/career/2', '경력'], ['about/goals/0/text', '연구 목표'], ['about/demos', '연구 시연 영상'], ['about/capstones/3', '종합설계 영상'], ['about/exercises/0/url', '교재 실습 영상'],
    ['recruitment/apply/0', '지원 방법'], ['recruitment/apply/0/until', '기한'], ['recruitment/positions/1/what', '모집 대상 및 지원 자격'],
    ['contact/map', '지도'], ['contact/map/name', '지도'], ['contact/links/0', '지도 링크'], ['', undefined],
  ];
  for (const [path, its] of names) assert.equal(name(path), its, path);
});

test('글 하나는 그 글의 언어의 칸에 선다', () => {
  assert.deepEqual(both('A title'), { en: 'A title' });
  assert.deepEqual(both('OTFS 변조'), { ko: 'OTFS 변조' });
  assert.deepEqual(both(2024 as unknown as string), { en: '2024' });
  const two = { en: 'A', ko: '가' };
  assert.equal(both(two), two);
  assert.deepEqual([both(null), both(undefined)], [{}, {}]);
  // 다른 언어를 더해도 먼저 있던 글이 남는다
  assert.deepEqual({ ...both('A title'), ko: '제목' }, { en: 'A title', ko: '제목' });
});

test('목록에 나올 글', () => {
  assert.equal(inOne({ ko: '이력서\n\n 성적표 ', en: 'CV' }), '이력서, 성적표');
  assert.equal(inOne(null), '');
  assert.deepEqual([notWeb(''), notWeb('https://example.org'), notWeb('example.org')], ['', '', 'https://로 시작합니다.']);
  const list = ['a', 'b', 'c'];
  assert.deepEqual([swapped(list, 0, 1), swapped(list, 2, 1), list], [['b', 'a', 'c'], ['a', 'c', 'b'], ['a', 'b', 'c']]);
});

test('지도의 자리를 읽는다', () => {
  const at = { lat: 35.830621, lng: 128.754471 };
  for (const text of ['35.830621, 128.754471', '35.830621,128.754471', ' 35.830621  128.754471 ', '(35.830621, 128.754471)', ' ( 35.830621 , 128.754471 ) ', '+35.830621, +128.754471']) assert.deepEqual(pointOf(text), at, text);
  assert.deepEqual(pointOf('-35, 128.'), { lat: -35, lng: 128 });
  for (const text of ['', '35.83', '35.83,', '35.83, 128.75, 3', '북위 35.83, 동경 128.75', '35,83, 128,75', 'https://example.org/@35.83,128.75', '(35.83, 128.75', '35.83, 128.75)', '((35.83, 128.75))', '()', `${'1'.repeat(310)}, 128.76`, `35.83, -${'9'.repeat(400)}`]) {
    assert.equal(pointOf(text), null, text);
    if (text) assert.equal(wrongPoint(text), '위도와 경도를 쉼표로 구분합니다.', text);
  }
  assert.deepEqual([wrongPoint(''), wrongPoint('  '), wrongPoint('35.830621, 128.754471')], ['', '', '']);
  assert.equal(wrongPoint('35.83'), '위도와 경도를 쉼표로 구분합니다.');
  // 위도와 경도를 바꾸어 적은 것도 범위 밖이다
  for (const text of ['128.754471, 35.830621', '37.5665, 126.978']) assert.equal(wrongPoint(text), '지도 범위를 벗어났습니다.', text);
});

test('지도 칸에 보일 것', () => {
  const place = { lat: 35.830621, lng: 128.754471, name: { ko: '가나관', en: 'Gana Hall' } };
  assert.equal(placeIn(place), place);
  assert.equal(spelled(place), '35.830621, 128.754471');
  assert.deepEqual(pointOf(spelled(place)), { lat: place.lat, lng: place.lng });
  for (const none of [null, undefined, 'wanted' as const, { src: 'images/map.png' }]) assert.deepEqual(placeIn(none), {});
  assert.deepEqual([spelled({}), spelled({ lat: 35.8, lng: null }), spelled({ lat: 0, lng: 0 })], ['', '', '0, 0']);
});

test('논문의 주소 칸은 DOI와 주소를 나눈다', () => {
  const doi = '10.1000/xyz.2026.1';
  for (const text of [doi, ` ${doi} `, `https://doi.org/${doi}`, `http://dx.doi.org/${doi}`, `doi.org/${doi}`, `doi:${doi}`, `DOI: ${doi}`]) assert.deepEqual(linkIn(text), { doi, url: '' }, text);
  assert.deepEqual(linkIn('https://example.org/paper.pdf'), { doi: '', url: 'https://example.org/paper.pdf' });
  assert.deepEqual(linkIn('  '), { doi: '', url: '' });
  for (const text of ['', doi, 'https://example.org/p']) assert.equal(wrongLink(text), '', text);
  for (const text of ['1000/xyz', '10.1000', 'example.org/p', 'https://']) assert.match(wrongLink(text), /^10\. 또는 https/, text);
});

test('논문의 코드는 주소이거나 이 사이트에 올려 둔 파일이다', () => {
  for (const text of ['https://example.org/code', 'content/code/Some_File.zip', '/content/code/Some_File.zip']) assert.ok(isCode(text), text);
  for (const text of ['example.org/code', 'content/code/', 'content/code/a/b.zip', 'content/images/a.zip', 'code/a.zip']) assert.ok(!isCode(text), text);
});

test('논문의 이름과 수', () => {
  assert.deepEqual([paperName({ title: { en: 'A', ko: '가' } }), paperName({ title: 'A' }), paperName({ title: '' })], ['가', 'A', '제목 없는 논문']);
  assert.deepEqual([source({ venue: 'Journal', year: 2024 }), source({ venue: 'Journal', year: null }), source({})], ['Journal, 2024', 'Journal', '']);
  const paper = { kind: 'intl-journal' }, code = { kind: 'code' };
  assert.deepEqual([amount([]), amount([paper, paper]), amount([paper, code])], ['0편', '2편', '1편, 코드 1개']);
});

test('영상의 수는 있는 종류만 적는다', () => {
  const some = (n: number) => Array(n).fill({});
  assert.deepEqual([reels({}), reels({ demos: [], capstones: null }), reels({ exercises: some(3), demos: some(2) }), reels({ demos: some(2), capstones: some(4), exercises: some(3) })], ['', '', '연구 시연 2, 교재 실습 3', '연구 시연 2, 종합설계 4, 교재 실습 3']);
});

test('영상의 접힌 줄과 주소 칸의 안내', () => {
  const id = 'aB3_-xYz901', short = 'youtu.be/' + id, url = 'https://' + short, wrong = 'youtube.com/watch?v=123', wait = '유튜브 주소 필요', what = { ko: '제목', en: 'Title' }, text = { ko: '', en: 'Text' };
  for (const on of [url, short]) assert.deepEqual([{ what, text }, { what }, { text }, {}, { what: { ko: ' ', en: '' } }].map((r) => clipRow({ ...r, url: on })), [['제목', 'Text'], ['제목', ''], ['Text', ''], ['YouTube', ''], ['YouTube', '']], on);
  for (const off of [undefined, null, '', wrong]) assert.deepEqual([{ what, text }, { what }, { text }, {}].map((r) => clipRow({ ...r, url: off })), [['제목', wait], ['제목', wait], ['Text', wait], [off || '', wait]], String(off));
  for (const bad of [{ ko: url }, [url], 5, { toString: null }, '  ']) assert.deepEqual([{ what, text }, {}].map((r) => clipRow({ ...r, url: bad as unknown as string })), [['제목', wait], ['', wait]], JSON.stringify(bad));
  assert.deepEqual(['', '  ', short, url, { ko: url }, [url], 5, { toString: null }].map(notVideo), Array(8).fill(''));
  for (const u of [wrong, 'abc', url + '/more']) assert.equal(notVideo(u), '유튜브 영상 주소가 아닙니다.', u);
});

test('논문 목록의 줄은 비어 있지 않다', () => {
  const papers = [
    { id: 'a', kind: 'dom-journal', year: 2024, title: { ko: '  ', en: 'An English title' }, venue: { ko: '\t', en: 'A Journal' }, topics: ['t'] },
    { id: 'b', kind: 'dom-journal', year: 2024, title: { ko: ' ', en: '' }, venue: '' }, { id: 'c', kind: 'code', year: 2024, title: { ko: '한국어 제목', en: 'English' }, venue: { ko: '학술지', en: 'Journal' } },
  ];
  const look = finder(papers, (p) => (p.topics?.length ? ['주제 이름'] : [])), rows = (query: string) => look({ ...START, query }, () => {}, false).years.flatMap((y) => y.papers.map((p) => [p.id, p.title, p.venue]));
  assert.deepEqual(rows(''), [['c', '한국어 제목', '학술지'], ['b', '제목 없는 논문', ''], ['a', 'An English title', 'A Journal']]);
  assert.deepEqual([rows('주제 이름'), rows('코드'), rows('없는 글')].map((l) => l.map(([id]) => id).join()), ['a', 'c', '']);
});

test('연도는 네 자리를 다 적으면 저장할 수를 따른다', () => {
  for (const text of ['2', '20', '202', '000']) assert.deepEqual(yearIn(text), { text });
  assert.deepEqual(yearIn('2024'), { text: '2024', year: 2024 });
  assert.deepEqual(yearIn('20245년'), { text: '2024', year: 2024 });
  assert.deepEqual([yearIn('0000'), yearIn(''), yearIn('가')], Array(3).fill({ text: '', year: null }));
  assert.deepEqual(yearIn('0007'), { text: '7', year: 7 });
});

test('구성원의 명단과 빠진 것', () => {
  const people = [
    { id: 'a', name: '홍길동', course: 'ms-phd' }, { id: 'b', name: { ko: '', en: 'Jane Doe' }, course: 'ms' },
    { id: 'c', name: '', course: 'phd' }, { id: 'd', name: '성춘향', course: 'undergraduate' }, { id: 'e', name: '이몽룡', course: 'alumni' },
  ];
  // 통합과정과 연계과정은 다른 과정의 명단에 선다. 이름을 아직 적지 않은 사람도 나온다
  assert.deepEqual(crew(people).map((l) => [l.id, l.name, l.people.map((m) => m.id).join()]), [['phd', '박사과정', 'a,c'], ['ms', '석사과정', 'b'], ['undergraduate', '학부연구생', 'd'], ['alumni', '졸업생', 'e']]);
  assert.deepEqual(crew([]), []);
  assert.deepEqual(people.map(personName), ['홍길동', 'Jane Doe', '이름 없음', '성춘향', '이몽룡']);
  assert.deepEqual(['phd', 'ms-phd', 'bs-ms', 'postdoc', 'former-postdoc', 'none', undefined].map(courseName), ['박사과정', '석박사통합과정', '학석사연계과정', '박사후연구원', '전 박사후연구원', '과정 없음', '과정 없음']);
  // 큰 제목이 없는 수정 화면의 명단은 이름으로 현재와 이전을 가린다
  assert.deepEqual(crew([{ id: 'a', course: 'former-postdoc' }, { id: 'b', course: 'postdoc' }]).map((l) => [l.name, l.people.map((m) => m.id).join()]), [['박사후연구원', 'b'], ['전 박사후연구원', 'a']]);
  assert.equal(lacking({ id: 'a' }), '사진, 학과, 이메일');
  assert.equal(lacking({ id: 'a', photo: { src: 'images/a.png' }, department: { ko: '', en: '' }, email: 'member@example.org' }), '학과');
  assert.equal(lacking({ id: 'a', photo: { src: 'images/a.png' }, department: '정보통신공학과', email: 'member@example.org' }), '');
  assert.equal(lacking({ id: 'a', course: 'alumni' }), '사진, 학과, 학위, 소속, 이메일');
  assert.equal(lacking({ id: 'a', course: 'former-postdoc' }), '사진, 학과, 소속, 이메일');
  assert.equal(lacking({ id: 'a', course: 'alumni', degree: 'ms', affiliation: { ko: '', en: '' } }), '사진, 학과, 소속, 이메일');
});
