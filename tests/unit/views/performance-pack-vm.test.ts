// covers: U-41 E-147 M10u D-026 (this ticket items 4 and 5: the MF Screener data pack's lines under section 5's weighted table)
// Through the real engine and view-model, synthetic pack and holdings (returns and dates only; codes 700001 upward are
// outside the AMFI range). Every line about a figure is true for the figure printed: the pack named with the date the
// engine gives its table; the funds whose return comes from it; the engine's lists counted (names in the join = in the
// pack + not in the pack), five names then "and K more"; the engine's reasons as given; the Direct line. No pack, no line.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { performanceWithPack, type MonitorUploads, type PackReturnsNote } from '../../../app/src/data/performance-sources.ts';
import { buildPerformanceVM, fiveThenMore, packNotes, PACK_DIRECT_LINE } from '../../../app/src/views/performance.ts';
import { present, missing } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import type { AcceptedPack } from '../../../app/src/ingest/screener-pack/types.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { DayNumber } from '../../../app/src/model/value.ts';
import { FILE_BLOCK_TEXT } from '../../helpers/node-wiring.ts';

const B = 'Fixture B Flexi Cap Fund-Reg(G)';
const C = 'Fixture C Flexi Cap Fund-Reg(G)';
const ONLY = (id: string): string | null => (id.includes('FUND_RANKS_CODES') ? JSON.stringify({ [B]: '700002', [C]: '700003', 'Fixture D Fund(G)-Direct Plan': '700004' }) : FILE_BLOCK_TEXT(id));
const P = { sources: [], method: 'test' };
const holding = (id: string, vendorKey: string): Holding => ({
  id, instrumentName: vendorKey, product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: 'Flexi Cap Fund', inclusion: { status: 'included' },
  clientId: null, clientLabel: null, cmv: present(1, 'cr', P),
  instrument: { productClass: 'MF', nameKey: vendorKey.toLowerCase(), vendorKey, resolution: { method: 'name-match', confidence: 'exact' } },
}) as unknown as Holding;
// Dated by default the embedded MF_PERF table's day (VINTAGE.json: 2026-11-30 since the November 2026 refresh).
function pack(recs: Array<{ code: number; r3: number | null; date?: string }>, manifest: string | null = '2026-11-30'): AcceptedPack {
  const records = recs.map((x) => ({ scheme_code: x.code, returns: { return_1y_pct: 10, return_3y_pct: x.r3, return_5y_pct: null, returns_as_on_date: x.date ?? '2026-11-30' }, status: { return_5y_pct: 'INSUFFICIENT_HISTORY' } }));
  return {
    summary: { sha256: 'sha-w67-vm', fileName: 'synthetic.zip', kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle: '2026-11-15', exporterVersion: null,
      counts: {}, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: manifest === null ? {} : { returns: manifest }, warnings: [] },
    files: [{ name: 'funds.json', sha256: 'x', records: null, bytes: new TextEncoder().encode(JSON.stringify({ records })) }],
    validationReport: null,
  };
}
const NONE: MonitorUploads = { blocks: {}, dates: {} };
const notesOf = (hs: Holding[], p: AcceptedPack | null, up: MonitorUploads = NONE) => buildPerformanceVM(performanceWithPack(hs, up, p, ONLY)).weighted!;
const HEAD = 'MF Screener data pack (cycle 15 Nov 2026): a source of Regular-plan fund returns after the MF Monitor, as on 30 Nov 2026 '
  + "(the date the pack gives its funds' returns). It gives a fund its return only when its date is the date of the first source's table "
  + '(the MF Monitor (embedded monthly data) table, as on 30 Nov 2026) and no earlier table of that date lists the fund; a table of another date is not used.';

describe('W-67 item 4: the pack on the screen', () => {
  test('known answer: Fixture B 3Y 12.50 from the pack, named on the figure and in the pack lines; the lists counted', () => {
    const w = notesOf([holding('h1', B)], pack([{ code: 700002, r3: 12.5 }]));
    assert.equal(w.rows[0]!.cells[0]!.text, '12.50%');
    assert.deepEqual(w.notes, [
      'Family, 3Y: weighted average return of current holdings. Source: MF Screener data pack, Regular plans, as on 30 Nov 2026.',
      'Family, 5Y: weighted average return of current holdings. 5Y covers 0.0% of MF value; 1 fund without a 5Y return excluded.',
      "1 mutual-fund holding has no client in the base file: it is in the Family row's holdings and in no client row's.",
      HEAD,
      `3Y return from the MF Screener data pack for 1 fund: ${B}.`,
      `Joined by AMFI scheme code: 2 Regular-plan names have a code; 1 is in the pack; 1 is not: ${C} (scheme code 700003 is not in the pack).`,
      '1 name of the scheme-code list is left out of the join: Fixture D Fund(G)-Direct Plan (the name is a Direct plan).',
      `The pack gives no return the table can use, at one tenor or more, for 1 of the 1 fund in it: ${B} (5Y: INSUFFICIENT_HISTORY).`,
      PACK_DIRECT_LINE,
    ]);
  });

  test('a pack fund dated differently: no fill, its row stays not available, the engine\'s reason listed', () => {
    const w = notesOf([holding('h1', B), holding('h2', C)], pack([{ code: 700002, r3: 12.5 }, { code: 700003, r3: 20, date: '2026-09-30' }]));
    assert.equal(w.rows[0]!.cells[0]!.text, '12.50%');
    const why = "the pack dates this fund's returns 2026-09-30, not 2026-11-30";
    assert.ok(w.notes.includes(`The pack gives no return the table can use, at one tenor or more, for 2 of the 2 funds in it: ${B} (5Y: INSUFFICIENT_HISTORY) and ${C} (${why}).`), w.notes.join('\n'));
    assert.ok(w.notes[0]!.includes('1 fund without a 3Y return excluded'));
    assert.ok(w.notes.some((n) => n.includes("(the pack manifest's returns date, as the funds' own dates differ or are not given)")));
  });

  test('the monitor gives the return: no fund from the pack, and when the dates differ the line says so', () => {
    // the pack dated a month after the embedded table (30 Nov 2026 since the November 2026 refresh)
    const w = notesOf([holding('h1', B)], pack([{ code: 700002, r3: 12.5, date: '2026-12-31' }], null));
    assert.equal(w.rows[0]!.cells[0]!.text.match(/\d/), null, 'not available: no source gives Fixture B a return');
    assert.ok(w.notes.includes("No fund's 3Y or 5Y return in this table comes from the MF Screener data pack. Its date is not the date of the MF Monitor (embedded monthly data) table, as on 30 Nov 2026."), w.notes.join('\n'));
  });

  test('a refused pack: one line with the engine\'s reason, the Direct line; no figure changes', () => {
    const p = { ...pack([{ code: 700002, r3: 12.5 }]), files: [] };
    const w = notesOf([holding('h1', B)], p);
    const plain = notesOf([holding('h1', B)], null);
    assert.deepEqual(w.rows, plain.rows);
    assert.deepEqual(w.notes, [...plain.notes, 'MF Screener data pack (cycle 15 Nov 2026): not used for fund returns: the pack has no funds.json at its top level.', '1 name of the scheme-code list is left out of the join: Fixture D Fund(G)-Direct Plan (the name is a Direct plan).', PACK_DIRECT_LINE]);
  });

  test('no pack, no pack line (the view-model of before W-67)', () => {
    const w = notesOf([holding('h1', B)], null);
    assert.ok(w.notes.every((n) => !n.includes('Screener')));
  });

  test('five names, then "and K more"; a table date not given is said so', () => {
    assert.equal(fiveThenMore(['a', 'b', 'c']), 'a, b and c');
    assert.equal(fiveThenMore(['a', 'b', 'c', 'd', 'e', 'f', 'g']), 'a, b, c, d, e and 2 more');
    const note: PackReturnsNote = {
      cycle: '2026-11-15', refused: null, asOn: missing(STATUS.NOT_AVAILABLE, 'the pack gives no single returns date'), asOnBasis: 'missing',
      head: { source: 'embedded-mf-monitor', asOn: present(ymdToDay(2026, 10, 31)! as DayNumber, 'date', P) }, filled: { '3y': [], '5y': [] }, setAside: { '3y': [], '5y': [] },
      joined: 7, inPack: 7, unmapped: [], noReturn: [], codesLeftOut: [],
    };
    const out = packNotes(note);
    assert.equal(out[0], "MF Screener data pack (cycle 15 Nov 2026): a source of Regular-plan fund returns after the MF Monitor, with no date (the pack gives no single returns date). So it gives no fund its return: a table without a date is never read after the first source's table (the MF Monitor (embedded monthly data) table, as on 31 Oct 2026).");
    assert.ok(out.includes('Joined by AMFI scheme code: 7 Regular-plan names have a code; 7 are in the pack; 0 are not.'));
  });
});

describe('W-67 item 5: Direct plans', () => {
  test('one line, marked as a default awaiting the owner', () => {
    assert.equal(PACK_DIRECT_LINE, 'Direct plans: the MF Screener data pack gives no Direct-plan returns here; only Regular-plan names are joined to it (default awaiting the owner).');
  });
});

// ---- W-67b: the financial review's B1 and F1, the code review's F3 and F5, number grouping
// Two names of the reference data with their public AMFI codes (synthetic returns only): M is listed by the embedded
// MF_PERF (30 Nov 2026) with a 3Y; L is listed there WITHOUT a 3Y.
const M = '360 ONE ELSS Tax Saver Nifty 50 Index Fund-Reg(G)';
const L = '360 ONE Multi Asset Allocation Fund-Reg(G)';
const REAL = (id: string): string | null => (id.includes('FUND_RANKS_CODES') ? JSON.stringify({ [M]: '151164', [L]: '153772', [B]: '700002' }) : FILE_BLOCK_TEXT(id));
// The upload and the pack are dated a month after the embedded table (30 Nov 2026 since the November 2026 refresh; they
// were 30 Nov against the October table before it), so the embedded table is of another date.
const dec: MonitorUploads = { blocks: { MF_PERF: { 'Fixture A Fund-Reg(G)': { aum: 1, inception: '2015-01-01', r: { '1Y': 5, '3Y': 9, '5Y': null } } } as never }, dates: { MF_PERF: '31-Dec-2026' } };
const B1_HEAD = 'MF Screener data pack (cycle 15 Nov 2026): a source of Regular-plan fund returns after the MF Monitor, as on 31 Dec 2026 '
  + "(the date the pack gives its funds' returns). It gives a fund its return only when its date is the date of the first source's table "
  + '(the uploaded MF Monitor table, as on 31 Dec 2026) and no earlier table of that date lists the fund; a table of another date is not used.';

describe('W-67b B1: the rule sentence is the engine\'s rule (a table of another date is not used)', () => {
  test('uploaded monitor 31 Dec without M, embedded 30 Nov lists M, pack 31 Dec: the pack fills M and the sentence says why', () => {
    const res = performanceWithPack([holding('h1', M)], dec, pack([{ code: 151164, r3: 12.5, date: '2026-12-31' }], '2026-12-31'), REAL);
    const f = res.weighted![0]!.byTenor['3y'];
    assert.equal(f.items[0]!.source, 'screener-pack');
    assert.equal(f.items[0]!.returnPct, 12.5);
    const w = buildPerformanceVM(res).weighted!;
    assert.equal(w.rows[0]!.cells[0]!.text, '12.50%');
    assert.ok(w.notes.includes(B1_HEAD), w.notes.join('\n'));
    assert.ok(w.notes.includes(`3Y return from the MF Screener data pack for 1 fund: ${M}.`));
  });

  test('no earlier Regular table: the pack\'s table is the first (dated or not)', () => {
    const base: PackReturnsNote = { cycle: '2026-11-15', refused: null, asOn: present(ymdToDay(2026, 10, 31)! as DayNumber, 'date', P), asOnBasis: 'returns_as_on_date',
      head: null, filled: { '3y': [], '5y': [] }, setAside: { '3y': [], '5y': [] }, joined: 1, inPack: 1, unmapped: [], noReturn: [], codesLeftOut: [] };
    const first = 'No earlier table of Regular-plan returns is loaded, so its table is the first: it gives each fund it lists its own answer.';
    assert.equal(packNotes(base)[0], `MF Screener data pack (cycle 15 Nov 2026): a source of Regular-plan fund returns after the MF Monitor, as on 31 Oct 2026 (the date the pack gives its funds' returns). ${first}`);
    assert.equal(packNotes({ ...base, asOn: missing(STATUS.NOT_AVAILABLE, 'no date'), asOnBasis: 'missing' })[0], `MF Screener data pack (cycle 15 Nov 2026): a source of Regular-plan fund returns after the MF Monitor, with no date (no date). ${first}`);
  });
});

describe('W-67b F1: pack returns set aside because an earlier table of the same date lists the fund without one', () => {
  test('L listed by the embedded table without a 3Y, pack 3Y 11.00 of the same date: not used, named and counted', () => {
    const res = performanceWithPack([holding('h1', L), holding('h2', B)], NONE, pack([{ code: 153772, r3: 11 }, { code: 700002, r3: 12.5 }]), REAL);
    const f = res.weighted![0]!.byTenor['3y'];
    assert.equal(f.items[0]!.excluded, 'no-return');
    assert.equal(f.figure!.value.kind === 'value' ? f.figure!.value.v : null, 12.5);
    const w = buildPerformanceVM(res).weighted!;
    assert.ok(w.notes[0]!.includes('1 fund without a 3Y return excluded'));
    assert.ok(w.notes.includes(`3Y return in the MF Screener data pack not used for 1 fund, as an earlier table of the same date lists it without a 3Y return (default awaiting the owner): ${L}.`), w.notes.join('\n'));
    // counts add up: the funds set aside are among the footnote's "without a 3Y return" (here all of them)
    assert.equal(res.pack!.setAside['3y'].length, f.items.filter((x) => x.excluded === 'no-return').length);
    assert.deepEqual(res.pack!.setAside['5y'], []); // the pack has no 5Y for L
  });
});

describe('W-67b code F5 and F3, financial F3 and F5', () => {
  test('a code twice in the pack has its own words; the counts add up; groups of digits', () => {
    const p = pack([{ code: 700002, r3: 12.5 }, { code: 700003, r3: 1 }, { code: 700003, r3: 2 }]);
    const w = notesOf([holding('h1', B)], p);
    assert.ok(w.notes.includes(`Joined by AMFI scheme code: 2 Regular-plan names have a code; 1 is in the pack; 0 are not; 1 is left out because its scheme code appears twice in the pack: ${C} (scheme code 700003 appears twice in the pack).`), w.notes.join('\n'));
    const many: PackReturnsNote = { cycle: '2026-11-15', refused: null, asOn: null, asOnBasis: 'missing', head: null, filled: { '3y': [], '5y': [] }, setAside: { '3y': [], '5y': [] },
      joined: 1249, inPack: 8, unmapped: Array.from({ length: 1241 }, (_, i) => ({ name: `N${i}`, reason: `scheme code ${i} is not in the pack` })), noReturn: [], codesLeftOut: [] };
    assert.ok(packNotes(many).some((n) => n.startsWith('Joined by AMFI scheme code: 1,249 Regular-plan names have a code; 8 are in the pack; 1,241 are not: ') && n.endsWith(' and 1,236 more.')));
  });

  test('a fund of another date: "no return the table can use"', () => {
    const w = notesOf([holding('h1', B), holding('h2', C)], pack([{ code: 700002, r3: 12.5 }, { code: 700003, r3: 20, date: '2026-09-30' }]));
    assert.ok(w.notes.some((n) => n.startsWith('The pack gives no return the table can use, at one tenor or more, for 2 of the 2 funds in it: ')), w.notes.join('\n'));
  });

  test('control characters in the cycle are stripped', () => {
    const note: PackReturnsNote = { cycle: '2026-11-15\u0007', refused: 'x', asOn: null, asOnBasis: 'missing', head: null, filled: { '3y': [], '5y': [] }, setAside: { '3y': [], '5y': [] },
      joined: 0, inPack: 0, unmapped: [], noReturn: [], codesLeftOut: [] };
    assert.equal(packNotes(note)[0], 'MF Screener data pack (cycle 15 Nov 2026): not used for fund returns: x.');
  });
});
