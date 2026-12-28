// 없는 주소로 왔을 때의 화면: 메뉴 줄, 파란 카드 하나, 바닥글. pages/404.astro가 두 언어의 것을 한 HTML에 넣는다. behavior/start.ts는 .lost를 보고 사이트 안의 이동을 하지 않는다.
import { NAV, WORDS } from './copy.ts';
import { Back } from './detail.tsx';
import { paths } from './paths.ts';
import { Shell } from './Shell.tsx';
import { pick, type View } from './view.tsx';

export const LostPage = (view: View) => {
  const { lang } = view;
  return (
    <Shell {...view}>
      <div className="page lost">
        <section className="hero">
          <Back lang={lang} to={paths.home(lang)} name={NAV[0]!.name} say={WORDS.backHome} />
          <div className="rise">
            <h1 className="title">{pick(lang, WORDS.lost)}</h1>
            <p className="full">{pick(lang, WORDS.lostWhy)}</p>
          </div>
        </section>
      </div>
    </Shell>
  );
};
