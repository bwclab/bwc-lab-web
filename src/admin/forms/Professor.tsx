import { LIMITS } from '../../lab/rules.ts';
import { DEEDS } from '../../site/copy.ts';
import { Chips, One, Pair, Pairs, Year } from '../fields.tsx';
import { PROFESSOR } from '../names.ts';
import { Figure } from './Figure.tsx';
import { Lines, type LinesProps } from './Lines.tsx';
import { Head } from './parts.tsx';
import { Email } from './shared.tsx';
import { notWeb } from './values.ts';

const MOST = LIMITS.professor;
type Form = LinesProps['form'];

const Two = ({ at, what, where }: { at: string; what: string; where: string }) => (
  <>
    <Pair path={`${at}/what`} label={what} limit={MOST.what} blank="비우면 아래 내용 표시" />
    <Pair path={`${at}/where`} label={where} limit={MOST.where} />
  </>
);
const study: Form = (r, at, set) => (
  <>
    <Two at={at} what="학위와 전공" where="학교" />
    <Year path={`${at}/year`} value={r.year} onChange={(v) => set('year', v)} />
  </>
);
const work: Form = (r, at, set) => (
  <>
    <Two at={at} what="직위" where="기관" />
    <div className="two">
      <Year path={`${at}/from`} label="시작 연도" value={r.from} onChange={(v) => set('from', v)} />
      <Year
        path={`${at}/to`} label="끝 연도" value={r.to} note={r.from ? '비우면 "현재"로 표시' : ''}
        wrong={r.from && r.to && r.to < r.from ? '시작 연도보다 이릅니다.' : ''} onChange={(v) => set('to', v)}
      />
    </div>
  </>
);
const deed: Form = (r, at, set) => (
  <>
    <Chips path={`${at}/kind`} label="종류" options={DEEDS.map((d) => [d.id, d.one[1]])} value={r.kind || 'other'} onChange={(v) => set('kind', v)} />
    <Two at={at} what="내용" where="기관이나 출판사" />
    <Year path={`${at}/year`} value={r.year} onChange={(v) => set('year', v)} />
    <One path={`${at}/url`} label="링크 주소" value={String(r.url || '')} spellCheck={false} placeholder="https://" note={notWeb(String(r.url || ''))} onChange={(t) => set('url', t.trim())} />
  </>
);

export const ProfessorForm = ({ back }: { back(): void }) => (
  <>
    <Head title="지도교수" back={back} />
    <Figure path="professor/photo" label={PROFESSOR.photo} it="사진" hint="4:5 비율로 잘림" />
    <Pair path="professor/name" label={PROFESSOR.name} limit={MOST.name} />
    <Pair path="professor/title" label={PROFESSOR.title} limit={MOST.title} />
    <Email path="professor/email" />
    <Lines path="professor/education" label={PROFESSOR.education} one="학력" most={MOST.education} form={study} />
    <Lines path="professor/career" label={PROFESSOR.career} one="경력" most={MOST.career} form={work} />
    <Pairs path="professor/interests" label={PROFESSOR.interests} one="연구 분야" limit={MOST.interests} />
    <Lines path="professor/activities" label={PROFESSOR.activities} one="활동" most={MOST.activities} form={deed} />
  </>
);
