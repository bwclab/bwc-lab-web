// 한 사람의 링크. 한 줄에 주소 하나이고, 그 위에 화면에서 붙을 아이콘과 사이트의 이름이 나온다. 화면의 순서도 사이트가 정한다.
import { useRef } from 'react';
import { profiles } from '../../lab/prepare.ts';
import type { Profile } from '../../lab/types.ts';
import { GLOBE, SHAPES } from '../../site/icons.ts';
import { get } from '../edit.ts';
import { Group, Icon, idOf, Line, useEdit } from '../fields.tsx';

const Mark = ({ of: { mark, name } }: { of: Profile }) => {
  const shape = SHAPES[mark], [, d] = shape ?? GLOBE;
  return (
    <span className="which">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill={shape ? 'currentColor' : 'none'} stroke={shape ? 'none' : 'currentColor'} strokeWidth="2"><path d={d} /></svg>
      {name[1]}
    </span>
  );
};

export const Links = ({ path, label, hint, most }: { path: string; label: string; hint: string; most: number }) => {
  const { content, set } = useEdit(), list = (get(content, path) as string[] | null | undefined) ?? [], fresh = useRef(-1);
  const all = profiles(list), of = (u: string) => { const [its] = profiles([u]); return all.find((l) => l.to[1] === its?.to[1]); };
  return (
    <Group path={path} label={label} hint={hint}>
      {list.map((u, n) => {
        const its = of(u);
        return (
          <div className="link" key={n}>
            <Line
              id={`${idOf(path)}-${n}`} tag={its ? <Mark of={its} /> : '주소'} value={u} autoFocus={fresh.current === n} inputMode="url" spellCheck={false} placeholder="비우면 나오지 않습니다"
              note={u && !its ? '주소가 아니라서 나오지 않습니다.' : ''} onChange={(t) => set(path, list.map((x, k) => (k === n ? t.trim() : x)), path + n)}
            />
            <button type="button" className="icon" aria-label={`${its?.name[1] || '주소'} 지우기`} onClick={() => { fresh.current = -1; set(path, list.filter((_, k) => k !== n)); }}><Icon of="close" /></button>
          </div>
        );
      })}
      {list.length >= most
        ? <p className="hint">{most}개까지 넣을 수 있습니다.</p>
        : <button type="button" className="soft" onClick={() => { fresh.current = list.length; set(path, [...list, '']); }}><Icon of="plus" />주소 추가</button>}
    </Group>
  );
};
