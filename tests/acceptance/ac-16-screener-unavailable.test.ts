// covers: AC-16 E-139 BR-4.4 D-026
// Acceptance case AC-16, failed Screener access, as far as today's build has the parts (a PROOF piece: tests only, no app
// code). Synthetic packs only (tests/fixtures/make-screener-pack.ts: invented funds, codes 700001 up, marker
// FIXTURE-SCREENER-PACK), built in memory and never written to disk; the real pack is private (D-026). The family is invented
// and goes through the real store (tests/helpers/two-families.ts and full-review.ts as W-86 and AC-03 use them), with a
// Screener port that does the REAL intake (services/screener-intake.ts over the memory backend), not the helper's stand-in.
//
// The row, in the plan's words (docs/new-build/08-regression-test-plan.md, line 70):
//   "| AC-16 Failed Screener access | `ac-16-screener-unavailable.test.ts` | no pack; `screener-pack-bad-*` (wrong contract
//    version, missing file, count mismatch, schema error, SHA-256 mismatch) | Update and review | Pack refused with the
//    reason and nothing stored; fallback chain used and named; report says "Screener data: not supplied" or "rejected:
//    reason"; metrics carry their real source; nothing labelled as Screener data; no network call; direct-equity returns
//    fall back to the analyst's price file or are footnoted as excluded; with no pack stored, the sidebar says "not loaded",
//    every screen that needs the pack names it and the slot, and score and rank cells on slides and sheets show the dash with
//    the footnote "Screener data not supplied for this review" (D-026) | M10 |"
// E-139 (docs/new-build/05-feature-parity-matrix.md, line 250): the Centricity score, the category rank and the 3Y rolling
// return stay missing, each with its reason, whatever the pack holds. BR-4.4 (line 359): no pack figure is kept in the repository.
//
// What each clause finds today (every shortfall is an EXPECTED GAP, pinned as today's behaviour so the suite stays green):
//   (a) no pack: the status line and the absence sentence name the pack and the slot; the store holds nothing: PROVEN.
//   (b) each of the five bad packs is refused with its reason and file, nothing is stored, a stored pack is kept: PROVEN.
//   (c) deck and workbook of a review with no pack, and of one with a refused pack: no metric is labelled Screener data and
//       no score or rank is on any output: PROVEN. EXPECTED GAP 1: the words "Screener data not supplied for this review"
//       are in no output (there is no score or rank cell on any slide or sheet to carry them: the deck prints nothing, the
//       Read Me sheet's row "MF Screener" says "Not loaded."). EXPECTED GAP 2: the import report (views/import-report.ts)
//       is the base file's report and has no Screener line, so "Screener data: not supplied" and "rejected: reason" are
//       not in it; the refused pack's reason is shown by the slot of section 1 only.
//   (d) no network: fetch, XMLHttpRequest and WebSocket are replaced by functions that record and throw for the whole run
//       (the CDP script screener-slot.cdp.mjs covers the page itself and is not run here): PROVEN, none was called.
//   (e) an accepted pack: score, rank and the 3Y rolling return stay missing with their reasons in the quants engine
//       (E-139, engine-level: no screen reads the quants yet) and no score or rank value of the pack is on any output: PROVEN.
//   Direct-equity fallback (the analyst's price file, or excluded and footnoted): ENGINE-LEVEL ONLY, tests/unit/returns/
//   stock-cagr.test.ts :115-136 (a month-end series from the pack is one source, any other source is the next in the chain,
//   no series gives INSUFFICIENT EVIDENCE, never 0). Through the store it is NOT BUILT: the store takes no price file
//   (EXPECTED GAP 3, pinned below by reading the store's source), so there is no review run to assert it on.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { PackDeps } from '../../app/src/ingest/screener-pack/types.ts';
import type { ScreenerPort } from '../../app/src/ui/wiring.ts';
import type { PerformanceResult } from '../../app/src/engine/returns/performance.ts';
import type { BookRow } from '../fixtures/make-books.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { intakeScreenerPack } from '../../app/src/services/screener-intake.ts';
import { createScreenerStore, memoryBackend } from '../../app/src/services/screener-store.ts';
import { currentPackOf } from '../../app/src/data/performance-sources.ts';
import { sha256Hex } from '../../app/src/services/sha256.ts';
import { fixedClock } from '../../app/src/services/clock.ts';
import { ABSENCE_SENTENCE, ABSENCE_SLOT, screenerAbsence, screenerSlotView, screenerStatusLine } from '../../app/src/views/screener-slot.ts';
import { NOT_COMPUTED, portfolioQuants } from '../../app/src/engine/returns/quants.ts';
import { STATUS } from '../../app/src/model/status.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { MF_NAME, MONITORS, bookText, deckText, familyWiring, pageLogos, walk } from '../helpers/two-families.ts';
import { AS_ON, baseWith, screenOf, seenOf, type FamilyRun, type Seen } from '../helpers/full-review.ts';
import { makeScreenerPack, screenerPackFiles, type PackSpec } from '../fixtures/make-screener-pack.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
type Json = Record<string, unknown>;

// ---- the invented family -----------------------------------------------------------------------------------------------
const ONE = 'ACS Client One';
const ADV = 'ACS Adviser North';
const row = (name: string, asset: string, mv: number, o: Partial<BookRow>): BookRow => bookRow({ name, asset, mv, invested: mv * 0.8, client: ONE, dist: ADV, ...o });
// three funds the invented monitors carry (so the performance tables are not empty) and one public scheme of the look-through
const BOOK: BookRow[] = [
  row(MF_NAME, 'Equity', 25000000, { amc: 'ACS North Mutual Fund', folio: 'ACS-F001', cat: 'Large Cap Fund' }),
  row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 9000000, { amc: 'ACS East Mutual Fund', folio: 'ACS-F002', cat: 'Flexi Cap Fund' }),
  row('Alpha Liquid Fund-Reg(G)', 'Debt', 6000000, { amc: 'ACS South Mutual Fund', folio: 'ACS-F003', cat: 'Liquid Fund' }),
];

// ---- the synthetic packs ------------------------------------------------------------------------------------------------
/** Distinct, round-looking-nothing score and rank values, so that a leak into any output is found by value: the pack's three
 * funds get scores 0.8731, 0.8618, 0.8505 (87.31, 86.18, 85.05 as percent) and ranks 83, 91, 97 of 120. */
const SCORES = [0.8731, 0.8618, 0.8505] as const;
const RANKS = [83, 91, 97] as const;
const withScores = (f: Map<string, Json | string>): void => {
  const funds = (f.get('funds.json') as Json).records as Json[];
  funds.forEach((x, i) => {
    x.centricity_score_frac = SCORES[i];
    x.centricity_rank_in_category = RANKS[i];
    x.rank_of_count = 120;
    x.parameter_scores = { fixture_parameter: 0.6427 + i / 1000 };
  });
};
const GOOD: PackSpec = { cycle: '2026-10-15', monthEnds: ['2026-09-30'], edit: withScores };
const goodPack = (): Uint8Array => makeScreenerPack(GOOD);

/** The five bad packs of the row (screener-pack-bad-*), each with the reason the reader must give and the file at fault. */
const BAD: Array<{ id: string; spec: PackSpec; reason: RegExp; file: string }> = [
  { id: 'wrong contract version', spec: { cycle: '2026-11-15', monthEnds: ['2026-10-31'], editManifest: (m) => { m.contract_version = 'pr-datapack-v2'; } }, reason: /wrong contract version "pr-datapack-v2"/, file: 'manifest.json' },
  { id: 'missing file', spec: { cycle: '2026-11-15', monthEnds: ['2026-10-31'], edit: (f) => { f.delete('managers.json'); } }, reason: /^the pack has no managers\.json$/, file: 'managers.json' },
  // three funds are in funds.json (the maker's default); the manifest is made to say four
  { id: 'count mismatch', spec: { cycle: '2026-11-15', monthEnds: ['2026-10-31'], editManifest: (m) => { ((m.files as Json[]).find((x) => x.name === 'funds.json') as Json).records = 4; } }, reason: /^funds\.json holds 3 records; manifest\.json says 4$/, file: 'funds.json' },
  { id: 'schema error', spec: { cycle: '2026-11-15', monthEnds: ['2026-10-31'], edit: (f) => { (((f.get('funds.json') as Json).records as Json[])[1] as Json).fund_name = 42; } }, reason: /^funds\.json does not follow the contract: funds\.json record 2: "fund_name" should be a string/, file: 'funds.json' },
  { id: 'SHA-256 mismatch', spec: { cycle: '2026-11-15', monthEnds: ['2026-10-31'], tamper: (b) => { const x = b.get('stocks.json')!; x[x.lastIndexOf(0x30)] = 0x31; } }, reason: /^stocks\.json does not match its SHA-256 in manifest\.json$/, file: 'stocks.json' },
];

// ---- one session through the real store, with the real intake ------------------------------------------------------------
const deps: PackDeps = { JSZip: loadPptxGenJS().JSZip as unknown as PackDeps['JSZip'], sha256: sha256Hex };

type Net = { calls: string[]; restore(): void };
/** Replaces fetch, XMLHttpRequest and WebSocket by functions that record the call and throw (the whole run is under it). */
function blockNetwork(): Net {
  const calls: string[] = [];
  const names = ['fetch', 'XMLHttpRequest', 'WebSocket'] as const;
  const before = names.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)] as const);
  for (const n of names) {
    Object.defineProperty(globalThis, n, {
      configurable: true, writable: true,
      value: function blocked(...a: unknown[]): never { calls.push(`${n}(${String(a[0])})`); throw new Error(`network call ${n} in a test that allows none`); },
    });
  }
  return { calls, restore: () => { for (const [n, d] of before) { if (d) Object.defineProperty(globalThis, n, d); else delete (globalThis as Record<string, unknown>)[n]; } } };
}

async function session(picks: readonly Uint8Array[], opts: { exportFiles?: boolean } = {}) {
  const net = blockNetwork();
  try {
    const backend = memoryBackend();
    const packs = createScreenerStore(backend, { now: fixedClock('2026-12-10T10:00:00Z'), sha256: sha256Hex });
    const port: ScreenerPort = {
      intake: (bytes, name, onProgress) => intakeScreenerPack(bytes, name, deps, packs, onProgress),
      state: () => packs.state(),
      removeCurrent: () => packs.removeCurrent(),
      currentPack: () => currentPackOf(packs),
    };
    const { w, saved } = familyWiring();
    const logos = pageLogos();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: port });
    store.dispatch({ type: 'logo', logo: logos[0]! });
    store.dispatch({ type: 'file-picked', fileName: 'acs-family.xlsx', bytes: baseWith(BOOK) });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON });
    if (store.get().upload.stage !== 'review') throw new Error('the base file was not accepted');
    for (const m of MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
    await store.screenerRefresh(); // the page reads the browser's store at start
    const afterPick: Array<{ stored: string | null; last: unknown }> = [];
    for (const [i, p] of picks.entries()) {
      await store.screenerPick(`pack-${i + 1}.zip`, p);
      afterPick.push({ stored: store.get().screener.stored?.current?.cycle ?? null, last: store.get().screener.last });
    }
    let run: FamilyRun | null = null;
    if (opts.exportFiles !== false) {
      acknowledgeAllCatalogue(store);
      const out = await store.exportFrameDeck({ kind: 'full' });
      if (out.kind !== 'deck') throw new Error('no full deck');
      await store.exportDeck();
      await store.exportWorkbook();
      const [full, slide, book] = saved as [typeof saved[0], typeof saved[0], typeof saved[0]];
      const JSZip = loadPptxGenJS().JSZip as never;
      run = {
        state: store.get(), files: { full, slide, book },
        full: await deckText(full.bytes), slide: await deckText(slide.bytes), book: bookText(book.bytes),
        fullInv: await slideInventory(full.bytes, JSZip), slideInv: await slideInventory(slide.bytes, JSZip),
        screen: screenOf(store.get()),
      };
    }
    return { store, backend, packs, run, net, afterPick };
  } finally {
    net.restore();
  }
}

/** The outputs a reader sees (deck, slide, workbook; the screen's view-models apart). */
const outputsOf = (r: FamilyRun): Seen[] => seenOf(r).filter((s) => !s.where.startsWith('screen '));
const readMeTable = (r: FamilyRun): unknown[][] => sheetTable(sheetByName(readXlsx(r.files.book.bytes), 'Read Me and Controls')) as unknown[][];
const readMeRow = (r: FamilyRun): number => readMeTable(r).findIndex((x) => x[0] === 'MF Screener');
const metaCount = (b: ReturnType<typeof memoryBackend>): number => b.meta.size + b.files.size;

const EXPECTED_ABSENCE = `${ABSENCE_SENTENCE}. ${ABSENCE_SLOT}`;

// ---- every score and rank value of the synthetic funds.json (read from the pack's own parsed files) ---------------------
const packFunds = (spec: PackSpec): Json[] => (JSON.parse(new TextDecoder().decode(screenerPackFiles(spec).get('funds.json')!)) as { records: Json[] }).records;
const scoreTexts = (): string[] => packFunds(GOOD).flatMap((f) => {
  const frac = f.centricity_score_frac as number;
  return [String(frac), (frac * 100).toFixed(2), String(Math.round(frac * 1000) / 10)];
});
const rankNumbers = (): number[] => packFunds(GOOD).map((f) => f.centricity_rank_in_category as number);
const scoreNumbers = (): number[] => packFunds(GOOD).flatMap((f) => [f.centricity_score_frac as number, Math.round((f.centricity_score_frac as number) * 10000) / 100]);

/** Where an output holds a score or rank value of the synthetic pack, or the words "score" or "rank" as a column or figure
 * label (a word of a sentence such as "ranked" is not a figure label: only whole words). */
function scoreRankHits(seen: readonly Seen[], words = true): string[] {
  const texts = scoreTexts();
  const nums = new Set([...scoreNumbers(), ...rankNumbers()]);
  const out: string[] = [];
  for (const s of seen) {
    if (s.num !== undefined && nums.has(s.num)) out.push(`${s.where}: ${s.num}`);
    if (s.text === undefined) continue;
    for (const t of texts) if (s.text.includes(t)) out.push(`${s.where}: "${t}"`);
    // a provenance string of the screen (".prov.") explains how a figure was worked ("never rank those either": the sector
    // ranking of the look-through, not a Screener rank); the words are looked for where a reader sees a label or a figure
    if (words && !/\.prov\./.test(s.where) && /\b(?:score|rank)\b/i.test(s.text)) out.push(`${s.where}: the word score or rank in ${JSON.stringify(s.text.slice(0, 80))}`);
  }
  return out;
}

// =======================================================================================================================
describe('AC-16 (a): no pack stored', () => {
  test('the status line says "not loaded"; the absence sentence names the pack and the slot; the store holds nothing', async () => {
    const s = await session([], { exportFiles: false });
    const sc = s.store.get().screener;
    assert.equal(sc.stored?.current, null, 'the browser store was read and holds no pack');
    assert.equal(metaCount(s.backend), 0, 'nothing in the store');
    assert.equal(screenerStatusLine(sc).text, 'MF Screener data: not loaded');
    assert.equal(screenerAbsence(sc), EXPECTED_ABSENCE);
    // the sentence names the pack ("MF Screener data pack") and the slot ("MF Screener data pack" slot of section 1)
    assert.ok(EXPECTED_ABSENCE.includes('MF Screener data pack not loaded') && EXPECTED_ABSENCE.includes('slot of section 1'));
    assert.equal(screenerSlotView(sc).absence, EXPECTED_ABSENCE);
  });

  test('every screen that needs the pack takes its words from the one view function (section 1 slot, section 5, the review bar)', () => {
    const read = (f: string): string => fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const [f, fn] of [
      ['app/src/ui/components/screener-slot.tsx', /screenerSlotView\(/], ['app/src/ui/sections/s5-holdings.tsx', /screenerAbsence\(/], ['app/src/ui/components/review-bar.tsx', /screenerStatusLine\(/],
    ] as const) assert.match(read(f), fn, f);
  });
});

describe('AC-16 (b): each bad pack is refused with its reason, nothing is stored, a stored pack is kept', () => {
  for (const b of BAD) {
    test(`${b.id}: refused with the reason and the file; with no pack before, nothing stored and the absence sentence stays`, async () => {
      const s = await session([makeScreenerPack(b.spec)], { exportFiles: false });
      const last = s.store.get().screener.last;
      assert.ok(last && last.status === 'refused', `refused, not ${last?.status}`);
      assert.equal(last.stage, 'read');
      assert.match(last.reason, b.reason);
      assert.equal(last.file, b.file);
      assert.equal(last.pack, null, 'no pack overview of a refused file');
      assert.equal(metaCount(s.backend), 0, 'nothing stored');
      assert.equal(s.store.get().screener.stored?.current, null);
      assert.equal(screenerAbsence(s.store.get().screener), EXPECTED_ABSENCE, 'the slot still says the pack is not loaded');
      assert.equal(screenerSlotView(s.store.get().screener).chip, 'Refused');
    });

    test(`${b.id}: a pack stored before is kept, byte for byte, and still the current one`, async () => {
      const s0 = await session([goodPack()], { exportFiles: false });
      const before = s0.store.get().screener.stored!.current!;
      assert.equal(before.cycle, '2026-10-15');
      const metaBefore = metaCount(s0.backend);
      await s0.store.screenerPick('bad.zip', makeScreenerPack(b.spec));
      const sc = s0.store.get().screener;
      assert.ok(sc.last && sc.last.status === 'refused');
      assert.deepEqual(sc.stored!.current, before, 'the stored pack is unchanged');
      assert.equal(metaCount(s0.backend), metaBefore, 'no record added or removed');
      assert.equal(screenerStatusLine(sc).text, 'MF Screener data: cycle 15 Oct 2026');
    });
  }
});

describe('AC-16 (c), (d): a review with no pack and with a refused pack', () => {
  const runs = {
    'no pack': () => session([]),
    'a refused pack': () => session([makeScreenerPack(BAD[0]!.spec)]),
  } as const;
  for (const [id, go] of Object.entries(runs)) {
    test(`${id}: no network call; nothing is labelled Screener data; no score or rank is on any slide, sheet or screen`, async () => {
      const s = await go();
      assert.ok(s.run, 'the deck and the workbook were made');
      // (d) no network: none of the three was called during the whole run
      assert.deepEqual(s.net.calls, [], 'fetch, XMLHttpRequest and WebSocket were not called');
      const out = outputsOf(s.run);
      assert.ok(out.length > 300, 'the deck and the workbook were read');
      // the scanner finds a planted label (positive control), so an empty result means something
      assert.deepEqual(scoreRankHits([{ where: 'plant', text: 'Centricity score 87.31' }, { where: 'plant', num: 83 }]), ['plant: "87.31"', 'plant: "87.3"', 'plant: the word score or rank in "Centricity score 87.31"', 'plant: 83']);
      assert.deepEqual(scoreRankHits(seenOf(s.run)), [], 'no score or rank value or label anywhere, screen included');
      // nothing labelled as Screener data: the only place the word appears is the Read Me row naming the pack slot, whose value
      // is "Not loaded."
      const named = out.filter((x) => x.text !== undefined && /screener/i.test(x.text));
      assert.deepEqual(named.map((x) => `${x.where}: ${x.text}`), ['workbook Read Me and Controls!R'.concat(String(readMeRow(s.run) + 1), 'C1: MF Screener')], 'only the Read Me row "MF Screener"');
      assert.equal(readMeTable(s.run)[readMeRow(s.run)]![1], 'Not loaded.');
      // metrics carry their real source: the returns come from the uploaded monitors
      assert.ok(out.some((x) => x.text !== undefined && /uploaded MF Monitor|MF Monitor/.test(x.text)), 'a figure names the monitor as its source');
      // the store holds nothing
      assert.equal(metaCount(s.backend), 0);
    });

    test(`${id}: EXPECTED GAPS 1 and 2: the footnote "Screener data not supplied for this review" and the import report's lines are not built`, async () => {
      const s = await go();
      const r = s.run!;
      // EXPECTED GAP 1 (the row wants, on every score and rank cell of a slide or sheet, the dash with the footnote "Screener
      // data not supplied for this review"): the words are in no output and in no source file of app/src; there is no score
      // or rank cell on any slide or sheet to carry them (U-40's slides are not built), so the deck prints nothing for them
      // and the workbook's Read Me prints "MF Screener: Not loaded.". Where it would change: the score and rank columns of
      // the C-xx slides and the Quants sheet (not built) and views/screener-slot.ts for the sentence.
      const words = 'Screener data not supplied for this review';
      assert.deepEqual(outputsOf(r).filter((x) => x.text?.includes(words)).map((x) => x.where), []);
      // EXPECTED GAP 2 (the row wants the import report to say "Screener data: not supplied" or "rejected: reason"):
      // views/import-report.ts buildImportReport describes the base file only; no line of it is about the pack. The refused
      // pack's reason is shown by the slot of section 1 (views/screener-slot.ts) and nowhere in the report.
      const report = walk(r.screen['s1ImportReport']).map((e) => e.text);
      assert.deepEqual(report.filter((t) => /screener|not supplied|rejected/i.test(t)), []);
      // the refused pack's reason IS on the slot: what the report would carry
      if (id === 'a refused pack') {
        const last = r.state.screener.last;
        assert.ok(last && last.status === 'refused' && /wrong contract version/.test(last.reason));
      }
    });
  }

  test('EXPECTED GAP 3: the store takes no price file, so the direct-equity fall-back chain is not reachable through a review (engine-level: stock-cagr.test.ts)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'app/src/ui/store.ts'), 'utf8');
    // the row wants direct-equity returns to fall back to the analyst's price file or be footnoted as excluded; the engine does
    // it (engine/returns/stock-cagr.ts, sources in order) but the store has no price-file upload to feed it
    assert.doesNotMatch(src, /price[-_ ]?file|priceFile/i);
  });
});

describe('AC-16 (e), E-139: an accepted pack: score, rank and the 3Y rolling return stay missing; no pack figure is on any output', () => {
  test('the quants engine: score, rank and roll3y are missing with their reasons for the total and for every category row, whatever the pack holds', async () => {
    const s = await session([goodPack()]);
    assert.equal(s.store.get().screener.stored?.current?.cycle, '2026-10-15', 'the pack was accepted and stored');
    assert.equal(s.store.get().screener.last?.status, 'stored');
    const r = s.run!;
    const q = portfolioQuants(r.state.review!.holdings, r.state.performance as PerformanceResult, { scope: 'family', risk: null });
    const rows = [q.total, ...q.rows];
    assert.ok(rows.length >= 2, 'the total and at least one category row');
    for (const x of rows) {
      for (const [k, reason] of [['score', NOT_COMPUTED.score], ['rank', NOT_COMPUTED.rank], ['roll3y', NOT_COMPUTED.roll3y]] as const) {
        const v = x[k];
        assert.equal(v.kind, 'missing', `${x.category ?? 'total'} ${k}`);
        assert.ok(v.kind === 'missing' && v.status === STATUS.NOT_AVAILABLE && v.reason === reason);
      }
    }
    // the reasons say the figure is read only from the pack loaded in the browser and never kept in the repository (D-026)
    assert.match(NOT_COMPUTED.score, /read only from the MF Screener data pack loaded in the browser, never kept in the repository \(D-026\)/);
    assert.match(NOT_COMPUTED.rank, /read only from the MF Screener data pack loaded in the browser, never kept in the repository \(D-026\)/);
    assert.match(NOT_COMPUTED.roll3y, /rolling summary/);
    // no score or rank VALUE of the pack in the quants result either (its reasons name the words, so the words are not scanned)
    assert.deepEqual(scoreRankHits(walk(q).map((e): Seen => (e.num !== undefined ? { where: e.path, num: e.num } : { where: e.path, text: e.text })).filter((e) => !e.where.endsWith('<key>')), false), []);
  });

  test('the deck, the workbook and the screen carry no score, rank or parameter value of the pack; the pack is named only as a source', async () => {
    const s = await session([goodPack()]);
    const r = s.run!;
    assert.deepEqual(s.net.calls, []);
    // the pack's parameter score (0.6427 and 0.6437 and 0.6447) is a pack figure too
    const params = ['0.6427', '0.6437', '0.6447'];
    for (const x of seenOf(r)) for (const p of params) assert.ok(!x.text?.includes(p) && x.num !== Number(p), `${x.where}: ${p}`);
    assert.deepEqual(scoreRankHits(seenOf(r)), [], 'no score or rank value or label on any screen, slide or sheet');
    // the Read Me names the pack as a source of the data (a fact about the file, not a figure of it)
    const readMe = r.book.cells.filter((c) => typeof c.v === 'string' && /MF Screener/.test(c.v)).map((c) => String(c.v));
    assert.ok(readMe.includes('MF Screener') && readMe.length >= 2, `the Read Me names the pack: ${readMe.join(' | ')}`);
    assert.ok(!readMe.includes('Not loaded.'));
  });
});

