// 모든 페이지의 틀: 메뉴 줄, 내용, 바닥글. 페이지마다 다른 것은 <main>의 안에만 있다. behavior/start.ts가 이 요소(.bwc)에 동작을 붙인다.
import type { ReactNode } from 'react';
import type { Page } from '../lab/pages.ts';
import { Footer } from './Footer.tsx';
import { Header } from './Header.tsx';
import type { View } from './view.tsx';

/** page: 없는 주소의 화면이면 없다 */
export const Shell = ({ children, page, ...view }: View & { page?: Page; children: ReactNode }) => (
  <div className="bwc" lang={view.lang}>
    <div className="margins">
      <div className="floor">
        <Header lab={view.lab} lang={view.lang} page={page} />
        <main data-loose="no">{children}</main>
        <Footer {...view} />
      </div>
    </div>
  </div>
);
