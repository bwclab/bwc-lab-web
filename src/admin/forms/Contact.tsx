import { host } from '../../lab/prepare.ts';
import { dial, LIMITS } from '../../lab/rules.ts';
import { nameOf } from '../edit.ts';
import { idOf, Line, One, Pair, useEdit, useTyped } from '../fields.tsx';
import { CONTACT } from '../names.ts';
import { Lines } from './Lines.tsx';
import { Head } from './parts.tsx';
import { Email } from './shared.tsx';
import { notWeb, placeIn, pointOf, spelled, wrongPoint } from './values.ts';

const MOST = LIMITS.contact;

/** 어떻게 적어도 된다: 화면이 형식을 맞춘다 */
const Phone = () => {
  const { content, set } = useEdit(), path = 'contact/phone', v = content.contact.phone || '';
  return (
    <One
      path={path} label={CONTACT.phone} value={v} inputMode="tel"
      note={v && !dial(v) ? '국내 전화번호 형식이 아닙니다.' : ''} onChange={(t) => set(path, t, path)}
    />
  );
};

/** 지도의 자리와 그 위의 이름. 자리는 수 두 개로 읽힐 때만 내용에 넣는다 */
const Spot = () => {
  const { content, set, show } = useEdit(), path = 'contact/map', place = placeIn(content.contact.map), now = spelled(place);
  const [text, setText] = useTyped(now);
  const type = (t: string) => {
    const at = t.trim() ? pointOf(t) : { lat: null, lng: null };
    setText(t, at ? spelled(at) : now);
    if (at) set(path, { ...place, ...at }, path);
  };
  return (
    <fieldset data-field={path}>
      <legend>{CONTACT.map}</legend>
      <Line
        id={idOf(path)} tag="위도, 경도" hint="Google 지도에서 건물을 우클릭하면 나오는 숫자" value={text}
        note={wrongPoint(text)} onFocus={() => show(path)} onChange={type}
      />
      <Pair path={`${path}/name`} label="지도에 표시할 이름" limit={MOST.links.what} blank="비우면 건물 및 호실 표시" />
    </fieldset>
  );
};

export const ContactForm = ({ back }: { back(): void }) => (
  <>
    <Head title="연락처" back={back} />
    <Pair path="contact/address" label={CONTACT.address} limit={MOST.address} />
    <Pair path="contact/room" label={CONTACT.room} limit={MOST.room} />
    <Email path="contact/email" drops placeholder="비우면 지도교수 이메일 표시" />
    <Phone />
    <Spot />
    <Lines
      path="contact/links" label={CONTACT.links} one="링크" most={MOST.links.most}
      about={(r) => host(nameOf(r.url)) || '주소 없음'}
      form={(_, at) => (
        <>
          <Pair path={`${at}/what`} label="링크 이름" limit={MOST.links.what} blank="비우면 사이트 이름 표시" />
          <Pair path={`${at}/url`} label="링크 주소" spellCheck={false} wrong={notWeb} blank="https://" />
        </>
      )}
    />
  </>
);
