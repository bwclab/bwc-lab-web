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
      path={path} label={CONTACT.phone} hint="영어 화면에는 +82로 시작하는 번호로 나옵니다." value={v} inputMode="tel" placeholder="비우면 이 줄이 빠집니다"
      note={v && !dial(v) ? '국내 전화번호 형식이 아니라 적은 그대로 나옵니다.' : ''} onChange={(t) => set(path, t, path)}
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
        id={idOf(path)} tag="위도, 경도" hint="Google 지도에서 건물을 마우스 오른쪽 버튼으로 누르면 맨 위에 나오는 숫자 두 개입니다." value={text} placeholder="비우면 지도가 빠집니다"
        note={wrongPoint(text)} onFocus={() => show(path)} onChange={type}
      />
      <Pair path={`${path}/name`} label="지도에 표시할 이름" limit={MOST.links.what} blank="비우면 건물 및 호실이 나옵니다" />
    </fieldset>
  );
};

export const ContactForm = ({ back }: { back(): void }) => (
  <>
    <Head title="연락처" back={back} />
    <Pair path="contact/address" label={CONTACT.address} limit={MOST.address} blank="비우면 이 줄이 빠집니다" />
    <Pair path="contact/room" label={CONTACT.room} limit={MOST.room} blank="비우면 이 줄이 빠집니다" />
    <Email path="contact/email" hint="지원 방법에서 이메일을 비워 둔 카드에도 나옵니다." placeholder="비우면 지도교수의 이메일이 나옵니다" />
    <Phone />
    <Spot />
    <Lines
      path="contact/links" label={CONTACT.links} one="링크" hint="캠퍼스 지도나 오시는 길처럼 다른 사이트로 가는 링크입니다." most={MOST.links.most}
      about={(r) => host(nameOf(r.url)) || '주소를 적으면 화면에 나옵니다'}
      form={(_, at) => (
        <>
          <Pair path={`${at}/what`} label="링크 이름" limit={MOST.links.what} blank="비우면 사이트 이름이 나옵니다" />
          <Pair path={`${at}/url`} label="링크 주소" spellCheck={false} wrong={notWeb} blank="https://로 시작하는 주소" />
        </>
      )}
    />
  </>
);
