// 패널의 화면마다 있는 제목과 줄
import type { ReactNode } from 'react';
import { move, type Kind } from '../edit.ts';
import { Icon, useEdit } from '../fields.tsx';
import type { State } from '../types.ts';

/** 하나뿐인 화면 */
export type Single = 'list' | 'site' | 'professor' | 'about' | 'recruitment' | 'contact' | 'papers' | 'auto' | 'members' | 'publish' | 'history';
/** 패널에 보이는 화면. id: 그 항목, back: 뒤로 온 것이라 떠날 때의 자리에 선다, from: 뒤로 갈 곳, done: 이 화면에 있는 동안 사이트에 나온 것(State.live) */
export type View = { back?: boolean; from?: View; done?: State['live'] } & ({ name: Single; id?: undefined } | { name: Kind; id: string });
/** 화면을 연다. path: 페이지에서 보일 곳 */
export type Open = (next: View, path?: string) => void;

export const Head = ({ title, sub, back }: { title: string; sub?: string; back?(): void }) => (
  <header>
    {back && <button type="button" className="icon" aria-label="뒤로" onClick={back}><Icon of="back" /></button>}
    <h2>{title}{sub && <small>{sub}</small>}</h2>
  </header>
);
export const Row = ({ title, sub, onClick }: { title: string; sub?: string; onClick(): void }) => (
  <button type="button" className="row" onClick={onClick}><span><b>{title}</b>{sub && <small>{sub}</small>}</span><Icon of="next" /></button>
);
export const Add = ({ children, onClick }: { children: ReactNode; onClick(): void }) => (
  <button type="button" className="soft" onClick={onClick}><Icon of="plus" />{children}</button>
);
export const Remove = ({ children, onClick }: { children: ReactNode; onClick(): void }) => (
  <footer><button type="button" className="danger" onClick={onClick}>{children}</button></footer>
);

/** 목록에서 자리를 바꾸는 단추 둘. at: 옮긴 뒤 페이지에서 보일 곳 */
export const Order = ({ kind, id, name, at, first, last }: { kind: Kind; id: string; name: string; at: string; first: boolean; last: boolean }) => {
  const { store, show } = useEdit();
  const go = (step: 1 | -1) => { store.edit((c) => move(c, kind, id, step), null, at); show(at); };
  return (
    <div className="order">
      <button type="button" aria-label={`${name} 앞으로`} disabled={first} onClick={() => go(-1)}><Icon of="up" /></button>
      <button type="button" aria-label={`${name} 뒤로`} disabled={last} onClick={() => go(1)}><Icon of="down" /></button>
    </div>
  );
};
