// 한 줄에 칸이 여럿 있는 목록(학력, 경력, 연구 목표, 지원 방법 등). 한 번에 한 줄만 펼친다.
import { useMemo, type MouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { host, newest, when } from '../../lab/prepare.ts';
import type { RawApply, RawLine, RawTold } from '../../lab/types.ts';
import { get, nameOf } from '../edit.ts';
import { Icon, useEdit } from '../fields.tsx';
import { swapped } from './values.ts';

/** 목록의 한 줄에 있을 수 있는 것 */
export type Entry = RawLine & RawTold & RawApply;
type SetIn = (field: keyof Entry, value: unknown) => void;
export interface LinesProps {
  path: string;
  label: string;
  hint?: string;
  /** 한 줄의 이름 */
  one: string;
  most: number;
  /** 펼친 줄의 칸. at: 그 줄의 자리 */
  form(line: Entry, at: string, set: SetIn): ReactNode;
  /** 연도가 없는 목록: 적힌 순서대로 서고 옮길 수 있다. 접힌 줄에서 이름 아래에 나올 글을 준다. 이름까지 정하려면 [이름, 글] */
  about?(line: Entry): string | [name: string, more: string];
}

const topOf = (e: Element) => e.getBoundingClientRect().top;
/** 누른 것이 마우스 아래에 그대로 있게 패널을 스크롤한다. WebKit은 소수를 버려 누를 때마다 밀린다 */
const hold = (panel: Element | null, by: number) => { if (panel) panel.scrollTop = Math.round(panel.scrollTop + by); };

export const Lines = ({ path, label, one, hint, most, form, about }: LinesProps) => {
  const { content, set, line, setLine, show, jump, say } = useEdit();
  const list = (get(content, path) as (Entry | null)[] | null | undefined) ?? [], open = line?.startsWith(path + '/') ? line : '';
  // 줄이 펼쳐진 동안에는 여기의 순서를 그대로 둔다. 페이지에서는 바로 제자리로 간다
  const order = useMemo(() => (about ? list.map((_, i) => i) : newest(list)), [open || list, list.length]);

  const turn = (e: MouseEvent<HTMLElement>, at: string) => {
    const head = e.currentTarget, top = topOf(head);
    flushSync(() => setLine(open === at ? null : at));
    hold(head.closest('.panel'), topOf(head) - top);
    show(open === at ? path : at);
  };
  const drop = (e: MouseEvent<HTMLElement>, i: number) => {
    e.currentTarget.closest('fieldset')?.querySelector<HTMLElement>('.add')?.focus({ preventScroll: true });
    setLine(null);
    set(path, list.filter((_, k) => k !== i));
    say('한 줄을 지웠습니다.');
  };
  /** 위나 아래의 줄과 자리를 바꾼다. 이어서 누를 수 있게 단추는 마우스 아래에 남는다 */
  const shift = (e: MouseEvent<HTMLElement>, i: number, step: 1 | -1) => {
    const box = e.currentTarget.closest('fieldset'), top = topOf(e.currentTarget), to = `${path}/${i + step}`;
    flushSync(() => { set(path, swapped(list, i, i + step)); setLine(to); });
    const now = box?.querySelector<HTMLButtonElement>(`.fold.open ${step < 0 ? '.up' : '.down'}`);
    if (now) {
      hold(now.closest('.panel'), topOf(now) - top);
      (now.disabled ? box?.querySelector<HTMLElement>('.fold.open .row') : now)?.focus({ preventScroll: true });
    }
    show(to);
  };

  return (
    <fieldset data-field={path}>
      <legend>{label}</legend>
      {hint && <p className="hint">{hint}</p>}
      <div className="folds">
        {order.map((i) => {
          const r = list[i] ?? {}, at = `${path}/${i}`, now = at === open;
          const told = about?.(r), what = nameOf(r.what), where = nameOf(r.where || r.text) || (typeof told === 'string' ? host(nameOf(r.url)) : ''), its = what || where;
          const [title, more] = typeof told === 'object' ? told : [its, its ? told ?? [when(r)[1], what && where].filter(Boolean).join(', ') : '내용을 적으면 화면에 나옵니다'];
          return (
            <div className={now ? 'fold open' : 'fold'} key={i} data-field={at}>
              <button type="button" className="row" aria-expanded={now} onClick={(e) => turn(e, at)}>
                <span><b>{title || '빈 줄'}</b><small>{more}</small></span><Icon of={now ? 'up' : 'down'} />
              </button>
              {now && (
                <div className="in">
                  {form(r, at, (k, v) => set(`${at}/${k}`, v, at + k))}
                  {about && list.length > 1 && (
                    <div className="buttons moves">
                      <button type="button" className="soft up" disabled={!i} onClick={(e) => shift(e, i, -1)}><Icon of="up" />위로</button>
                      <button type="button" className="soft down" disabled={i === list.length - 1} onClick={(e) => shift(e, i, 1)}><Icon of="down" />아래로</button>
                    </div>
                  )}
                  <button type="button" className="danger" onClick={(e) => drop(e, i)}>이 줄 지우기</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {list.length >= most
        ? <p className="hint">{most}줄까지 넣을 수 있습니다.</p>
        : <button type="button" className="soft add" onClick={() => { set(path, [...list, {}]); jump(`${path}/${list.length}`); }}><Icon of="plus" />{one} 추가</button>}
    </fieldset>
  );
};
