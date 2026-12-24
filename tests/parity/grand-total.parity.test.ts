// covers: E-25 KI-535
// CR-0028 round 6 (W-246; the owner's ruling of 23 Dec 2026, "Keep the Grand Total as it is today"): on both dashboards, on
// every synthetic book of the side-by-side kit and of tools/sleeve-xirr-book.js, with and without the transactions file, a
// client's Grand Total XIRR and BMXIRR equal the values recorded at main 0d8bef7c (grand-total-pins.json), and the asset
// class rows equal those of the sleeve rule's head 2c39c37f. The rule itself is checked beside the pins: on the current
// dashboard the Grand Total of a client joined to the file is the Fund IRR sheet's client row (all its transactions), and
// any other Grand Total is its holdings' figures averaged by market value over those that have one.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { Value } from '../../app/src/model/value.ts';
import { applyHoldingReturns } from '../../app/src/engine/returns/holding-returns.ts';
import { returnsForReview, type ReviewReturns } from '../../app/src/engine/returns/review-returns.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { REPO } from '../helpers/sheetjs.ts';
import { legacyModel } from '../side-by-side/legacy.ts';
import { syntheticCases } from '../side-by-side/run.ts';

const require = createRequire(import.meta.url);
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Cell = number | string | null;
type Pin = { client: string; grand: [Cell, Cell]; assets: Record<string, [Cell, Cell]> };
type Row = { level: string; label: string; x: Cell; b: Cell };
type Side = Array<{ client: string; rows: Row[]; model?: Any }>;
const PINS = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'parity', 'grand-total-pins.json'), 'utf8')) as { books: Record<string, { live: Pin[]; next: Pin[] }> };

const of = (v: Value<number>): Cell => (v.kind === 'value' ? v.v : v.status);
const same = (a: Cell, b: Cell): boolean => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1.5e-6 : a === b);
const sides: Record<string, { live: Side; next: Side; m: Any }> = {};

function run(id: string, base: Uint8Array, irr: Uint8Array | null): void {
  const m = legacyModel({ baseBytes: base, irrBytes: irr, asOn: '30 Sep 2026', label: 'Sample' }) as Any;
  const live: Side = m.clients.map((c: Any) => ({ client: c.name, model: c, rows: c.rows.map((r: Any) => ({ level: r.level, label: r.label, x: r.xirr ?? null, b: r.bmxirr ?? null })) }));
  const w = nodeWiring();
  let review = reviewOf(w, { id, bytes: base } as never).review;
  let returns: ReviewReturns | null = null;
  if (irr) {
    const l = w.loadIrrFile!(irr, 'irr.xlsx');
    if (!('irr' in l)) throw new Error(String(l.kind));
    review = applyHoldingReturns(review, l.irr);
    returns = returnsForReview(review, l.irr);
  }
  const next: Side = buildHoldingsVM(review, { returns }).clients.map((c) => ({ client: c.title, rows: c.sheet.rows.map((r) => ({ level: r.level, label: r.label, x: of(r.xirr), b: of(r.bmXirr) })) }));
  sides[id] = { live, next, m };
}

before(() => {
  const SB = require(path.join(REPO, 'tools', 'sleeve-xirr-book.js')) as Any;
  const { XLSX } = loadLegacyHost();
  const books: Array<[string, Uint8Array, Uint8Array | null]> = syntheticCases('sample-grand-total').map((c) => [c.id, c.input.baseBytes, c.input.irrBytes]);
  for (const [id, b] of [['sleeve-cases', SB.build(XLSX)], ['sleeve-family', SB.buildFamily(XLSX)]] as Array<[string, Any]>) books.push([id, new Uint8Array(b.baseBuf), new Uint8Array(b.irrBuf)]);
  for (const [id, base, irr] of books) {
    run(id, base, irr);
    if (irr) run(`${id} (no file)`, base, null);
  }
});

describe('CR-0028: the Grand Total on both dashboards', () => {
  test('the new dashboard: beside holdings from both files, a Grand Total read from the IRR file carries the section sign, blank or not', () => {
    const w = nodeWiring();
    const c = syntheticCases('sample-grand-total').find((x) => x.id === 'syn-standard-irr-standard')!;
    const l = w.loadIrrFile!(c.input.irrBytes!, 'irr.xlsx');
    if (!('irr' in l)) throw new Error(String(l.kind));
    const review = applyHoldingReturns(reviewOf(w, { id: c.id, bytes: c.input.baseBytes } as never).review, l.irr);
    const g = buildHoldingsVM(review, { returns: returnsForReview(review, l.irr) }).clients[0]!.rows.at(-1)!;
    assert.doesNotMatch(g.cells.xirr.text, /[0-9]/);
    assert.ok(g.markers.includes(String.fromCharCode(0x00a7)));
  });

  test('every synthetic book of the pins is run, with every client', () => {
    assert.deepEqual(Object.keys(sides).sort(), Object.keys(PINS.books).sort());
    for (const id of Object.keys(sides)) for (const s of ['live', 'next'] as const) assert.deepEqual(sides[id]![s].map((c) => c.client), PINS.books[id]![s].map((c) => c.client), `${id} ${s}`);
  });

  for (const s of ['live', 'next'] as const) {
    const page = s === 'live' ? 'the current dashboard' : 'the new dashboard';
    test(`${page}: every Grand Total XIRR and BMXIRR equals main's`, () => {
      const bad: string[] = [];
      for (const [id, p] of Object.entries(PINS.books)) p[s].forEach((want, i) => {
        const g = sides[id]![s][i]!.rows.at(-1)!;
        if (g.level !== 'grand' || !same(g.x, want.grand[0]) || !same(g.b, want.grand[1])) bad.push(`${id} ${want.client}: ${g.x} / ${g.b}, main ${want.grand.join(' / ')}`);
      });
      assert.deepEqual(bad, []);
    });
    test(`${page}: every asset class row keeps the sleeve rule's figure`, () => {
      const bad: string[] = [];
      for (const [id, p] of Object.entries(PINS.books)) p[s].forEach((want, i) => {
        const rows = sides[id]![s][i]!.rows.filter((r) => r.level === 'asset');
        assert.deepEqual(rows.map((r) => r.label), Object.keys(want.assets), `${id} ${want.client}`);
        for (const r of rows) if (!same(r.x, want.assets[r.label]![0]) || !same(r.b, want.assets[r.label]![1])) bad.push(`${id} ${want.client} ${r.label}: ${r.x} / ${r.b}, pinned ${want.assets[r.label]!.join(' / ')}`);
      });
      assert.deepEqual(bad, []);
    });
  }

  test('the current dashboard\'s rule: the client\'s Fund IRR row when it is joined to the file, else the average by market value', () => {
    let joined = 0, averaged = 0;
    for (const [id, x] of Object.entries(sides)) for (const c of x.live) {
      const g = c.rows.at(-1)!;
      const row = x.m.irrActive && c.model.irrJoin === 'exact' ? x.m.irr.find((r: Any) => r.level === 1 && r.label === c.client) : null;
      if (row) {
        joined++;
        assert.ok(same(g.x, row.fund == null ? null : row.fund * 100) && same(g.b, row.bench == null ? null : row.bench * 100), `${id} ${c.client}`);
      } else if (c.model.irrJoin !== 'variant') {
        averaged++;
        const hs = x.m.holdings.filter((h: Any) => h.client === c.client && h.xirrFrac != null);
        const cmv = hs.reduce((a: number, h: Any) => a + h.cmvCr, 0);
        assert.ok(same(g.x, cmv ? hs.reduce((a: number, h: Any) => a + h.xirrFrac * 100 * h.cmvCr, 0) / cmv : null), `${id} ${c.client}: ${g.x}`);
      }
    }
    assert.ok(joined >= 10 && averaged >= 10, `${joined} joined, ${averaged} averaged`);
  });
});
