// 지도교수: 사진, 이메일, 연구 분야가 있는 카드. 학력, 경력, 주요 활동은 카드를 누르면 가는 세부 페이지에 있고, 셋 다 비면 카드가 눌리지 않는다.
import { WORDS } from './copy.ts';
import { Mail, Part, Slot, Table } from './parts.tsx';
import { paths } from './paths.ts';
import { Arrow, home, joined, marks, pick, whole, type View } from './view.tsx';

const LISTS = ['education', 'career', 'activities'] as const;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const Professor = ({ lab: { professor: p, site }, lang, edit }: View) => {
  const mark = marks(edit), at = (k: string) => mark('professor/' + k), behind = LISTS.filter((k) => p[k].length);
  const title = p.title && <span {...at('title')}>{pick(lang, p.title)}</span>, place = home(site, lang, edit), lives = place && <span {...mark('site/school')}>{place}</span>;
  // 연구 분야를 한 문장으로. 줄은 두 분야 사이에서 바뀐다
  const interests = p.interests.map((both, i) => {
    const s = pick(lang, both), last = i === p.interests.length - 1;
    return <span className="bit" key={i}>{whole((i ? s : capital(s)) + (last ? '' : ','))}</span>;
  }).flatMap((bit, i) => (i ? [' ', bit] : [bit]));
  const facts = [
    ...(p.email ? [{ name: WORDS.email, at: at('email'), value: <Mail address={p.email} /> }] : []),
    ...(interests.length ? [{ name: WORDS.interests, at: at('interests'), value: interests }] : []),
  ];
  return (
    <Part lang={lang} id="professor">
      <div className={['who', p.photo && 'pictured', behind.length && 'gate'].filter(Boolean).join(' ')} id="to-professor" data-in="" data-stay="">
        {p.photo && (
          <div className="photo">
            {p.photo === 'wanted' ? <Slot lang={lang} label={WORDS.photo} {...at('photo')} /> : <div {...at('photo')}><img src={p.photo.src} alt={p.name ? pick(lang, p.name) : ''} /></div>}
          </div>
        )}
        <div className="words">
          <div className="called">
            {p.name && <h3 {...at('name')}>{pick(lang, p.name)}</h3>}
            {(title || lives) && <p>{joined(title, title && lives ? ', ' : '', lives)}</p>}
          </div>
          {facts.length > 0 && <Table inside lang={lang} rows={facts} />}
          {behind.length > 0 && <p className="enter"><a className="into" href={paths.professor(lang)}>{pick(lang, WORDS.see(behind.map((k) => WORDS[k])))}<Arrow way="right" /></a></p>}
        </div>
      </div>
    </Part>
  );
};
