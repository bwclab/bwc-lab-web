// 여러 화면에 함께 있는 칸
import { useRef } from 'react';
import { flushSync } from 'react-dom';
import { MAIL } from '../../lab/rules.ts';
import type { RawReach } from '../../lab/types.ts';
import { get } from '../edit.ts';
import { Group, Icon, One, Pair, useEdit } from '../fields.tsx';

/** drops: 비우면 다른 이메일이 대신 나오는 자리라서, 아예 빼는 단추가 따로 있다 */
export const Email = ({ path, drops, ...rest }: { path: string; drops?: boolean; placeholder?: string }) => {
  const { content, set, say } = useEdit(), box = useRef<HTMLDivElement>(null), its = get(content, path) as RawReach, v = its || '';
  const line = <One path={path} label="이메일" value={v} inputMode="email" note={v && !MAIL.test(v) ? '이메일 형식이 아닙니다.' : ''} onChange={(t) => set(path, t.trim(), path)} {...rest} />;
  if (!drops) return line;
  /** 누른 단추가 없어지므로 초점을 옮긴다 */
  const turn = (next: '' | false, to: string) => { flushSync(() => set(path, next)); box.current?.querySelector<HTMLElement>(to)?.focus(); };
  return (
    <div ref={box}>
      {its === false ? (
        <Group path={path} label="이메일">
          <div className="buttons"><button type="button" className="soft" onClick={() => turn('', 'textarea')}><Icon of="plus" />이메일 추가</button></div>
        </Group>
      ) : (
        <>
          {line}
          <div className="buttons"><button type="button" className="soft" onClick={() => { turn(false, 'button'); say('이메일을 뺐습니다.'); }}>이메일 빼기</button></div>
        </>
      )}
    </div>
  );
};

type Most = readonly [en: number, ko: number];
/** 이름과 설명이 있는 한 줄 */
export const Told = ({ at, label, limit }: { at: string; label: string; limit: { what: Most; text: Most } }) => (
  <>
    <Pair path={`${at}/what`} label={label} limit={limit.what} blank="비우면 아래 내용 표시" />
    <Pair path={`${at}/text`} label="설명" limit={limit.text} />
  </>
);
