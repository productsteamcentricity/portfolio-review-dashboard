// covers: E-25 KI-535
// CR-0036 (the owner's brief of 26 Dec 2026, section 6.1 item 8; it replaces his ruling of 23 Dec 2026, "Keep the Grand Total as it
// is today", CR-0028 round 6): on both dashboards, on every synthetic book of the side-by-side kit and of
// tools/sleeve-xirr-book.js, with and without the transactions file, a client's Grand Total XIRR and BMXIRR follow the rule of
// every row of several holdings: the pooled transactions at 90% cover or more. The asset
// class rows still equal those of the sleeve rule's head 2c39c37f (grand-total-pins.json, whose `grand` values are the rule
// before CR-0036).
// CR-0085 (the owner, 31 Dec 2026): where the transactions give a total row no figure, both dashboards show the average by market value of
// the figures under it, marked (w); tests/fixtures/weighted-totals.cjs works it apart from the pages.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { Value } from '../../app/src/model/value.ts';
import { applyHoldingReturns } from '../../app/src/engine/returns/holding-returns.ts';
import { sleeveXirr } from '../../app/src/engine/returns/sleeve-xirr.ts';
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
type Avg = { x: number | null; b: number | null; marked: boolean };
type Row = { level: string; label: string; x: Cell; b: Cell; xavg?: boolean; bavg?: boolean; avg?: Avg | null; pooled?: [Cell, Cell] };
type Side = Array<{ client: string; rows: Row[]; model?: Any }>;
const { averages } = require(path.join(REPO, 'tests', 'fixtures', 'weighted-totals.cjs')) as { averages: (rows: Any[]) => Array<Avg | null> };
const PINS = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'parity', 'grand-total-pins.json'), 'utf8')) as { books: Record<string, { live: Pin[]; next: Pin[] }> };

const of = (v: Value<number>): Cell => (v.kind === 'value' ? v.v : v.status);
const same = (a: Cell, b: Cell): boolean => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1.5e-6 : a === b);
const sides: Record<string, { live: Side; next: Side; m: Any }> = {};

function run(id: string, base: Uint8Array, irr: Uint8Array | null): void {
  const m = legacyModel({ baseBytes: base, irrBytes: irr, asOn: '30 Sep 2026', label: 'Sample' }) as Any;
  const live: Side = m.clients.map((c: Any) => { const avg = averages(c.rows); return { client: c.name, model: c, rows: c.rows.map((r: Any, i: number) => ({ level: r.level, label: r.label, x: r.xirr ?? null, b: r.bmxirr ?? null, xavg: r.xavg, bavg: r.bavg, avg: avg[i] })) }; });
  const w = nodeWiring();
  let review = reviewOf(w, { id, bytes: base } as never).review;
  let returns: ReviewReturns | null = null;
  if (irr) {
    const l = w.loadIrrFile!(irr, 'irr.xlsx');
    if (!('irr' in l)) throw new Error(String(l.kind));
    review = applyHoldingReturns(review, l.irr);
    returns = returnsForReview(review, l.irr);
  }
  const next: Side = buildHoldingsVM(review, { returns }).clients.map((c) => ({ client: c.title, rows: c.sheet.rows.map((r) => ({ level: r.level, label: r.label, x: of(r.xirr), b: of(r.bmXirr), xavg: r.xirrAverage === true, bavg: r.bmXirrAverage === true })) }));
  /* each side's average is worked from its own rows; the pooled figure is the sleeve rule's own */
  const byId = new Map(review.holdings.map((h) => [h.id, h]));
  const sheets = buildHoldingsVM(review, { returns }).clients.map((c) => c.sheet);
  const n = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);
  const own = sheets.map((s) => averages(s.rows.map((r) => ({ level: r.level, cmv: n(r.cmv), xirr: n(r.xirr), bmxirr: n(r.bmXirr) }))));
  next.forEach((c, i) => c.rows.forEach((r, k) => {
    r.avg = own[i]![k]!;
    if (r.level !== 'grand') return;
    const p = sleeveXirr(sheets[i]!.rows[k]!.holdingIds.map((id) => byId.get(id)!), returns?.holdingFlows ?? null);
    r.pooled = [of(p.fund), of(p.bench)];
  }));
  sides[id] = { live, next, m };
}

/** Whether a total row shows what it must: the pooled figure, unmarked, or where there is none the average, marked. */
let averaged = 0;
function shows(r: Row, pooled: readonly [Cell, Cell]): boolean {
  return (['x', 'b'] as const).every((k, i) => {
    const p = pooled[i]!, marked = k === 'x' ? r.xavg : r.bavg, w = r.avg![k];
    if (typeof p === 'number') return same(r[k], p) && !marked;
    if (w === null) return typeof r[k] !== 'number' && !marked;
    assert.ok(!r.avg!.marked, 'no book here has a holding calculated from several rows');
    averaged++;
    return same(r[k], w) && marked === true;
  });
}

before(() => {
  const SB = require(path.join(REPO, 'tools', 'sleeve-xirr-book.js')) as Any;
  const { XLSX } = loadLegacyHost();
  const books: Array<[string, Uint8Array, Uint8Array | null]> = syntheticCases('sample-grand-total').filter((c) => PINS.books[c.id]) /* the covered books are of CR-0036, after the pins */.map((c) => [c.id, c.input.baseBytes, c.input.irrBytes]);
  for (const [id, b] of [['sleeve-cases', SB.build(XLSX)], ['sleeve-family', SB.buildFamily(XLSX)]] as Array<[string, Any]>) books.push([id, new Uint8Array(b.baseBuf), new Uint8Array(b.irrBuf)]);
  for (const [id, base, irr] of books) {
    run(id, base, irr);
    if (irr) run(`${id} (no file)`, base, null);
  }
});

describe('CR-0028: the Grand Total on both dashboards', () => {
  test('the new dashboard: a Grand Total its transactions cannot give is an average, marked (w), by the reason in its note, and carries no section sign', () => {
    const w = nodeWiring();
    const c = syntheticCases('sample-grand-total').find((x) => x.id === 'syn-standard-irr-standard')!;
    const l = w.loadIrrFile!(c.input.irrBytes!, 'irr.xlsx');
    if (!('irr' in l)) throw new Error(String(l.kind));
    const review = applyHoldingReturns(reviewOf(w, { id: c.id, bytes: c.input.baseBytes } as never).review, l.irr);
    const vm = buildHoldingsVM(review, { returns: returnsForReview(review, l.irr) }).clients[0]!;
    const g = vm.rows.at(-1)!;
    for (const c of [g.cells.xirr, g.cells.bmXirr]) assert.match(c.text, /^-?\d+\.\d\d% \(w\)$/);
    assert.ok(!g.markers.includes(String.fromCharCode(0x00a7)));
    assert.ok(vm.notes.some((n) => /^Not calculated from transactions for .*Grand Total: its holdings with transactions hold \d+% of its value, under 90%/.test(n)), JSON.stringify(vm.notes));
  });

  test('every synthetic book of the pins is run, with every client', () => {
    assert.deepEqual(Object.keys(sides).sort(), Object.keys(PINS.books).sort());
    for (const id of Object.keys(sides)) for (const s of ['live', 'next'] as const) assert.deepEqual(sides[id]![s].map((c) => c.client), PINS.books[id]![s].map((c) => c.client), `${id} ${s}`);
  });

  for (const s of ['live', 'next'] as const) {
    const page = s === 'live' ? 'the current dashboard' : 'the new dashboard';
    test(`${page}: every asset class row keeps the sleeve rule's figure, and shows the average where that has none`, () => {
      const bad: string[] = [];
      for (const [id, p] of Object.entries(PINS.books)) p[s].forEach((want, i) => {
        const rows = sides[id]![s][i]!.rows.filter((r) => r.level === 'asset');
        assert.deepEqual(rows.map((r) => r.label), Object.keys(want.assets), `${id} ${want.client}`);
        for (const r of rows) if (!shows(r, want.assets[r.label]!)) bad.push(`${id} ${want.client} ${r.label}: ${r.x} / ${r.b}, pinned ${want.assets[r.label]!.join(' / ')}`);
      });
      assert.deepEqual(bad, []);
    });
  }

  test('the two dashboards give one Grand Total on every book and client: the pooled figure, else the average, marked', () => {
    const bad: string[] = [];
    let figures = 0;
    let blanks = 0;
    const apart = new Set<string>();
    const blank = (c: Cell): Cell => (typeof c === 'number' ? c : null);
    const alike = (a: Row, b: Row): boolean => same(blank(a.x), blank(b.x)) && same(blank(a.b), blank(b.b));
    for (const [id, x] of Object.entries(sides)) x.next.forEach((n, i) => {
      const g = n.rows.at(-1)!, l = x.live[i]!.rows.at(-1)!;
      for (const k of ['x', 'b'] as const) if (typeof g.pooled![k === 'x' ? 0 : 1] === 'number') figures++; else blanks++;
      if (!shows(l, g.pooled!) || !shows(g, g.pooled!)) bad.push(`${id} ${n.client}: ${l.x} / ${l.b} on the current dashboard, ${g.x} / ${g.b} on the new, pooled ${g.pooled!.join(' / ')}, the average ${l.avg!.x} / ${l.avg!.b}`);
      if (alike(l, g)) return;
      /* a total differs only where a holding under it already does */
      if (n.rows.some((r, k) => r.level === 'item' && !alike(r, x.live[i]!.rows[k]!))) apart.add(id); else bad.push(`${id} ${n.client}: ${l.x} / ${l.b} on the current dashboard, ${g.x} / ${g.b} on the new`);
    });
    assert.deepEqual(bad, []);
    assert.deepEqual([...apart], ['syn-standard-irr-variant'], 'the one book whose holdings the two dashboards join to the report differently (its pins differ too)');
    assert.ok(figures >= 10 && blanks >= 10 && averaged >= 10, `${figures} figures, ${blanks} without a pooled one, ${averaged} averages`);
  });

  test('the rule: a client of several holdings with no transactions file has the average of the base file\'s XIRRs as its Grand Total; a client of one holding has that holding\'s', () => {
    let several = 0, one = 0;
    for (const [id, x] of Object.entries(sides)) {
      if (x.m.irrActive) continue;
      for (const c of x.live) {
        const g = c.rows.at(-1)!;
        const items = c.rows.filter((r) => r.level === 'item');
        if (items.length === 1) { one++; assert.ok(same(g.x, items[0]!.x), `${id} ${c.client}`); } else { several++; assert.ok(g.x === null ? items.every((r) => r.x === null) : g.xavg && same(g.x, g.avg!.x), `${id} ${c.client}`); }
      }
    }
    assert.ok(several >= 10 && one >= 1, `${several} of several, ${one} of one`);
  });
});
