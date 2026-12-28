import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from '../src/lab/load.ts';
import { pagesOf, type Page } from '../src/lab/pages.ts';
import { robots, sitemap } from '../src/site/robots.ts';
import { addressOf } from '../src/site/title.ts';

const SITE = 'https://example.org';
const plain = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
/** 항목마다 [loc, en, ko, x-default] */
const read = (xml: string) => [...xml.matchAll(/<url>(.*?)<\/url>/gs)].map(([, its]) => [its!.match(/<loc>([^<]*)<\/loc>/)![1]!, ...['en', 'ko', 'x-default'].map((l) => its!.match(new RegExp(`hreflang="${l}" href="([^"<]*)"`))![1]!)].map(plain));

test('sitemap.xml: 모든 페이지의 두 언어가 한 번씩, 다른 언어의 주소와 함께', () => {
  const pages = pagesOf(load('content')), its = read(sitemap(SITE, pages));
  assert.deepEqual(its, (['en', 'ko'] as const).flatMap((lang) => pages.map((page) => [lang, 'en', 'ko', 'en'].map((l) => addressOf(SITE, l as 'en' | 'ko', page)))));
  assert.equal(new Set(its.map(([loc]) => loc)).size, pages.length * 2);
});

test('XML에서 뜻이 있는 글자와 한글이 든 id', () => {
  const page: Page = { view: 'topic', id: `a&b<c>"d"'e'-전파` }, xml = sitemap(SITE, [page]);
  assert.deepEqual(read(xml).map(([loc]) => loc), [addressOf(SITE, 'en', page), addressOf(SITE, 'ko', page)]);
  assert.doesNotMatch(xml.replace(/&#\d+;/g, ''), /&/);
  assert.doesNotMatch(xml, /전파/);
});

test('robots.txt: 모두 허용하고, 사이트의 주소 끝에 /가 있어도 sitemap.xml의 온 주소는 같다', () => {
  assert.equal(robots(SITE), 'User-agent: *\nAllow: /\n\nSitemap: https://example.org/sitemap.xml\n');
  assert.equal(robots(SITE + '/'), robots(SITE));
});
