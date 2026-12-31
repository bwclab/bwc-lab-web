// 스크롤 페이지: 메뉴의 모든 부분이 메뉴의 순서(copy.ts의 NAV)대로 위에서 아래로 이어진다. 연구실 소개는 글이 없으면 빠진다. 영상은 메뉴에 없고 연구 실적의 뒤에 온다.
import { About } from './About.tsx';
import { Contact } from './Contact.tsx';
import { Cover } from './Cover.tsx';
import { Members } from './Members.tsx';
import { Popup, Profiles } from './Popup.tsx';
import { Professor } from './Professor.tsx';
import { Publications } from './Publications.tsx';
import { Recruitment } from './Recruitment.tsx';
import { Research } from './Research.tsx';
import { Videos } from './Videos.tsx';
import type { View } from './view.tsx';

/** who: 처음부터 팝업이 열려 있는 구성원의 id */
export const ScrollPage = ({ who, ...view }: View & { who?: string }) => (
  <>
    <Popup {...view} who={who} />
    <div id="home" data-part="" data-still="no" tabIndex={-1}>
      <Cover {...view} />
      <Research {...view} />
    </div>
    <Professor {...view} />
    <About {...view} />
    <Publications {...view} />
    <Videos {...view} />
    <Members {...view} />
    <Recruitment {...view} />
    <Contact {...view} />
    <Profiles {...view} />
  </>
);
