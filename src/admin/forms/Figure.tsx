// 그림 하나: 올리기, 바꾸기, 빼기, 빈자리 두기
import { useRef, useState } from 'react';
import type { RawPicture, RawText } from '../../lab/types.ts';
import { say } from '../desk.ts';
import { get, nameOf, put } from '../edit.ts';
import { LANGS, useEdit } from '../fields.tsx';
import { KINDS } from '../photo.ts';
import { addressOf } from '../pictures.ts';
import type { Content, Upload } from '../types.ts';
import { both } from './values.ts';

type Its = Exclude<RawPicture, string | null | undefined>;
/** 그림이 있으면 그것. 빈자리('wanted')는 그림이 아니다 */
export const pictureIn = (f: RawPicture): Its | null => (typeof f === 'object' && f ? f : null);
/** 칸마다 마지막으로 고른 파일. 잇달아 고르면 먼저 고른 것은 늦게 올라가도 쓰지 않는다 */
const picked = new Map<string, File>();
const at = (content: Content, path: string) => get(content, path) as RawPicture;
const WHY = {
  large: '파일이 너무 큽니다.',
  kind: 'PNG, JPG, WebP, GIF, SVG 파일만 올릴 수 있습니다.',
  failed: '올리지 못했습니다. 잠시 뒤 다시 해 보세요.',
} satisfies Partial<Record<Extract<Upload, { why: unknown }>['why'], string>>;

/**
 * it: 그림을 부르는 이름, fits: 화면에 어떻게 보이는지, blank: 그림이 없을 때 할 말, place: 빈자리를 둘 수 있는지,
 * alt: 그림 설명이 따로 필요한지, sized: 화면이 파일의 크기를 알아야 하는지, most: 작아도 되는 그림의 긴 변(픽셀)
 */
export const Figure = ({ path, label, it, fits, blank, place = true, alt, sized, most }: {
  path: string; label: string; it: string; fits: string; blank?: string; place?: boolean; alt?: boolean; sized?: boolean; most?: number;
}) => {
  const { store, content, photos, set, show } = useEdit(), [note, setNote] = useState(''), input = useRef<HTMLInputElement>(null);
  const f = at(content, path), picture = pictureIn(f);
  /** 그림이 있는 주제나 사람의 이름 */
  const owner = get(content, path.replace(/[^/]*$/, 'name')) as RawText;
  const take = async (file: File | undefined) => {
    if (!file) return;
    setNote('올리는 중');
    picked.set(path, file);
    const made = await store.upload(file, most);
    if (picked.get(path) !== file) return;
    picked.delete(path);
    if ('why' in made) {
      if (made.why === 'closed') return; // 로그아웃할 때나 다른 사람이 될 때 이미 알렸다
      // 칸을 떠났으면 적을 곳이 없다. 어느 그림인지와 함께 알린다
      if (input.current) setNote(WHY[made.why]); else say(`${[nameOf(owner), label].filter(Boolean).join(' ')}: ${WHY[made.why]}`);
      return;
    }
    // 올리는 동안 그림 설명을 고치거나 그림을 뺐을 수 있으므로 지금의 내용을 본다
    store.edit((c) => {
      const was = pictureIn(at(c, path))?.alt;
      return put(c, path, { src: made.src, ...(sized && made.w && made.h ? { w: made.w, h: made.h } : {}), ...(was ? { alt: was } : {}) });
    }, null, path);
    setNote('');
  };
  return (
    <>
      <fieldset data-field={path} onFocus={() => show(path)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void take(e.dataTransfer.files[0]); }}>
        <legend>{label}</legend>
        <p className="hint">{picture ? fits : blank || (f ? `아직 ${it}이 없어 빈자리만 보입니다.` : `${it}이 없어 이 상자는 빠져 있습니다.`)}</p>
        {picture && <img className="figure" src={addressOf(picture.src ?? '', photos)} alt="" />}
        <div className="buttons">
          <button type="button" className="soft" onClick={() => input.current?.click()}>{picture ? `다른 ${it}으로 바꾸기` : `${it} 올리기`}</button>
          {f ? <button type="button" className="soft" onClick={() => set(path, null)}>{picture ? `${it} 빼기` : '빈자리 없애기'}</button>
            : place && <button type="button" className="soft" onClick={() => set(path, 'wanted')}>빈자리 두기</button>}
        </div>
        <input
          ref={input} type="file" hidden accept={[...KINDS.keys()].join()} aria-label={`${it} 파일`}
          onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }}
        />
        {note && <p className="note" role="status">{note}</p>}
      </fieldset>
      {picture && alt && <Alt path={path} picture={picture} />}
    </>
  );
};

const Alt = ({ path, picture }: { path: string; picture: Its }) => {
  const { set } = useEdit(), v = both(picture.alt);
  return (
    <fieldset>
      <legend>그림 설명</legend>
      <p className="hint">그림을 볼 수 없는 사람에게 읽어 주는 글입니다.</p>
      {LANGS.map(([lang, tag]) => (
        <div className="line" key={lang}>
          <label htmlFor={`alt-${lang}`}>{tag}</label>
          <textarea id={`alt-${lang}`} lang={lang} rows={1} value={v[lang] || ''} onChange={(e) => set(path, { ...picture, alt: { ...v, [lang]: e.target.value } }, `${path}alt${lang}`)} />
        </div>
      ))}
    </fieldset>
  );
};
