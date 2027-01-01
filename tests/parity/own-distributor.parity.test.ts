// covers: E-25 E-142 KI-594
// CR-0080 on the new dashboard: one fund that one client holds through several distributors, against the current page.
//   1. Generated funds read whole by both: each row its own distributor's transactions, or all of them the fund's
//      (engine/returns/own-distributor.ts, the page's irrOwnFlows), with the two files on one date and ten days apart; and the total rows.
//   2. An invented book through both dashboards to their outputs: the screen, the slide, the workbook and the AI Analyst's page, against hand answers.
// The rule itself is held to answers worked by hand in tools/regression/CR-0080-irr-join.js and tests/unit/returns/own-distributor.test.ts.
// Every client, distributor and amount is invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { computeHoldingsSheets } from '../../app/src/engine/aggregate/holdings-sheet.ts';
import { applyHoldingReturns, holdingFlowsOf, rowsOnOf } from '../../app/src/engine/returns/holding-returns.ts';
import { returnsForReview } from '../../app/src/engine/returns/review-returns.ts';
import { xirr } from '../../app/src/engine/returns/xirr.ts';
import type { Value } from '../../app/src/model/value.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { deckLines } from '../helpers/metric-statements.ts';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { runLive } from './both-live.ts';
import { runNew } from './both-new.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
const T = createRequire(import.meta.url)('../fixtures/irr-join-book.cjs') as Any;
const host = loadLegacyHost() as Any;
const { P, FUND, DIST } = T as { P: string; FUND: Record<string, string>; DIST: Record<string, [string, string]> };
const AS_ON = { text: '30 Nov 2026', day: ymdToDay(2026, 11, 30)! };

function random(seed: number): { rnd: () => number; int: (n: number) => number; pick: <X>(a: readonly X[]) => X } {
  let s = seed;
  const rnd = (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return { rnd, int: (n) => Math.floor(rnd() * n), pick: (a) => a[Math.floor(rnd() * a.length)]! };
}
const val = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);
const near = (a: number | null | undefined, b: number | null): boolean => (a === null || a === undefined || b === null ? (a ?? null) === b : Math.abs(a - b) < 1e-6);

/** Both dashboards on one book: the page's model, and the new dashboard's review with the IRR file accepted. */
function both(b: Any, shift = 0): { page: Any; next: Any; loaded: Any; irr: Any } {
  const f = T.files(host.XLSX, b, { shift }), wb = host.XLSX.read(f.base, { type: 'array', cellDates: true, cellNF: true });
  const rows = host.E.parseBaseRows(host.E.baseAoa(host.XLSX, wb.Sheets['Base File']));
  const iw = host.XLSX.read(f.irr, { type: 'array', cellDates: true });
  const ref = { ...host.REF, IRR: host.E.parsers.parseIRR(iw.SheetNames, (n: string) => host.XLSX.utils.sheet_to_json(iw.Sheets[n], { header: 1, raw: true })) };
  const w = nodeWiring(), l = w.loadIrrFile!(f.irr, 'generated-irr.xlsx');
  if (!('irr' in l)) throw new Error(l.kind);
  const irr = l.irr, loaded = reviewOf(w, { id: 'generated', bytes: f.base }, { asOn: AS_ON.day } as never).review;
  return { page: host.E.computeReview(rows, ref, { familyName: 'Sample Family', asOnDate: AS_ON.text }), next: applyHoldingReturns(loaded, irr), loaded, irr };
}

describe('CR-0080: one fund through several distributors, on both dashboards', () => {
  type Lot = [units: number, bought: number];
  const nav = T.nav as (d: number) => number;

  /** One client's fund: purchases through two or three distributors, then sales, moves written in every way or not at all, payouts, reinvestments. */
  function ledger(r: ReturnType<typeof random>, client: string): Any {
    const { rnd, int, pick } = r;
    const ds = rnd() < 0.6 ? ['alpha', 'beta'] : ['alpha', 'beta', 'gamma'], held = new Map<string, Lot[]>(ds.map((d) => [d, []])), rows: Any[] = [];
    const put = (d: string, ...lots: Lot[]): void => { held.get(d)!.push(...lots); };
    const take = (d: string, share: number): Lot[] => {
      const lots = held.get(d)!;
      held.set(d, share >= 1 ? [] : lots.map(([u, at]) => [u * (1 - share), at] as Lot));
      return lots.map(([u, at]) => [u * share, at] as Lot);
    };
    const units = (lots: readonly Lot[]): number => lots.reduce((s, l) => s + l[0], 0), other = (d: string): string => pick(ds.filter((x) => x !== d));
    for (const d of ds) {
      for (let k = 1 + int(2); k > 0; k--) {
        const lot: Lot = [500 + int(200000), rnd() < 0.15 ? 150 + int(200) : 366 + int(729)];
        rows.push([d, lot[1], pick(['Purchase', 'Purchase', 'Switch In']), [lot], rnd() < 0.01 ? { price: null } : {}]);
        put(d, lot);
      }
    }
    for (let k = rnd() < 0.4 ? 0 : 1 + int(2); k > 0; k--) {
      const d = pick(ds), to = other(d), day = 20 + int(120), what = int(8);
      if (units(held.get(d)!) < 1) continue;
      if (what === 0) rows.push([d, day, 'Redemption', take(d, pick([0.1, 0.5, 1])), rnd() < 0.3 ? { net: 0.99 } : {}]);
      else if (what === 1) rows.push([d, day, 'Dividend Payout', [], { a: 10000 + int(100000), price: rnd() < 0.5 ? nav(day) : null }]);
      else if (what === 2) put(to, ...take(d, pick([0.005, 0.03, 0.4, 1]))); // the move is in no row
      else if (what === 3 || what === 4) { // written, in one row in or several, to one distributor or to every other
        const lots = take(d, pick([0.02, 0.4, 1])), [out, into] = pick([['Transfer Out', 'Transfer In'], ['Redemption', 'Purchase'], ['Switch Out', 'Switch In']] as const), late = Math.max(1, day - int(20)), n = 1 + int(3);
        const part = (share: number): Lot[] => lots.map(([u, at]) => [u * share, at] as Lot), at = rnd() < 0.7 ? [to] : ds.filter((x) => x !== d);
        rows.push([d, day, out, lots]);
        for (let i = 0; i < n * at.length; i++) rows.push([at[i % at.length], Math.max(1, late - int(3)), into, part(1 / n / at.length)]);
        for (const x of at) put(x, ...part(1 / at.length));
      } else if (what === 5) { // one side of a move only
        const lots = take(d, pick([0.3, 1]));
        rows.push(rnd() < 0.5 ? [d, day, 'Transfer Out', lots] : [to, day, 'Transfer In', lots]);
        put(to, ...lots);
      } else if (what === 6) { // income put into new units, written or not
        const u = units(held.get(d)!) * pick([0.01, 0.05]);
        if (rnd() < 0.6) rows.push([d, day, 'Dividend Reinvestment', [], { a: -u * nav(day), price: nav(day) }]);
        put(d, [u, day]);
      } else { // instalments, with a sale elsewhere that may be of as many units
        const u = 1000 + int(5000);
        for (let i = 0; i < 4 && day - 30 * i > 0; i++) { rows.push([d, day - 30 * i, 'Purchase', [[u, day - 30 * i]]]); put(d, [u, day - 30 * i]); }
        if (units(held.get(to)!) > u * 1.1) rows.push([to, Math.max(1, day - int(9)), 'Redemption', take(to, u / units(held.get(to)!))]);
      }
    }
    for (const [d, lots] of held) {
      if (lots.length === 0) continue;
      const cut = rnd() < 0.1 && lots.length > 1 ? 1 : lots.length;
      for (const part of [lots.slice(0, cut), lots.slice(cut)]) if (part.length > 0) rows.push([d, 0, 'Closing Market Value', part, rnd() < 0.01 ? { price: null } : {}]);
    }
    /* what the base file states: nothing, the fund's figure, each distributor's, each purchase's own (absolute under a year), or something else */
    const flows = T.byUnits(client, FUND.value, rows, []).fund as Any[], rate = (d: string | null): number | null => {
      const v = val(xirr(flows.filter((t) => d === null || t.dist === DIST[d]![1]).map((t) => ({ day: AS_ON.day - t.d, amount: t.a }))).xirr);
      return v === null ? null : Math.round(v * 100) / 100;
    };
    const say = int(5), base: Any[] = [];
    for (const [d, lots] of held) {
      if (lots.length === 0) continue;
      const figure = say === 0 ? null : say === 1 ? rate(null) : say === 2 ? rate(d) : Math.round((rnd() * 40 - 8) * 100) / 100;
      if (say !== 3) { base.push([d, lots, figure, figure === null ? null : 9]); continue; }
      for (const [u, at] of lots) {
        const g = nav(0) / nav(at);
        base.push([d, [[u, at]], Math.round(((at < 365 && rnd() < 0.7 ? g : g ** (365 / at)) - 1) * 10000) / 100, 9]);
      }
    }
    return T.byUnits(client, FUND.value, rows, base);
  }

  for (const [shift, funds] of [[0, 160], [10, 80]] as const) {
    test(`${funds} generated funds, ${shift === 0 ? 'the two files on one date' : 'the transactions ten days later and the market 3% higher'}: the same figures on every row and total`, (t) => {
      const r = random(310 + shift), b = T.join(Array.from({ length: funds }, (_x, i) => ledger(r, `Sample Client ${String(i).padStart(4, '0')}`)));
      if (shift) for (const x of b.fund) if (x.d === 0) { x.a *= 1.03; if (x.price !== null) x.price *= 1.03; }
      const { page, next, loaded, irr } = both(b, shift);
      const live = new Map<string, Any>((page.clients as Any[]).flatMap((c) => (c.rows as Any[]).filter((x) => x.level === 'item').map((x) => [`${c.name}|${x.dist}`, x] as const)));
      const flows = holdingFlowsOf(loaded.holdings, irr, undefined, rowsOnOf(loaded).day), of = new Map<string, Any[]>();
      for (const x of irr.fund) of.set(x.clientId, [...(of.get(x.clientId) ?? []), x]);
      let own = 0, shared = 0;
      for (const h of next.holdings as Any[]) {
        const p = live.get(`${h.clientLabel}|${h.distributorLabel}`), f = flows.get(h.id);
        assert.ok(p, `${h.clientLabel}, ${h.distributorLabel}: on the page too`);
        if ((next.holdings as Any[]).filter((x) => x.clientId === h.clientId).length > 1 && f) { if (f.fund.length < of.get(h.clientId)!.length) own++; else shared++; }
        assert.ok(near(p.xirr, val(h.xirr)) && near(p.bmxirr, val(h.bmXirr)),
          `${h.clientLabel}, ${h.distributorLabel}: ${p.xirr} / ${p.bmxirr} on the page, ${JSON.stringify(h.xirr)} / ${JSON.stringify(h.bmXirr)} on the new dashboard\n${JSON.stringify((b.fund as Any[]).filter((x) => x.client === h.clientLabel))}`);
      }
      assert.equal((next.holdings as Any[]).length, live.size, 'the same rows');
      t.diagnostic(`rows of a client with several: ${own} their own distributor's, ${shared} the fund's`);
      assert.ok(own > funds / 8 && shared > funds / 8, 'both answers are in the books');
      /* the total rows: the same flows pooled */
      let totals = 0;
      for (const sheet of computeHoldingsSheets(next.holdings, { flows: returnsForReview(next, irr).holdingFlows ?? null })) {
        const c = (page.clients as Any[]).find((x) => x.name === sheet.clientLabel);
        for (const row of sheet.rows) {
          if (row.level === 'item') continue;
          const p = (c.rows as Any[]).find((x) => x.level === row.level && x.label === row.label);
          assert.ok(p && near(p.xirr, val(row.xirr)) && near(p.bmxirr, val(row.bmXirr)), `${sheet.clientLabel}, ${row.label}: ${p?.xirr} / ${p?.bmxirr} on the page, ${JSON.stringify(row.xirr)} / ${JSON.stringify(row.bmXirr)}`);
          totals++;
        }
      }
      assert.ok(totals >= 3 * funds * 0.9, String(totals));
    });
  }
});

describe('CR-0080: the invented book, to every output of both dashboards', () => {
  // published funds, so that the AI Analyst of both assesses them; the client, the distributors and the amounts stay invented
  const MID = 'Aditya Birla SL Midcap Fund(G)', FLEXI = '360 ONE Flexicap Fund-Reg(G)';
  const book = (): Any => {
    const b = T.join([T.held(P, FUND.mid, 'alpha', 1.2e7, 18, 12), T.held(P, FUND.mid, 'beta', 0.8e7, 6, 9), T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11), T.sold(P, FUND.mid, 'gamma', 2e6, 1825, 1095, 10, 8)]);
    for (const x of [...b.base, ...b.fund, ...b.bench]) x.name = x.name === FUND.mid ? MID : FLEXI;
    return b;
  };
  /* every purchase still held was made three years before the closing day: by hand, with no solver. [invested in Crore, XIRR, BMXIRR] */
  const ROWS = [[1.2, 18, 12], [0.8, 6, 9], [1, 14, 11]] as const;
  const pooled = (rows: ReadonlyArray<readonly number[]>, k: 1 | 2): number => ((rows.reduce((s, r) => s + r[0]! * (1 + r[k]! / 100) ** 3, 0) / rows.reduce((s, r) => s + r[0]!, 0)) ** (1 / 3) - 1) * 100;
  const two = (v: number): string => v.toFixed(2);

  test('each row its own XIRR and BMXIRR, the totals every transaction of the rows once, on the screen, the slide, the workbook and the AI Analyst\'s page', async () => {
    const f = T.files(host.XLSX, book()), input = { id: 'own-distributor', base: f.base, irr: f.irr, asOn: AS_ON, family: 'Sample Family' };
    const live = await runLive(input as Any), next = await runNew(input as Any), state = next.store.get() as Any;
    const total = [two(pooled(ROWS, 1)), two(pooled(ROWS, 2))], fund = [two(pooled(ROWS.slice(0, 2), 1)), two(pooled(ROWS.slice(0, 2), 2))];
    assert.deepEqual([...total, ...fund], ['13.67', '10.88', '13.50', '10.82']);
    const want = [['18.00', '12.00'], ['6.00', '9.00']];
    const page = live.model.clients[0].rows as Any[], of = (r: Any): string[] => [two(r.xirr), two(r.bmxirr)];
    assert.deepEqual(page.filter((r) => r.level === 'item' && r.label === MID).map(of), want, 'the current page');
    for (const r of page) if (r.level !== 'item') assert.deepEqual(of(r), total, r.label);
    /* the screen */
    const c = (await import('../../app/src/views/holdings.ts')).buildHoldingsVM(state.review, { returns: state.irr.returns }).clients[0]!;
    const shown = (r: Any): string[] => [r.cells.xirr.text, r.cells.bmXirr.text].map((t: string) => t.replace('%', ''));
    assert.deepEqual(c.rows.filter((r) => r.level === 'item' && r.name.startsWith(MID)).map(shown), want, 'the screen');
    assert.deepEqual(c.rows.filter((r) => r.level !== 'item').map(shown), [total, total, total], 'asset class, product and entity');
    /* CR-0087: the transactions of the distributor sold out, which no row carries: one sentence, word for word the page's, with its amounts */
    const left = c.notes.filter((n) => n.startsWith('Transaction-based'));
    assert.equal(left.length, 1);
    assert.match(left[0]!, /: the transactions of 1 distributor of a held fund that no row carries are in no row \(₹0\.20 Cr invested, ₹0\.24 Cr redeemed or closing value\)\.$/);
    assert.ok(Object.values(live.html as Record<string, string>).some((h) => h.includes(left[0]!)), 'the page says the same');
    /* the client's slide */
    const deck = (await deckLines(next.clientDecks[0]!.deck)).map((x) => x.text).filter((t) => t.includes(MID));
    for (const [x, b] of want) assert.ok(deck.some((t) => t.includes(x!) && t.includes(b!)), `the slide: ${x} against ${b}: ${deck.join(' / ')}`);
    /* the client's sheet of the workbook */
    const wb = host.XLSX.read(next.book, { type: 'array' }) as Any, rows = wb.SheetNames.filter((n: string) => /Sample Client P/.test(JSON.stringify(wb.Sheets[n])) || /Client/.test(n))
      .flatMap((n: string) => (host.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true }) as Any[][]).filter((r) => r.some((v) => typeof v === 'string' && v.trim().startsWith(MID))));
    const near2 = (r: Any[], v: string): boolean => r.some((x) => typeof x === 'number' && (two(x) === v || two(x * 100) === v));
    for (const [x, b] of want) assert.ok(rows.some((r: Any[]) => near2(r, x!) && near2(r, b!)), `the workbook: ${x} against ${b}`);
    /* the AI Analyst: the fund's rows together, as the page's */
    const perf = (recs: Any[]): string => String(recs.find((r) => r.name === MID)?.signals.find((x: Any) => x.id === 'perf')?.text);
    const pagePerf = perf(host.E.aiaCompute(live.model, host.REF, {}).recs), nextPerf = perf(state.aiAnalyst.recs);
    assert.ok(pagePerf.startsWith(`Realised XIRR ${fund[0]}% against benchmark ${fund[1]}%`), pagePerf);
    assert.ok(nextPerf.startsWith(`Realised XIRR ${fund[0]}% against benchmark ${fund[1]}%`), nextPerf);
  });
});
