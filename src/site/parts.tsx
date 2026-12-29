// 페이지의 부분들이 함께 쓰는 조각.
import type { CSSProperties, ReactNode } from 'react';
import { hasPage } from '../lab/topics.ts';
import type { Lab, Lang, Link, Pair, Told as Item } from '../lab/types.ts';
import { NAV, WORDS } from './copy.ts';
import { paths } from './paths.ts';
import { Arrow, pick, whole } from './view.tsx';

/** 요소에 그대로 붙는 속성: data-in, 수정 화면의 data-edit */
type Marks = { 'data-in'?: string; 'data-edit'?: string };

/** 내용이 아직 없는 곳 */
export const Later = ({ lang }: { lang: Lang }) => <span className="later">{pick(lang, WORDS.later)}</span>;
/** 내용이 하나도 없는 부분 */
export const Nothing = ({ lang }: { lang: Lang }) => <p className="none"><Later lang={lang} /></p>;
/** 그림이 들어갈 빈 자리 */
export const Slot = ({ lang, label, ...at }: { lang: Lang; label: Pair } & Marks) => <div className="slot" {...at}>{pick(lang, label)}</div>;
/** 부분의 제목 아래에 놓이는 짧은 글 */
export const Under = ({ children, ...at }: { children: ReactNode } & Marks) => <p className="under" {...at}>{children}</p>;

/** 왼쪽에 제목, 오른쪽에 내용. more: 제목 아래에 놓이는 것. first: 파란 카드 바로 아래의 부분(선이 없음). over: 제목을 위에 두고 내용이 페이지의 폭을 다 쓴다 */
export const Beside = ({ title, more, first, over, children }: { title: string; more?: ReactNode; first?: boolean; over?: boolean; children: ReactNode }) => (
  <div className={first ? 'part first' : over ? 'part over' : 'part'} {...(first ? { 'data-stay': '' } : {})}>
    <div className="left">
      <h2 data-in="">{title}</h2>
      {more}
    </div>
    <div className="right">{children}</div>
  </div>
);

/** 메뉴의 한 부분. id: copy.ts의 NAV에 있는 것 */
export const Part = ({ lang, id, more, over, children }: { lang: Lang; id: string; more?: ReactNode; over?: boolean; children: ReactNode }) => (
  <section id={id} data-part="" tabIndex={-1}>
    <div className="line" data-in="line" />
    <Beside title={pick(lang, NAV.find((n) => n.id === id)!.name)} more={more} over={over}>{children}</Beside>
  </section>
);

/** 위에서 아래로 읽는 줄들. 왼쪽에 이름, 오른쪽에 그 내용. 줄이 없으면 "작성 예정" */
export const Entries = ({ lang, rows }: { lang: Lang; rows: { name: Pair; at: Marks; body: ReactNode }[] }) =>
  rows.length ? rows.map(({ name, at, body }) => (
    <div className="entry-of" key={name[0]} {...at}>
      <h3 data-in="">{pick(lang, name)}</h3>
      {body}
    </div>
  )) : <Nothing lang={lang} />;

/** 이름과 값의 표. inside: 카드나 팝업 안의 표. 첫 줄 위에도 선이 있고, 줄마다 떠오르지 않고 카드와 함께 떠오른다 */
export const Table = ({ lang, rows, inside }: { lang: Lang; rows: { name: Pair; at: Marks; value: ReactNode }[]; inside?: boolean }) => (
  <dl className={inside ? 'table inside' : 'table'}>
    {rows.map(({ name, at, value }) => (
      <div className="fact" key={name[0]} {...(inside ? {} : { 'data-in': '' })}>
        <dt>{pick(lang, name)}</dt>
        <dd {...at}>{value}</dd>
      </div>
    ))}
  </dl>
);

/** 제목과 설명 */
export const Told = ({ lang, item: { what, text } }: { lang: Lang; item: Pick<Item, 'what' | 'text'> }) => (
  <>
    <h4 className="what">{whole(pick(lang, what))}</h4>
    {text && <p className="more">{whole(pick(lang, text))}</p>}
  </>
);
/** 제목과 설명 여러 개를 나란히. 네 개는 두 개씩, 나머지는 세 개까지 한 줄에 */
export const Columns = ({ lang, items, at }: { lang: Lang; items: Item[]; at: (item: Item) => Marks }) => (
  <ul className="goals" style={{ '--cols': items.length === 4 ? 2 : Math.min(3, items.length) } as CSSProperties}>
    {items.map((item) => <li className="goal" key={item.i} data-in="" {...at(item)}><Told lang={lang} item={item} /></li>)}
  </ul>
);
/** 한 줄에 하나씩 적은 글 */
export const Lines = ({ items }: { items: string[] }) => items.map((s, i) => <span className="one-of" key={i}>{whole(s)}</span>);

/** 이메일. 한 줄에 들어가지 않으면 @ 앞에서 줄이 바뀐다 */
export const Mail = ({ address }: { address: string }) => {
  const at = address.indexOf('@');
  return <a className="plain" href={'mailto:' + address}>{at < 0 ? address : <>{address.slice(0, at)}<wbr />{address.slice(at)}</>}</a>;
};
/** 다른 사이트로 가는 링크 */
export const Outside = ({ lang, link, ...at }: { lang: Lang; link: Link } & Marks) => (
  <a className="out" {...at} href={pick(lang, link.to)}>{pick(lang, link.name)}<Arrow way="out" /></a>
);
/** 주제의 세부 페이지로 가는 링크들. 세부 페이지가 없는 주제는 글자만. from: 한 페이지에서 이 줄에만 있는 말(id에 쓴다) */
export const TopicLinks = ({ lab, lang, topics, from }: { lab: Lab; lang: Lang; topics: Item['topics']; from: string | number }) => (
  <p className="tos">
    {topics.map(({ id, name }) => lab.topics.some((t) => t.id === id && hasPage(lab, t))
      ? <a className="to" key={id} id={`way-${from}-${id}`} data-to={'topic-' + id} href={paths.topic(lang, id)}>{pick(lang, name)}<Arrow way="right" /></a>
      : <span className="to" key={id}>{pick(lang, name)}</span>)}
  </p>
);
