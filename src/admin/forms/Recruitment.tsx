import { LIMITS } from '../../lab/rules.ts';
import { nameOf } from '../edit.ts';
import { Pair } from '../fields.tsx';
import { APPLY, RECRUITMENT } from '../names.ts';
import { Lines, type Entry, type LinesProps } from './Lines.tsx';
import { Head } from './parts.tsx';
import { Email, Told } from './shared.tsx';
import { inOne, notWeb } from './values.ts';

const MOST = LIMITS.recruitment, EACH = '한 줄에 하나씩 적습니다.';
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
    <Pair path={`${at}/send`} label={APPLY.send} hint={EACH} long limit={MOST.apply.send} blank="비우면 이 줄이 빠집니다" />
    <Pair path={`${at}/until`} label={APPLY.until} hint={EACH} long limit={MOST.apply.until} blank="비우면 이 줄이 빠집니다" />
    <Email path={`${at}/email`} placeholder="비우면 연락처의 이메일이 나옵니다" />
    <Pair path={`${at}/link`} label="링크 이름" hint="공지나 입학 안내로 가는 링크입니다. 주소를 적으면 나옵니다." limit={MOST.apply.link} blank="비우면 사이트 이름이 나옵니다" />
    <Pair path={`${at}/url`} label="링크 주소" spellCheck={false} wrong={notWeb} blank="https://로 시작하는 주소" />
  </>
);

export const RecruitmentForm = ({ back }: { back(): void }) => (
  <>
    <Head title="연구원 모집" back={back} />
    <Lines path="recruitment/positions" label={RECRUITMENT.positions} one="모집 대상" most={MOST.positions.most} about={(r) => (nameOf(r.what) ? inOne(r.text) : '')} form={position} />
    <Lines path="recruitment/environment" label={RECRUITMENT.environment} one="환경" most={MOST.environment.most} about={text} form={(_, at) => <Told at={at} label="이름" limit={MOST.environment} />} />
    <Lines path="recruitment/support" label={RECRUITMENT.support} one="혜택" most={MOST.support.most} about={text} form={(_, at) => <Told at={at} label="이름" limit={MOST.support} />} />
    <Lines path="recruitment/apply" label={RECRUITMENT.apply} one="지원 방법" hint="한 줄이 카드 하나가 됩니다. 기한은 모집할 때마다 고쳐 주세요." most={MOST.apply.most} about={(r) => inOne(r.until)} form={way} />
  </>
);
