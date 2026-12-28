// 이 사이트를 만든 버전의 번호. 수정 화면이 반영한 것이 나왔는지 볼 때 읽는다.
import type { APIRoute } from 'astro';
import { version } from '../../lab/load.ts';

export const GET: APIRoute = () => Response.json({ id: version() });
