// covers: KI-100 KI-048 E-25
// W-186, D213; W184-1
// Parity of each holding's XIRR and BMXIRR with an IRR file loaded: the new build (engine/returns/holding-returns.ts
// applyHoldingReturns over the review) against the live page's computeReview with REF.IRR (index.html 07_engine.js, the
// KI-100 block: "a holding that resolves to IRR transactions shows their XIRR / BMXIRR, and a blank when they give no
// rate"), through tools/engine-host.js. family-a with the IRR workbook tools/make-sample-base.js writes for it (the base
// file's XIRRs are those rates rounded to two places, so the transaction figures differ from them in the third place);
// family-b with an IRR workbook written here whose rates differ from its base file's 11% to 14%: a holding over three
// years, one with two purchases, one without benchmark flows (BMXIRR blank on both sides) and one whose flows fall on one
// day (XIRR blank on both sides). Both sides must give the same figure to 1e-6 percentage points, or both a blank.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { REPO } from '../helpers/sheetjs.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { applyHoldingReturns, holdingReturnsSource } from '../../app/src/engine/returns/holding-returns.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the legacy engine is untyped JavaScript
const require = createRequire(import.meta.url);
const host = loadLegacyHost();
const msb = require(path.join(REPO, 'tools', 'make-sample-base.js'));
const toBytes = (buf: Uint8Array): Uint8Array => new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
const d = (y: number, m: number, day: number): Date => new Date(y, m - 1, day); // local midnight, as the sample script

function familyBIrr(names: readonly string[]): Uint8Array {
  const { XLSX } = host;
  const fh = ['CLIENT NAME', 'INSTRUMENT NAME', 'ASSET CLASS', 'PRODUCT', 'FOLIO NO', 'TRXN_DATE', 'TRANSACTION TYPE', 'TYPE', 'PRICE', 'AMOUNT'];
  const bh = ['CLIENT NAME', 'INSTRUMENT NAME', 'ASSET CLASS', 'PRODUCT', 'INDEX NAME', 'TRXN_DATE', 'BM_AMOUNT'];
  const X = 'Sample Client X', Y = 'Sample Client Y';
  const f = (c: string, n: string, t: Date, a: number, type: string): unknown[] => [c, n, 'Equity', 'Mutual Funds', 'SAMPLE-9001', t, type, 'Transaction', null, a];
  const b = (c: string, n: string, t: Date, a: number): unknown[] => [c, n, 'Equity', 'Mutual Funds', 'Nifty 500 TRI', t, a];
  const fund = [fh,
    f(X, names[0]!, d(2023, 4, 1), -5000000, 'Purchase'), f(X, names[0]!, d(2026, 9, 30), 6000000, 'Closing'),
    f(Y, names[1]!, d(2024, 1, 10), -5000000, 'Purchase'), f(Y, names[1]!, d(2025, 1, 10), -1000000, 'Purchase'), f(Y, names[1]!, d(2026, 9, 30), 7000000, 'Closing'),
    f(X, names[2]!, d(2025, 6, 1), -4000000, 'Purchase'), f(X, names[2]!, d(2026, 9, 30), 4300000, 'Closing'),
    f(Y, names[3]!, d(2026, 9, 30), -1000000, 'Purchase'), f(Y, names[3]!, d(2026, 9, 30), 1000000, 'Closing'),
  ];
  const bench = [bh,
    b(X, names[0]!, d(2023, 4, 1), -5000000), b(X, names[0]!, d(2026, 9, 30), 5800000),
    b(Y, names[1]!, d(2024, 1, 10), -5000000), b(Y, names[1]!, d(2025, 1, 10), -1000000), b(Y, names[1]!, d(2026, 9, 30), 6500000),
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(fund, { cellDates: true }), 'SI Xirr');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bench, { cellDates: true }), 'SI Bmxirr');
  return toBytes(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

type Row = { client: string; name: string; xirr: number | null; bmxirr: number | null };

function liveRows(base: Uint8Array, irr: Uint8Array): Row[] {
  const { XLSX, E, REF } = host;
  const aoa = XLSX.utils.sheet_to_json(XLSX.read(base, { type: 'array', cellDates: true }).Sheets['Base File'], { header: 1, raw: true });
  const iw = XLSX.read(irr, { type: 'array', cellDates: true });
  const parsed = E.parsers.parseIRR(iw.SheetNames, (n: string) => XLSX.utils.sheet_to_json(iw.Sheets[n], { header: 1, raw: true }));
  const m = E.computeReview(E.parseBaseRows(aoa), Object.assign({}, REF, { IRR: parsed }), { familyName: 'Sample Family', asOnDate: '30 Sep 2026' });
  return (m.clients as Any[]).flatMap((c) => (c.rows as Any[]).filter((r) => r.level === 'item')
    .map((r) => ({ client: String(c.name), name: String(r.label), xirr: r.xirr ?? null, bmxirr: r.bmxirr ?? null })));
}

function newRows(id: string, base: Uint8Array, irr: Uint8Array): { rows: Row[]; fromIrr: number; moved: number } {
  const w = nodeWiring();
  const { review } = reviewOf(w, { id, bytes: base });
  const l = w.loadIrrFile!(irr, `${id}-irr.xlsx`);
  if (!('irr' in l)) throw new Error(`${id}: ${l.kind}`);
  const applied = applyHoldingReturns(review, l.irr);
  const val = (v: { kind: string; v?: number }): number | null => (v.kind === 'value' ? v.v! : null);
  let moved = 0;
  applied.holdings.forEach((h, i) => { const b = review.holdings[i]!; if (val(h.xirr) !== val(b.xirr)) moved++; });
  return {
    rows: applied.holdings.filter((h) => h.inclusion.status === 'included').map((h) => ({ client: h.clientLabel ?? '', name: h.instrumentName, xirr: val(h.xirr), bmxirr: val(h.bmXirr) })),
    fromIrr: applied.holdings.filter((h) => holdingReturnsSource(h) === 'irr-file').length,
    moved,
  };
}

const same = (a: number | null, b: number | null): boolean => (a === null || b === null ? a === b : Math.abs(a - b) <= 1e-6);

function compare(live: Row[], next: Row[]): string[] {
  const out: string[] = [];
  const key = (r: Row): string => `${r.client}\u0001${r.name}`;
  const pool = new Map<string, Row[]>();
  for (const r of next) pool.set(key(r), [...(pool.get(key(r)) ?? []), r]);
  for (const l of live) {
    const n = pool.get(key(l))?.shift();
    if (!n) { out.push(`${l.client} ${l.name}: not in the new build`); continue; }
    if (!same(l.xirr, n.xirr)) out.push(`${l.client} ${l.name} XIRR: live ${l.xirr} new ${n.xirr}`);
    if (!same(l.bmxirr, n.bmxirr)) out.push(`${l.client} ${l.name} BMXIRR: live ${l.bmxirr} new ${n.bmxirr}`);
  }
  return out;
}

describe(`each holding's XIRR and BMXIRR with an IRR file, against the live engine (TZ=${process.env.TZ ?? 'system'})`, () => {
  test('family-a with its sample IRR workbook: every holding the same figure or the same blank', () => {
    const a = msb.build(host);
    const base = toBytes(a.baseBuf), irr = toBytes(a.irrBuf);
    const n = newRows('family-a', base, irr);
    assert.deepEqual(compare(liveRows(base, irr), n.rows), []);
    assert.ok(n.fromIrr >= 5, `${n.fromIrr} holdings from the IRR file`);
    assert.ok(n.moved >= 1, 'the IRR figure differs from the base file\'s rounded one somewhere');
  });

  test('family-b with an IRR workbook unlike its base file: the same figures, the same two blanks', () => {
    const b = msb.buildFamilyB(host);
    const base = toBytes(b.baseBuf), irr = familyBIrr(b.names);
    const live = liveRows(base, irr);
    const n = newRows('family-b', base, irr);
    assert.deepEqual(compare(live, n.rows), []);
    assert.equal(n.fromIrr, 4);
    // known answers worked by hand: (60/50)^(365/1278) - 1 for the first; the third has no benchmark, the fourth no rate
    const first = n.rows.find((r) => r.name === b.names[0])!;
    assert.ok(Math.abs(first.xirr! - (Math.pow(1.2, 365 / 1278) - 1) * 100) < 1e-6, String(first.xirr));
    assert.equal(n.rows.find((r) => r.name === b.names[2])!.bmxirr, null);
    assert.equal(n.rows.find((r) => r.name === b.names[3])!.xirr, null);
  });
});
