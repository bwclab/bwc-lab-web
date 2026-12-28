// 입력 칸. 글자와 고르기만 받는다: 여기에는 사이트의 모습을 바꾸는 것이 없다.
import { createContext, use, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import type { Lang, RawText } from '../lab/types.ts';
import { get } from './edit.ts';
import { both, swapped, yearIn } from './forms/values.ts';
import type { Content, Photos, Store } from './types.ts';

export interface Editing {
  store: Store;
  content: Content;
  photos: Photos;
  /** 한 칸에 적는다. key: 잇달아 온 같은 key의 변경은 되돌리기 한 번이 된다 */
  set(path: string, value: unknown, key?: string): void;
  /** 그 칸이 나오는 곳을 페이지에서 보인다. topic: 논문을 보여 줄 주제 */
  show(path: string, topic?: string | null): void;
  /** 줄의 목록(Lines)에서 펼친 줄의 자리 */
  line: string | null;
  setLine(path: string | null): void;
  /** 그 자리의 칸을 연다 */
  jump(path: string): void;
  /** 지웠다고 알리고, 잠시 되돌릴 수 있게 한다 */
  say(text: string): void;
}
export const Edit = createContext<Editing | null>(null);
export const useEdit = () => {
  const its = use(Edit);
  if (!its) throw new Error('Edit 안에서만 쓴다');
  return its;
};

const PATHS = {
  back: 'M12.5 4.5 7 10l5.5 5.5', next: 'M7.5 4.5 13 10l-5.5 5.5', up: 'M5 12.5 10 7.5l5 5', down: 'M5 7.5l5 5 5-5',
  plus: 'M10 4v12M4 10h12', close: 'M5 5l10 10M15 5 5 15', undo: 'M7.5 4 4 7.5 7.5 11M4.5 7.5H12a4 4 0 0 1 0 8H8',
};
export const Icon = ({ of }: { of: keyof typeof PATHS }) => (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[of]} /></svg>
);

type Rest = Omit<ComponentProps<'textarea'>, 'value' | 'onChange' | 'id'>;
/** 글의 길이만큼 자라는 칸. long이 아니면 줄을 바꾸지 못한다 */
const Grow = ({ value, onChange, long, ...rest }: Rest & { id: string; value: string; onChange(text: string): void; long?: boolean }) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const e = ref.current;
    if (!e || CSS.supports('field-sizing', 'content')) return;
    e.style.height = '0';
    e.style.height = `${e.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      ref={ref} rows={1} value={value}
      onChange={(e) => onChange(long ? e.target.value : e.target.value.replace(/\s*\n\s*/g, ' '))}
      onKeyDown={(e) => { if (!long && e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault(); }}
      {...rest}
    />
  );
};

interface LineProps extends Rest {
  id: string;
  tag: ReactNode;
  value: string;
  onChange(text: string): void;
  /** 권장 길이. 넘어도 화면은 깨지지 않으므로 어떻게 되는지만 알린다 */
  max?: number;
  long?: boolean;
  note?: string;
  hint?: string;
}
/** 글 하나와 글자 수 */
export const Line = ({ id, tag, value, max, long, note, hint, ...rest }: LineProps) => {
  const over = max ? value.length - max : 0;
  const more = over > 0 ? `권장 길이보다 깁니다. ${long ? '형식은 그대로이고 상자가 길어집니다.' : '형식은 그대로이고 줄이 바뀝니다.'}` : note;
  return (
    <div className="line">
      <label htmlFor={id}>{tag}</label>
      {max && <span className={over > 0 ? 'count over' : 'count'}>{over > 0 ? `${over}자 넘음` : `${value.length} / ${max}`}</span>}
      {hint && <p className="hint">{hint}</p>}
      <Grow id={id} value={value} long={long} aria-describedby={more ? `${id}-note` : undefined} {...rest} />
      {more && <p className="note" id={`${id}-note`}>{more}</p>}
    </div>
  );
};

/** 제목 하나에 칸이 여럿 있는 묶음 */
export const Group = ({ path, label, hint, children }: { path: string; label: string; hint?: string; children: ReactNode }) => {
  const { show } = useEdit();
  return (
    <fieldset data-field={path} onFocus={() => show(path)}>
      <legend>{label}</legend>
      {hint && <p className="hint">{hint}</p>}
      {children}
    </fieldset>
  );
};
export const idOf = (path: string) => 'f-' + path.replaceAll('/', '-');

type Most = readonly [en: number, ko: number];
export const LANGS: readonly [lang: Lang, tag: string, i: 0 | 1][] = [['ko', '한국어', 1], ['en', '영어', 0]];
const instead = (v: ReturnType<typeof both>, lang: Lang, blank: string) => (v[lang === 'ko' ? 'en' : 'ko'] ? `비우면 ${lang === 'ko' ? '영어가' : '한국어가'} 나옵니다` : blank);
/** 두 언어의 글. blank: 둘 다 비었을 때 칸 안의 글, wrong: 맞을 수 없는 글에 할 말 */
export const Pair = ({ path, label, hint, limit, long, blank = '', wrong, ...rest }: Rest & {
  path: string; label: string; hint?: string; limit?: Most; long?: boolean; blank?: string; wrong?(text: string): string;
}) => {
  const { content, set } = useEdit(), v = both(get(content, path) as RawText);
  return (
    <Group path={path} label={label} hint={hint}>
      {LANGS.map(([lang, tag, i]) => (
        <Line
          key={lang} id={`${idOf(path)}-${lang}`} lang={lang} tag={tag} value={v[lang] || ''} max={limit?.[i]} long={long} placeholder={instead(v, lang, blank)}
          note={wrong?.(v[lang] || '')} onChange={(t) => set(path, { ...v, [lang]: t }, path + lang)} {...rest}
        />
      ))}
    </Group>
  );
};

/** 두 언어의 글이 여럿 있는 목록. one: 하나의 이름 */
export const Pairs = ({ path, label, hint, limit, one }: { path: string; label: string; hint?: string; limit: { most: number; each: Most }; one: string }) => {
  const { content, set } = useEdit(), list = (get(content, path) as RawText[] | null | undefined) ?? [];
  const swap = (i: number, k: number) => set(path, swapped(list, i, k));
  return (
    <Group path={path} label={label} hint={hint}>
      {list.map(both).map((v, n) => (
        <div className="item" key={n} role="group" aria-label={`${one} ${n + 1}`}>
          <div>
            {LANGS.map(([lang, tag, i]) => (
              <Line
                key={lang} id={`${idOf(path)}-${n}-${lang}`} lang={lang} tag={tag} value={v[lang] || ''} max={limit.each[i]} placeholder={instead(v, lang, '비우면 이 줄이 빠집니다')}
                onChange={(t) => set(path, list.map((x, k) => (k === n ? { ...v, [lang]: t } : x)), path + n + lang)}
              />
            ))}
          </div>
          <div className="order">
            <button type="button" aria-label={`${one} ${n + 1} 위로`} disabled={!n} onClick={() => swap(n, n - 1)}><Icon of="up" /></button>
            <button type="button" aria-label={`${one} ${n + 1} 아래로`} disabled={n === list.length - 1} onClick={() => swap(n, n + 1)}><Icon of="down" /></button>
            <button type="button" aria-label={`${one} ${n + 1} 지우기`} onClick={() => set(path, list.filter((_, k) => k !== n))}><Icon of="close" /></button>
          </div>
        </div>
      ))}
      {list.length >= limit.most
        ? <p className="hint">{limit.most}개까지 넣을 수 있습니다.</p>
        : <button type="button" className="soft" onClick={() => set(path, [...list, { ko: '', en: '' }])}><Icon of="plus" />{one} 추가</button>}
    </Group>
  );
};

/** 언어가 나뉘지 않는 글 하나 */
export const One = ({ path, label, ...rest }: Omit<LineProps, 'id' | 'tag'> & { path: string; label: string }) => {
  const { show } = useEdit();
  return <div className="one" data-field={path} onFocus={() => show(path)}><Line id={idOf(path)} tag={label} {...rest} /></div>;
};

/** 적는 도중의 글. now(내용에 적힌 것)가 밖에서 바뀌면 그것을 따라간다. type의 to: 이 글로 내용이 어떻게 되는지 */
export const useTyped = (now: string) => {
  const [typed, setTyped] = useState({ text: now, of: now });
  if (typed.of !== now) setTyped({ text: now, of: now });
  return [typed.of === now ? typed.text : now, (text: string, to: string) => setTyped({ text, of: to })] as const;
};
/** 연도는 네 자리가 다 있어야 넣는다: 적는 동안 화면의 순서가 움직이지 않게. 비워도 된다 */
export const Year = ({ path, label = '연도', value, note, wrong, onChange }: {
  path: string; label?: string; value: string | number | null | undefined; note?: string; wrong?: string; onChange(year: number | null): void;
}) => {
  const now = value ? String(value) : '', [text, setText] = useTyped(now);
  const type = (t: string) => {
    const { text, year } = yearIn(t);
    setText(text, year === undefined ? now : text);
    if (year !== undefined) onChange(year);
  };
  return <One path={path} label={label} value={text} inputMode="numeric" note={text && text.length < 4 ? '네 자리로 적습니다.' : text ? wrong : note} onChange={type} />;
};

/** 하나(value가 글)나 여러 개(value가 목록)를 고른다 */
export const Chips = <V extends string | string[]>({ path, label, hint, options, value, onChange }: {
  path: string; label: string; hint?: string; options: (readonly [id: string, text: string])[]; value: V; onChange(value: V): void;
}) => {
  const many = Array.isArray(value), on = (id: string) => (many ? value.includes(id) : value === id);
  const press = (id: string) => onChange((many ? (on(id) ? value.filter((x) => x !== id) : [...value, id]) : id) as V);
  return (
    <fieldset data-field={path}>
      <legend>{label}</legend>
      {hint && <p className="hint">{hint}</p>}
      <div className="chips">
        {options.map(([id, text]) => (
          <label key={id} className={on(id) ? 'on' : ''}><input type={many ? 'checkbox' : 'radio'} name={idOf(path)} checked={on(id)} onChange={() => press(id)} />{text}</label>
        ))}
      </div>
    </fieldset>
  );
};
