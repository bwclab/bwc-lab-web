// 바닥글: 연구실 이름, 학부와 대학.
import { home, pick, type View } from './view.tsx';

export const Footer = ({ lab: { site }, lang }: View) => (
  <footer className="foot">
    <span>{pick(lang, site.name)}</span>
    <span>{home(site, lang)}</span>
  </footer>
);
