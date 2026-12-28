// 내용 한 벌(폴더 하나)을 읽어 정리하고, 길이와 형식이 기준에서 벗어난 곳을 빌드할 때 알려 준다.
// 폴더에는 JSON 8개가 있고, DB에서 받은 것이면(pull.ts) 올린 그림(photos/)과 버전의 번호(version.json)도 있다.
import fs from 'node:fs';
import path from 'node:path';
import { prepare } from './prepare.ts';
import { check, FILE, PHOTO } from './rules.ts';
import type { Lab, RawContent } from './types.ts';

export const FILES = ['site', 'professor', 'about', 'recruitment', 'contact', 'topics', 'papers', 'members'] as const;
/** 빌드와 개발 서버에서는 astro.config.mjs가 정한 폴더가 이 자리에 들어간다 */
const HERE = () => process.env.CONTENT || 'content';
let told = '';

/** public/에 있는 파일의 주소. 서버는 대소문자를 가리지만 Windows는 가리지 않으므로 폴더에 적힌 이름 그대로 모은다 */
export const files = () => new Set(fs.readdirSync('public', { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => '/' + path.relative('public', path.join(e.parentPath, e.name)).replaceAll(path.sep, '/')));

const open = (dir: string) => {
  const missing: string[] = [], photos = new Set<string>(), there = files();
  // "content/images/…"로 적힌 그림과 "content/code/…"로 적힌 코드는 public/에, "photos/…"로 적힌 그림은 내용의 폴더에 있다. 주소는 앞에 /를 붙인 것
  const own = (key: string, v: unknown) => {
    if ((key !== 'src' && key !== 'dark' && key !== 'code') || typeof v !== 'string') return v;
    if (key !== 'code' && v.startsWith('photos/')) {
      if (PHOTO.test(v) && fs.existsSync(path.join(dir, v))) { photos.add(v); return '/' + v; }
      missing.push(`${v} is not in the photos of the content, so it is not shown`);
      return undefined; // 적지 않은 것과 같다
    }
    const to = v.startsWith('content/') ? '/' + v : v;
    if (key === 'code' ? !FILE.test(to) : to === v) return v;
    if (!there.has(to)) missing.push(`${v} is not in public/`);
    return to;
  };
  const raw = Object.fromEntries(FILES.map((f) => [f, JSON.parse(fs.readFileSync(path.join(dir, f + '.json'), 'utf8'), own)])) as unknown as RawContent;
  return { raw, missing, photos };
};

export const load = (dir = HERE()): Lab => {
  const { raw, missing } = open(dir), all = [...check(raw), ...missing].join('\n  ');
  if (all && all !== told) console.warn('내용을 확인하세요:\n  ' + all);
  told = all;
  return prepare(raw);
};
/** 내용이 쓰는 올린 그림의 파일. 이것만 사이트에 들어간다 */
export const photos = (dir = HERE()): string[] => [...open(dir).photos].map((src) => path.join(dir, src));
/** 내용의 버전. DB에서 받은 것이 아니면 0 */
export const version = (dir = HERE()): number => {
  const file = path.join(dir, 'version.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).id : 0;
};
