import { related } from '../../lab/prepare.ts';
import { LIMITS } from '../../lab/rules.ts';
import type { Content } from '../types.ts';
import { nameOf } from '../edit.ts';
import { Pair, Pairs, useEdit } from '../fields.tsx';
import { PARTS } from '../names.ts';
import { Figure } from './Figure.tsx';
import { Add, Head, Remove, Row, type Open, type View } from './parts.tsx';
import { paperName, source } from './values.ts';

const MOST = LIMITS.topics;

export const TopicForm = ({ topic: t, back, open, addPaper, remove }: {
  topic: Content['topics'][number]; back(): void; open: Open; addPaper(topics: string[], from: View): void; remove(): void;
}) => {
  const { content } = useEdit(), at = `topic/${t.id}/`, here: View = { name: 'topic', id: t.id, back: true };
  return (
    <>
      <Head title={nameOf(t.name) || '새 주제'} sub="연구 주제" back={back} />
      <Pair path={at + 'name'} label={PARTS.name} limit={MOST.name} blank="필수" />
      <Pair path={at + 'line'} label={PARTS.line} limit={MOST.line} blank="비우면 전체 이름 표시" />
      <Pair path={at + 'full'} label={PARTS.full} limit={MOST.full} />
      <Pairs path={at + 'parts'} label={PARTS.parts} one="세부 주제" limit={MOST.parts} />
      <Pair path={at + 'background'} label={PARTS.background} long limit={MOST.background} />
      <Pair path={at + 'method'} label={PARTS.method} long limit={MOST.method} />
      <Figure path={at + 'figure'} label={PARTS.figure} it="그림" alt />
      <fieldset data-field={at + 'papers'}>
        <legend>관련 논문</legend>
        {related(content.papers, t.id).map(({ id = '', ...p }) => <Row key={id} title={paperName(p)} sub={source(p)} onClick={() => open({ name: 'paper', id, from: here }, 'paper/' + id)} />)}
        <Add onClick={() => addPaper([t.id], here)}>논문 추가</Add>
      </fieldset>
      <Remove onClick={remove}>이 주제 지우기</Remove>
    </>
  );
};
