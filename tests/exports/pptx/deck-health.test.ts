// covers: AC-20 BR-14.1
// W-248: the decks of both dashboards are strictly well-formed PowerPoint packages (tests/helpers/deck-health.ts, read as
// zip/XML only; no Office application is started). A small set of decks, to keep the normal test set fast: the current
// dashboard's full deck of the parity book family-a (its own UI script and exporters, tests/parity/both-live.ts), five of its
// single-tab downloads whose slides carry tables, and one client's look-through download; the new dashboard's full deck of
// the deck-scan family F05 (every CIO line ticked). First, each rule of the validator is shown to
// catch its fault on a copy of a healthy deck that breaks exactly that rule.
// The two rules this pins on the current dashboard (tools/patches/2026-12-22-deck-package-health.js): [Content_Types].xml
// names only parts the package holds, and no two shapes on a slide share an id (a table whose id is taken gets the slide's
// next free id). The new dashboard's postprocess.ts already applied both.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKS, deckHealth, findingLines, wellFormed, type Check } from '../../helpers/deck-health.ts';
import { unzip } from '../../helpers/unzip.ts';
import { storeZip, type ZipEntry } from '../../../app/src/exports/zip/store-zip.ts';
import { runLive } from '../../parity/both-live.ts';
import { bookById } from '../../parity/both-books.ts';
import { families, fullDeckOf } from '../../helpers/w115a-families.ts';
import { cioStage2OfState, cioStage3OfState, cioStateOf } from '../../../app/src/ui/store.ts';
import { cioStage2PageVM, STAGE2_IDS, type CioStage2 } from '../../../app/src/views/cio-stage2-vm.ts';
import { cioStage3PageVM, STAGE3_IDS, type CioStage3 } from '../../../app/src/views/cio-stage3-vm.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
const enc = new TextEncoder();
const dec = new TextDecoder();

/** The bytes with every occurrence of one name replaced by another of the same length (the local and central headers). */
function renamed(bytes: Uint8Array, from: string, to: string): Uint8Array {
  const a = enc.encode(from), b = enc.encode(to), out = bytes.slice();
  let n = 0;
  for (let i = 0; i + a.length <= out.length; i++) if (a.every((x, k) => out[i + k] === x)) { out.set(b, i); n++; }
  assert.equal(n, 2, 'the placeholder name is in its local header and in the central directory');
  return out;
}

/** The current dashboard on family-a (Review Only): its full deck and a few downloads. */
const live = (async () => {
  const b = bookById('family-a');
  const L = await runLive({ ...b, plan: [] });
  const g = globalThis as Any;
  const E = g.ENGINE, Ppt = g.PptxGenJS;
  const write = async (m: Any, only?: unknown): Promise<Uint8Array> => new Uint8Array(await E.buildPPTX(m, Ppt, only).write({ outputType: 'nodebuffer' }));
  const decks: Array<{ label: string; bytes: Uint8Array }> = [{ label: 'full deck', bytes: L.deck }];
  for (const k of ['ips', 'holdings', 'cio2', 'aia', 'mfanalysis']) decks.push({ label: `tab ${k}`, bytes: await write(L.model, k) });
  const XLSX = g.XLSX;
  const wb = XLSX.read(b.base, { type: 'array', cellDates: true });
  const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }));
  const c = String(rows[0].client).trim();
  const m = E.computeReview(rows.filter((h: Any) => String(h.client || '').trim() === c), g.REFDATA, { familyName: c, asOnDate: b.asOn.text });
  decks.push({ label: 'one client, tab analytics', bytes: await write(m, 'analytics') });
  // a deck written with compression asked beside an output type: PptxGenJS 3.12 then stores, and so does the corrected write
  decks.push({ label: 'tab amc, compression asked', bytes: new Uint8Array(await E.buildPPTX(L.model, Ppt, 'amc').write({ outputType: 'nodebuffer', compression: true })) });
  return decks;
})();

describe('W-248: the package validator', () => {
  test('a well-formed check refuses what XML refuses', () => {
    assert.equal(wellFormed('<?xml version="1.0"?><a x="1"><b/>t &amp; u</a>'), null);
    for (const bad of ['<a><b></a>', '<a>', '<a/><b/>', '<a x=1/>', '<a>&</a>', '<a x="1" x="2"/>', 'x<a/>', '<a/>x', '<a></a >< b/>']) assert.notEqual(wellFormed(bad), null, bad);
  });

  test('each rule catches its fault on a copy of a healthy deck that breaks it', async () => {
    const decks = await live;
    const base = decks.find((d) => d.label === 'tab ips')!.bytes;
    assert.deepEqual(findingLines(deckHealth(base)), [], 'the deck the faults are made on is healthy');
    const z = unzip(base);
    const parts = (): ZipEntry[] => z.entries.filter((e) => !e.name.endsWith('/')).map((e) => ({ name: e.name, data: e.data })); // the library's folder entries are left out
    const text = (n: string): string => dec.decode(z.files.get(n)!);
    const edit = (n: string, f: (x: string) => string) => (es: ZipEntry[]): ZipEntry[] => es.map((e) => (e.name === n ? { name: n, data: enc.encode(f(text(n))) } : e));
    const add = (n: string, data: Uint8Array) => (es: ZipEntry[]): ZipEntry[] => [...es, { name: n, data }];
    const DUP = 'ppt/slides/slide1.xmX';
    const S = 'ppt/slides/slide1.xml', SR = 'ppt/slides/_rels/slide1.xml.rels', LR = 'ppt/slideLayouts/_rels/slideLayout1.xml.rels';
    const once = (x: string, a: string | RegExp, b: string): string => { const y = x.replace(a, () => b); assert.notEqual(y, x, `${String(a)} found`); return y; };
    const layoutWithPic = z.entries.map((e) => e.name).find((n) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(n) && /<p:pic>/.test(text(n)))!;
    const MUT: Record<Check, (es: ZipEntry[]) => ZipEntry[]> = {
      // the zip writer refuses a second entry of one name: a same-length placeholder is renamed in the bytes below
      'a zip entry is duplicated': (es) => [...es, { name: DUP, data: es.find((e) => e.name === S)!.data }],
      'a zip entry is empty': add('ppt/media/empty.png', new Uint8Array(0)),
      'a part name has an unsafe character': add('ppt/media/a b.png', new Uint8Array([1])),
      'a part has no content type': add('ppt/extra.bin', new Uint8Array([1])),
      'a content-type override names a missing part': edit('[Content_Types].xml', (x) => once(x, '</Types>', '<Override PartName="/ppt/slides/slide999.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>')),
      'a relationship target is missing': edit(SR, (x) => once(x, '</Relationships>', '<Relationship Id="rId900" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/nothing.png"/></Relationships>')),
      'a relationship id is duplicated in its part': edit(SR, (x) => once(x, '</Relationships>', `${/<Relationship [^>]*\/>/.exec(x)![0]}</Relationships>`)),
      'a relationship id used in a part is not in its relationships': edit(layoutWithPic, (x) => once(x, /r:embed="[^"]*"/, 'r:embed="rId999"')),
      'an XML part is not well formed': edit(S, (x) => x.replace(/<\/p:sld>\s*$/, '')),
      'an XML part uses an undeclared namespace prefix': edit(S, (x) => once(x, '</p:spTree>', '<q:x/></p:spTree>')),
      'a main namespace is not declared': edit(S, (x) => once(x, 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"', 'xmlns:a="http://example.invalid/a"')),
      'a slide id is duplicated or out of range': edit('ppt/presentation.xml', (x) => once(x, /<p:sldId id="\d+"/, '<p:sldId id="1"')),
      'a master or layout id is duplicated or out of range': edit('ppt/slideMasters/slideMaster1.xml', (x) => once(x, /<p:sldLayoutId id="\d+"/, '<p:sldLayoutId id="5"')),
      'a slide part is not listed exactly once': (es) => add('ppt/slides/slide99.xml', z.files.get(S)!)(add('ppt/slides/_rels/slide99.xml.rels', z.files.get(SR)!)(es)),
      'a slide does not point to exactly one layout': edit(SR, (x) => once(x, /<Relationship [^>]*slideLayout"[^>]*\/>/, '')),
      'a layout does not point to exactly one master that lists it': edit(LR, (x) => once(x, /<Relationship [^>]*slideMaster"[^>]*\/>/, '')),
      // its own fault (review V-218 F2): a second master lists the layouts, which point to the first one
      'a master lists a layout that does not point back to it': (es) => edit('[Content_Types].xml', (x) => once(x, '</Types>', '<Override PartName="/ppt/slideMasters/slideMaster2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/></Types>'))(add('ppt/slideMasters/slideMaster2.xml', z.files.get('ppt/slideMasters/slideMaster1.xml')!)(add('ppt/slideMasters/_rels/slideMaster2.xml.rels', z.files.get('ppt/slideMasters/_rels/slideMaster1.xml.rels')!)(es))),
      'a shape id is duplicated within a slide, layout or master': edit(S, (x) => { const ids = [...x.matchAll(/<p:cNvPr id="(\d+)"/g)].map((m) => m[1]!); return x.replace(`<p:cNvPr id="${ids[2]}"`, `<p:cNvPr id="${ids[1]}"`); }),
      'a text body has no paragraph': edit(S, (x) => once(x, /<p:txBody>[\s\S]*?<\/p:txBody>/, '<p:txBody><a:bodyPr/></p:txBody>')),
      'a table has ragged rows': edit(S, (x) => once(x, /<a:tc>[\s\S]*?<\/a:tc>|<a:tc [^>]*>[\s\S]*?<\/a:tc>/, '')),
      'a picture has no blip': edit(layoutWithPic, (x) => once(x, /<a:blip [^>]*\/>|<a:blip [^>]*>[\s\S]*?<\/a:blip>/, '')),
    };
    assert.deepEqual(Object.keys(MUT).sort(), [...CHECKS].sort(), 'one mutation per rule');
    for (const c of CHECKS) {
      let bytes = storeZip(MUT[c](parts()));
      if (c === 'a zip entry is duplicated') bytes = renamed(bytes, DUP, S);
      const got = deckHealth(bytes);
      assert.ok(got.some((f) => f.check === c), `${c}: caught (got ${JSON.stringify(findingLines(got).slice(0, 3))})`);
      if (c === 'a master lists a layout that does not point back to it') assert.ok(got.some((f) => f.check === c && f.part === 'ppt/slideMasters/slideMaster2.xml'), 'rule 17 names the master whose list is wrong');
    }
  });
});

describe('W-248: the decks of both dashboards are healthy', () => {
  test('the current dashboard: full deck, five tab downloads with tables, a client download, a write with compression asked', async () => {
    const decks = await live;
    for (const d of decks) assert.deepEqual(findingLines(deckHealth(d.bytes)), [], d.label);
    // review V-218 F1: the library's own compression choice is kept (an output type given: every entry stored)
    assert.deepEqual([...new Set(unzip(decks.find((d) => d.label === 'tab amc, compression asked')!.bytes).entries.map((e) => e.method))], [0], 'stored, as the library writes it');
    // the deck names a single slide master, and the content types list it once
    const ct = dec.decode(unzip(decks[0]!.bytes).files.get('[Content_Types].xml')!);
    assert.equal((ct.match(/slideMaster\d+\.xml/g) ?? []).length, 1, 'one slide-master override');
  });

  test('the new dashboard: a full deck with every CIO line ticked', async () => {
    const f = families().find((x) => x.id === 'F05-two-matched-overlap')!;
    const tick = (store: Any): void => {
      const b2 = cioStage2OfState(store.get());
      if (b2 && !('why' in b2)) for (const id of STAGE2_IDS) for (const it of cioStage2PageVM(b2 as CioStage2, id, cioStateOf(store.get())).sections.flatMap((s) => s.items)) store.dispatch({ type: 'cio-tick', key: it.key, on: true });
      const b3 = cioStage3OfState(store.get());
      if (b3 && !('why' in b3)) for (const id of STAGE3_IDS) { const vm = cioStage3PageVM(b3 as CioStage3, id, cioStateOf(store.get())); for (const it of [...vm.sections.flatMap((s) => s.items), ...vm.points]) store.dispatch({ type: 'cio-tick', key: it.key, on: true }); }
    };
    const full = await fullDeckOf(f, tick);
    const slides = [...unzip(full.bytes).files.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length;
    assert.ok(slides > 10, `${slides} slides`);
    assert.deepEqual(findingLines(deckHealth(full.bytes)), [], 'F05 full deck');
  });
});
