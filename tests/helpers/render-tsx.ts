// Renders a page component to text in Node (M4b V3, W-29): the .tsx module is bundled with esbuild exactly as
// scripts/build.mjs compiles the page (JSX automatic, preact), then its tree is expanded by calling each function component
// and its text read. For components without effects (the look-through screens): what the reader sees, without a
// browser. Nothing is written to the repository (the bundle goes to the system's temporary folder and is deleted).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

/** The module's exports, bundled once per file. */
const cache = new Map<string, Promise<Record<string, unknown>>>();
export function loadTsx(file: string): Promise<Record<string, unknown>> {
  let p = cache.get(file);
  if (!p) {
    p = (async () => {
      const out = await esbuild.build({ entryPoints: [file], bundle: true, format: 'esm', platform: 'node', write: false, jsx: 'automatic', jsxImportSource: 'preact', logLevel: 'silent' });
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'w29-tsx-'));
      const js = path.join(tmp, 'bundle.mjs');
      fs.writeFileSync(js, out.outputFiles[0]!.text);
      try {
        return (await import(pathToFileURL(js).href)) as Record<string, unknown>;
      } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
      }
    })();
    cache.set(file, p);
  }
  return p;
}

type VNode = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
export type Rendered = {
  /** All the text, cells and blocks separated by one space. */
  text: string;
  /** The text of each element with an id or a data-key, by that id or key. */
  byId: Map<string, string>;
  /** The element names rendered, with their class, for the drawing checks ("rect.lt-bar-fill neg width=0"). */
  elements: string[];
};

const BLOCK = new Set(['p', 'li', 'td', 'th', 'tr', 'caption', 'h3', 'h4', 'label', 'option', 'div', 'section', 'ul', 'ol', 'table', 'thead', 'tbody']);
const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** The text of a rendered tree. `options` (preact's own, exported by the same bundle) lets a component that keeps state draw
 * its first state: each component is begun before it is called, as preact does. */
export function render(node: unknown, options?: Record<string, unknown>): Rendered {
  const begin = options?.['__r'] as ((v: unknown) => void) | undefined;
  const byId = new Map<string, string>();
  const elements: string[] = [];
  const walk = (n: unknown): string => {
    if (n === null || n === undefined || typeof n === 'boolean') return '';
    if (typeof n === 'string' || typeof n === 'number') return String(n);
    if (Array.isArray(n)) return n.map(walk).join('');
    const v = n as VNode;
    if (typeof v.type === 'function') {
      begin?.({ __c: { __h: [], props: v.props, setState: () => undefined } });
      return walk((v.type as (p: unknown) => unknown)(v.props));
    }
    const inner = walk(v.props.children);
    const tag = String(v.type);
    const cls = typeof v.props.class === 'string' ? `.${v.props.class}` : '';
    elements.push(`${tag}${cls}${v.props.width !== undefined ? ` width=${String(v.props.width)}` : ''}${v.props.style !== undefined ? ' style' : ''}`);
    if (typeof v.props.id === 'string') byId.set(v.props.id, norm(inner));
    if (typeof v.props['data-key'] === 'string') byId.set(v.props['data-key'] as string, norm(inner));
    return BLOCK.has(tag) ? ` ${inner} ` : inner;
  };
  const text = norm(walk(node));
  return { text, byId, elements };
}
