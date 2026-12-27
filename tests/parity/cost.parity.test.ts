// covers: U-27 E-60 OD-9 OD-10 KI-059 KI-060
// Parity of section 9's Portfolio Cost (app/src/engine/cost.ts, views/cost-vm.ts) with the live page's own renderCost
// (11_app_ui.js, run headless by legacy-ui.ts on the legacy computeReview model), on the synthetic books: tools/make-sample-
// base.js's two families and their variants, the synthetic book, and a cost book of its own (a Sovereign Gold Bond, an NCD,
// an unmatched AIF, an unlisted share, an unmatched fund). Each book is run for the Regular and the Direct plan, for every
// distributor, with an analyst's ratio of 350 bps, and with the Expense Ratio file missing one fund (on both sides).
// Every scheme figure, the totals and the four KPI texts are compared; every difference must match an entry of
// tests/parity/cost-ledger.json and every entry must be used.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { BookRow, Fixture, LegacyHost } from '../fixtures/make-books.ts';
import { bookBytes, loadLegacyHost, sampleFixtures, syntheticFixtures } from '../fixtures/make-books.ts';
import { legacyCost, legacyModel } from './legacy-ui.ts';
import { isLoaded, loadBaseFile } from '../../app/src/ingest/load-base.ts';
import { resolveHoldings } from '../../app/src/engine/match/resolve-holdings.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { REPO } from '../helpers/sheetjs.ts';
import { portfolioCost, type ErTable } from '../../app/src/engine/cost.ts';
import { buildCostVM } from '../../app/src/views/cost-vm.ts';

type Entry = { id: string; run: string; kind: string; field: string; legacy: unknown; new: unknown; class: string; reference: string; description: string };
const ledger = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'parity', 'cost-ledger.json'), 'utf8')) as { schema: string; entries: Entry[] };

type Diff = { run: string; kind: 'scheme' | 'total' | 'kpi'; field: string; label: string; legacy: unknown; new: unknown };
const diffs: Diff[] = [];
let runs = 0;
let compared = 0;

const row = (o: Partial<BookRow> & Pick<BookRow, 'name' | 'cat' | 'asset' | 'product' | 'mv'>, i: number): BookRow => ({
  client: 'Sample Client A', folio: `COST-${i}`, amc: '', dist: 'Centricity', units: null, invested: o.mv * 0.8, xirr: 8, bmxirr: 8, days: 400, purchase: [2024, 1, 15], ...o,
});
/** The cost cases: each a rule of getER the sample books do not reach. */
const COST_BOOK: BookRow[] = [
  row({ name: 'Aditya Birla SL Large Cap Fund-Reg(G)', cat: 'Large Cap Fund', asset: 'Equity', product: 'Mutual Funds', amc: 'Aditya', mv: 9000000 }, 1),
  row({ name: '360 ONE Liquid Fund-Reg(G)', cat: 'Liquid', asset: 'Debt', product: 'Mutual Funds', amc: '360', dist: 'Other Distributor', mv: 6000000 }, 2),
  row({ name: 'Sovereign Gold Bond 2.50% Series IV 2031', cat: 'Gold', asset: 'Commodity', product: 'Bonds', mv: 3000000 }, 3),
  row({ name: 'Sample Finance NCD 9.50% 2028', cat: 'Corporate Bond', asset: 'Debt', product: 'Bonds', mv: 2500000 }, 4),
  row({ name: 'Sample Private Credit AIF Cat II', cat: 'Category II AIF', asset: 'Debt', product: 'AIF', mv: 2000000 }, 5),
  row({ name: 'Sample Unlisted Tech Pvt Ltd', cat: 'Unlisted Shares', asset: 'Equity', product: 'Unlisted Shares', mv: 1500000 }, 6),
  row({ name: 'Sample Unknown Opportunities Fund', cat: 'Thematic Fund', asset: 'Equity', product: 'Mutual Funds', amc: 'Sample', dist: 'Other Distributor', mv: 1000000 }, 7),
];
const DROPPED = 'Aditya Birla SL Large Cap Fund-Reg';

/** The Expense Ratio table without every option of one fund (the base the lookup strips to). */
function without(t: Record<string, unknown>, base: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(t)) if (!k.startsWith(base)) out[k] = v;
  return out;
}

function kpisOf(html: string): string[] {
  return [...html.matchAll(/<div class="cv"[^>]*>(.*?)<\/div><div class="cl">(.*?)<\/div>/g)].map((m) => `${m[2]}=${m[1]}`);
}

function compareRun(run: string, host: LegacyHost, model: any, holdings: Parameters<typeof portfolioCost>[0], opt: { direct: boolean; distributor?: string; overrides?: Record<string, number> }, table: ErTable): void {
  runs++;
  const L = legacyCost(host, model, opt);
  const N = portfolioCost(holdings, { plan: opt.direct ? 'direct' : 'regular', distributor: opt.distributor ?? null, overrides: opt.overrides ?? {} }, table);
  const push = (kind: Diff['kind'], field: string, label: string, legacy: unknown, n: unknown): void => { diffs.push({ run, kind, field, label, legacy, new: n }); };
  const near = (a: number | null, b: number | null): boolean => (a === null || b === null ? a === b : Math.abs(a - b) <= 1e-12 + 1e-9 * Math.abs(a));
  for (const s of L.schemes) {
    const n = N.schemes.find((x) => x.name === s.name);
    compared++;
    if (!n) { push('scheme', 'presence', s.name, true, false); continue; }
    if (n.group !== s.perfSrc) push('scheme', 'group', s.name, s.perfSrc, n.group);
    for (const f of ['cmv', 'wt', 'er', 'contrib'] as const) if (!near(s[f], n[f])) push('scheme', f, s.name, s[f], n[f]);
  }
  for (const n of N.schemes) if (!L.schemes.some((s) => s.name === n.name)) push('scheme', 'presence', n.name, false, true);
  if (!near(L.wtdSum, N.wtdSum)) push('total', 'wtdSum', '*', L.wtdSum, N.wtdSum);
  // no scheme with a ratio: the live page stores none, the engine a base of 0 (CR-0036)
  if (N.fullCovCmv === 0 ? L.fullWtdSum !== null : !near(L.fullWtdSum, N.fullWtdSum)) push('total', 'fullWtdSum', '*', L.fullWtdSum, N.fullWtdSum);
  if (!near(L.totalCMV, N.totalCmv)) push('total', 'totalCMV', '*', L.totalCMV, N.totalCmv);
  if ((L.dist ?? null) !== N.distributor) push('total', 'distributor', '*', L.dist, N.distributor);
  const lk = kpisOf(L.html);
  const nk = buildCostVM(N).kpis.map((k) => `${k.label}=${k.text}`);
  assert.equal(lk.length, 4, `${run}: the live tab drew four KPI tiles`);
  lk.forEach((t, i) => { if (t !== nk[i]) push('kpi', 'text', String(i), t, nk[i]); });
}

before(() => {
  const host = loadLegacyHost();
  const g = globalThis as any;
  const fullTable = g.MF_ER_TABLE as Record<string, unknown>;
  assert.deepEqual(Object.keys(fullTable).length, Object.keys(refdataBlock('MF_ER_TABLE')).length, 'the page and data/refdata carry the same Expense Ratio table');
  const fixtures: Fixture[] = [
    ...sampleFixtures(host).fixtures, ...syntheticFixtures(host.XLSX),
    { id: 'cost-cases', description: 'the cost rules the sample books do not reach', bytes: bookBytes(host.XLSX, COST_BOOK) },
  ];
  const ctx = committedMatchContext();
  for (const f of fixtures) {
    const model = legacyModel(host, f.bytes);
    const loaded = loadBaseFile(f.bytes, `${f.id}.xlsx`, host.XLSX, { now: () => '2026-10-24T00:00:00.000Z', ...(f.answers ? { answers: f.answers } : {}) });
    if (!model || !isLoaded(loaded)) continue;
    const { holdings } = resolveHoldings(loaded.base.holdings, ctx);
    const dists = [...new Set(holdings.map((h) => (h.distributorLabel ?? '').trim()).filter(Boolean))];
    const biggest = [...holdings].filter((h) => h.cmv.kind === 'value').sort((a, b) => (b.cmv as { v: number }).v - (a.cmv as { v: number }).v)[0];
    // CR-0036 (item 7): each fund is priced at the plan it is held in, so a plan asked for (the Performance section's) moves nothing
    for (const direct of [false, true]) {
      compareRun(`${f.id} ${direct ? 'direct' : 'regular'}`, host, model, holdings, { direct }, fullTable as ErTable);
      for (const d of dists) compareRun(`${f.id} ${direct ? 'direct' : 'regular'} ${d}`, host, model, holdings, { direct, distributor: d }, fullTable as ErTable);
    }
    if (biggest) compareRun(`${f.id} analyst 350 bps`, host, model, holdings, { direct: false, overrides: { [biggest.instrumentName]: 0.035 } }, fullTable as ErTable);
    if (f.id === 'cost-cases' || f.id === 'family-a') {
      const cut = without(fullTable, DROPPED);
      g.MF_ER_TABLE = cut;
      try {
        compareRun(`${f.id} regular, Expense Ratio file without one fund`, host, model, holdings, { direct: false }, cut as ErTable);
        compareRun(`${f.id} direct, Expense Ratio file without one fund`, host, model, holdings, { direct: true }, cut as ErTable);
      } finally {
        g.MF_ER_TABLE = fullTable;
      }
    }
  }
});

function matches(p: unknown, v: unknown): boolean {
  if (p === '*') return true;
  if (p && typeof p === 'object' && (p as { type?: string }).type === 'number') return typeof v === 'number';
  if (p && typeof p === 'object' && Array.isArray((p as { re?: unknown }).re)) return new RegExp(((p as { re: string[] }).re)[0] as string).test(String(v));
  return JSON.stringify(p) === JSON.stringify(v);
}
const entriesFor = (d: Diff): Entry[] => ledger.entries.filter((e) => new RegExp(e.run).test(d.run) && (e.kind === '*' || e.kind === d.kind) && (e.field === '*' || e.field === d.field) && matches(e.legacy, d.legacy) && matches(e.new, d.new));

describe(`portfolio cost parity (TZ=${process.env.TZ ?? 'system'})`, () => {
  test('the runs compared every scheme of every book', () => {
    assert.ok(runs >= 40, `${runs} runs`);
    assert.ok(compared >= 300, `${compared} schemes compared`);
  });

  test('every difference is classified, and every ledger entry is used', () => {
    assert.equal(ledger.schema, 'parity-ledger-v1');
    const used = new Set<string>();
    const unclassified: string[] = [];
    for (const d of diffs) {
      const es = entriesFor(d);
      if (es.length === 0) unclassified.push(`${d.run} ${d.kind} ${d.field} ${d.label}: legacy=${JSON.stringify(d.legacy)} new=${JSON.stringify(d.new)}`);
      for (const e of es) used.add(e.id);
    }
    assert.deepEqual(unclassified.slice(0, 20), [], `${unclassified.length} unclassified; ${[...new Set(unclassified.map((u) => u.replace(/^(\S+) .*? (scheme|total|kpi) (\S+) (.*?):.*$/, "$2 $3 $4")))].join(" | ")}`);
    assert.deepEqual(ledger.entries.map((e) => e.id).filter((id) => !used.has(id)), [], 'unused ledger entries');
  });

  test('with no ratio of the analyst above 300 bps the two pages agree exactly, a fund without a ratio among them (CR-0036: no house estimate)', () => {
    const bad = diffs.filter((d) => !/350 bps|^family-a-total-rows /.test(d.run));
    assert.deepEqual(bad.map((d) => `${d.run} ${d.field} ${d.label}`), []);
  });
});
