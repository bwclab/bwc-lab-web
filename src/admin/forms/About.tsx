import { LIMITS, urlIn } from '../../lab/rules.ts';
import { CLIPS } from '../../site/copy.ts';
import { nameOf } from '../edit.ts';
import { Chips, One, Pair, useEdit } from '../fields.tsx';
import { ABOUT, VIDEOS } from '../names.ts';
import { Lines } from './Lines.tsx';
import { Head } from './parts.tsx';
import { Told } from './shared.tsx';
import { clipRow, notVideo } from './values.ts';

const MOST = LIMITS.about;

export const AboutForm = ({ back }: { back(): void }) => {
  const topics = useEdit().content.topics.map((t) => [t.id, nameOf(t.name)] as const);
  return (
    <>
      <Head title="연구실 소개" back={back} />
      <Pair path="about/purpose" label={ABOUT.purpose} limit={MOST.purpose} blank="비우면 이 줄이 빠집니다" />
      <Pair path="about/vision" label={ABOUT.vision} limit={MOST.vision} blank="비우면 이 줄이 빠집니다" />
      <Lines
        path="about/goals" label={ABOUT.goals} one="목표" most={MOST.goals.most} about={(r) => (nameOf(r.what) ? nameOf(r.text) : '')}
        form={(_, at) => <Told at={at} label="목표" limit={MOST.goals} />}
      />
      <Lines
        path="about/directions" label={ABOUT.directions} one="방향" hint="고른 연구 주제의 페이지로 가는 링크가 함께 나옵니다." most={MOST.directions.most}
        about={(r) => topics.filter(([id]) => r.topics?.includes(id)).map(([, name]) => name).join(', ')}
        form={(r, at, set) => (
          <>
            <Told at={at} label="방향" limit={MOST.directions} />
            <Chips path={`${at}/topics`} label="연구 주제" options={topics} value={r.topics || []} onChange={(v) => set('topics', v)} />
          </>
        )}
      />
      {CLIPS.map(({ id }) => (
        <Lines
          key={id} path={`about/${id}`} label={VIDEOS[id]} one="영상" most={MOST[id].most} about={clipRow}
          form={(r, at, set) => (
            <>
              <One
                path={`${at}/url`} label="유튜브 주소" hint="유튜브에서 영상의 주소나 공유 링크를 복사해 붙여 넣습니다." value={urlIn(r.url)} inputMode="url" spellCheck={false} placeholder="비우면 이 영상이 나오지 않습니다"
                note={notVideo(r.url)} onChange={(t) => set('url', t.trim())}
              />
              <Told at={at} label="제목" limit={MOST[id]} />
            </>
          )}
        />
      ))}
    </>
  );
};
