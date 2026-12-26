// 바닥글: 연구실 이름, 학부와 대학.
import { joined, pick, type View } from './view.tsx';

export const Footer = ({ lab: { site }, lang }: View) => {
  const school = pick(lang, site.school), university = pick(lang, site.university);
  const [first, last] = lang === 'ko' ? [university, school] : [school, university];
  return (
    <footer className="foot">
      <span>{pick(lang, site.name)}</span>
      <span>{joined(first, first && last ? (lang === 'ko' ? ' ' : ', ') : '', last)}</span>
    </footer>
  );
};
