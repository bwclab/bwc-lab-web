// 수정 화면의 세 부분(저장, 왼쪽의 페이지, 입력 칸)이 서로 만나는 곳의 타입
import type { Ref } from 'react';
import type { Lang, RawAbout, RawContact, RawContent, RawMember, RawPaper, RawProfessor, RawRecruitment, RawTopic } from '../lab/types.ts';

/** 목록에 있는 것. order: 목록에서의 차례 */
export type Listed<T> = T & { id: string; order: number };
/** 고치고 있는 내용 */
export interface Content extends RawContent {
  professor: RawProfessor;
  about: RawAbout;
  recruitment: RawRecruitment;
  contact: RawContact;
  topics: Listed<RawTopic>[];
  papers: Listed<RawPaper>[];
  members: Listed<RawMember>[];
}
/** 방문자 화면과 달라진 곳 하나. path: 그 칸의 자리(지운 것에는 없다), back: 그것만 취소한다 */
export interface Change { path?: string; text: string; back(content: Content): Content }

// ---- 저장 ----
/**
 * loading: 불러오는 중, late: 아직 불러오지 못했고 응답이 없음, saved: 저장됨, saving: 저장하는 중, error: 저장하지 못함,
 * long: 너무 긴 글이 있어 저장하지 못함, memory: 저장하지 않는 창(저장소를 연결하지 않고 개발용으로 띄웠을 때)
 */
export type Status = 'loading' | 'late' | 'saved' | 'saving' | 'error' | 'long' | 'memory';
/** 새 논문 자동 추가. on: 찾은 것을 바로 사이트에 반영한다. 꺼 두면 찾아서 넣어만 둔다. at: 마지막으로 찾아본 때(ISO). 아직이면 null */
export interface Auto { on: boolean; at: string | null }
export interface State {
  status: Status;
  /** 다 불러오기 전에는 null */
  content: Content | null;
  /** 방문자 화면의 내용. at: 반영한 때(ISO). 처음 내용이면 null */
  live: { content: RawContent; at: string | null } | null;
  /** 아직 읽지 못했으면 null */
  auto: Auto | null;
  /** 되돌릴 수 있는 횟수 */
  undo: number;
  /** 올린 그림을 이 창에서 열 주소. 내용에 적힌 것(photos/…)으로 찾는다. 아직 받지 못한 것은 없다 */
  photos: Photos;
  /** 반영하고 있다(저장하고, 버전을 남기고, 다시 만들라고 알리는 동안) */
  publishing: boolean;
  /** 마지막으로 반영한 것이 사이트에 나왔는지. making: 만들어지는 중, stuck: 오래 나오지 않거나 다시 만들라고 알리지 못했다, unknown: 사이트의 번호를 아직 읽지 못했다 */
  site: 'out' | 'making' | 'stuck' | 'unknown';
  /** 읽어 줄 것. done: 기다리던 것이 나왔다. 남이 반영했고 반영할 것이 남아 있으면 비어 있다 */
  said: '' | 'making' | 'stuck' | 'done';
  /** said가 done이 된 횟수 */
  arrived: number;
}
/** done: 버전이 남았다. 사이트에 나왔는지는 State.site로 안다. unsaved: 저장하지 못한 것이 있음, newer: 그사이 다른 것이 반영됨 */
export type Published = 'done' | 'unsaved' | 'newer' | 'failed';
/** 반영한 기록의 한 줄. at: 처음 내용이면 null, name: 반영한 사람 */
export interface Past { id: number; at: string | null; name: string; note: string }
export type Photos = Readonly<Record<string, string>>;
/** src: 내용에 적을 것(photos/…). w, h: 그림의 크기. 모르면 0. why가 있으면 올리지 못했다(large: 너무 큼, kind: 올릴 수 없는 형식, closed: 그사이 저장소가 닫힘) */
export type Upload = { src: string; w: number; h: number } | { why: 'large' | 'kind' | 'failed' | 'closed' };
export interface Store {
  /** 바뀌지 않았으면 같은 것을 돌려준다 */
  get(): State;
  subscribe(heard: () => void): () => void;
  /** 내용을 바꾼다. key: 잇달아 온 같은 key의 변경(한 칸에 글을 적는 것)은 되돌리기 한 번이 된다. spot: 되돌렸을 때 보여 줄 곳. 없으면 ''. 달라진 것이 있었는지를 돌려준다 */
  edit(change: (content: Content) => Content, key: string | null, spot: string): boolean;
  /** 한 칸에 적는 것이 끝났다. 다음 변경은 key가 같아도 따로 되돌린다 */
  pause(): void;
  /** 하나를 되돌리고 보여 줄 곳을 돌려준다. 되돌릴 것이 없으면 null */
  undo(): string | null;
  /** 저장하지 못한 것을 다시 저장한다 */
  retry(): void;
  /** 지금 보이는 내용을 사이트에 반영한다. 그 뒤에 고친 것은 들어가지 않는다. note: 달라진 곳. 반영하는 중에 또 부르면 그것을 함께 기다린다 */
  publish(note: string): Promise<Published>;
  /** 마지막으로 반영한 것으로 사이트를 다시 만들라고 한 번 더 알린다 */
  remake(): void;
  /** 새 논문 자동 추가를 켜고 끈다. 하지 못했으면 던지고 그대로다 */
  turn(on: boolean): Promise<void>;
  /** 반영한 기록. 최근 것부터 10개 */
  history(): Promise<Past[]>;
  /** 그때 반영한 내용 */
  past(id: number): Promise<RawContent>;
  /** 그림을 올린다. most: 긴 변의 픽셀. 넘으면 줄인다 */
  upload(file: File, most?: number): Promise<Upload>;
}

// ---- 왼쪽의 페이지 ----
/** 패널이 페이지에 시키는 일 */
export interface Hand {
  /** 지금 보이는 언어 */
  lang(): Lang;
  /** 그 칸의 글이 나오는 곳으로 가서 파란 테두리를 두른다. null이면 테두리를 없앤다. topic: 논문을 보여 줄 주제의 id */
  show(path: string | null, topic?: string | null): void;
  /** 창의 모습을 바꾸는 일(change)을 하고, 읽고 있던 곳을 그 자리에 둔다 */
  keep(change: () => void): void;
  /** 연구 실적을 연다 */
  papers(): void;
}
export interface PageProps {
  /** 그림의 주소까지 바꾼 것(pictures.ts) */
  content: RawContent;
  /** 아니면 방문자가 보는 그대로 */
  editing: boolean;
  device: 'wide' | 'phone';
  /** 그 칸의 이름. 마우스가 있는 곳의 테두리에 붙는다 */
  name(path: string): string | undefined;
  /** 페이지에서 한 곳을 눌렀다 */
  pick(path: string): void;
  /** 페이지 안에서 누른 키 */
  keys(e: KeyboardEvent): void;
  hand: Ref<Hand>;
}
