// 연락처: 왼쪽에 주소, 호실, 이메일, 전화번호, 다른 사이트의 지도로 가는 링크, 오른쪽에 지도의 자리. 한쪽이 비면 다른 쪽이 전체 폭을 쓴다.
import { WORDS } from './copy.ts';
import { Mail, Nothing, Outside, Part, Slot, Table } from './parts.tsx';
import { marks, pick, whole, type View } from './view.tsx';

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
  const map = q.map === 'wanted' ? <Slot lang={lang} label={WORDS.map} data-in="" {...at('map')} />
    : q.map && <div className="map" data-in="" {...at('map')}><img src={q.map.src} alt={[pick(lang, WORDS.map), near && pick(lang, near)].filter(Boolean).join(': ')} /></div>;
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
