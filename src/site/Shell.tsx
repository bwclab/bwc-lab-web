// 모든 페이지의 틀: 메뉴 줄, 내용, 바닥글. behavior/start.ts가 이 요소(.bwc)에 동작을 붙인다.
import type { ReactNode } from 'react';
import { Footer } from './Footer.tsx';
import { Header } from './Header.tsx';
import type { View } from './view.tsx';

export const Shell = ({ children, ...view }: View & { children: ReactNode }) => (
  <div className="bwc" lang={view.lang}>
    <div className="margins">
      <div className="floor">
        <Header lang={view.lang} />
        <main data-loose="no">{children}</main>
        <Footer {...view} />
      </div>
    </div>
  </div>
);
