import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeRoute } from '@vercel/analytics';
import { load } from '../src/lab/load.ts';
import { pagesOf } from '../src/lab/pages.ts';
import { counter, viewOf } from '../src/site/behavior/count.ts';
import { paths } from '../src/site/paths.ts';

/** 차례로 나온 화면에서 센 것. 처음 것은 문서를 열 때 <Analytics />가 센다. 'a < b'는 b 위에 뜬 팝업 a */
const counted = (...seen: string[]) => {
  const counts = counter(), its = seen.map((s) => s.split(' < ') as [string, string?]);
  return its.filter(([path, under = path]) => counts(path, under)).map(([path]) => path).slice(1);
};

test('페이지가 바뀔 때마다 센다. 뒤로 가서 다시 나온 것과 다른 언어도 센다', () => {
  assert.deepEqual(counted('/ko', '/ko/research/a', '/ko/research/b', '/ko', '/', '/ko'), ['/ko/research/a', '/ko/research/b', '/ko', '/', '/ko']);
});

test('경로가 그대로이면 세지 않는다', () => {
  assert.deepEqual(counted('/', '/', '/publications', '/publications', '/members/a < /', '/members/a < /'), ['/publications', '/members/a']);
});

test('팝업을 닫아 아래에 그대로 있던 페이지로 돌아온 것은 세지 않고, 같은 사람을 다시 열면 센다', () => {
  assert.deepEqual(counted('/', '/members/a < /', '/', '/members/a < /', '/members/b < /', '/'), ['/members/a', '/members/a', '/members/b']);
});

test('아래의 페이지를 아직 세지 않았으면 팝업을 닫을 때 한 번 센다', () => {
  assert.deepEqual(counted('/ko/members/a < /ko', '/ko', '/ko/members/a < /ko', '/ko'), ['/ko', '/ko/members/a']); // 구성원의 주소로 열었다
  assert.deepEqual(counted('/', '/research/a', '/members/a < /', '/'), ['/research/a', '/members/a', '/']); // 다른 페이지에서 팝업이 떠 있던 항목으로 갔다
  assert.deepEqual(counted('/', '/research/a', '/members/a < /', '/research/a'), ['/research/a', '/members/a', '/research/a']);
});

test('보내는 것은 그 주소를 새로 열었을 때 <Analytics />가 보내는 것과 같다', () => {
  for (const lang of ['en', 'ko'] as const) for (const page of pagesOf(load('content'))) {
    const path = paths.of(lang, page), built = path.replace(/\/?$/, '/'), params: Record<string, string> = path === '/' ? {} : { path: path.slice(1) }; // pages/[...path].astro
    assert.deepEqual(viewOf(path), { route: computeRoute(built, params), path: built });
  }
  assert.deepEqual([viewOf('/'), viewOf('/ko/members/a')], [{ route: '/', path: '/' }, { route: '/[path]/', path: '/ko/members/a/' }]);
});
