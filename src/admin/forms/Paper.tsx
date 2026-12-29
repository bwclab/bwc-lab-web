import type { ReactNode } from 'react';
import { LIMITS, urlIn } from '../../lab/rules.ts';
import type { RawPaper } from '../../lab/types.ts';
import { KINDS } from '../../site/copy.ts';
import type { Content } from '../types.ts';
import { nameOf } from '../edit.ts';
import { Chips, Group, idOf, Line, One, Pair, useEdit, Year } from '../fields.tsx';
import { Head, Remove } from './parts.tsx';
import { isCode, linkIn, notVideo, wrongLink } from './values.ts';

const MOST = LIMITS.papers;
const SORTS = [...KINDS.map((k) => [k.id, k.many[1]] as const), ['code', '코드'] as const];
const NUMBERS = [['volume', '권'], ['issue', '호'], ['pages', '쪽']] as const;

export const PaperForm = ({ paper: p, back, remove }: { paper: Content['papers'][number]; back(): void; remove(): void }) => {
  const { store, content, show } = useEdit(), at = `paper/${p.id}`, link = p.doi || p.url || '', code = p.kind === 'code', named = nameOf(p.title);
  const change = (next: Partial<RawPaper>, key?: string) =>
    store.edit((c) => ({ ...c, papers: c.papers.map((x) => (x.id === p.id ? { ...x, ...next } : x)) }), key ? at + key : null, at);
  /** 국내 논문에는 이름이 둘 있다. 다른 논문은 글 하나를 두 언어에서 쓴다 */
  const words = (field: 'title' | 'authors' | 'venue', label: string, blank = ''): ReactNode => {
    const v = p[field];
    return /^dom/.test(p.kind ?? '') || (v && typeof v === 'object')
      ? <Pair path={`${at}/${field}`} label={label} limit={MOST[field]} blank={blank} />
      : <One path={`${at}/${field}`} label={label} value={String(v || '')} max={MOST[field][0]} placeholder={blank} onChange={(t) => change({ [field]: t }, field)} />;
  };
  const topics = content.topics.map((t) => [t.id, nameOf(t.name)] as const), its = topics.filter(([id]) => p.topics?.includes(id)).map(([, name]) => name);
  const shown = [!code && '연구 실적', its.length && `주제 페이지(${its.join(', ')})`].filter(Boolean).join(', ');
  return (
    <>
      <Head title={named ? (code ? '코드' : '논문') : '새 논문'} back={back} />
      <div data-field={at} onFocus={() => show(at)}>
        <p className="lead">{!named ? '제목을 적으면 화면에 나옵니다.' : shown ? `나오는 곳: ${shown}` : '지금은 화면에 나오지 않습니다.'}</p>
        <Chips path={`${at}/kind`} label="종류" hint={code ? '코드는 고른 주제의 페이지에만 나옵니다.' : ''} options={SORTS} value={p.kind ?? ''} onChange={(kind) => { change({ kind }); show(at); }} />
        {words('title', '제목', '제목을 적어야 화면에 나옵니다')}
        {words('authors', '저자', '쉼표로 나누어 적습니다')}
        {words('venue', code ? '올린 곳' : /conf$/.test(p.kind ?? '') ? '학술대회' : '학술지')}
        {!code && (
          <Group path={`${at}/numbers`} label="권, 호, 쪽" hint="숫자만 적으면 형식은 자동으로 맞춰집니다. 쪽은 617-621처럼 적고, 쪽이 없으면 논문 번호를 적습니다.">
            <div className="three">
              {NUMBERS.map(([k, tag]) => <Line key={k} id={`${idOf(`${at}/numbers`)}-${k}`} tag={tag} value={String(p[k] || '')} onChange={(t) => change({ [k]: t }, k)} />)}
            </div>
          </Group>
        )}
        <Year path={`${at}/year`} value={p.year} note={code ? '' : '비워 두면 "게재 예정"으로 나옵니다.'} onChange={(year) => change({ year }, 'year')} />
        <One path={`${at}/link`} label="DOI 또는 주소" value={link} spellCheck={false} note={wrongLink(link)} onChange={(t) => change(linkIn(t), 'link')} />
        {!code && (
          <>
            <One
              path={`${at}/code`} label="코드 주소" value={p.code || ''} inputMode="url" spellCheck={false}
              note={p.code && !isCode(p.code) ? 'https://로 시작하는 주소를 적습니다.' : '논문의 코드를 올린 주소입니다. 비우면 나오지 않습니다.'} onChange={(t) => change({ code: t.trim() }, 'code')}
            />
            <One
              path={`${at}/video`} label="영상 주소" value={urlIn(p.video)} inputMode="url" spellCheck={false}
              note={notVideo(p.video) || '논문의 내용을 보여 주는 유튜브 영상의 주소입니다. 비우면 나오지 않습니다.'} onChange={(t) => change({ video: t.trim() }, 'video')}
            />
          </>
        )}
      </div>
      <Chips
        path={`${at}/topics`} label="연구 주제" hint="고른 주제의 페이지에도 나옵니다. 여러 개를 고를 수 있습니다." options={topics} value={p.topics || []}
        onChange={(ids) => { change({ topics: ids }); show(`${at}/topics`, ids.find((id) => !p.topics?.includes(id)) || null); }}
      />
      <Remove onClick={remove}>{code ? '이 코드 지우기' : '이 논문 지우기'}</Remove>
    </>
  );
};
