// covers: E-84 E-147 M10u W79
// W-79: the workbook's lines about the MF Screener data pack are the screen's own (packNotes, never reworded), in every state:
// no pack, a pack used, a pack filling nothing, a pack refused (with and without names left out), a pack and no weighted rows.
// Read as zip/XML through the project's reader; synthetic holdings and packs (returns and dates only).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { performanceWithPack, type MonitorUploads, type PackReturnsNote, type PerformanceWithPack } from '../../../app/src/data/performance-sources.ts';
import { buildPerformanceVM, packNotes, PACK_DIRECT_LINE } from '../../../app/src/views/performance.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import { buildHoldingsVM } from '../../../app/src/views/holdings.ts';
import { present } from '../../../app/src/engine/value.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import type { AcceptedPack } from '../../../app/src/ingest/screener-pack/types.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber } from '../../../app/src/model/value.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { embeddedDay } from '../../helpers/embedded-dates.ts';
import { FILE_BLOCK_TEXT, fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';

const A = 'Fixture B Flexi Cap Fund-Reg(G)';
const B = 'Fixture C Flexi Cap Fund-Reg(G)';
const CODES = (id: string): string | null => (id.includes('FUND_RANKS_CODES') ? JSON.stringify({ [A]: '700002', [B]: '700003' }) : FILE_BLOCK_TEXT(id));
const P = { sources: [], method: 'test' };
const holding = (id: string, vendorKey: string): Holding => ({
  id, instrumentName: vendorKey, product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: 'Flexi Cap Fund', inclusion: { status: 'included' },
  clientId: null, clientLabel: null, cmv: present(1, 'cr', P),
  instrument: { productClass: 'MF', nameKey: vendorKey.toLowerCase(), vendorKey, resolution: { method: 'name-match', confidence: 'exact' } },
}) as unknown as Holding;
// Dated by default the embedded MF_PERF table's day (VINTAGE.json), so the pack fills the funds that table does not list.
const DAY = embeddedDay('MF_PERF');
function pack(recs: Array<{ code: number; r3: number | null; date?: string }>): AcceptedPack {
  const records = recs.map((x) => ({ scheme_code: x.code, returns: { return_1y_pct: 10, return_3y_pct: x.r3, return_5y_pct: null, returns_as_on_date: x.date ?? DAY }, status: {} }));
  return {
    summary: { sha256: 'sha-w79', fileName: 'synthetic.zip', kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle: '2026-11-15', exporterVersion: null,
      counts: {}, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: { returns: DAY }, warnings: [] },
    files: [{ name: 'funds.json', sha256: 'x', records: null, bytes: new TextEncoder().encode(JSON.stringify({ records })) }],
    validationReport: null,
  };
}
const NONE: MonitorUploads = { blocks: {}, dates: {} };
const first: PackReturnsNote = { cycle: '2026-11-15', refused: null, asOn: present(ymdToDay(2026, 10, 31)! as DayNumber, 'date', P), asOnBasis: 'returns_as_on_date',
  head: null, filled: { '3y': [], '5y': [] }, setAside: { '3y': [], '5y': [] }, joined: 1, inPack: 1, unmapped: [], noReturn: [], codesLeftOut: [] };
const refusedNone: PackReturnsNote = { ...first, refused: 'no vendor name maps to a fund in the pack', asOn: null, joined: 0, inPack: 0 };

const W = nodeWiring();
const run = reviewOf(W, fixtureById('family-a'));
const input = { ...workbookInputFrom(run.review, run.vm), clientHoldings: buildHoldingsVM(run.review) };
const sheets = (res: PerformanceWithPack) => {
  const wb = readXlsx(buildOverviewWorkbook({ ...input, performance: res }));
  const perf = sheetTable(sheetByName(wb, 'Performance'));
  const readMe = sheetTable(sheetByName(wb, 'Read Me and Controls'));
  const n = perf[0]!.indexOf('Name');
  const r = perf[0]!.indexOf('Row');
  const mf = readMe.find((x) => x[0] === 'MF Screener')![1];
  return { wb, perf, readMe, mf, noteNames: perf.slice(1).filter((x) => x[r] === 'Note').map((x) => x[n] as string), names: perf.slice(1).map((x) => x[n]), text: JSON.stringify([perf, readMe]) };
};
const withHoldings = (p: AcceptedPack | null, hs = [holding('h1', A), holding('h2', B)]): PerformanceWithPack => performanceWithPack(hs, NONE, p, CODES);
const lastRows = (s: ReturnType<typeof sheets>, k: number): unknown[] => s.perf.slice(-k).map((x) => x[s.perf[0]!.indexOf('Name')]);

describe('W-79: a pack accepted and used', () => {
  const res = withHoldings(pack([{ code: 700002, r3: 12.5 }, { code: 700003, r3: 11 }]));
  const s = sheets(res);
  const notes = packNotes(res.pack!);
  test('the Note rows after the last Weighted row are exactly packNotes; the Read Me line is its first; a filled line as a literal', () => {
    assert.deepEqual(lastRows(s, notes.length), notes);
    assert.ok(s.perf.slice(1).some((x) => x[s.perf[0]!.indexOf('Row')] === 'Weighted'));
    assert.equal(s.mf, notes[0]);
    assert.ok(notes.includes(`3Y return from the MF Screener data pack for 2 funds: ${A} and ${B}.`));
    assert.equal(notes[notes.length - 1], PACK_DIRECT_LINE);
  });
  test('the screen\'s weighted notes END with exactly the sheet\'s pack rows', () => {
    const screen = buildPerformanceVM(res).weighted!.notes;
    assert.deepEqual(screen.slice(-notes.length), notes);
    assert.deepEqual(lastRows(s, notes.length), screen.slice(-notes.length));
  });
  test('no score, rank or cycle status in any cell', () => assert.ok(!/\bscore\b|\brank\b/i.test(s.text)));
});

describe('W-79: hand-worked literal, no earlier table', () => {
  const res: PerformanceWithPack = { ...withHoldings(null), pack: first };
  const s = sheets(res);
  test('the Read Me line and the first Note row', () => {
    const lit = "MF Screener data pack (cycle 15 Nov 2026): a source of Regular-plan fund returns after the MF Monitor, as on 31 Oct 2026 (the date the pack gives its funds' returns). "
      + 'No earlier table of Regular-plan returns is loaded, so its table is the first: it gives each fund it lists its own answer.';
    assert.equal(s.mf, lit);
    assert.ok(s.noteNames.includes(lit));
  });
});

describe('W-79: no pack', () => {
  const s = sheets(withHoldings(null));
  const withP = sheets({ ...withHoldings(null), pack: first });
  test('the Read Me stays "Not loaded."; no pack line; every row is the one of the build with a pack, less its pack rows', () => {
    assert.equal(s.mf, 'Not loaded.');
    assert.ok(!s.text.includes('MF Screener data pack') && !s.noteNames.includes(PACK_DIRECT_LINE));
    assert.deepEqual(s.perf, withP.perf.slice(0, s.perf.length));
    assert.equal(withP.perf.length - s.perf.length, packNotes(first).length);
    assert.ok(!/\bscore\b|\brank\b/i.test(s.text));
  });
});

describe('W-79: a pack accepted and filling nothing (its date is not the table\'s)', () => {
  const res = withHoldings(pack([{ code: 700002, r3: 12.5, date: '2026-10-30' }, { code: 700003, r3: 11, date: '2026-10-30' }]));
  const s = sheets(res);
  test('the same lines as the screen; the Read Me line is the first', () => {
    const notes = packNotes(res.pack!);
    assert.ok(notes.some((x) => x.startsWith("No fund's 3Y or 5Y return in this table comes from")));
    assert.deepEqual(lastRows(s, notes.length), notes);
    assert.equal(s.mf, notes[0]);
  });
});

describe('W-79: a pack refused', () => {
  test('with names left out: the refusal line, the join line and the Direct line, as packNotes gives them', () => {
    const res = withHoldings(pack([{ code: 700009, r3: 1 }]));
    assert.notEqual(res.pack!.refused, null);
    const notes = packNotes(res.pack!);
    const s = sheets(res);
    assert.ok(notes[0]!.includes('not used for fund returns'));
    assert.ok(notes.some((x) => x.startsWith('Joined by AMFI scheme code')), 'the join line, as unmapped is not empty');
    assert.deepEqual(lastRows(s, notes.length), notes);
    assert.equal(s.mf, notes[0]);
  });
  test('with nothing unmapped: the refusal line and the Direct line only', () => {
    const res: PerformanceWithPack = { ...withHoldings(null), pack: refusedNone };
    const notes = packNotes(refusedNone);
    assert.equal(notes.length, 2);
    const s = sheets(res);
    assert.deepEqual(lastRows(s, 2), notes);
    assert.ok(!s.text.includes('Joined by AMFI scheme code'));
    assert.equal(s.mf, notes[0]);
  });
  test('no figure cell changes', () => {
    const plain = sheets(withHoldings(null));
    const refused = sheets({ ...withHoldings(null), pack: refusedNone });
    assert.deepEqual(refused.perf.slice(0, plain.perf.length), plain.perf);
  });
});

describe('W-79: a pack and no weighted rows (the performance section has no data)', () => {
  const none: PerformanceWithPack = { ...performanceWithPack([], NONE, null, CODES), pack: first };
  const s = sheets(none);
  test('no pack Note row (as on the screen); the Read Me line still names the pack', () => {
    assert.ok((none.weighted?.length ?? 0) === 0);
    assert.ok(!s.text.includes(PACK_DIRECT_LINE) && !s.noteNames.some((x) => x.startsWith('MF Screener data pack')));
    assert.equal(s.mf, packNotes(first)[0]);
    assert.equal(buildPerformanceVM(none).weighted, null);
  });
});
