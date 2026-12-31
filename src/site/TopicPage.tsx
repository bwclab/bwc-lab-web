// 연구 주제의 세부 페이지: 파란 카드에 이름과 다른 주제로 가는 탭이 있고, 그 아래에 세부 연구 주제, 연구 배경, 연구 방법, 개념도, 공개 코드, 관련 논문,
// 옆 주제로 가는 링크가 이어진다. 빈 것은 빠지고, 글이나 개념도 가운데 하나만 있으면 한 단으로 놓인다(lone).
import { hasAbout } from '../lab/pages.ts';
import { range } from '../lab/papers.ts';
import { hasPage, papersOf } from '../lab/topics.ts';
import type { Topic } from '../lab/types.ts';
import { NAV, WORDS } from './copy.ts';
import { Back, TabbedHero, wait } from './detail.tsx';
import { Papers } from './Papers.tsx';
import { paths } from './paths.ts';
import { Arrow, marks, pick, whole, type View } from './view.tsx';

/** 주제는 연구실 소개의 링크로도 열린다 */
const about = NAV.find((n) => n.id === 'about')!;
/** 탭이 한 줄에 다 놓이지 않는 폭에서 한 줄에 놓이는 수 */
const colsOf = (n: number) => (n <= 3 ? n : n % 4 === 0 || n === 7 ? 4 : 3);

export const TopicPage = ({ lab, lang, edit, id }: View & { id: string }) => {
  const topics = lab.topics.filter((t) => hasPage(lab, t)), n = topics.length, now = topics.findIndex((t) => t.id === id), t = topics[now]!;
  const papers = papersOf(lab, id), mark = (k: string) => marks(edit)(`topic/${id}/${k}`), name = pick(lang, t.name);
  const texts = [
    ...(t.parts.length ? [{ k: 'parts' as const, body: <ul>{t.parts.map((p, i) => <li key={i}><span>{whole(pick(lang, p))}</span></li>)}</ul> }] : []),
    ...(['background', 'method'] as const).flatMap((k) => { const both = t[k]; return both ? [{ k, body: pick(lang, both).map((s, i) => <p key={i}>{whole(s)}</p>) }] : []; }),
  ];
  const way = (to: Topic, side: 'left' | 'right') => (
    <a className={side === 'left' ? 'way prev' : 'way next'} href={paths.topic(lang, to.id)}>
      {side === 'left' && <Arrow way="left" />}<span>{pick(lang, to.name)}</span>{side === 'right' && <Arrow way="right" />}
    </a>
  );
  return (
    <div className="page fields">
      <TabbedHero
        label={pick(lang, WORDS.subjects)} cols={colsOf(n)}
        tabs={topics.map((o) => <a className="sub" key={o.id} id={'tab-' + o.id} href={paths.topic(lang, o.id)} aria-current={o === t ? 'page' : undefined}>{pick(lang, o.name)}</a>)}
      >
        <Back lang={lang} to={paths.part(lang, 'topic-' + id)} name={WORDS.research} say={WORDS.backToResearch} from="home" />
        {hasAbout(lab) && <Back lang={lang} to={paths.part(lang, about.id)} name={about.name} say={WORDS.backToAbout} from={about.id} hidden />}
        <div className="head rise">
          <div>
            <h1 className="title" {...mark('name')}>{name}</h1>
            {t.full.join() !== t.name.join() && <p className="full" {...mark('full')}>{pick(lang, t.full)}</p>}
          </div>
          <p>{papers.length ? <>{pick(lang, WORDS.count(papers.length))}<br />{range(papers)}</> : t.codes.length > 0 && pick(lang, WORDS.codes(t.codes.length))}</p>
        </div>
      </TabbedHero>
      <div id="topic">
        {(texts.length > 0 || t.figure) && (
          <div className={texts.length && t.figure ? 'whole-topic' : 'whole-topic lone'} data-stay="">
            {texts.length > 0 && <div>{texts.map(({ k, body }, i) => <section className="rise" key={k} {...mark(k)} style={wait(i)}><h2>{pick(lang, WORDS[k])}</h2>{body}</section>)}</div>}
            {t.figure && (
              <div className="picture rise" {...mark('figure')} data-picture-slot={t.figure === 'wanted' ? '' : undefined} style={wait(1)}>
                {t.figure === 'wanted' ? pick(lang, WORDS.figure) : <img src={t.figure.src} alt={pick(lang, t.figure.alt)} />}
              </div>
            )}
          </div>
        )}
        {t.codes.length > 0 && (
          <section className="codes rise" style={wait(4)}>
            <h2>{pick(lang, WORDS.releases)}</h2>
            <ul>
              {t.codes.map((p, i) => (
                <li className="entry" key={p.id ?? i} {...marks(edit)('paper/' + p.id)}>
                  <span className="name">{p.link ? <a href={p.link}>{pick(lang, p.title)}</a> : pick(lang, p.title)}</span>
                  <span className="side">{p.label}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {papers.length > 0 && (
          <section className="related" data-stay="">
            <h2 {...mark('papers')}>{pick(lang, WORDS.papers)}</h2>
            <Papers papers={papers} level="h3" turn="a" lang={lang} edit={edit} />
          </section>
        )}
      </div>
      {/* 옆 주제. 마지막 주제의 다음은 첫 주제이고, 주제가 둘이면 이전과 다음이 같으므로 왼쪽 칸을 비운다 */}
      {n > 1 && (
        <nav className="ways" aria-label={pick(lang, WORDS.others)}>
          {n > 2 ? way(topics[(now + n - 1) % n]!, 'left') : <span />}
          {way(topics[(now + 1) % n]!, 'right')}
        </nav>
      )}
    </div>
  );
};
