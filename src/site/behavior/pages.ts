// 사이트의 페이지마다의 HTML. 주소의 경로마다 하나씩 받아 문서가 열려 있는 동안 기억한다. 처음 연 문서의 것도 동작을 붙이기 전에 복사해 둔다.
// 모두 창이 없는 문서에 두고 손대지 않는다. 보여 줄 때마다 새로 복사하므로(ways.ts) 앞 방문의 흔적이 따라오지 않는다.
import { pageAt, paths } from '../paths.ts';
import { heading } from './heading.ts';

/** page: 가장 바깥 요소(.bwc). path: 처음 연 문서의 경로. 구성원의 주소로 열었으면 스크롤 페이지의 경로 */
export const pages = (page: HTMLElement, path: string) => {
  const doc = page.ownerDocument, view = doc.defaultView!;
  const kept = new Map<string, Document>(), coming = new Map<string, Promise<boolean>>(), pictures: HTMLImageElement[] = [];
  const styles = (html: Document) => [...html.querySelectorAll('link[rel="stylesheet"]')].map((e) => e.getAttribute('href')).join();
  const keep = (path: string, html: Document) => {
    kept.set(path, html);
    // 바뀐 첫 장면에서 비어 있지 않게 그림을 받아 둔다. 기다리지는 않는다
    for (const e of html.querySelectorAll('img:not([loading="lazy"])')) { const picture = new view.Image(); picture.src = e.getAttribute('src')!; pictures.push(picture); }
  };
  const get = async (path: string) => {
    try {
      const answer = await view.fetch(path), text = answer.ok ? await answer.text() : '', html = new view.DOMParser().parseFromString(text, 'text/html');
      const { lang, page } = pageAt(path)!, other = paths.of(lang === 'ko' ? 'en' : 'ko', page);
      // 그 경로의 페이지가 아니거나, 끝까지 오지 않았거나, 그사이에 사이트가 새로 올라갔다
      if (html.querySelector('.swap')?.getAttribute('href') !== other || !html.querySelector('.bwc main') || !text.includes('</html>') || styles(html) !== styles(doc)) return false;
      keep(path, html);
      return true;
    } catch { return false; } finally { coming.delete(path); }
  };

  const first = doc.implementation.createHTMLDocument();
  first.replaceChild(first.importNode(doc.documentElement, true), first.documentElement);
  const open = first.querySelector('.pop[open]');
  if (open) { // 구성원의 주소로 연 HTML은 팝업이 열려 있는 것과 <head>만 스크롤 페이지와 다르다
    open.removeAttribute('open');
    open.querySelector('.profile')?.remove();
    heading(first, page.lang === 'ko' ? 'ko' : 'en', { view: 'home' }, '');
  }
  first.querySelector('.lamp')?.setAttribute('aria-checked', 'false'); // 고른 테마가 다크이면 Page.astro가 이미 켜 두었다
  keep(path, first);

  return {
    /** 이미 받은 것 */
    at: (path: string) => kept.get(path),
    /** 받는다. 끝나면 받았는지를 알려 준다 */
    load(path: string) {
      if (kept.has(path)) return Promise.resolve(true);
      const now = coming.get(path) ?? get(path);
      coming.set(path, now);
      return now;
    },
  };
};
