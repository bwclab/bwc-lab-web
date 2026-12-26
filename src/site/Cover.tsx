// 맨 위의 파란 카드. 연구실 이름과 소속이 있고, 오른쪽 아래를 바탕색으로 파낸 자리에 학교 로고가 원래 색으로 놓인다.
// 로고가 없으면 대학 이름이 글자로 나온다. 다크 테마에서는 흰색 로고(dark)가, 흰색 파일이 없으면 흰 바탕 위에 원래 로고가 나온다.
import type { CSSProperties } from 'react';
import type { Lang, Logo, Site } from '../lab/types.ts';
import { WORDS } from './copy.ts';
import { Slot } from './parts.tsx';
import { joined, marks, other, pick, type View } from './view.tsx';

// 로고는 이 상자 안에 맞춰진다. --k: 휴대폰에서 줄이는 비율
const W = 232, H = 56;
const scaled = (px: number) => `calc(${px}px * var(--k, 1))`;
const fit = ({ w, h }: Logo): CSSProperties => {
  const k = Math.min(W / w, H / h);
  return w && h ? { width: scaled(Math.round(w * k)), height: scaled(Math.round(h * k)) } : { maxWidth: scaled(W), maxHeight: scaled(H) };
};

const Seal = ({ site: { logo, university }, lang, edit }: { site: Site; lang: Lang; edit?: boolean }) => {
  if (!logo) return null;
  const its = logo === 'wanted' ? null : pick(lang, logo), alt = pick(lang, university);
  return (
    <div className="seal" {...marks(edit)('site/logo')}>
      {its ? (
        <>
          <img className="rise day" src={its.src} alt={alt} style={fit(its)} />
          {its.dark && <img className="rise night" src={its.dark} alt={alt} style={fit(its)} />}
        </>
      ) : <Slot lang={lang} label={WORDS.logo} />}
    </div>
  );
};

export const Cover = ({ lab: { site }, lang, edit }: View) => {
  const mark = marks(edit), school = pick(lang, site.school), name = pick(lang, site.university);
  const university = edit ? <span {...mark('site/university')}>{name}</span> : name;
  return (
    <section className="hero">
      <h1 className="title rise" {...mark('site/name')} lang={lang}>{pick(lang, site.name)}</h1>
      <div className="facts">
        <p className="also rise" {...mark('site/name')} lang={other(lang)}>{pick(other(lang), site.name)}</p>
        <p className="school rise" {...mark('site/school')}>
          {site.logo ? school : lang === 'ko' ? joined(university, ' ', school) : joined(school, <br />, university)}
        </p>
        <Seal site={site} lang={lang} edit={edit} />
      </div>
    </section>
  );
};
