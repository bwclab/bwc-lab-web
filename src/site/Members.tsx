// 구성원: 페이지의 폭을 다 쓰는 명부에 과정마다 명단이 있다. 한 사람을 누르면 그 사람의 팝업(Popup.tsx)이 열린다.
import type { Member } from '../lab/types.ts';
import { WORDS } from './copy.ts';
import { Mail, Nothing, Part, Table, Under } from './parts.tsx';
import { paths } from './paths.ts';
import { marks, parted, pick, whole, type View } from './view.tsx';

export type One = Pick<View, 'lang' | 'edit'> & { member: Member };

/** 사진이 없을 때의 기본 그림: 머리와 어깨. 사진 자리와 같은 4:5 */
const Silhouette = () => (
  <svg className="silhouette" viewBox="0 0 120 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="60" cy="61" r="25" /><path d="M9 150c0-29 22-48 51-48s51 19 51 48z" /></svg>
);

/** 한 사람의 사진. 사진이 없으면 그 자리에 기본 그림이 나온다. 모서리는 놓인 곳이 정한다. now: 화면에 가까워질 때까지 기다리지 않고 바로 받는다 */
export const MemberPhoto = ({ member: m, lang, edit, now }: One & { now?: boolean }) => (
  <div className="tile" {...marks(edit)(`member/${m.id}/photo`)}>
    {m.photo === 'wanted' ? <span className="empty">{pick(lang, WORDS.photo)}</span>
      : m.photo ? <img src={m.photo.src} alt="" loading={now ? undefined : 'lazy'} /> : <Silhouette />}
  </div>
);

/** 한 사람에 대해 아는 것. 모르는 것은 빠진다. 명단과 팝업이 같은 줄을 쓴다 */
export const factsOf = ({ member: m, lang, edit }: One) => {
  const at = (field: string) => marks(edit)(`member/${m.id}/${field}`);
  return [
    ...(m.department ? [{ name: WORDS.department, at: at('department'), value: whole(pick(lang, m.department)) }] : []),
    ...(m.degree ? [{ name: WORDS.degree, at: at('degree'), value: pick(lang, m.degree) }] : []),
    ...(m.affiliation ? [{ name: WORDS.affiliation, at: at('affiliation'), value: parted(pick(lang, m.affiliation)) }] : []),
    ...(m.email ? [{ name: WORDS.email, at: at('email'), value: <Mail address={m.email} /> }] : []),
  ];
};

/** 왼쪽에 사진, 오른쪽에 이름과 아는 것 */
const Peer = ({ member: m, lang, edit, alumni }: One & { alumni: boolean }) => {
  const at = (field = '') => marks(edit)(`member/${m.id}${field}`);
  const facts = [...(alumni ? [] : [{ name: WORDS.course, at: at('/course'), value: pick(lang, m.course) }]), ...factsOf({ member: m, lang, edit })];
  return (
    <li className="peer" id={'who-' + m.id} {...at()}>
      <MemberPhoto member={m} lang={lang} edit={edit} />
      <div className="its">
        <p className="named" {...at('/name')}><a className="into" aria-haspopup="dialog" href={paths.member(lang, m.id)}>{pick(lang, m.name)}</a></p>
        {facts.length > 0 && <Table lang={lang} rows={facts} inside />}
      </div>
    </li>
  );
};

export const Members = ({ lab: { members }, lang, edit }: View) => {
  if (!members.length) return <Part lang={lang} id="members" over><Nothing lang={lang} /></Part>;
  const count = members.reduce((n, l) => (l.id === 'alumni' ? n : n + l.people.length), 0); // 지금 있는 사람만 센다
  return (
    <Part lang={lang} id="members" over more={count > 0 && <Under>{pick(lang, WORDS.people(count))}</Under>}>
      <div className="roster">
        {members.map((l) => (
          <section className="group" key={l.id} data-in="" data-stay="" {...marks(edit)('members/' + l.id)}>
            <h3><span>{pick(lang, l.name)}<span>{` ${l.people.length}`}</span></span></h3>
            <ul>{l.people.map((m) => <Peer key={m.id} member={m} lang={lang} edit={edit} alumni={l.id === 'alumni'} />)}</ul>
          </section>
        ))}
      </div>
    </Part>
  );
};
