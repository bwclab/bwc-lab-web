// 연구 실적의 전체 목록: 파란 카드에 종류의 탭이 있고, 그 아래에 주제의 버튼, 찾는 칸, 해마다의 논문이 있다.
// HTML에는 논문이 모두 있다. 무엇이 처음에 보이고 어떤 글이 나오는지는 behavior/library.js가 정하고, 누른 뒤의 일은 behavior/choose.ts가 한다.
import { range } from '../lab/papers.ts';
import { papersOf } from '../lab/topics.ts';
import { library, START } from './behavior/library.js';
import { KINDS, NAV, WORDS } from './copy.ts';
import { Back, TabbedHero } from './detail.tsx';
import { Papers } from './Papers.tsx';
import { paths } from './paths.ts';
import { pick, type View } from './view.tsx';

export const PublicationsPage = ({ lab, lang, edit }: View) => {
  const { papers } = lab, topics = lab.topics.filter((t) => papersOf(lab, t.id).length), own = NAV.find((n) => n.id === 'publications')!;
  const at = library(papers, KINDS, topics.map((t) => t.id))(START, () => {}, lang === 'en');
  return (
    <div className="page kinds">
      {/* 이름을 따로 감싼다: 이름과 빈칸이 한 글이면 브라우저가 글자를 놓는 자리가 시안과 조금 어긋난다 */}
      <TabbedHero
        list label={at.kindsLabel} cols={5}
        tabs={[{ id: 'all', many: WORDS.all }, ...KINDS].map((k, i) => (
          <button className="sub" key={k.id} type="button" role="tab" id={'kind-' + k.id} aria-controls="papers" aria-selected={at[`s${i}`]} tabIndex={at[`f${i}`]}><span>{pick(lang, k.many)}</span> <span className="sum-of">{at[`n${i}`]}</span></button>
        ))}
      >
        <Back lang={lang} to={paths.part(lang, own.id)} name={NAV[0]!.name} say={WORDS.backHome} />
        <div className="head rise">
          <h1 className="title">{pick(lang, own.name)}</h1>
          <p>{pick(lang, WORDS.count(papers.length))}<br />{range(papers)}</p>
        </div>
      </TabbedHero>
      <div id="papers" role="tabpanel" aria-labelledby={at.tabId} data-stay="">
        <div className="tools">
          <div className="chips" role="group" aria-label={at.topicsLabel}>
            {topics.length > 0 && [{ id: '', name: WORDS.topics }, ...topics].map((t, i) => (
              <button className="chip" key={t.id} type="button" data-topic={t.id} aria-pressed={at[`c${i}`]}>{pick(lang, t.name)}</button>
            ))}
          </div>
          <label className="find">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4 4" /></svg>
            {/* 브라우저가 앞의 글을 되살리면 목록과 어긋난다 */}
            <input type="search" autoComplete="off" aria-label={at.findLabel} placeholder={at.findLabel} />
          </label>
        </div>
        <p className="result" role="status">{at.result}</p>
        <Papers papers={papers} level="h2" turn="a" open={at.years.length} lang={lang} edit={edit}>
          <div className="nothing" hidden><p>{pick(lang, WORDS.noneFound)}</p><button type="button">{pick(lang, WORDS.showAll)}</button></div>
          <button className="wide" type="button" hidden={!at.shown}>{at.shown && at.rest}</button>
        </Papers>
      </div>
    </div>
  );
};
