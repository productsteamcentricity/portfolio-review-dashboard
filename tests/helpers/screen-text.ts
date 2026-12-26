// Every line of text the new dashboard's page shows for a store, section by section: the application shell drawn in Node with
// its hooks' first values (as tests/workflows/w-189-release-channel.test.ts), the embedded data blocks read from the files.
// Test code only.

import path from 'node:path';
import { REPO } from './sheetjs.ts';
import { loadTsx } from './render-tsx.ts';
import { FILE_BLOCK_TEXT } from './node-wiring.ts';
import { stampOf } from '../../app/src/ui/build-stamp.ts';
import type { Store } from '../../app/src/ui/store.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- preact vnodes
export type Line = { place: string; text: string };

const LINE_TAGS = new Set(['p', 'li', 'tr', 'caption', 'h1', 'h2', 'h3', 'h4', 'div', 'section', 'option', 'figcaption']);

function expander(options: Any): (n: Any, at: string) => Any {
  const hooks = new Map<string, Any>();
  const expand = (n: Any, at: string): Any => {
    if (Array.isArray(n)) return n.map((c, i) => expand(c, `${at}.${i}`));
    if (n === null || typeof n !== 'object') return n;
    if (typeof n.type !== 'function') return { type: n.type, props: { ...n.props, children: expand(n.props.children, `${at}/${String(n.type)}`) } };
    const here = `${at}/${n.type.name}#${String(n.key ?? '')}`;
    if (n.type.prototype?.render) { const i = new n.type(n.props); i.props = n.props; return expand(i.render(n.props, i.state), here); }
    if (!hooks.has(here)) hooks.set(here, { __h: [], props: n.props, setState: () => undefined });
    options.__r({ __c: hooks.get(here) });
    return expand(n.type(n.props), here);
  };
  return expand;
}

function linesOf(tree: Any, place: string): Line[] {
  const out: Line[] = [];
  let cur = '';
  const end = (): void => { const t = cur.replace(/\s+/g, ' ').replace(/^[ |]+/, '').trim(); if (t) out.push({ place, text: t }); cur = ''; };
  const walk = (n: Any): void => {
    if (n === null || n === undefined || typeof n === 'boolean') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (typeof n !== 'object') { cur += String(n); return; }
    const line = LINE_TAGS.has(n.type);
    if (line) end();
    if (n.type === 'td' || n.type === 'th' || n.type === 'span') cur += ' | ';
    walk(n.props?.children);
    if (line) end();
  };
  walk(tree);
  end();
  return out;
}

export async function screenLines(store: Store): Promise<Line[]> {
  const mod = await loadTsx(path.join(REPO, 'tests/helpers/app-entry.tsx')) as Any;
  const g = globalThis as Any;
  const keep = { document: g.document, location: g.location };
  g.document = { getElementById: (id: string) => { const t = /^refdata-/.test(id) ? FILE_BLOCK_TEXT(id) : null; return t === null ? null : { textContent: t }; }, createElement: () => ({}) };
  const out: Line[] = [];
  try {
    for (const sec of mod.SECTIONS as Array<{ id: string }>) {
      g.location = { hash: `#${sec.id}` };
      const tree = expander(mod.options)({ type: mod.App, props: { build: stampOf(null), store, logos: [], chart: null } }, '');
      out.push(...linesOf(tree, `screen ${sec.id}`));
    }
  } finally {
    for (const k of ['document', 'location'] as const) if (keep[k] === undefined) delete g[k]; else g[k] = keep[k];
  }
  return out;
}

/** The lines of a section of the current page, from the HTML its own script wrote. */
export function htmlLines(html: Readonly<Record<string, string>>): Line[] {
  const text = (h: string): string => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<\/(tr|p|div|li|h\d|table|label|option|button)>/g, '\n').replace(/<\/(td|th|span)>/g, ' | ')
    .replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  return Object.entries(html).flatMap(([id, h]) => text(h).split('\n').map((t) => t.replace(/\s+/g, ' ').replace(/^[ |]+/, '').trim()).filter(Boolean).map((t) => ({ place: `screen ${id}`, text: t })));
}
