// 구성원의 팝업. 모든 사람의 내용이 페이지의 맨 뒤에 <template>으로 들어 있고, 열 때 하나만 .panel에 넣는다(behavior/members.ts).
// 구성원의 주소(/members/…)로 만든 HTML에는 그 사람의 내용이 이미 들어 있고 열려 있어서, 자바스크립트가 없어도 보인다. 그때 닫기는 스크롤 페이지로 가는 링크다.
// 팝업은 <main>의 맨 앞에 둔다: HTML이 늦게 오거나 끊겨도 뒤의 페이지보다 그 사람이 먼저다.
import { peopleOf } from '../lab/pages.ts';
import type { Profile as Link } from '../lab/types.ts';
import { WORDS } from './copy.ts';
import { GLOBE, SHAPES } from './icons.ts';
import { MemberPhoto, type One } from './Members.tsx';
import { Mail, Table } from './parts.tsx';
import { paths } from './paths.ts';
import { marks, parted, pick, whole, type View } from './view.tsx';

const Emblem = ({ mark }: { mark: string }) => {
  const shape = SHAPES[mark], [size, d] = shape ?? GLOBE;
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" {...(shape ? { fill: 'currentColor' } : { fill: 'none', stroke: 'currentColor', strokeWidth: 2 })}>
      <path d={d} />
    </svg>
  );
};

/** 사이트의 아이콘. 이름은 마우스나 초점을 올릴 때 나오고(data-name), 아이콘만으로 알 수 없으면 옆에 글자로 적는다 */
const Site = ({ link, lang }: { link: Link } & Pick<One, 'lang'>) => {
  const name = pick(lang, link.name);
  return (
    <a className={link.spelled ? 'site spelled' : 'site'} href={pick(lang, link.to)} {...(link.spelled ? {} : { 'aria-label': name, 'data-name': name })}>
      <Emblem mark={link.mark} />
      {link.spelled && <span>{name}</span>}
    </a>
  );
};

/** 한 사람의 내용. 모르는 것은 빠진다 */
const Profile = ({ member: m, lang, edit, now }: One & { now?: boolean }) => {
  const at = (field = '') => marks(edit)(`member/${m.id}${field}`);
  const known = [
    ...(m.department ? [{ name: WORDS.department, at: at('/department'), value: whole(pick(lang, m.department)) }] : []),
    ...(m.degree ? [{ name: WORDS.degree, at: at('/degree'), value: pick(lang, m.degree) }] : []),
    ...(m.affiliation ? [{ name: WORDS.affiliation, at: at('/affiliation'), value: parted(pick(lang, m.affiliation)) }] : []),
    ...(m.email ? [{ name: WORDS.email, at: at('/email'), value: <Mail address={m.email} /> }] : []),
    ...(m.links.length ? [{ name: WORDS.links, at: at('/links'), value: <span className="sites">{m.links.map((l) => <Site key={l.to[0]} link={l} lang={lang} />)}</span> }] : []),
  ];
  return (
    <div className="profile" {...at()}>
      <MemberPhoto member={m} lang={lang} edit={edit} now={now} />
      <div className="known">
        <div>
          <p className="course" {...at('/course')}>{pick(lang, m.course)}</p>
          <h2 className="whose" id="whose" tabIndex={-1} {...at('/name')}>{pick(lang, m.name)}</h2>
          {m.also && <p className="aka"><span lang={lang === 'ko' ? 'en' : 'ko'}>{pick(lang, m.also)}</span></p>}
        </div>
        {known.length > 0 && <Table lang={lang} rows={known} inside />}
      </div>
    </div>
  );
};

/** who: 처음부터 열려 있는 사람의 id */
export const Popup = ({ lab, lang, edit, who }: View & { who?: string }) => {
  const people = peopleOf(lab), met = people.find((m) => m.id === who);
  if (!people.length) return null;
  return (
    <dialog className="pop" aria-labelledby="whose" open={Boolean(met)}>
      <div className="panel">
        {met && <Profile member={met} lang={lang} edit={edit} now />}
        <a className="away" href={paths.home(lang) + '#members'} aria-label={pick(lang, WORDS.close)}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 5l12 12M17 5L5 17" /></svg>
        </a>
      </div>
    </dialog>
  );
};

/** 팝업에 넣을 모든 사람의 내용 */
export const Profiles = ({ lab, lang, edit }: View) => (
  <>{peopleOf(lab).map((m) => <template key={m.id} data-who={m.id}><Profile member={m} lang={lang} edit={edit} /></template>)}</>
);
