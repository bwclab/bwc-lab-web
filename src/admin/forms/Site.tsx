import { LIMITS } from '../../lab/rules.ts';
import type { RawPicture } from '../../lab/types.ts';
import { Pair, Pairs, useEdit } from '../fields.tsx';
import { SITE } from '../names.ts';
import { Figure, pictureIn } from './Figure.tsx';
import { Head } from './parts.tsx';

export const SiteForm = ({ back }: { back(): void }) => (
  <>
    <Head title="연구실 정보" back={back} />
    <Pair path="site/name" label={SITE.name} hint="첫 페이지에 크게, 모든 페이지의 맨 아래에 작게 나옵니다." />
    <Pair path="site/school" label={SITE.school} />
    <Pair path="site/university" label={SITE.university} />
    <Logo />
    <Pairs path="site/areas" label={SITE.areas} one="연구 분야" hint="첫 페이지의 '연구 분야' 제목 아래에 나옵니다." limit={LIMITS.site.areas} />
  </>
);

/** 학교 로고. 파일 하나로 두 언어에 쓰고, 영어 화면의 것을 따로 둘 수 있다 */
const Logo = () => {
  const { ko, en } = useEdit().content.site.logo ?? {}, its = { it: '로고 그림', sized: true };
  const night = (f: RawPicture) => (pictureIn(f)?.dark ? ' 다크 테마에서는 같은 로고가 흰색으로 나옵니다.' : ' 다크 테마에서는 흰 바탕 위에 나옵니다.');
  return (
    <div data-field="site/logo">
      <Figure
        path="site/logo/ko" label={SITE.logo} {...its} fits={`첫 페이지의 파란 카드 오른쪽 아래에 원래 색 그대로 나옵니다.${night(ko)} 가로로 긴 로고가 알맞습니다.`}
        blank={pictureIn(en) ? '비워 두면 영어 화면의 로고가 함께 나옵니다.' : ko ? '' : '로고 그림이 없어 파란 카드에 대학교 이름이 글자로 나옵니다.'}
      />
      <Figure path="site/logo/en" label={`${SITE.logo} (영어 화면)`} {...its} fits={`영어 화면에만 나옵니다.${night(en)}`} blank="비워 두면 위와 같은 로고가 나옵니다." place={false} />
    </div>
  );
};
