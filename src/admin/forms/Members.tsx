// 구성원의 명단과 한 사람의 칸
import { isAlumni, isFormer } from '../../lab/prepare.ts';
import { LIMITS } from '../../lab/rules.ts';
import { COURSES, DEGREES } from '../../site/copy.ts';
import type { Content } from '../types.ts';
import { nameOf } from '../edit.ts';
import { Chips, Pair, useEdit } from '../fields.tsx';
import { MEMBER } from '../names.ts';
import { Figure } from './Figure.tsx';
import { Links } from './Links.tsx';
import { Add, Head, Order, Remove, Row, type Open, type View } from './parts.tsx';
import { Email } from './shared.tsx';
import { courseName, crew, lacking, personName } from './values.ts';

const MOST = LIMITS.members;
const DEGREE_OPTIONS = [...DEGREES.map((d) => [d.id, d.one[1]] as const), ['', '적지 않음'] as const];

/** 화면과 같은 명단. 이름 아래에는 아직 없는 것이 나온다 */
export const Members = ({ back, open, addMember }: { back(): void; open: Open; addMember(from: View): void }) => {
  const { members } = useEdit().content, here: View = { name: 'members', back: true };
  const below = (m: Content['members'][number], list: string) => {
    const none = lacking(m);
    return [m.course !== list && courseName(m.course), none ? `${none} 없음` : nameOf(m.department)].filter(Boolean).join(' · ');
  };
  return (
    <>
      <Head title="구성원" sub={`${members.filter((m) => !isFormer(m)).length}명`} back={back} />
      <div className="act"><Add onClick={() => addMember(here)}>구성원 추가</Add></div>
      {crew(members).map(({ id, name, people }) => (
        <section key={id} data-field={`members/${id}`}>
          <h3>{name} <span>{people.length}</span></h3>
          {people.map((m, i) => (
            <div className="pairrow" key={m.id}>
              <Row title={personName(m)} sub={below(m, id)} onClick={() => open({ name: 'member', id: m.id, from: here }, `member/${m.id}/all`)} />
              <Order kind="member" id={m.id} name={personName(m)} at={`member/${m.id}`} first={!i} last={i === people.length - 1} />
            </div>
          ))}
        </section>
      ))}
    </>
  );
};

export const MemberForm = ({ member: m, back, remove }: { member: Content['members'][number]; back(): void; remove(): void }) => {
  const { set, show } = useEdit(), at = `member/${m.id}`;
  return (
    <>
      <Head title={nameOf(m.name) || '새 구성원'} sub={courseName(m.course)} back={back} />
      <p className="lead">사진, 이메일, 홈페이지는 본인 동의를 받은 것만</p>
      <Pair path={`${at}/name`} label={MEMBER.name} limit={MOST.name} blank="필수" />
      <Chips
        path={`${at}/course`} label={MEMBER.course} options={COURSES.map((c) => [c.id, courseName(c.id)] as const)} value={m.course ?? ''}
        onChange={(v) => { set(`${at}/course`, v); show(`${at}/course`); }}
      />
      {isAlumni(m) && (
        <Chips
          path={`${at}/degree`} label={MEMBER.degree} hint="연구실에서 받은 최종 학위" options={DEGREE_OPTIONS} value={m.degree ?? ''}
          onChange={(v) => { set(`${at}/degree`, v); show(`${at}/degree`); }}
        />
      )}
      {isFormer(m) && <Pair path={`${at}/affiliation`} label={MEMBER.affiliation} hint={isAlumni(m) ? '졸업 후 직장이나 학교' : '지금 직장이나 학교'} limit={MOST.affiliation} />}
      <Figure path={`${at}/photo`} label={MEMBER.photo} it="사진" most={960} place={false} hint="4:5 비율로 잘림" />
      <Pair path={`${at}/department`} label={MEMBER.department} limit={MOST.department} />
      <Email path={`${at}/email`} />
      <Links path={`${at}/links`} label={MEMBER.links} most={MOST.links} hint="개인 홈페이지, 링크드인, 깃허브 등" />
      <Remove onClick={remove}>이 구성원 지우기</Remove>
    </>
  );
};
