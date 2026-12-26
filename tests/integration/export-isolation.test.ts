// covers: AC-20 BR-14.1
// Export isolation (AC-20 "no stale client data"; deck-design-system.md §8 item 11): two families exported in one session,
// and the second family's files compared with the same family's files made in a fresh session. Tests only; synthetic
// families (tests/helpers/two-families.ts: "Zulu" ZQ1- and "Yankee" ZY2-); every file is read as zip/XML, never by
// PowerPoint or Excel.
//
// The documents' words:
//   docs/new-build/08-regression-test-plan.md, row AC-20 (in full in tests/acceptance/ac-20-pptx-editability.test.ts):
//     "... `family-a` then `family-b` in one session ... **no stale client data**: after loading `family-b`, no `family-a`
//      label, name or amount in slide text, notes, alternative text or embedded chart workbooks of the deck (and the same check
//      on the workbook) ..."
//   docs/new-build/deck-design-system.md §8 item 11: "**No stale client data after a family switch.** A deck built after
//     loading a second family contains no label, name or amount of the first in slide text, notes, alternative text,
//     embedded chart workbooks or file properties (`integration/export-isolation.test.ts`, AC-20)."
//
// What tests/workflows/w-09-family-switch.test.ts already covers (read before writing this file; not repeated here): family 1
// with every input the analyst can give, then family 2 in the same store; it searches family 2's full deck, section 2's slide
// and workbook for family 1's planted text markers, file fingerprints, typed date and rupee values in every XML and .rels
// part (slide text, notes, alternative text, docProps core and app), every embedded chart workbook's parts and cells, every
// table and note, every workbook cell, and the download names; plus the store state, browser storage, the audit and an export
// overtaken by the switch. It reads text parts only (two-families.ts textParts: .xml and .rels).
// What this file adds: the PACKAGE of family 2's files after family 1, part by part, against the same files made for family 2
// alone in a fresh session: the same parts and no other (no part, relationship, embedded workbook, picture or thumbnail left
// from family 1), each part byte for byte (binary parts included: images and embedded workbooks, whose bytes W-9 does not
// read as text), the same content types, relationships, core and custom properties; and a raw byte search of every part,
// binary or not, for family 1's markers.

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Store } from '../../app/src/ui/store.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { readPackage, faultLines, packageFaults, type Package } from '../helpers/pptx-package.ts';
import {
  YANKEE, ZULU, ZQ1_FAMILY_LABEL, MONITORS, baseBytes, familyWiring, irrBytes, pack, pageLogos, screenerPort, shaOf, statementBytes,
  type FamilyDef, type Saved,
} from '../helpers/two-families.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';

const AS_ON = ymdToDay(2026, 9, 30)!;
const PACK = pack('2026-11-15');
type Session = { store: Store; saved: Saved[]; offer: (p: typeof PACK) => void };
type Files = { full: Saved; slide: Saved; book: Saved };

function session(): Session {
  const { w, saved } = familyWiring();
  const scr = screenerPort();
  const logos = pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  return { store, saved, offer: scr.offer };
}

/** One family into the session's store (the month's monitors and the Screener pack once, as an analyst's session holds them),
 * then its full deck of the picker, section 2's slide and the workbook. Family 1 also brings its label, IRR file and statement. */
async function family(s: Session, f: FamilyDef, first: boolean, extras: boolean): Promise<Files> {
  const { store } = s;
  store.dispatch({ type: 'file-picked', fileName: f.baseFileName, bytes: baseBytes(f) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: AS_ON });
  if (store.get().upload.stage !== 'review') throw new Error('the base file was not accepted');
  if (extras) {
    store.dispatch({ type: 'family-label', label: ZQ1_FAMILY_LABEL });
    store.dispatch({ type: 'irr-picked', fileName: 'zq1-irr.xlsx', bytes: irrBytes(f) });
    store.dispatch({ type: 'irr-accept' });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'zq1-statement.xlsx', bytes: statementBytes(f) });
    store.dispatch({ type: 'client-upload-date', day: ymdToDay(2026, 8, 17)! });
  }
  if (first) {
    for (const m of MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
    s.offer(PACK);
    await store.screenerPick(PACK.summary.fileName, new Uint8Array(1));
  }
  acknowledgeAllCatalogue(store);
  const before = s.saved.length;
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: 'full' });
  if (out.kind !== 'deck') throw new Error(`no full deck: ${JSON.stringify(out)}`);
  await store.exportDeck();
  await store.exportWorkbook();
  const [full, slide, book] = s.saved.slice(before) as [Saved, Saved, Saved];
  return { full, slide, book };
}

const RUN = (() => {
  let p: Promise<{ zuluFirst: Files; yankeeAfter: Files; yankeeAlone: Files }> | null = null;
  return () => (p ??= (async () => {
    const one = session();
    const zuluFirst = await family(one, ZULU, true, true);
    const yankeeAfter = await family(one, YANKEE, false, false);
    const yankeeAlone = await family(session(), YANKEE, true, false);
    return { zuluFirst, yankeeAfter, yankeeAlone };
  })());
})();

/** Family 1's markers, as bytes searched in every part (binary parts included). */
const F1_MARKERS = (): string[] => ['ZQ1-', 'zq1-', 'ZQ1_', ZQ1_FAMILY_LABEL, ZULU.clientOne, ZULU.pms, shaOf(baseBytes(ZULU)), shaOf(irrBytes(ZULU))];
function byteHits(pkg: Package, markers: readonly string[]): string[] {
  const out: string[] = [];
  for (const p of pkg.parts) {
    const raw = Buffer.from(pkg.z.files.get(p)!).toString('latin1');
    for (const m of markers) if (raw.includes(m)) out.push(`${p}: "${m}"`);
    // an embedded workbook is itself a package: its parts are compressed, so it is opened and searched too
    if (/\.xlsx$/.test(p)) for (const h of byteHits(readPackage(pkg.z.files.get(p)!), markers)) out.push(`${p}>${h}`);
  }
  return out;
}
const KINDS = ['full', 'slide', 'book'] as const;

describe('export isolation: family 2 after family 1 in one session, against family 2 alone', () => {
  test('the positive control: family 1\'s files hold its markers, and its deck has parts family 2 has not (IRR slide)', async () => {
    const { zuluFirst, yankeeAlone } = await RUN();
    for (const k of KINDS) assert.ok(byteHits(readPackage(zuluFirst[k].bytes), F1_MARKERS()).length > 0, `${k}: the search finds family 1 in its own file`);
    const z = readPackage(zuluFirst.full.bytes).parts;
    const y = readPackage(yankeeAlone.full.bytes).parts;
    assert.ok(z.length !== y.length || z.some((p) => !y.includes(p)), 'family 1\'s full deck differs in its parts from family 2\'s (so a left-over part would show)');
  });

  test('each of family 2\'s three files after family 1 holds the same parts as family 2 alone, byte for byte', async () => {
    const { yankeeAfter, yankeeAlone } = await RUN();
    for (const k of KINDS) {
      const a = readPackage(yankeeAfter[k].bytes);
      const b = readPackage(yankeeAlone[k].bytes);
      assert.deepEqual(faultLines(packageFaults(a)), [], `${k}: well formed`);
      assert.deepEqual([...a.parts].sort(), [...b.parts].sort(), `${k}: the same parts (no part left from family 1)`);
      for (const p of a.parts) assert.ok(Buffer.compare(Buffer.from(a.z.files.get(p)!), Buffer.from(b.z.files.get(p)!)) === 0, `${k} ${p}: the same bytes`);
      assert.equal(yankeeAfter[k].fileName, yankeeAlone[k].fileName, `${k}: the same file name`);
      assert.equal(shaOf(yankeeAfter[k].bytes), shaOf(yankeeAlone[k].bytes), `${k}: the whole file is the same`);
    }
  });

  test('no relationship, embedded workbook, picture, thumbnail or custom property of family 1; core properties are family 2\'s', async () => {
    const { zuluFirst, yankeeAfter } = await RUN();
    for (const k of KINDS) {
      const a = readPackage(yankeeAfter[k].bytes);
      assert.deepEqual(byteHits(a, F1_MARKERS()), [], `${k}: no family 1 marker in any part, binary or not`);
      assert.ok(!a.parts.some((p) => /^docProps\/(custom\.xml|thumbnail\.)/.test(p)), `${k}: no custom property or thumbnail part`);
      // (The chart workbooks hold percentages: both families are all equity and all open ended, so their pies' workbooks are the
      // same bytes in both families; that they are family 2's own is shown by the byte-for-byte equality with the fresh session.)
      assert.ok(readPackage(zuluFirst[k].bytes).parts.length > 0);
      if (k !== 'book') {
        const core = a.text('docProps/core.xml');
        assert.doesNotMatch(core, /ZQ1/);
        assert.match(core, /<dc:title>[^<]*Portfolio [^<]*<\/dc:title>/);
        for (const [src, rs] of a.rels) for (const r of rs) assert.ok(r.external === false && a.parts.includes(r.part!), `${k} ${src} ${r.id}: an internal target that exists`);
      }
    }
  });
});
