// 구성원: 카드 하나에 과정마다 명단이 있다. 한 사람을 누르면 그 사람의 팝업(Popup.tsx)이 열린다.
import type { Member } from '../lab/types.ts';
import { WORDS } from './copy.ts';
import { Mail, Nothing, Part, Under } from './parts.tsx';
import { paths } from './paths.ts';
import { joined, marks, parted, pick, whole, type View } from './view.tsx';

const WIDE = 5; // 카드에서 한 줄에 놓이는 사람 수

export type One = Pick<View, 'lang' | 'edit'> & { member: Member };

/** 한 사람의 사진. 사진이 없으면 그 자리에 이름의 글자가 나온다. 바탕과 모서리는 놓인 곳이 정한다. now: 화면에 가까워질 때까지 기다리지 않고 바로 받는다 */
export const MemberPhoto = ({ member: m, lang, edit, now }: One & { now?: boolean }) => (
  <div className="tile" {...marks(edit)(`member/${m.id}/photo`)}>
    {m.photo === 'wanted' ? <span className="empty">{pick(lang, WORDS.photo)}</span>
      : m.photo ? <img src={m.photo.src} alt="" loading={now ? undefined : 'lazy'} /> : <span className="letters" aria-hidden="true">{pick(lang, m.letters)}</span>}
  </div>
);

const Peer = ({ member: m, lang, edit }: One) => {
  const at = (field = '') => marks(edit)(`member/${m.id}${field}`);
  const degree = m.degree && <span {...at('/degree')}>{pick(lang, m.degree)}</span>, affiliation = m.affiliation && <span {...at('/affiliation')}>{parted(pick(lang, m.affiliation))}</span>;
  return (
    <li className="peer" id={'who-' + m.id} {...at()}>
      <MemberPhoto member={m} lang={lang} edit={edit} />
      <p className="named" {...at('/name')}><a className="into" aria-haspopup="dialog" href={paths.member(lang, m.id)}>{pick(lang, m.name)}</a></p>
      {m.department && <p className="place" {...at('/department')}>{whole(pick(lang, m.department))}</p>}
      {(degree || affiliation) && <p className="place">{joined(degree, degree && affiliation ? ', ' : '', affiliation)}</p>}
      {m.email && <p className="post" {...at('/email')}><Mail address={m.email} /></p>}
    </li>
  );
};

export const Members = ({ lab: { members }, lang, edit }: View) => {
  if (!members.length) return <Part lang={lang} id="members"><Nothing lang={lang} /></Part>;
  const count = members.reduce((n, l) => (l.id === 'alumni' ? n : n + l.people.length), 0); // 지금 있는 사람만 센다
  return (
    <Part lang={lang} id="members" more={count > 0 && <Under>{pick(lang, WORDS.people(count))}</Under>}>
      <div className="roster" data-in="" data-stay="">
        <div className="groups">
          {/* n<사람 수>: 사람이 적은 명단은 한 줄에 함께 놓인다 */}
          {members.map((l) => (
            <section className={`group n${Math.min(WIDE, l.people.length)}`} key={l.id} {...marks(edit)('members/' + l.id)}>
              <h3><span>{pick(lang, l.name)}<span>{` ${l.people.length}`}</span></span></h3>
              <ul>{l.people.map((m) => <Peer key={m.id} member={m} lang={lang} edit={edit} />)}</ul>
            </section>
          ))}
        </div>
      </div>
    </Part>
  );
};
