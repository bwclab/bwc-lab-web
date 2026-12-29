import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { LIMITS } from '../../lab/rules.ts';
import { nameOf } from '../edit.ts';
import { Group, Icon, Pair, useEdit } from '../fields.tsx';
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
/** 신청을 받는 이메일. 연락처에서 이메일을 뺐으면 지도교수의 것이 대신 나온다 */
const Reply = ({ at }: { at: string }) => <Email path={`${at}/email`} drops placeholder={`비우면 ${useEdit().content.contact.email === false ? '지도교수' : '연락처'} 이메일 표시`} />;
/** 공지나 입학 안내로 가는 링크. 없는 모집도 있어서 단추로 넣고 뺀다. 뺀 것은 이름과 주소가 함께 비는 것이다 */
const Further = ({ r, at }: { r: Entry; at: string }) => {
  const { set, say } = useEdit(), box = useRef<HTMLDivElement>(null), has = Boolean(nameOf(r.link) || nameOf(r.url));
  const [open, setOpen] = useState(has);
  if (has && !open) setOpen(true); // 뺀 것을 되돌렸다. 고치다가 둘 다 비워도 칸은 남는다
  /** 누른 단추가 없어지므로 초점을 옮긴다 */
  const turn = (next: boolean, to: string) => {
    flushSync(() => { if (!next) set(at, { ...r, link: null, url: null }); setOpen(next); });
    box.current?.querySelector<HTMLElement>(to)?.focus();
  };
  return (
    <div ref={box}>
      {open ? (
        <>
          <Pair path={`${at}/link`} label="링크 이름" limit={MOST.apply.link} blank="비우면 사이트 이름 표시" />
          <Pair path={`${at}/url`} label="링크 주소" spellCheck={false} wrong={notWeb} blank="https://" />
          <div className="buttons"><button type="button" className="soft" onClick={() => { turn(false, 'button'); if (has) say('링크를 뺐습니다.'); }}>링크 빼기</button></div>
        </>
      ) : (
        <Group path={`${at}/link`} label={APPLY.link}>
          <div className="buttons"><button type="button" className="soft" onClick={() => turn(true, 'textarea')}><Icon of="plus" />링크 추가</button></div>
        </Group>
      )}
    </div>
  );
};
const way: LinesProps['form'] = (r, at) => (
  <>
    <Pair path={`${at}/what`} label="지원하는 사람" limit={MOST.apply.what} />
    <Pair path={`${at}/send`} label={APPLY.send} hint={EACH} long limit={MOST.apply.send} />
    <Pair path={`${at}/until`} label={APPLY.until} hint={EACH} long limit={MOST.apply.until} />
    <Reply at={at} />
    <Further key={at} r={r} at={at} />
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
