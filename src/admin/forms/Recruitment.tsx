import { LIMITS } from '../../lab/rules.ts';
import { nameOf } from '../edit.ts';
import { Pair } from '../fields.tsx';
import { APPLY, RECRUITMENT } from '../names.ts';
import { Lines, type Entry, type LinesProps } from './Lines.tsx';
import { Head } from './parts.tsx';
import { Email, Told } from './shared.tsx';
import { inOne, notWeb } from './values.ts';

const MOST = LIMITS.recruitment, EACH = '한 줄에 하나씩';
const text = (r: Entry) => (nameOf(r.what) ? nameOf(r.text) : '');

const position: LinesProps['form'] = (_, at) => (
  <>
    <Pair path={`${at}/what`} label="모집 대상" limit={MOST.positions.what} />
    <Pair path={`${at}/text`} label="지원 자격" hint={EACH} long limit={MOST.positions.text} />
  </>
);
const way: LinesProps['form'] = (_, at) => (
  <>
    <Pair path={`${at}/what`} label="지원하는 사람" limit={MOST.apply.what} />
    <Pair path={`${at}/send`} label={APPLY.send} hint={EACH} long limit={MOST.apply.send} />
    <Pair path={`${at}/until`} label={APPLY.until} hint={EACH} long limit={MOST.apply.until} />
    <Email path={`${at}/email`} placeholder="비우면 연락처 이메일 표시" />
    <Pair path={`${at}/link`} label="링크 이름" limit={MOST.apply.link} blank="비우면 사이트 이름 표시" />
    <Pair path={`${at}/url`} label="링크 주소" spellCheck={false} wrong={notWeb} blank="https://" />
  </>
);

export const RecruitmentForm = ({ back }: { back(): void }) => (
  <>
    <Head title="연구원 모집" back={back} />
    <Lines path="recruitment/positions" label={RECRUITMENT.positions} one="모집 대상" most={MOST.positions.most} about={(r) => (nameOf(r.what) ? inOne(r.text) : '')} form={position} />
    <Lines path="recruitment/environment" label={RECRUITMENT.environment} one="환경" most={MOST.environment.most} about={text} form={(_, at) => <Told at={at} label="이름" limit={MOST.environment} />} />
    <Lines path="recruitment/support" label={RECRUITMENT.support} one="혜택" most={MOST.support.most} about={text} form={(_, at) => <Told at={at} label="이름" limit={MOST.support} />} />
    <Lines path="recruitment/apply" label={RECRUITMENT.apply} one="지원 방법" most={MOST.apply.most} about={(r) => inOne(r.until)} form={way} />
  </>
);
