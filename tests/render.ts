// Node는 .tsx를 읽지 못하므로, 읽을 때 자바스크립트로 바꾼다. 컴포넌트를 실제로 그려 나온 HTML을 본다.
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { prepare } from '../src/lab/prepare.ts';
import type { Lang, RawContent } from '../src/lab/types.ts';

registerHooks({
  load: (url, context, next) => (url.endsWith('.tsx') ? {
    format: 'module', shortCircuit: true,
    source: ts.transpileModule(fs.readFileSync(fileURLToPath(url), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ESNext } }).outputText,
  } : next(url, context)),
});
const { ScrollPage } = await import('../src/site/ScrollPage.tsx');

/** 이 내용으로 그린 스크롤 페이지의 HTML. 주지 않은 항목은 비어 있다 */
export const page = (lang: Lang, some: Partial<RawContent>) =>
  renderToStaticMarkup(createElement(ScrollPage, { lang, lab: prepare({ site: {}, topics: [], papers: [], members: [], ...some }) }));
