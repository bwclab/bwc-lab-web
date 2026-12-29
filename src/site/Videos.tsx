// 영상: 연구실 소개의 바로 아래에 종류마다 한 줄로 놓인다. 메뉴에는 없어서 읽는 동안 메뉴에는 연구실 소개가 표시된다.
// 여기서 재생하지 않는다: 카드는 유튜브로 가는 링크이고, 유튜브에서 받는 것은 정지 화면뿐이다.
import type { Video } from '../lab/types.ts';
import { WORDS } from './copy.ts';
import { Beside, Entries } from './parts.tsx';
import { marks, narrow, pick, type View } from './view.tsx';

const Clip = ({ video: v, lang, edit, at }: Pick<View, 'lang' | 'edit'> & { video: Video; at: string }) => {
  const title = pick(lang, v.what);
  return (
    <li className="clip" data-in="" {...marks(edit)(at)}>
      <div className="still">
        <img src={v.still} alt="" loading="lazy" />
        <svg className="play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.6v12.8a.8.8 0 0 0 1.2.7l10.2-6.4a.8.8 0 0 0 0-1.4L9.2 4.9a.8.8 0 0 0-1.2.7z" /></svg>
      </div>
      <div>
        <h4 className="titled"><a className="into" lang={/[가-힣]/.test(title) ? 'ko' : 'en'} href={v.link}>{narrow(title)}</a></h4>
        {v.text && <p className="more">{narrow(pick(lang, v.text))}</p>}
      </div>
    </li>
  );
};

export const Videos = ({ lab: { videos }, lang, edit }: View) => videos.length > 0 && (
  <section id="videos" data-stay="">
    <div className="line" data-in="line" />
    <Beside title={pick(lang, WORDS.videos)}>
      <Entries lang={lang} rows={videos.map(({ id, name, videos }) => ({
        name, at: marks(edit)('about/' + id), body: <ul className="clips">{videos.map((v) => <Clip key={v.i} video={v} lang={lang} edit={edit} at={`about/${id}/${v.i}`} />)}</ul>,
      }))} />
    </Beside>
  </section>
);
