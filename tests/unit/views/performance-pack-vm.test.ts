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
function pack(recs: Array<{ code: number; r3: number | null; date?: string }>, manifest: string | null = '2026-10-31'): AcceptedPack {
  const records = recs.map((x) => ({ scheme_code: x.code, returns: { return_1y_pct: 10, return_3y_pct: x.r3, return_5y_pct: null, returns_as_on_date: x.date ?? '2026-10-31' }, status: { return_5y_pct: 'INSUFFICIENT_HISTORY' } }));
  return {
    summary: { sha256: 'sha-w67-vm', fileName: 'synthetic.zip', kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle: '2026-11-15', exporterVersion: null,
      counts: {}, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: manifest === null ? {} : { returns: manifest }, warnings: [] },
    files: [{ name: 'funds.json', sha256: 'x', records: null, bytes: new TextEncoder().encode(JSON.stringify({ records })) }],
    validationReport: null,
  };
}
const NONE: MonitorUploads = { blocks: {}, dates: {} };
const notesOf = (hs: Holding[], p: AcceptedPack | null, up: MonitorUploads = NONE) => buildPerformanceVM(performanceWithPack(hs, up, p, ONLY)).weighted!;
const HEAD = 'MF Screener data pack (cycle 15 Nov 2026): a source of Regular-plan fund returns after the MF Monitor, as on 31 Oct 2026 '
  + "(the date the pack gives its funds' returns). It gives a fund its return only when no earlier source lists the fund, and only when its date is "
  + "the date of the first source's table (the MF Monitor (embedded monthly data) table, as on 31 Oct 2026).";

describe('W-67 item 4: the pack on the screen', () => {
  test('known answer: Fixture B 3Y 12.50 from the pack, named on the figure and in the pack lines; the lists counted', () => {
    const w = notesOf([holding('h1', B)], pack([{ code: 700002, r3: 12.5 }]));
    assert.equal(w.rows[0]!.cells[0]!.text, '12.50%');
    assert.deepEqual(w.notes, [
      'Family, 3Y: weighted average return of current holdings. Source: MF Screener data pack, Regular plans, as on 31 Oct 2026.',
      'Family, 5Y: weighted average return of current holdings. 5Y covers 0.0% of MF value; 1 fund without a 5Y return excluded.',
      "1 mutual-fund holding has no client in the base file: it is in the Family row's holdings and in no client row's.",
      HEAD,
      `3Y return from the MF Screener data pack for 1 fund: ${B}.`,
      `Joined by AMFI scheme code: 2 Regular-plan names have a code; 1 is in the pack and 1 is not: ${C} (scheme code 700003 is not in the pack).`,
      '1 name of the scheme-code list is left out of the join: Fixture D Fund(G)-Direct Plan (the name is a Direct plan).',
      `The pack gives no return at one tenor or more for 1 of the 1 fund in it: ${B} (5Y: INSUFFICIENT_HISTORY).`,
      PACK_DIRECT_LINE,
    ]);
  });

  test('a pack fund dated differently: no fill, its row stays not available, the engine\'s reason listed', () => {
    const w = notesOf([holding('h1', B), holding('h2', C)], pack([{ code: 700002, r3: 12.5 }, { code: 700003, r3: 20, date: '2026-09-30' }]));
    assert.equal(w.rows[0]!.cells[0]!.text, '12.50%');
    const why = "the pack dates this fund's returns 2026-09-30, not 2026-10-31";
    assert.ok(w.notes.includes(`The pack gives no return at one tenor or more for 2 of the 2 funds in it: ${B} (5Y: INSUFFICIENT_HISTORY) and ${C} (${why}).`), w.notes.join('\n'));
    assert.ok(w.notes[0]!.includes('1 fund without a 3Y return excluded'));
    assert.ok(w.notes.some((n) => n.includes("(the pack manifest's returns date, as the funds' own dates differ or are not given)")));
  });

  test('the monitor gives the return: no fund from the pack, and when the dates differ the line says so', () => {
    const w = notesOf([holding('h1', B)], pack([{ code: 700002, r3: 12.5, date: '2026-11-30' }], null));
    assert.equal(w.rows[0]!.cells[0]!.text.match(/\d/), null, 'not available: no source gives Fixture B a return');
    assert.ok(w.notes.includes("No fund's 3Y or 5Y return in this table comes from the MF Screener data pack. Its date is not the date of the MF Monitor (embedded monthly data) table, as on 31 Oct 2026."), w.notes.join('\n'));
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
      head: { source: 'embedded-mf-monitor', asOn: present(ymdToDay(2026, 10, 31)! as DayNumber, 'date', P) }, filled: { '3y': [], '5y': [] },
      joined: 7, inPack: 7, unmapped: [], noReturn: [], codesLeftOut: [],
    };
    const out = packNotes(note);
    assert.equal(out[0], 'MF Screener data pack (cycle 15 Nov 2026): a source of Regular-plan fund returns after the MF Monitor, with no date (the pack gives no single returns date), so it gives no fund its return: a table without a date never fills another.');
    assert.ok(out.includes('Joined by AMFI scheme code: 7 Regular-plan names have a code; 7 are in the pack and 0 are not.'));
  });
});

describe('W-67 item 5: Direct plans', () => {
  test('one line, marked as a default awaiting the owner', () => {
    assert.equal(PACK_DIRECT_LINE, 'Direct plans: the MF Screener data pack gives no Direct-plan returns here; only Regular-plan names are joined to it (default awaiting the owner).');
  });
});
