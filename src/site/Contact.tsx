// 연락처: 왼쪽에 주소, 호실, 이메일, 전화번호, 다른 사이트의 지도로 가는 링크, 오른쪽에 지도. 한쪽이 비면 다른 쪽이 전체 폭을 쓴다.
import type { Lang, Pair, Place } from '../lab/types.ts';
import { WORDS } from './copy.ts';
import { Mail, Nothing, Outside, Part, Slot, Table } from './parts.tsx';
import { marks, pick, whole, type View } from './view.tsx';

const Sign = ({ d }: { d: string }) => <svg aria-hidden="true" viewBox="0 0 20 20"><path d={d} /></svg>;
/** 움직이는 지도의 자리. 지도는 behavior/map.ts가 받아서 이름("지도") 뒤에 넣고, 그 전에는 빈 자리로 보인다. label: 지도를 읽어 주는 이름 */
const Live = ({ lang, place: { lat, lng, name }, label, ...at }: { lang: Lang; place: Place; label: string; 'data-edit'?: string }) => (
  <div className="slot map live" data-in="" {...at} data-lat={lat} data-lng={lng} data-name={name ? pick(lang, name) : undefined} data-label={label}>
    <span>{pick(lang, WORDS.map)}</span>
    <div className="zooms">
      {([[WORDS.zoomIn, 'M4 10h12M10 4v12'], [WORDS.zoomOut, 'M4 10h12']] as [Pair, string][]).map(([word, d]) => <button type="button" key={d} aria-label={pick(lang, word)}><Sign d={d} /></button>)}
    </div>
    <a className="source" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
  </div>
);

export const Contact = ({ lab: { contact: q }, lang, edit }: View) => {
  const at = (k: string) => marks(edit)('contact/' + k);
  const phone = q.phone && pick(lang, q.phone.shown), near = q.room ?? q.address;
  const facts = [
    ...(q.address ? [{ name: WORDS.address, at: at('address'), value: whole(pick(lang, q.address)) }] : []),
    ...(q.room ? [{ name: WORDS.room, at: at('room'), value: whole(pick(lang, q.room)) }] : []),
    ...(q.email ? [{ name: WORDS.email, at: at('email'), value: <Mail address={q.email} /> }] : []),
    ...(q.phone ? [{ name: WORDS.phone, at: at('phone'), value: q.phone.to ? <a className="plain" href={q.phone.to}>{phone}</a> : phone }] : []),
    ...(q.links.length ? [{
      name: WORDS.map, at: at('links'),
      value: <span className="maps">{q.links.map((l) => <span key={l.i}><Outside lang={lang} link={l} {...at('links/' + l.i)} /></span>)}</span>,
    }] : []),
  ];
  const label = [pick(lang, WORDS.map), near && pick(lang, near)].filter(Boolean).join(': ');
  const map = q.map === 'wanted' ? <Slot lang={lang} label={WORDS.map} data-in="" {...at('map')} />
    : q.map && ('lat' in q.map ? <Live lang={lang} place={q.map} label={label} {...at('map')} /> : <div className="map" data-in="" {...at('map')}><img src={q.map.src} alt={label} /></div>);
  return (
    <Part lang={lang} id="contact">
      {facts.length || map ? (
        <div className={facts.length && map ? 'halves two' : 'halves'}>
          {facts.length > 0 && <Table lang={lang} rows={facts} />}
          {map}
        </div>
      ) : <Nothing lang={lang} />}
    </Part>
  );
};
