// 내용이 쓰는 올린 그림. 받아 둔 것을 그대로 담는다.
import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { KINDS } from '../../admin/photo.ts';
import { photos } from '../../lab/load.ts';

export const getStaticPaths = () => photos().map((file) => ({ params: { name: path.basename(file) }, props: { file } }));
// 형식은 개발 서버에만 필요하다: 적지 않으면 브라우저가 SVG를 그리지 않는다. 만든 사이트에서는 호스팅이 확장자를 보고 적는다
const typeOf = (file: string) => [...KINDS].find(([, ext]) => file.endsWith('.' + ext))?.[0] ?? '';
export const GET: APIRoute<{ file: string }> = ({ props: { file } }) => new Response(fs.readFileSync(file), { headers: { 'content-type': typeOf(file) } });
