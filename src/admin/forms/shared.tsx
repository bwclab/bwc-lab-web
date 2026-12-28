// 여러 화면에 함께 있는 칸
import { MAIL } from '../../lab/rules.ts';
import { get } from '../edit.ts';
import { One, Pair, useEdit } from '../fields.tsx';

export const Email = ({ path, ...rest }: { path: string; hint?: string; placeholder?: string }) => {
  const { content, set } = useEdit(), v = (get(content, path) as string | null | undefined) || '';
  return <One path={path} label="이메일" value={v} inputMode="email" note={v && !MAIL.test(v) ? '이메일 형식이 아닙니다.' : ''} onChange={(t) => set(path, t.trim(), path)} {...rest} />;
};

type Most = readonly [en: number, ko: number];
/** 이름과 설명이 있는 한 줄 */
export const Told = ({ at, label, limit }: { at: string; label: string; limit: { what: Most; text: Most } }) => (
  <>
    <Pair path={`${at}/what`} label={label} limit={limit.what} blank="비우면 아래 칸의 글이 나옵니다" />
    <Pair path={`${at}/text`} label="설명" limit={limit.text} />
  </>
);
