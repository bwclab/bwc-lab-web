import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WORDS } from '../src/site/copy.ts';
import { paths } from '../src/site/paths.ts';
import { pieces } from '../src/site/words.ts';

const held = (s: string) => pieces(s).filter((p) => p.whole).map((p) => p.text);

test('붙임표나 가운뎃점으로 이은 짧은 낱말은 나뉘지 않는다', () => {
  assert.deepEqual(held('Precoding for multi-user, delay-Doppler links'), ['multi-user', 'delay-Doppler']);
  assert.deepEqual(held('사용자의 시간·주파수 자원'), ['시간·주파수']);
});

test('긴 낱말은 나뉠 수 있게 그대로 둔다', () => {
  assert.deepEqual(held('machine-learning-aided-communications, 가나다라마바·사아자차카'), []);
  // 붙임표는 20자까지, 가운뎃점은 10자까지 붙여 둔다
  const [hyphen, dot] = ['abcdefghij-klmnopqrs', '가나다라마·바사아자'];
  assert.deepEqual([hyphen.length, dot.length], [20, 10]);
  assert.deepEqual(held(`${hyphen} ${hyphen}t ${dot} ${dot}차`), [hyphen, dot]);
});

test('나눈 조각을 이으면 원래 글이다', () => {
  for (const s of ['', 'a', 'multi-user', '<b>x-y</b> & z·', '앞 시간·주파수 뒤 multi-user']) assert.equal(pieces(s).map((p) => p.text).join(''), s);
});

test('페이지의 주소', () => {
  assert.deepEqual([paths.home('en'), paths.home('ko'), paths.professor('en'), paths.publications('ko'), paths.topic('ko', 'otfs'), paths.member('en', 'm01')], ['/', '/ko', '/professor', '/ko/publications', '/ko/research/otfs', '/members/m01']);
  assert.deepEqual([paths.publications('en'), paths.publications('en', 'intl-conf'), paths.publications('ko', 'dom-journal')], ['/publications', '/publications?kind=intl-conf', '/ko/publications?kind=dom-journal']);
});

test('지도교수 카드의 링크는 있는 것만 이어 적는다', () => {
  const { education, career, activities } = WORDS;
  assert.deepEqual(WORDS.see([education, career, activities]), ['Education, experience and activities', '학력, 경력, 주요 활동 보기']);
  assert.deepEqual(WORDS.see([career, activities]), ['Experience and activities', '경력, 주요 활동 보기']);
  assert.deepEqual(WORDS.see([activities]), ['Activities', '주요 활동 보기']);
});
