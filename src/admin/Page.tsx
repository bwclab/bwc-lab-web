// 수정 화면의 왼쪽: 고치고 있는 내용으로 그린 실제 페이지. 틀(/admin/page)의 크기를 정하고, 내용과 시키는 일을 틀 안(page/stage.tsx)에 넘긴다.
import { memo, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { Stage } from './page/stage.tsx';
import type { PageProps } from './types.ts';

const AT = '/admin/page';
const PHONE = 390, WIDE = 1340; // WIDE: 수정하는 동안 컴퓨터 화면은 적어도 이 폭으로 그리고 자리에 맞게 줄인다

export const Page = memo(({ content, editing, device, name, pick, keys, hand }: PageProps) => {
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null), [room, setRoom] = useState({ w: 0, h: 0 });
  const [stage, setStage] = useState<Stage | null>(null), tries = useRef(0);
  const asked = useRef<Parameters<Stage['show']>>([null]); // 마지막으로 보여 달라고 한 칸. 틀이 (다시) 준비되면 넘긴다

  useLayoutEffect(() => {
    const e = box.current!, watch = new ResizeObserver(() => { const { clientWidth: w, clientHeight: h } = e; setRoom((old) => (old.w === w && old.h === h ? old : { w, h })); });
    watch.observe(e);
    return () => watch.disconnect();
  }, []);
  const { w, h } = room, phone = device === 'phone', width = phone ? Math.min(PHONE, w) : editing && w >= 640 ? Math.max(WIDE, w) : w, scale = width ? Math.min(1, w / width) : 1;

  useLayoutEffect(() => { stage?.meet({ name, pick, keys }); }, [stage, name, pick, keys]);
  useLayoutEffect(() => { stage?.draw(content, editing, { phone, scale, high: h }); }, [stage, content, editing, phone, width, scale, h]);
  useLayoutEffect(() => { stage?.show(...asked.current); }, [stage]);
  useImperativeHandle(hand, () => ({
    lang: () => stage?.lang() ?? 'ko',
    show(...its) { asked.current = its; stage?.show(...its); },
    keep(change) { if (stage) stage.keep(change); else change(); },
    papers() { stage?.papers(); },
  }), [stage]);

  // 창을 새로 고치거나 다른 사이트에 갔다가 뒤로 오면 브라우저가 틀 안의 주소를 되살려 방문자의 페이지를 연다. 그 밖에도 틀이 다른 곳으로 갔으면 되돌린다
  const load = () => {
    const its = frame.current!.contentWindow as Window & { stage?: Stage };
    let stage: Stage | undefined;
    try { stage = its.stage; } catch { /* 다른 사이트 */ }
    setStage(stage ?? null);
    if (stage) tries.current = 0; else setTimeout(() => its.location.replace(AT), tries.current++ ? 1000 : 0);
  };
  return (
    <div className="room" ref={box}>
      <div className="sheet" style={{ width: width * scale }}>
        <iframe ref={frame} title="홈페이지" src={AT} onLoad={load} style={{ width: width || 1, height: h / scale, transform: scale < 1 ? `scale(${scale})` : 'none' }} />
      </div>
    </div>
  );
});
