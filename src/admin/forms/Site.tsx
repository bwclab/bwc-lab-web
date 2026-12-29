import { LIMITS } from '../../lab/rules.ts';
import type { RawPicture } from '../../lab/types.ts';
import { Pair, Pairs, useEdit } from '../fields.tsx';
import { SITE } from '../names.ts';
import { Figure, pictureIn } from './Figure.tsx';
import { Head } from './parts.tsx';

export const SiteForm = ({ back }: { back(): void }) => (
  <>
    <Head title="연구실 정보" back={back} />
    <Pair path="site/name" label={SITE.name} />
    <Pair path="site/school" label={SITE.school} />
    <Pair path="site/university" label={SITE.university} />
    <Logo />
    <Pairs path="site/areas" label={SITE.areas} one="연구 분야" limit={LIMITS.site.areas} />
  </>
);

/** 학교 로고. 파일 하나로 두 언어에 쓰고, 영어 화면의 것을 따로 둘 수 있다 */
const Logo = () => {
  const { ko, en } = useEdit().content.site.logo ?? {}, its = { it: '로고 그림', sized: true };
  /** 그림이 있으면 보이는 것만으로 모르는 것을, 없으면 대신 나오는 것을 적는다 */
  const about = (f: RawPicture, instead: string) => { const its = pictureIn(f); return !its ? instead : its.dark ? '' : '다크 테마에서는 흰 바탕에 표시'; };
  return (
    <div data-field="site/logo">
      <Figure path="site/logo/ko" label={SITE.logo} {...its} hint={about(ko, pictureIn(en) ? '비우면 영어 화면의 로고 표시' : ko ? '' : '비우면 대학교 이름 표시')} />
      <Figure path="site/logo/en" label={`${SITE.logo} (영어 화면)`} {...its} hint={about(en, '비우면 위의 로고 표시')} place={false} />
    </div>
  );
};
