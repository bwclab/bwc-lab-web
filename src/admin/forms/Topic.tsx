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
      <Pair path={at + 'name'} label={PARTS.name} hint="첫 페이지의 카드, 주제 페이지의 제목, 연구 실적의 주제 버튼에 나옵니다." limit={MOST.name} blank="이름이 있어야 화면에 나옵니다" />
      <Pair path={at + 'line'} label={PARTS.line} hint="첫 페이지의 카드에서 이름 아래에 나옵니다." limit={MOST.line} blank="비우면 전체 이름이 나옵니다" />
      <Pair path={at + 'full'} label={PARTS.full} hint="주제 페이지에서 이름 아래에 나옵니다." limit={MOST.full} blank="비우면 이 줄이 빠집니다" />
      <Pairs path={at + 'parts'} label={PARTS.parts} one="세부 주제" hint="첫 페이지의 카드와 주제 페이지에 나옵니다. 휴대폰에서는 주제 페이지에만 나옵니다." limit={MOST.parts} />
      <Pair path={at + 'background'} label={PARTS.background} hint="주제 페이지에 나옵니다." long limit={MOST.background} blank="비우면 이 상자가 빠집니다" />
      <Pair path={at + 'method'} label={PARTS.method} hint="주제 페이지에 나옵니다." long limit={MOST.method} blank="비우면 이 상자가 빠집니다" />
      <Figure path={at + 'figure'} label={PARTS.figure} it="그림" fits="비율과 상관없이 상자 안에 다 보이게 맞춰집니다." alt />
      <fieldset data-field={at + 'papers'}>
        <legend>관련 논문</legend>
        <p className="hint">이 주제를 고른 논문은 주제 페이지에 모두 나옵니다.</p>
        {related(content.papers, t.id).map(({ id = '', ...p }) => <Row key={id} title={paperName(p)} sub={source(p)} onClick={() => open({ name: 'paper', id, from: here }, 'paper/' + id)} />)}
        <Add onClick={() => addPaper([t.id], here)}>논문 추가</Add>
      </fieldset>
      <Remove onClick={remove}>이 주제 지우기</Remove>
    </>
  );
};
