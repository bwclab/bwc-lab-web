import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entries, listOf, newest, pair, prepare, profiles, when } from '../src/lab/prepare.ts';
import type { RawContent } from '../src/lab/types.ts';
import { WRONG } from './wrong.ts';

const empty: RawContent = { site: {}, topics: [], papers: [], members: [] };
const lab = (some: Partial<RawContent>) => prepare({ ...empty, ...some });

test('한 언어만 있는 글은 두 언어에서 같이 쓴다', () => {
  assert.deepEqual(pair({ en: 'Name', ko: '' }), ['Name', 'Name']);
  assert.deepEqual(pair({ ko: ' 이름 ' }), ['이름', '이름']);
  assert.deepEqual(pair('Both'), ['Both', 'Both']);
  assert.deepEqual(pair({ en: 'a', ko: '가' }), ['a', '가']);
});

test('비운 항목은 빠진다', () => {
  for (const v of [null, undefined, '', '  ', {}, { en: '', ko: ' ' }]) assert.equal(pair(v), null);
  const { site, professor, about, videos, recruitment, contact, members, topics, papers } = lab({});
  assert.deepEqual([site.name, site.logo, site.areas], [['', ''], null, []]);
  assert.deepEqual([professor.name, professor.email, professor.photo, professor.education], [null, '', null, []]);
  assert.deepEqual(about, { purpose: undefined, vision: undefined, goals: [], directions: [] });
  assert.deepEqual(recruitment, { positions: [], environment: [], support: [], apply: [] });
  assert.deepEqual([contact.address, contact.phone, contact.map, contact.links], [undefined, null, null, []]);
  assert.deepEqual([videos, members, topics, papers], [[], [], [], []]);
  const some = lab({ about: { goals: [null, {}, { text: '설명만' }, { what: '목표', text: '설명' }] }, topics: [{ id: 'x' }, { id: 'y', name: 'Y', parts: [null, 'a', ''] }] });
  assert.deepEqual(some.about.goals.map(({ i, what, text }) => [i, what[1], text?.[1]]), [[2, '설명만', undefined], [3, '목표', '설명']]);
  assert.deepEqual(some.topics.map((t) => [t.id, t.full[0], t.line, t.parts.length, t.background]), [['y', 'Y', undefined, 1, null]]);
});

test('영상은 종류의 순서대로, 유튜브의 영상을 가리키는 줄만 나온다', () => {
  const its = (about: object) => lab({ about }).videos, id = 'aB3_-xYz901', url = 'https://youtu.be/' + id;
  assert.deepEqual(its({ exercises: [{ what: 'c', url }], demos: [{ what: { en: 'a', ko: '가' }, text: '설명', url }], capstones: [{ what: 'b' }] }), [
    { id: 'demos', name: ['Research demonstrations', '연구 시연'], videos: [{ i: 0, what: ['a', '가'], text: ['설명', '설명'], still: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, link: url }] },
    { id: 'exercises', name: ['Textbook labs', '교재 실습'], videos: [{ i: 0, what: ['c', 'c'], text: null, still: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, link: url }] },
  ]);
  const [one] = its({ capstones: [null, {}, { what: 'no address' }, { text: '설명만', url }, { what: 'x', url: 'https://example.org/' + id }, { url }] });
  assert.deepEqual(one?.videos.map(({ i, what, text }) => [i, what[1], text]), [[3, '설명만', null], [5, 'YouTube', null]]);
  for (const none of [{}, { demos: null, capstones: [], exercises: [null, { url: '' }] }]) assert.deepEqual(its(none), []);
  // 영상 하나로 끝나지 않는 주소
  const more: unknown[] = [`https://www.youtube.com/shorts/${id}/../..`, `https://www.youtube.com/shorts/${id}/more`, `https://www.youtube.com/live/${id}/more`, `${url}/more`, `${url}&t=30`, ...[`v=${id}/more`, `v=${id}?t=30`, `v=${id}%2Fmore`, `V=${id}`, `%76=Zz9_-Yx8765&v=${id}`, `v&v=${id}`, `%76=bad&v=${id}`, `v=${id}&v=Zz9_-Yx8765`, `v=${id}&%76=Zz9_-Yx8765`, `v=${id}&v`].map((q) => 'https://www.youtube.com/watch?' + q), `https://www.youtube.com\\watch?v=${id}`, `${url}?si=\ud800`, { ko: url }, [url], 5, { toString: null }];
  assert.deepEqual(its({ demos: more.map((url) => ({ what: 'x', url })) }), []);
});

test('영상의 링크는 적은 주소 그대로다', () => {
  const link = (url: string) => lab({ about: { demos: [{ url }] } }).videos[0]?.videos[0]?.link, id = 'aB3_-xYz901';
  for (const u of [`https://www.youtube.com/watch?v=${id}&list=PL0&t=90s`, `http://m.youtube.com/watch?v=${id}`, `https://youtu.be/${id}?si=Ab%20c`]) assert.equal(link(u), u);
  assert.equal(link(` youtu.be/${id}?t=90 `), `https://youtu.be/${id}?t=90`);
  assert.equal(link(`https://youtu.be/${id}?a="><b>`), `https://youtu.be/${id}?a=%22%3E%3Cb%3E`);
});

test('로고와 그림', () => {
  const file = { src: '/a.svg', w: 10, h: 5 };
  assert.deepEqual(lab({ site: { logo: { ko: file } } }).site.logo, [{ ...file, dark: '' }, { ...file, dark: '' }]);
  assert.equal(lab({ site: { logo: { ko: 'wanted' } } }).site.logo, 'wanted');
  assert.deepEqual(lab({ contact: { map: { src: '/m.png' } } }).contact.map, { src: '/m.png', alt: ['', ''] });
});

test('빈 줄에서 문단이 나뉘고, 한 줄에 하나씩 적은 글은 목록이 된다', () => {
  assert.deepEqual(lab({ topics: [{ id: 'a', name: 'A', background: 'one\nline\n\n\n two ' }] }).topics[0]?.background?.[0], ['one line', 'two']);
  assert.deepEqual(lab({ recruitment: { positions: [{ text: 'a\n\n b \n' }] } }).recruitment.positions[0]?.needs, [['a', 'b'], ['a', 'b']]);
});

test('논문은 최신 연도부터, 같은 해에서는 나중에 적은 것이 먼저, 연도가 없으면 맨 앞', () => {
  const list = entries([{ id: 'a', title: 'A', year: 2020 }, { id: 'b', title: 'B', year: 2024 }, { id: 'c', title: 'C', year: 2020 }, { id: 'd', title: 'D' }, { id: 'e', title: 'E', year: '2024' }]);
  assert.deepEqual(list.map((p) => p.id), ['d', 'e', 'b', 'c', 'a']);
});

test('권, 호, 쪽의 표기', () => {
  const place = (p: object) => entries([{ title: 'T', ...p }])[0]?.place?.replaceAll('\u00a0', ' ');
  assert.equal(place({ volume: '25', issue: '2', pages: '617-621' }), 'vol. 25, no. 2, pp. 617–621');
  assert.equal(place({ volume: 9, pages: '617 ~ 621' }), 'vol. 9, pp. 617–621');
  assert.equal(place({ kind: 'intl-journal', pages: '1234' }), 'Art. no. 1234');
  assert.equal(place({ kind: 'intl-conf', pages: '308' }), 'p. 308');
  assert.equal(place({}), undefined);
  assert.match(entries([{ title: 'T', volume: 1 }])[0]!.place!, /^vol\.\u00a01$/); // 줄이 바뀔 때 나뉘지 않는 공백
});

test('논문의 링크와 목록에 나오지 않는 것', () => {
  const [a, b] = entries([{ title: 'T', url: 'http://www.example.org/x?a=가' }, { title: { en: 'Same', ko: 'Same' }, doi: '10.1/a b' }]).reverse();
  assert.deepEqual([a?.link, a?.label], ['http://www.example.org/x?a=%EA%B0%80', 'example.org']);
  assert.deepEqual([b?.link, b?.label, b?.title], ['https://doi.org/10.1/a%20b', '10.1/a b', 'Same']);
  const { papers, topics } = lab({ topics: [{ id: 't', name: 'T' }], papers: [{ id: 'c', kind: 'code', title: 'Code', topics: ['t'] }, { id: 'n', title: '' }, { id: 'p', title: 'P' }] });
  assert.deepEqual([papers.map((p) => p.id), topics[0]?.codes.map((c) => c.id)], [['p'], ['c']]);
});

test('논문의 코드는 다른 사이트의 주소이거나 이 사이트에 올려 둔 파일', () => {
  const code = (v: string) => entries([{ title: 'T', code: v }])[0]?.code;
  assert.deepEqual(['https://example.org/a b.zip', '/content/code/a.zip', '/content/code/가 b.zip'].map(code), ['https://example.org/a%20b.zip', '/content/code/a.zip', '/content/code/%EA%B0%80%20b.zip']);
  for (const v of WRONG) assert.equal(code(v), undefined, v);
});

test('논문의 영상은 유튜브의 영상 하나를 가리키는 주소일 때만 링크가 된다', () => {
  const video = (v: unknown) => entries([{ title: 'T', video: v as string }])[0]!.video, id = 'aB3_-xYz901', url = 'https://www.youtube.com/watch?v=' + id;
  assert.deepEqual([url, ` youtu.be/${id}?t=90 `].map(video), [url, `https://youtu.be/${id}?t=90`]);
  for (const v of [undefined, null, 'https://www.youtube.com/@name', url + '/more', 'https://example.org/' + id, { ko: url }, [url], 5, { toString: null }, ...WRONG]) assert.equal(video(v), undefined, JSON.stringify(v));
});

test('전화번호는 한국어 화면에 국내, 영어 화면에 해외에서 거는 번호로 나온다', () => {
  const phone = (v: string) => lab({ contact: { phone: v } }).contact.phone;
  for (const v of ['053-810-3516', '(053) 810 3516', '0538103516', '+82 53 810 3516']) assert.deepEqual(phone(v), { shown: ['+82-53-810-3516', '053-810-3516'], to: 'tel:+82538103516' });
  assert.deepEqual(phone('02-123-4567')?.shown, ['+82-2-123-4567', '02-123-4567']);
  assert.deepEqual(phone('내선 12'), { shown: ['내선 12', '내선 12'], to: null });
});

test('길 이름과 번호, 이메일', () => {
  const { contact, recruitment } = lab({ professor: { email: 'a@example.org' }, contact: { address: { en: '280 Daehak-ro, X', ko: '대학로 280 X' } }, recruitment: { apply: [{ what: 'x' }, { email: 'c@example.org' }] } });
  assert.deepEqual(contact.address, ['280\u00a0Daehak-ro, X', '대학로\u00a0280 X']);
  assert.deepEqual([contact.email, ...recruitment.apply.map((a) => a.email)], ['a@example.org', 'a@example.org', 'c@example.org']);
});

test('다른 언어의 이름은 두 이름을 다 적었을 때만 있다', () => {
  const person = (name: object) => lab({ members: [{ id: 'a', course: 'ms', name }] }).members[0]?.people[0];
  assert.deepEqual([person({ en: 'A', ko: '가' })?.also, person({ en: 'A' })?.also], [['가', 'A'], null]);
});

test('구성원은 과정의 순서대로, 사람이 있는 명단만', () => {
  const member = (id: string, course: string) => ({ id, course, name: id });
  const { members } = lab({ members: [member('a', 'undergraduate'), member('b', 'ms-phd'), member('c', 'phd'), member('d', 'gone'), { id: 'e', course: 'ms' }] });
  assert.deepEqual(members.map((l) => [l.id, l.people.map((m) => m.id)]), [['phd', ['b', 'c']], ['undergraduate', ['a', 'd']]]);
  assert.equal(members[0]?.people[0]?.course[1], '석박사통합과정');
  assert.equal(listOf({ id: 'x', course: 'bs-ms' }), 'ms');
});

test('졸업생의 명단은 맨 끝에 서고, 과정을 모르는 사람은 학부연구생에 남는다', () => {
  const { members } = lab({ members: [{ id: 'a', course: 'alumni', name: 'a' }, { id: 'b', course: 'gone', name: 'b' }, { id: 'c', name: 'c' }, { id: 'd', course: 'phd', name: 'd' }] });
  assert.deepEqual(members.map((l) => [l.id, l.people.map((m) => m.id)]), [['phd', ['d']], ['undergraduate', ['b', 'c']], ['alumni', ['a']]]);
  assert.deepEqual(members[2]?.name, ['Alumni', '졸업생']);
  assert.deepEqual(members[1]?.people.map((m) => m.course[1]), ['학부연구생', '학부연구생']);
});

test('이전 구성원의 명단은 현재 구성원의 뒤에 서고, 같은 직위도 명단이 따로 있다', () => {
  const { members } = lab({ members: ['alumni', 'former-postdoc', 'postdoc', 'former-research-professor', 'research-professor', 'undergraduate'].map((course) => ({ id: course, course, name: course })) });
  assert.deepEqual(members.map((l) => [l.id, l.former, l.name[1]]), [
    ['research-professor', false, '연구교수'], ['postdoc', false, '박사후연구원'], ['undergraduate', false, '학부연구생'],
    ['former-research-professor', true, '연구교수'], ['former-postdoc', true, '박사후연구원'], ['alumni', true, '졸업생'],
  ]);
});

test('학위는 졸업생에게만, 소속은 이전 구성원에게만 있고, 모르는 학위는 빠진다', () => {
  const its = (some: object) => { const [m] = lab({ members: [{ id: 'a', name: 'a', course: 'alumni', ...some }] }).members[0]!.people; return [m?.degree, m?.affiliation]; };
  assert.deepEqual(its({ degree: 'ms', affiliation: { en: 'Example Co.', ko: '보기전자' } }), [['MS', '석사'], ['Example Co.', '보기전자']]);
  assert.deepEqual(its({ degree: 'phd', affiliation: { en: '', ko: ' 보기전자 ' } }), [['PhD', '박사'], ['보기전자', '보기전자']]);
  for (const none of [{}, { degree: '', affiliation: { en: '', ko: '' } }, { degree: null, affiliation: null }, { degree: 'gone' }, { course: 'phd', degree: 'ms', affiliation: '보기전자' }]) assert.deepEqual(its(none), [undefined, undefined]);
  assert.deepEqual(its({ course: 'former-postdoc', degree: 'phd', affiliation: '보기전자' }), [undefined, ['보기전자', '보기전자']]);
});

test('구성원의 링크는 사이트를 알아보고 정해진 순서로 놓인다', () => {
  const its = (list: unknown[]) => profiles(list).map((l) => [l.mark, l.name[0], l.spelled]);
  assert.deepEqual(its(['github.com/a', 'https://scholar.google.co.kr/citations?user=x', 'https://a.example.org', 'https://b.tistory.com/']), [
    ['home', 'Homepage', false], ['scholar', 'Google Scholar', false], ['github', 'GitHub', false], ['tistory', 'Tistory', false],
  ]);
  assert.deepEqual(its(['https://a.org', 'https://www.b.org/x', 'https://ieeexplore.ieee.org/author/1']), [['home', 'a.org', true], ['home', 'b.org', true], ['', 'IEEE Xplore', true]]);
  assert.deepEqual(its(['https://notgithub.com', null, 5, 'javascript:alert(1)', 'not an address']), [['home', 'Homepage', false]]);
  assert.equal(profiles(['github.com/a', 'https://github.com/a']).length, 1);
});

test('지도교수의 연도: 최근 것부터, 끝이 없으면 지금까지, 연도가 없으면 맨 뒤', () => {
  assert.deepEqual(newest([{ year: 2001 }, {}, { from: 1999, to: 2003 }, { from: 2003 }, { from: 2005 }, { year: 2001 }]), [4, 3, 2, 5, 0, 1]);
  assert.deepEqual([when({ from: 2000, to: 2003 }), when({ from: 2003 }), when({ year: 2016 }), when({})], [['2000–2003', '2000–2003'], ['2003–present', '2003–현재'], ['2016', '2016'], ['', '']]);
});

test('위험한 글자는 글자 그대로 두고, 웹 주소가 아닌 링크는 버린다', () => {
  const raw = '<script>x</script> & "q" {{ lang }}';
  const { site, professor, contact } = lab({ site: { name: raw }, professor: { career: [{ what: raw, url: 'javascript:alert(1)' }] }, contact: { links: [{ what: 'x', url: 'javascript:alert(1)' }, { url: 'https://example.org/"><b>' }] } });
  assert.deepEqual(site.name, [raw, raw]); // HTML로 바꾸는 것은 React가 한다
  assert.deepEqual([professor.career[0]?.what[0], professor.career[0]?.link], [raw, '']);
  assert.deepEqual(contact.links, [{ i: 1, name: ['example.org', 'example.org'], to: ['https://example.org/%22%3E%3Cb%3E', 'https://example.org/%22%3E%3Cb%3E'] }]);
});
