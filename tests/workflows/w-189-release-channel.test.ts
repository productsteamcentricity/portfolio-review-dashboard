// covers: U-55 D-024 (the release channel)
// W-189: the release channel. The same sample family (family-a, the synthetic sample book of tools/make-sample-base.js) is
// loaded twice through the real store and the page's build path: once with a preview build stamp, once with a release one.
// The release page, deck and workbook must say nothing of a preview, and once the marker (its shapes on the slides, its row
// on Read Me) and the channel's own name are taken out, both channels' files are the same. The page body is drawn through
// the render tests' helper (tests/helpers/render-tsx.ts) for each of the nine sections, as the shell draws it (ui/App.tsx).

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import type { BuildStamp } from '../../app/src/model/review.ts';
import { createStore, type Store } from '../../app/src/ui/store.ts';
import { fixtureById, NODE_BUILD, nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { readXlsx, sheetTable, type ReadWorkbook } from '../helpers/xlsx-read.ts';
import { unzip } from '../helpers/unzip.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { REPO } from '../helpers/sheetjs.ts';
import { DECK_PREVIEW_MARKER, deckMarkerText } from '../../app/src/views/deck-picker-vm.ts';
import { scanMarker, scanNoMarker } from '../../app/src/exports/pptx/screen-deck.ts';
import { CHROME_NAMES } from '../../app/src/exports/pptx/chrome.ts';
import { stampOf } from '../../app/src/ui/build-stamp.ts';

const lib = loadPptxGenJS();
const AS_ON = ymdToDay(2026, 9, 30);
const PREVIEW: BuildStamp = NODE_BUILD;
const RELEASE: BuildStamp = { ...NODE_BUILD, channel: 'release' };

/**
 * Wording a release must not hold: the build's preview, the marker, and the "not ready" sentences of the shell. The stage
 * strip of an upload names a step "Preview" (Upload, Validate, Preview, Review; architecture §13.1): that word names the
 * step that shows a file read before Accept, in both channels, and is taken out before the scan (STAGE_WORDS).
 */
const PREVIEW_WORDING = /preview|not for client use|being built|not available yet/i;
const STAGE_WORDS = [/Upload, Validate, Preview, Review/g, /\bPreview(?=, (?:done|current stage|not yet)\b)/g];
const withoutStageWords = (text: string): string => STAGE_WORDS.reduce((t, re) => t.replace(re, ''), text);

function storeOf(build: BuildStamp): { store: Store; w: NodeWiring } {
  const w = nodeWiring(build);
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('family-a');
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: AS_ON });
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  return { store, w };
}

type Made = { deck: { fileName: string; bytes: Uint8Array; slideIds: string[] }; book: { fileName: string; bytes: Uint8Array }; store: Store };
const made = new Map<string, Promise<Made>>();
function filesOf(build: BuildStamp): Promise<Made> {
  let p = made.get(build.channel);
  if (!p) {
    p = (async () => {
      const { store, w } = storeOf(build);
      tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
      const out = await store.exportFrameDeck({ kind: 'full' });
      assert.equal(out.kind, 'deck', `the ${build.channel} channel makes the full deck`);
      const deck = { ...w.last.pptx!, slideIds: out.kind === 'deck' ? out.slideIds : [] };
      await store.exportWorkbook();
      assert.ok(w.last.xlsx, `the ${build.channel} channel makes the workbook`);
      return { deck, book: w.last.xlsx!, store };
    })();
    made.set(build.channel, p);
  }
  return p;
}

const dec = new TextDecoder();
const isText = (name: string): boolean => /\.(?:xml|rels)$/.test(name);

/** A slide part without the marker's shape (a <p:sp> named for it), shape ids set aside (removing one renumbers the rest). */
function withoutMarkerShape(xml: string): string {
  let out = xml;
  for (;;) {
    const at = out.indexOf(`name="${CHROME_NAMES.previewMarker}"`);
    if (at < 0) break;
    const from = out.lastIndexOf('<p:sp>', at);
    const to = out.indexOf('</p:sp>', at);
    assert.ok(from >= 0 && to > at, 'the marker is a shape of its own');
    out = out.slice(0, from) + out.slice(to + '</p:sp>'.length);
  }
  return out.replace(/(<p:cNvPr id=")\d+"/g, '$1#"');
}

/**
 * Every value of every sheet; Read Me without the marker's row; the channel's own name as CHANNEL. The Audit Log's entry for
 * the deck exported before the workbook names that deck's file, size and SHA-256, which differ by the marker: set aside.
 */
function bookValues(wb: ReadWorkbook): Record<string, unknown[][]> {
  const out: Record<string, unknown[][]> = {};
  for (const sheet of wb.sheets) {
    let rows = sheetTable(sheet) as unknown[][];
    rows = rows.filter((r) => r[0] !== DECK_PREVIEW_MARKER);
    rows = rows.map((r) => (r[0] === 'Build channel' || r[0] === 'channel' ? [r[0], 'CHANNEL', ...r.slice(2)] : r));
    out[sheet.name] = rows.map((r) => r.map((c) => (typeof c !== 'string' ? c : c
      .replace(/\((?:preview|release) channel\)/g, '(CHANNEL channel)').replace(/\bchannel=(?:preview|release)\b/g, 'channel=CHANNEL')
      .replace(/^bytes=\d+; fileName=(.*?)(?:_PREVIEW)?\.pptx; (.*)sha256=[0-9a-f]{64}; /, 'bytes=N; fileName=$1.pptx; $2sha256=H; '))));
  }
  return out;
}

describe('W-189: the release channel makes the same deck and workbook, without the marker', () => {
  test('a missing or unreadable build stamp reads as preview; only "release" gives a release', () => {
    assert.equal(stampOf(null).channel, 'preview');
    assert.equal(stampOf({}).channel, 'preview');
    assert.equal(stampOf({ channel: 'Release' }).channel, 'preview');
    assert.equal(stampOf({ channel: 'final' }).channel, 'preview');
    assert.equal(stampOf({ channel: 'release' }).channel, 'release');
  });

  test('file names: the preview files end _PREVIEW, the release files do not', async () => {
    const [p, r] = await Promise.all([filesOf(PREVIEW), filesOf(RELEASE)]);
    assert.match(p.deck.fileName, /_PREVIEW\.pptx$/);
    assert.match(p.book.fileName, /_PREVIEW\.xlsx$/);
    assert.equal(r.deck.fileName, p.deck.fileName.replace('_PREVIEW.pptx', '.pptx'));
    assert.equal(r.book.fileName, p.book.fileName.replace('_PREVIEW.xlsx', '.xlsx'));
    assert.doesNotMatch(`${r.deck.fileName} ${r.book.fileName}`, /preview/i);
  });

  test('the deck: the same slides in the same order; every part the same once the marker shapes are taken out', async () => {
    const [p, r] = await Promise.all([filesOf(PREVIEW), filesOf(RELEASE)]);
    assert.deepEqual(r.deck.slideIds, p.deck.slideIds);
    assert.ok(r.deck.slideIds.length >= 10, `a full deck (${r.deck.slideIds.length} slides)`);
    const zp = unzip(p.deck.bytes);
    const zr = unzip(r.deck.bytes);
    assert.deepEqual([...zr.files.keys()].sort(), [...zp.files.keys()].sort(), 'the same parts');
    let slides = 0;
    for (const [name, bytes] of zp.files) {
      const other = zr.files.get(name)!;
      if (!isText(name)) { assert.deepEqual(other, bytes, `${name}: the same bytes`); continue; }
      const a = dec.decode(bytes);
      const b = dec.decode(other);
      if (/^ppt\/slides\/slide\d+\.xml$/.test(name)) {
        slides++;
        assert.ok(a.includes(DECK_PREVIEW_MARKER), `${name}: the preview slide shows the marker`);
        assert.equal(withoutMarkerShape(b), withoutMarkerShape(a), `${name}: the same slide once the marker shape is taken out`);
      } else {
        assert.equal(b, a, `${name}: the same part`);
      }
      assert.ok(!b.includes(DECK_PREVIEW_MARKER), `${name}: no marker text in the release deck`);
      assert.doesNotMatch(b, PREVIEW_WORDING, `${name}: nothing in the release deck says preview`);
    }
    assert.ok(slides >= r.deck.slideIds.length, `every slide compared (${slides})`);
  });

  test('the guards: a preview deck shows the marker on every slide; a release deck that holds the marker anywhere is refused', async () => {
    const [p, r] = await Promise.all([filesOf(PREVIEW), filesOf(RELEASE)]);
    await scanMarker(p.deck.bytes, lib);
    await scanNoMarker(r.deck.bytes, lib);
    await assert.rejects(scanNoMarker(p.deck.bytes, lib), /A release deck is refused/);
    await assert.rejects(scanMarker(r.deck.bytes, lib), /A preview deck is refused/);
    // The marker text in one part only (a slide's notes, then a document property): still refused.
    for (const part of ['ppt/notesSlides/notesSlide1.xml', 'docProps/core.xml']) {
      const zip = await lib.JSZip.loadAsync(r.deck.bytes);
      const xml = await zip.file(part)!.async('string');
      zip.file(part, xml.replace(/<\/a:t>|<\/dc:title>/, (m) => `${DECK_PREVIEW_MARKER}${m}`));
      const bytes = await zip.generateAsync({ type: 'uint8array' });
      await assert.rejects(scanNoMarker(bytes, lib), new RegExp(`A release deck is refused: 1 part\\(s\\) still hold .*${part.replace(/\./g, '\\.')}`));
    }
  });

  test('the workbook: the same sheets and values once the marker row and the channel name are taken out; nothing says preview', async () => {
    const [p, r] = await Promise.all([filesOf(PREVIEW), filesOf(RELEASE)]);
    const wp = readXlsx(p.book.bytes);
    const wr = readXlsx(r.book.bytes);
    assert.deepEqual(wr.sheets.map((s) => s.name), wp.sheets.map((s) => s.name));
    assert.ok(sheetTable(wp.sheets.find((s) => s.name.startsWith('Read Me'))!).some((row) => row[0] === DECK_PREVIEW_MARKER), 'the preview Read Me carries the marker');
    assert.deepEqual(bookValues(wr), bookValues(wp));
    for (const [name, bytes] of unzip(r.book.bytes).files) {
      if (!isText(name)) continue;
      assert.doesNotMatch(dec.decode(bytes), PREVIEW_WORDING, `${name}: nothing in the release workbook says preview`);
    }
  });
});

// ---------------- the page body, drawn with its hooks ----------------
type VNode = { type: unknown; key?: unknown; props: Record<string, unknown> & { children?: unknown } };
type AppModule = { options: Record<string, unknown>; App: unknown; SECTIONS: ReadonlyArray<{ id: string; title: string }>; documentTitleOf: (t: string, c: BuildStamp['channel']) => string; footerLead: (c: BuildStamp['channel']) => string };

/** The text of the page body with section `id` shown, as App draws it (no browser: effects do not run). */
async function pageText(store: Store, build: BuildStamp, id: string): Promise<string> {
  const mod = (await loadTsx(path.join(REPO, 'tests', 'helpers', 'app-entry.tsx'))) as unknown as AppModule;
  const begin = mod.options['__r'] as (v: unknown) => void;
  const hooks = new Map<string, unknown>();
  const expand = (n: unknown, at: string): unknown => {
    if (Array.isArray(n)) return n.map((c, i) => expand(c, `${at}.${i}`));
    if (n === null || typeof n !== 'object') return n;
    const v = n as VNode;
    if (typeof v.type !== 'function') return { type: v.type, props: { ...v.props, children: expand(v.props.children, `${at}/${String(v.type)}`) } };
    const fn = v.type as { name: string; prototype?: { render?: unknown } } & ((p: unknown) => unknown);
    const here = `${at}/${fn.name}#${String(v.key ?? '')}`;
    if (fn.prototype && typeof fn.prototype.render === 'function') {
      const inst = new (fn as unknown as new (p: unknown) => { props: unknown; state: unknown; render: (p: unknown, s: unknown) => unknown })(v.props);
      inst.props = v.props;
      return expand(inst.render(v.props, inst.state), here);
    }
    if (!hooks.has(here)) hooks.set(here, { __h: [], props: v.props, setState: () => undefined });
    begin({ __c: hooks.get(here) });
    return expand(fn(v.props), here);
  };
  const g = globalThis as unknown as { location?: unknown };
  const before = g.location;
  g.location = { hash: `#${id}` };
  try {
    const tree = expand({ type: mod.App, props: { build, store, logos: [], chart: null } }, '');
    return render(tree).text;
  } finally {
    g.location = before;
  }
}

describe('W-189: the release page says nothing of a preview', () => {
  test('the document title and the footer, by channel', async () => {
    const mod = (await loadTsx(path.join(REPO, 'tests', 'helpers', 'app-entry.tsx'))) as unknown as AppModule;
    assert.equal(mod.documentTitleOf('Portfolio overview', 'release'), 'Portfolio overview | Centricity Portfolio Review');
    assert.equal(mod.documentTitleOf('Portfolio overview', 'preview'), 'Portfolio overview | Portfolio Review preview');
    assert.equal(mod.footerLead('preview'), 'Preview build, not for client use. It works offline: nothing on this page is sent anywhere.');
    assert.doesNotMatch(mod.footerLead('release'), PREVIEW_WORDING);
  });

  test('all nine sections, drawn with the sample family loaded: no preview wording in the release; the same text otherwise', async () => {
    const [p, r] = await Promise.all([filesOf(PREVIEW), filesOf(RELEASE)]);
    const mod = (await loadTsx(path.join(REPO, 'tests', 'helpers', 'app-entry.tsx'))) as unknown as AppModule;
    assert.equal(mod.SECTIONS.length, 9);
    for (const s of mod.SECTIONS) {
      const tp = await pageText(p.store, PREVIEW, s.id);
      const tr = await pageText(r.store, RELEASE, s.id);
      assert.ok(tr.length > 200, `${s.id}: the section is drawn (${tr.length} characters)`);
      assert.ok(tr.includes(s.title) && !/Something went wrong|could not be shown/i.test(tr), `${s.id}: the section's own panel is drawn`);
      assert.match(tp, /Preview build, not for client use/, `${s.id}: the preview page says it is a preview`);
      const hit = PREVIEW_WORDING.exec(withoutStageWords(tr));
      assert.equal(hit, null, `${s.id}: the release page says "${hit?.[0]}" near "${hit ? withoutStageWords(tr).slice(Math.max(0, hit.index - 60), hit.index + 60) : ''}"`);
      const strip = (t: string): string => t
        .replace(mod.footerLead('preview'), 'FOOTER').replace(mod.footerLead('release'), 'FOOTER')
        .replaceAll(deckMarkerText(true), '').replaceAll(deckMarkerText(false), '').replaceAll(DECK_PREVIEW_MARKER, '') // CR-0062: the line names the logo page where the deck has one
        .replace(/\((?:preview|release) channel\)/g, '(CHANNEL channel)').replace(/_PREVIEW(?=\.(?:pptx|xlsx|png))/g, '')
        .replace(/\s+/g, ' ').trim();
      assert.equal(strip(tr), strip(tp), `${s.id}: the same page once the marker is taken out`);
    }
  });
});
