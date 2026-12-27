// covers: E-147 M10u (this ticket: the MF Screener data pack as the last source of fund returns on section 5)
// Item 1, the name-to-code map the pack join uses (data/performance-sources.ts packCodesByName), checked over the
// embedded FUND_RANKS_CODES: every name kept is a Regular-plan name and every code kept is one scheme code, given for
// no other name; every name left out is one the rule excludes, with its reason. Checked by the rule, not by counts, so a
// refresh of the embedded map does not fail it (on the October 2026 data: 1,262 names, 13 Direct-plan names left out).
// Items 2 to 5 (below): synthetic packs built here with the pack's returns and dates only (no score, rank or other
// Screener field, D-026); codes 700001 upward are outside the AMFI range.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { fundReturnSourcesFrom, packCodesByName, packReturnsFrom, performanceSourcesFrom, performanceWithPack, type MonitorUploads } from '../../../app/src/data/performance-sources.ts';
import { computePerformance, type PerformanceResult } from '../../../app/src/engine/returns/performance.ts';
import { present } from '../../../app/src/engine/value.ts';
import type { AcceptedPack } from '../../../app/src/ingest/screener-pack/types.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import { isDirectKey } from '../../../app/src/engine/match/rekey.ts';
import { readBlock } from '../../../app/src/data/refdata.ts';
import { FILE_BLOCK_TEXT } from '../../helpers/node-wiring.ts';

describe('item 1: the name-to-code map over the embedded FUND_RANKS_CODES', () => {
  const block = readBlock('FUND_RANKS_CODES', FILE_BLOCK_TEXT) as Record<string, unknown>;
  const map = packCodesByName(FILE_BLOCK_TEXT);

  test('by the rule, not by counts: every name kept passes it, every name left out fails it with its reason (W-67b F4)', () => {
    const codeOf = (v: unknown): string => String(v).trim();
    const uses = new Map<string, number>();
    for (const v of Object.values(block)) uses.set(codeOf(v), (uses.get(codeOf(v)) ?? 0) + 1);
    const reasonOf = (name: string): string | null => (isDirectKey(name) ? 'the name is a Direct plan'
      : !/^[0-9]+$/.test(codeOf(block[name])) ? 'its scheme code is not one number'
        : uses.get(codeOf(block[name]))! > 1 ? 'its scheme code is also given for another name' : null);
    assert.equal(map.total, Object.keys(block).length);
    assert.equal(Object.keys(map.codesByName).length + map.leftOut.length, map.total);
    for (const n of Object.keys(map.codesByName)) assert.equal(reasonOf(n), null, n);
    for (const x of map.leftOut) assert.equal(x.reason, reasonOf(x.name), x.name);
    assert.ok(Object.keys(map.codesByName).length > 0);
  });

  test('every name kept is a Regular-plan name; every code kept is one number and belongs to that name only', () => {
    const codes = Object.values(map.codesByName);
    assert.ok(Object.keys(map.codesByName).every((n) => !isDirectKey(n)));
    assert.ok(codes.every((c) => /^\d+$/.test(c)));
    assert.equal(new Set(codes).size, codes.length);
    for (const [n, c] of Object.entries(map.codesByName)) assert.equal(String(block[n]), c);
  });

  test('a shared code, a code that is not one number and a Direct name are each left out with the reason', () => {
    const text = (id: string): string | null => (id.includes('FUND_RANKS_CODES')
      ? JSON.stringify({ 'Alpha Fund-Reg(G)': '700001', 'Alpha Fund (G)': '700001', 'Beta Fund-Reg(G)': '700002;700003', 'Gamma Fund(G)-Direct Plan': '700004', 'Delta Fund-Reg(G)': 700005 })
      : null);
    const m = packCodesByName(text);
    assert.deepEqual(m.codesByName, { 'Delta Fund-Reg(G)': '700005' });
    assert.deepEqual(m.leftOut, [
      { name: 'Alpha Fund-Reg(G)', reason: 'its scheme code is also given for another name' },
      { name: 'Alpha Fund (G)', reason: 'its scheme code is also given for another name' },
      { name: 'Beta Fund-Reg(G)', reason: 'its scheme code is not one number' },
      { name: 'Gamma Fund(G)-Direct Plan', reason: 'the name is a Direct plan' },
    ]);
    assert.equal(m.total, 5);
  });
});

// ---- items 2 to 5: synthetic packs (returns and dates only) and synthetic holdings

type Rec = { code: number; r3?: number | null; r1?: number | null; r5?: number | null; date?: string | null; status?: Record<string, string> };
/** An accepted pack whose funds.json holds only codes, returns, return dates and status reasons. */
export function returnsPack(recs: Rec[], manifestReturns: string | null = '2026-10-31', sha = 'sha-w67-synthetic'): AcceptedPack {
  const records = recs.map((x) => ({
    scheme_code: x.code,
    returns: { return_1y_pct: x.r1 ?? null, return_3y_pct: x.r3 ?? null, return_5y_pct: x.r5 ?? null, ...(x.date === null ? {} : { returns_as_on_date: x.date ?? '2026-10-31' }) },
    status: x.status ?? {},
  }));
  return {
    summary: {
      sha256: sha, fileName: 'synthetic.zip', kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle: '2026-11-15', exporterVersion: null,
      counts: {}, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: manifestReturns === null ? {} : { returns: manifestReturns }, warnings: [],
    },
    files: [{ name: 'funds.json', sha256: 'x', records: records.length, bytes: new TextEncoder().encode(JSON.stringify({ records })) }],
    validationReport: null,
  };
}

const B = 'Fixture B Flexi Cap Fund-Reg(G)';
const C = 'Fixture C Flexi Cap Fund-Reg(G)';
/** The committed blocks, with two synthetic names added to FUND_RANKS_CODES (codes outside the AMFI range). */
const TEXT = (id: string): string | null => {
  const raw = FILE_BLOCK_TEXT(id);
  if (!id.includes('FUND_RANKS_CODES') || raw === null) return raw;
  return JSON.stringify({ ...(JSON.parse(raw) as object), [B]: '700002', [C]: '700003' });
};
const P = { sources: [], method: 'test' };
const holding = (id: string, vendorKey: string, cmv: number, clientId: string | null = null): Holding => ({
  id, instrumentName: vendorKey.replace('-Reg(G)', ''), product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: 'Flexi Cap Fund',
  inclusion: { status: 'included' }, clientId, clientLabel: clientId, cmv: present(cmv, 'cr', P),
  instrument: { productClass: 'MF', nameKey: vendorKey.toLowerCase(), vendorKey, resolution: { method: 'name-match', confidence: 'exact' } },
}) as unknown as Holding;
/** An uploaded Regular MF Monitor dated 31 Oct 2026 (month-end label 31 Oct, the pack's date). */
const monitor = (funds: Record<string, number | null>): MonitorUploads => ({
  blocks: { MF_PERF: Object.fromEntries(Object.entries(funds).map(([k, v]) => [k, { aum: 1, inception: '2015-01-01', r: { '1Y': 5, '3Y': v, '5Y': null } }])) as never },
  dates: { MF_PERF: '31-Oct-2026' },
});
const fam3y = (res: PerformanceResult) => res.weighted![0]!.byTenor['3y'];
const val = (x: { kind: string; v?: number }): number | null => (x.kind === 'value' ? x.v! : null);

describe('item 2: the pack is the LAST fund-return source', () => {
  test('the pack is read once per pack and blocks (W-67b code F2): the same result, the same object', () => {
    const p = returnsPack([{ code: 700002, r3: 12.5 }]);
    const a = packReturnsFrom(p, TEXT);
    assert.equal(packReturnsFrom(p, TEXT), a);
    assert.deepEqual(packReturnsFrom(returnsPack([{ code: 700002, r3: 12.5 }]), TEXT), a);
  });

  test('the monitors keep their order and tables; the pack is appended', () => {
    const before = fundReturnSourcesFrom(monitor({ [B]: 11 }), TEXT);
    const pack = returnsPack([{ code: 700002, r3: 12.5 }]);
    const after = fundReturnSourcesFrom(monitor({ [B]: 11 }), TEXT, pack);
    assert.deepEqual(after.map((s) => s.source), ['uploaded-mf-monitor', 'embedded-mf-monitor', 'screener-pack']);
    assert.deepEqual(after.slice(0, -1), before);
    assert.deepEqual(fundReturnSourcesFrom(monitor({ [B]: 11 }), TEXT, null), before);
    // a refused pack adds no source
    const refused = { ...pack, files: [] };
    assert.deepEqual(fundReturnSourcesFrom(monitor({ [B]: 11 }), TEXT, refused), before);
  });

  test('every fund return with a figure today keeps the same figure, source and date with a pack of the same date present', () => {
    // every Regular name with a code, held at 1 Cr each; the pack gives each code 3Y 99 and 5Y 99 dated the embedded table's day
    // (VINTAGE.json blocks.MF_PERF.asOn)
    const EMBEDDED_DAY = readBlock('VINTAGE', FILE_BLOCK_TEXT)!.blocks.MF_PERF!.asOn!;
    const codes = packCodesByName(FILE_BLOCK_TEXT).codesByName;
    const names = Object.keys(codes);
    const hs = names.map((n, i) => holding(`h${i}`, n, 1));
    const pack = returnsPack(names.map((n) => ({ code: Number(codes[n]), r3: 99, r5: 99, date: EMBEDDED_DAY })), EMBEDDED_DAY);
    const run = (p: AcceptedPack | null) => performanceWithPack(hs, { blocks: {}, dates: {} }, p, FILE_BLOCK_TEXT);
    const without = run(null);
    const withPack = run(pack);
    for (const t of ['3y', '5y'] as const) {
      const a = without.weighted![0]!.byTenor[t];
      const b = withPack.weighted![0]!.byTenor[t];
      let kept = 0;
      a.items.forEach((it, i) => {
        if (it.returnPct === null) return;
        kept++;
        assert.equal(b.items[i]!.returnPct, it.returnPct);
        assert.equal(b.items[i]!.source, it.source);
      });
      assert.ok(kept > 500, `${t}: ${kept}`);
      assert.deepEqual(b.figure!.asOn, a.figure!.asOn);
      assert.equal(b.figure!.source, a.figure!.source);
      // the pack fills only funds the embedded table does not list (names of the code list that are not MF_PERF keys);
      // a fund the table lists without the return is never filled (the engine's rule)
      const embedded = readBlock('MF_PERF', FILE_BLOCK_TEXT) as Record<string, unknown>;
      const filled = b.items.flatMap((x, i) => (x.source === 'screener-pack' ? [i] : []));
      assert.ok(filled.length > 0);
      for (const i of filled) {
        assert.equal(a.items[i]!.returnPct, null);
        const name = names[Number(String(b.items[i]!.holdingId).slice(1))]!;
        assert.equal(Object.prototype.hasOwnProperty.call(embedded, name), false, name);
        assert.equal(b.items[i]!.returnPct, 99);
      }
    }
  });

  test('known answer: no monitor return and a pack 3Y of 12.50 dated as the table: 12.50 from the pack', () => {
    const res = performanceWithPack([holding('h1', B, 1)], monitor({ 'Fixture A Fund-Reg(G)': 9 }), returnsPack([{ code: 700002, r3: 12.5 }]), TEXT);
    const f = fam3y(res);
    assert.equal(val(f.figure!.value), 12.5);
    assert.equal(f.items[0]!.source, 'screener-pack');
    assert.equal(res.pack!.filled['3y'].join('|'), B);
  });

  test('known answer: the monitor already gives 11.00: it stays 11.00 from the monitor', () => {
    const res = performanceWithPack([holding('h1', B, 1)], monitor({ [B]: 11 }), returnsPack([{ code: 700002, r3: 12.5 }]), TEXT);
    const f = fam3y(res);
    assert.equal(val(f.figure!.value), 11);
    assert.equal(f.items[0]!.source, 'uploaded-mf-monitor');
    assert.deepEqual(res.pack!.filled['3y'], []);
  });

  test('known answer: a pack fund dated differently from the table: no fill, listed with the engine\'s reason', () => {
    const pack = returnsPack([{ code: 700002, r3: 12.5 }, { code: 700003, r3: 20, date: '2026-09-30' }]);
    const res = performanceWithPack([holding('h1', B, 1), holding('h2', C, 1)], monitor({ 'Fixture A Fund-Reg(G)': 9 }), pack, TEXT);
    const f = fam3y(res);
    assert.equal(val(f.figure!.value), 12.5); // never (12.5 + 20) / 2
    assert.equal(f.items[1]!.returnPct, null);
    assert.equal(f.items[1]!.excluded, 'no-return');
    const why = "the pack dates this fund's returns 2026-09-30, not 2026-10-31";
    assert.deepEqual(res.pack!.noReturn.find((x) => x.name === C), { name: C, reasons: { '1y': why, '3y': why, '5y': why } });
  });

  test('without a pack the result is the one of today (no pack field)', () => {
    const hs = [holding('h1', B, 1)];
    const { deck, ...res } = performanceWithPack(hs, monitor({ [B]: 11 }), null, TEXT);
    assert.deepEqual(deck, { debt2Y: { funds: {}, benchmarks: {} }, ownHeading: {} }, 'what only the deck reads (CR-0043), beside the tables');
    assert.deepEqual(res, computePerformance(hs, performanceSourcesFrom(monitor({ [B]: 11 }), TEXT), { fundSources: fundReturnSourcesFrom(monitor({ [B]: 11 }), TEXT) }));
    assert.equal('pack' in res, false);
  });
});
