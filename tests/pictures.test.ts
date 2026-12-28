// 내용에 적힌 그림을 이 창에서 열 주소로 바꾸는 것
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressOf, pictured } from '../src/admin/pictures.ts';
import type { RawContent } from '../src/lab/types.ts';

const CONTENT: RawContent = {
  site: { logo: { ko: { src: 'content/images/logo.svg', dark: 'photos/b.svg', w: 10, h: 5 } } },
  professor: { name: 'src', photo: { src: 'photos/a.jpg', alt: 'photos/a.jpg' } },
  topics: [{ id: 't1', figure: 'wanted' }],
  papers: [{ id: 'p1', code: 'content/code/a.zip' }, { id: 'p2', code: 'https://example.org/code' }],
  members: [{ id: 'm1', photo: { src: 'https://example.org/a.png' } }],
};
const photos = { 'photos/a.jpg': 'blob:a' };

test('그림의 주소', () => {
  assert.equal(addressOf('content/images/a.png', {}), '/content/images/a.png');
  assert.equal(addressOf('photos/a.jpg', photos), 'blob:a');
  assert.match(addressOf('photos/b.jpg', photos), /^data:image\/gif/);
  assert.equal(addressOf('https://example.org/a.png', photos), 'https://example.org/a.png');
});

test('파일을 적는 칸만 바꾸고 내용 자체는 그대로 둔다', () => {
  const before = JSON.stringify(CONTENT), out = pictured(CONTENT, photos), logo = out.site.logo?.ko as { src: string; dark: string; w: number };
  assert.deepEqual(out.professor, { name: 'src', photo: { src: 'blob:a', alt: 'photos/a.jpg' } });
  assert.deepEqual([logo.src, logo.w, out.papers.map((p) => p.code)], ['/content/images/logo.svg', 10, ['/content/code/a.zip', 'https://example.org/code']]);
  assert.match(logo.dark, /^data:/);
  assert.equal(JSON.stringify(CONTENT), before);
});

test('바뀌지 않은 항목은 앞에 만든 것을 그대로 주고, 그림이 오면 다시 만든다', () => {
  const first = pictured(CONTENT, photos);
  assert.equal(pictured(CONTENT, photos), first);
  // 바꿀 것이 없는 항목은 적힌 그대로다
  assert.deepEqual([first.topics === CONTENT.topics, first.members === CONTENT.members], [true, true]);
  const next = pictured({ ...CONTENT, papers: [{ ...CONTENT.papers[0], code: 'content/code/b.zip' }, CONTENT.papers[1]!] }, photos);
  assert.deepEqual([next.professor === first.professor, next.site === first.site, next.papers[0]!.code], [true, true, '/content/code/b.zip']);
  const later = pictured(CONTENT, { ...photos, 'photos/b.svg': 'blob:b' });
  assert.equal((later.site.logo?.ko as { dark: string }).dark, 'blob:b');
});
