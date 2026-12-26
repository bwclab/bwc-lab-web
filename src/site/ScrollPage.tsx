// 스크롤 페이지: 메뉴의 모든 부분이 위에서 아래로 이어진다.
import { NAV } from './copy.ts';
import { Cover } from './Cover.tsx';
import { Later, Part } from './parts.tsx';
import { Research } from './Research.tsx';
import { Shell } from './Shell.tsx';
import type { View } from './view.tsx';

export const ScrollPage = (view: View) => (
  <Shell {...view}>
    <div id="home" data-part="" data-still="no" tabIndex={-1}>
      <Cover {...view} />
      <Research {...view} />
    </div>
    {NAV.slice(1).map(({ id }, i) => (
      <Part key={id} lang={view.lang} n={i + 1}>
        <p className="none"><Later lang={view.lang} /></p>
      </Part>
    ))}
  </Shell>
);
