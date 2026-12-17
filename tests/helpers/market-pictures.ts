// Synthetic pictures and a store with one accepted synthetic book, for the tests of section 8's pictures (W-183). Every picture
// is made here (a grey PNG, the header of a JPEG); no file of anybody is used. Not a test file itself.

import fs from 'node:fs';
import path from 'node:path';
import { h as el } from 'preact';
import { REPO } from './sheetjs.ts';
import { createStore, type Store } from '../../app/src/ui/store.ts';
import type { MarketPictureFile, MarketSlide, PictureReader } from '../../app/src/views/market-update.ts';
import { blockId } from '../../app/src/data/refdata.ts';
import { imageSize } from '../../app/src/views/logo.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { pngDataUri } from '../exports/pptx/sample-vm.ts';
import { nodeWiring, fixtureById, type NodeWiring } from './node-wiring.ts';
import { memoryPrefs } from './sample-review.ts';
import { acknowledgeAllCatalogue } from './catalogue-ack.ts';
import { loadTsx, render } from './render-tsx.ts';

/** The committed Market Update block, and the page that carries it (`page.block` null: a page without one). */
export const RAW = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', 'MARKET_UPDATE.json'), 'utf8')) as { slides: MarketSlide[] };
export const page: { block: unknown } = { block: RAW };
(globalThis as unknown as { document: unknown }).document = {
  getElementById: (id: string) => (id === blockId('MARKET_UPDATE') && page.block !== null ? { textContent: JSON.stringify(page.block) } : null),
};

export const bytesOf = (uri: string): Buffer => Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64');
export const png = (w: number, h: number): Buffer => bytesOf(pngDataUri(w, h));
/** The markers of a JPEG up to its frame header (its size), and its end: enough for a size, not for a drawing. */
export const jpeg = (w: number, h: number): Buffer => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0,
  0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0, 0xff, 0xd9]);
export const pic = (fileName: string, b: Buffer, mime = 'image/png'): MarketPictureFile => {
  const dataUri = `data:${mime};base64,${b.toString('base64')}`;
  return { fileName, dataUri, ...imageSize(dataUri)! };
};

/** A browser File as far as the reading uses it; `reads` records what was read of it. */
export type FakeFile = { name: string; size: number; type: string; bytes: Buffer; reads: string[]; slice(a: number, b: number): { arrayBuffer(): Promise<ArrayBuffer> } };
export function file(name: string, bytes: Buffer, o: { size?: number; type?: string; gone?: boolean } = {}): FakeFile {
  const reads: string[] = [];
  return {
    name, bytes, size: o.size ?? bytes.length, type: o.type ?? '', reads,
    slice: (a, b) => ({
      arrayBuffer: async () => {
        reads.push(`${a}-${b}`);
        if (o.gone) throw new Error('gone');
        return new Uint8Array(bytes.subarray(a, b)).buffer;
      },
    }),
  };
}
/** The page's reader in Node: the whole file as a data URI (recorded), and a "decoder" that reads the size from the header. */
export const reader: PictureReader<FakeFile> = {
  dataUri: async (f, mime) => { f.reads.push('whole'); return `data:${mime};base64,${f.bytes.toString('base64')}`; },
  decode: async (uri) => { const s = imageSize(uri); if (!s) throw new Error('not decoded'); return s; },
};

export function reviewedStore(): { store: Store; w: NodeWiring } {
  const w = nodeWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('syn-standard');
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  acknowledgeAllCatalogue(store);
  return { store, w };
}

// ---------------- the section, drawn with its hooks ----------------
export type VNode = { type: unknown; key?: unknown; props: Record<string, unknown> & { children?: unknown } };
/** Section 8 of a store, drawn again on each call (no browser; its effects never move a focus here). */
export async function screen(store: Store) {
  const mod = (await loadTsx(path.join(REPO, 'tests', 'helpers', 'market-updates-entry.tsx'))) as { options: Record<string, unknown>; S8MarketUpdates: unknown };
  const hooks = new Map<string, unknown>();
  const begin = mod.options['__r'] as (v: unknown) => void;
  const expand = (n: unknown, at: string): unknown => {
    if (Array.isArray(n)) return n.map((c, i) => expand(c, `${at}.${i}`));
    if (n === null || typeof n !== 'object') return n;
    const v = n as VNode;
    if (typeof v.type !== 'function') return { type: v.type, props: { ...v.props, children: expand(v.props.children, `${at}/${String(v.type)}`) } };
    const here = `${at}/${(v.type as { name: string }).name}#${String(v.key ?? '')}`;
    if (!hooks.has(here)) hooks.set(here, { __h: [], props: v.props, setState: () => undefined });
    begin({ __c: hooks.get(here) });
    return expand((v.type as (p: unknown) => unknown)(v.props), here);
  };
  return () => {
    const tree = expand(el(mod.S8MarketUpdates as never, { store, state: store.get() } as never), '');
    const all: VNode[] = [];
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) n.forEach(walk);
      else if (n && typeof n === 'object') { all.push(n as VNode); walk((n as VNode).props.children); }
    };
    walk(tree);
    const r = render(tree);
    return { text: r.text, said: r.byId.get('market-pictures-said') ?? '', all, el: (id: string) => all.find((e) => e.props['id'] === id)!, label: (l: string) => all.find((e) => e.props['aria-label'] === l)! };
  };
}
