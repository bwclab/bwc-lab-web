// content/의 내용을 읽어 정리하고, 길이와 형식이 기준에서 벗어난 곳을 빌드할 때 알려 준다.
// CONTENT에 다른 폴더를 주면 그 폴더의 내용으로 만든다(어려운 내용으로 시험할 때).
import fs from 'node:fs';
import path from 'node:path';
import { prepare } from './prepare.ts';
import { check } from './rules.ts';
import type { Lab, RawContent } from './types.ts';

const FILES = ['site', 'professor', 'about', 'recruitment', 'contact', 'topics', 'papers', 'members'] as const;
let told = '';

export const load = (dir = process.env.CONTENT || 'content'): Lab => {
  const missing: string[] = [];
  // "content/images/…"로 적힌 그림은 public/에 있고 주소는 앞에 /를 붙인 것
  const picture = (key: string, v: unknown) => {
    if ((key !== 'src' && key !== 'dark') || typeof v !== 'string' || !v.startsWith('content/')) return v;
    if (!fs.existsSync(path.join('public', v))) missing.push(`${v} is not in public/`);
    return '/' + v;
  };
  const raw = Object.fromEntries(FILES.map((f) => [f, JSON.parse(fs.readFileSync(path.join(dir, f + '.json'), 'utf8'), picture)])) as unknown as RawContent;
  const all = [...check(raw), ...missing].join('\n  ');
  if (all && all !== told) console.warn('내용을 확인하세요:\n  ' + all);
  told = all;
  return prepare(raw);
};
