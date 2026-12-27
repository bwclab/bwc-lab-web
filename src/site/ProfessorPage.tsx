// 지도교수의 세부 페이지: 파란 카드에 이름, 소속, 이메일, 사진이 있고, 그 아래에 학력, 경력, 연구 분야, 주요 활동이 장마다 이어진다. 빈 장은 빠진다.
import type { Line } from '../lab/types.ts';
import { NAV, WORDS } from './copy.ts';
import { Back, wait } from './detail.tsx';
import { paths } from './paths.ts';
import { role } from './Professor.tsx';
import { capital, marks, pick, whole, type View } from './view.tsx';

const CHAPTERS = ['education', 'career', 'interests', 'activities'] as const;

export const ProfessorPage = (view: View) => {
  const { lab: { professor: p }, lang, edit } = view, at = (k: string) => marks(edit)('professor/' + k), its = role(view);
  const [top, own] = [NAV[0]!, NAV.find((n) => n.id === 'professor')!];
  const step = (k: string) => (r: Line) => (
    <li className="step" key={r.i} data-stay="" {...at(`${k}/${r.i}`)}>
      <span className="years">{pick(lang, r.when)}</span>
      <div>
        <p className="what">{r.link ? <a href={r.link}>{pick(lang, r.what)}</a> : pick(lang, r.what)}</p>
        {r.where && <p>{pick(lang, r.where)}</p>}
      </div>
      {r.kind && <span className="sort">{pick(lang, r.kind)}</span>}
    </li>
  );
  return (
    <div className="page person">
      <section className="hero">
        <div>
          <Back lang={lang} to={paths.part(lang, 'professor')} name={top.name} say={WORDS.backHome} />
          <div className="rise">
            <h1 className="title" {...at('name')}>{pick(lang, p.name ?? own.name)}</h1>
            {its && <p className="full">{its}</p>}
            {p.email && <p className="mail"><a {...at('email')} href={'mailto:' + p.email}>{p.email}</a></p>}
          </div>
        </div>
        {p.photo && (
          <div className="face rise" {...at('photo')} style={wait(1)}>
            {p.photo === 'wanted' ? <div>{pick(lang, WORDS.photo)}</div> : <img src={p.photo.src} alt={p.name ? pick(lang, p.name) : ''} />}
          </div>
        )}
      </section>
      {CHAPTERS.filter((k) => p[k].length).map((k, n) => (
        <section className="chapter rise" key={k} data-stay="" {...at(k)} style={wait(n)}>
          <h2>{pick(lang, WORDS[k])}</h2>
          {k === 'interests'
            ? <ul className="terms">{p.interests.map((a, i) => <li className="term" key={i}><span>{whole(capital(pick(lang, a)))}</span></li>)}</ul>
            : <ul>{p[k].map(step(k))}</ul>}
        </section>
      ))}
    </div>
  );
};
