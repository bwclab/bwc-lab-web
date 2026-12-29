// 구성원의 명단과 한 사람의 칸
import { isAlumni } from '../../lab/prepare.ts';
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
      <Head title="구성원" sub={`${members.filter((m) => !isAlumni(m)).length}명`} back={back} />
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
      <p className="lead">비운 항목은 화면에 나오지 않습니다. 사진, 이메일, 홈페이지는 본인이 올려도 된다고 한 것만 넣어 주세요.</p>
      <Pair path={`${at}/name`} label={MEMBER.name} limit={MOST.name} blank="이름이 있어야 화면에 나옵니다" />
      <Chips
        path={`${at}/course`} label={MEMBER.course} options={COURSES.map((c) => [c.id, courseName(c.id)] as const)} value={m.course ?? ''}
        onChange={(v) => { set(`${at}/course`, v); show(`${at}/course`); }}
      />
      {isAlumni(m) && (
        <>
          <Chips
            path={`${at}/degree`} label={MEMBER.degree} hint="연구실에서 마지막으로 받은 학위입니다." options={DEGREE_OPTIONS} value={m.degree ?? ''}
            onChange={(v) => { set(`${at}/degree`, v); show(`${at}/degree`); }}
          />
          <Pair path={`${at}/affiliation`} label={MEMBER.affiliation} hint="졸업한 뒤의 직장이나 학교입니다. 학위와 함께 이름 아래에 나옵니다." limit={MOST.affiliation} />
        </>
      )}
      <Figure
        path={`${at}/photo`} label={MEMBER.photo} it="사진" most={960} place={false} fits="세로로 긴 4:5 비율로 보입니다. 넘치는 부분은 잘립니다."
        blank="사진이 없으면 그 자리에 기본 그림(사람 모양)이 나옵니다."
      />
      <Pair path={`${at}/department`} label={MEMBER.department} hint="이름 아래에 나옵니다." limit={MOST.department} />
      <Email path={`${at}/email`} />
      <Links
        path={`${at}/links`} label={MEMBER.links} most={MOST.links}
        hint="개인 홈페이지, 링크드인, 깃허브 같은 주소를 붙여 넣습니다. 구성원을 누르면 뜨는 팝업에 아이콘으로 나오고, 아이콘은 주소에 따라 자동으로 정해집니다."
      />
      <Remove onClick={remove}>이 구성원 지우기</Remove>
    </>
  );
};
