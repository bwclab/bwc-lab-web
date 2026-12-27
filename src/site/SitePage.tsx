// 사이트의 한 페이지. page는 lab/pages.ts의 목록에 있는 것이다.
import type { Page } from '../lab/pages.ts';
import { ProfessorPage } from './ProfessorPage.tsx';
import { ScrollPage } from './ScrollPage.tsx';
import { Shell } from './Shell.tsx';
import { TopicPage } from './TopicPage.tsx';
import type { View } from './view.tsx';

export const SitePage = ({ page, ...view }: View & { page: Page }) => (
  <Shell {...view} page={page}>
    {page.view === 'topic' ? <TopicPage {...view} id={page.id} /> : page.view === 'professor' ? <ProfessorPage {...view} /> : <ScrollPage {...view} />}
  </Shell>
);
