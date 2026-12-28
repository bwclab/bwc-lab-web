// content/의 내용을 읽어 정리하고, 길이와 형식이 기준에서 벗어난 곳을 빌드할 때 알려 준다.
// CONTENT에 다른 폴더를 주면 그 폴더의 내용으로 만든다(어려운 내용으로 시험할 때).
import fs from 'node:fs';
import path from 'node:path';
import { prepare } from './prepare.ts';
import { check, FILE } from './rules.ts';
import type { Lab, RawContent } from './types.ts';

const FILES = ['site', 'professor', 'about', 'recruitment', 'contact', 'topics', 'papers', 'members'] as const;
let told = '';

/** public/에 있는 파일의 주소. 서버는 대소문자를 가리지만 Windows는 가리지 않으므로 폴더에 적힌 이름 그대로 모은다 */
export const files = () => new Set(fs.readdirSync('public', { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => '/' + path.relative('public', path.join(e.parentPath, e.name)).replaceAll(path.sep, '/')));

export const load = (dir = process.env.CONTENT || 'content'): Lab => {
  const missing: string[] = [], there = files();
  // "content/images/…"로 적힌 그림과 "content/code/…"로 적힌 코드는 public/에 있고 주소는 앞에 /를 붙인 것
  const own = (key: string, v: unknown) => {
    if ((key !== 'src' && key !== 'dark' && key !== 'code') || typeof v !== 'string') return v;
    const to = v.startsWith('content/') ? '/' + v : v;
    if (key === 'code' ? !FILE.test(to) : to === v) return v;
    if (!there.has(to)) missing.push(`${v} is not in public/`);
    return to;
  };
  const raw = Object.fromEntries(FILES.map((f) => [f, JSON.parse(fs.readFileSync(path.join(dir, f + '.json'), 'utf8'), own)])) as unknown as RawContent;
  const all = [...check(raw), ...missing].join('\n  ');
  if (all && all !== told) console.warn('내용을 확인하세요:\n  ' + all);
  told = all;
  return prepare(raw);
};
