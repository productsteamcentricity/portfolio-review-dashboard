// covers: U-17 E-51 OD-13 OD-10 KI-066 CR-0024
// Parity of section 2's IPS Profile compliance (app/src/engine/ips.ts, views/ips-vm.ts) with the live page's own getIPSData
// (11_app_ui.js, run headless by legacy-ui.ts on the legacy computeReview model), on the synthetic books: tools/make-sample-
// base.js's two families and their variants, the synthetic book, the look-through sweep (schemes of every analytics block)
// and an IPS book of its own (unlisted shares, a private-equity AIF, a real-estate fund, an international fund, a REIT, gold).
// Each book is run for the Regular and the Direct plan (the Portfolio Cost row reads the Cost tab's full-book cost of that
// plan on both sides). Every actual is compared, then for each of the five profiles the actual's text and the status text.
// CR-0024: the Single Scheme row's Particulars (the line it reads) and its evidence are compared too, text for text.
// Every difference must match an entry of tests/parity/ips-ledger.json and every entry must be used.
// CR-0025: the new app has three profiles (data/owner/model-portfolios.json); their bands are the live page's Conservative,
// Balanced and Aggressive columns (the last named Growth), checked row for row against the live table below.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { BookRow, Fixture } from '../fixtures/make-books.ts';
import { bookBytes, loadLegacyHost, sampleFixtures, syntheticFixtures } from '../fixtures/make-books.ts';
import { legacyCost, legacyIps } from './legacy-ui.ts';
import { legacyReview } from './lookthrough-compare.ts';
import { committedLookthroughContext, committedRatingMap, bookRow, sweepBook } from '../helpers/lookthrough.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { REPO } from '../helpers/sheetjs.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { portfolioCost, type ErTable } from '../../app/src/engine/cost.ts';
import { IPS_PROFILES, IPS_ROWS, ipsActuals, type IpsKey } from '../../app/src/engine/ips.ts';
import { buildIpsVM, schemeEvidence } from '../../app/src/views/ips-vm.ts';
import { isIncluded } from '../../app/src/engine/aggregate/totals.ts';
import { MISSING_MARKER } from '../../app/src/config/formats.ts';
import { isLoaded } from '../../app/src/ingest/load-base.ts';
import { matchLoaded } from '../../app/src/engine/match/resolve-holdings.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';

type Entry = { id: string; run: string; kind: string; field: string; legacy: unknown; new: unknown; class: string; reference: string; description: string };
const ledger = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'parity', 'ips-ledger.json'), 'utf8')) as { schema: string; entries: Entry[] };

type Diff = { run: string; kind: 'actual' | 'text' | 'status' | 'particulars' | 'evidence'; field: string; legacy: unknown; new: unknown };
const diffs: Diff[] = [];
let runs = 0;
/** CR-0025: the live page's profile names and rows, from the first run. */
let liveTable: { profs: string[]; rows: any[] } | null = null;
let compared = 0;
let schemeCompared = 0;
/** CR-0024: the runs whose Single Scheme row adds more than one holding. */
const merged = new Set<string>();
/** V-184 F2: runs of a book with no hybrid: there the two bases of IP-01 differ only by what has no look-through data. */
const plain = new Map<string, { gap: boolean; differs: string[] }>();

const CR = 1e7;
let folio = 0;
const row = (name: string, asset: string, product: string, cat: string, cr: number): BookRow => bookRow({ name, asset, product, cat, mv: cr * CR, folio: `IPS-${++folio}` });
/** The IPS rules the other books do not reach (names are fictional unless a rule needs a scheme of the reference data). */
export const IPS_BOOK: BookRow[] = [
  row('Aditya Birla SL Large Cap Fund-Reg(G)', 'Equity', 'Mutual Funds', 'Large Cap Fund', 4),
  row('Sample Global Equity Opportunities Fund', 'Equity', 'Mutual Funds', 'International', 1),
  row('Sample Unlisted Tech Pvt Ltd', 'Equity', 'Unlisted Shares', 'Unlisted Shares', 0.6),
  row('Sample Pre-IPO Fund Units', 'Equity', 'AIF', 'Unlisted', 0.4),
  row('Sample Private Equity Opportunities Fund', 'Others', 'AIF', 'Category II AIF', 0.5),
  row('Sample Real Estate Credit Fund', 'Debt', 'AIF', 'Real Estate', 0.5),
  row('360 ONE Liquid Fund-Reg(G)', 'Debt', 'Mutual Funds', 'Liquid', 2),
  row('Sample Office REIT', 'REITs/InvITs', 'REITs', 'REIT', 0.3),
  row('Sovereign Gold Bond 2.50% Series IV 2031', 'Commodity', 'Bonds', 'Gold', 0.7),
];

const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-9 + 1e-7 * Math.abs(a);

before(() => {
  const host = loadLegacyHost();
  const g = globalThis as any;
  const table = g.MF_ER_TABLE as ErTable;
  // the base file matched before the review, as the page does (ui/wiring.ts matchHoldings)
  const w0 = nodeWiring();
  const w = { ...w0, loadBaseFile: (...a: Parameters<typeof w0.loadBaseFile>) => { const l = w0.loadBaseFile(...a); return isLoaded(l) ? matchLoaded(l, committedMatchContext()).loaded : l; } };
  const ctx = committedLookthroughContext();
  const ratingMap = committedRatingMap();
  const fixtures: Fixture[] = [
    ...sampleFixtures(host).fixtures, ...syntheticFixtures(host.XLSX),
    { id: 'sweep', description: 'schemes of every analytics block', bytes: bookBytes(host.XLSX, sweepBook()) },
    { id: 'ips-cases', description: 'the IPS rules the other books do not reach', bytes: bookBytes(host.XLSX, IPS_BOOK) },
  ].filter((f) => !/-hostile$/.test(f.id));
  for (const f of fixtures) {
    let review;
    try { review = reviewOf(w, f).review; } catch { continue; }
    const included = review.holdings.filter(isIncluded);
    if (included.length === 0) continue;
    const { model } = legacyReview(host, f.bytes, included);
    if (!model || !model.assetAllocation) continue;
    const lt = lookthroughForReview(review, ctx, { ratingMap, amcCapPct: 20 });
    const family = lt.scopes.find((s) => s.basis.scope.kind === 'family') ?? null;
    const byId = new Map(lt.holdings.map((x) => [x.holdingId, x]));
    for (const direct of [false, true]) {
      runs++;
      const run = `${f.id} ${direct ? 'direct' : 'regular'}`;
      const lc = legacyCost(host, model, { direct });
      const L = legacyIps(host, model, lc.fullWtdSum);
      liveTable ??= { profs: L.profs, rows: L.rows };
      const cost = portfolioCost(review.holdings, { plan: direct ? 'direct' : 'regular', distributor: null, overrides: {} }, table);
      const N = ipsActuals({ holdings: review.holdings, totals: review.totals, assets: review.assets, liquidity: review.liquidity, family, lookthroughs: byId, cost });
      const noHybrid = !included.some((h) => /hybrid/i.test(`${h.assetClass} ${h.categoryLabel} ${h.productLabel}`) || (byId.get(h.id)?.equity && byId.get(h.id)?.debt));
      if (noHybrid) plain.set(run, { gap: included.some((h) => (h.assetClass === 'Equity' && !byId.get(h.id)?.equity) || (h.assetClass === 'Debt' && !byId.get(h.id)?.debt)), differs: [] });
      for (const r of IPS_ROWS) {
        const k = r[4] as IpsKey;
        const lv = L.actuals[k] ?? null, nv = N[k].v;
        compared++;
        if (lv === null || nv === null ? lv !== nv : !near(lv, nv)) diffs.push({ run, kind: 'actual', field: k, legacy: lv, new: nv === null ? N[k].why : nv });
        if (['effEq', 'effDebt'].includes(k) && plain.has(run) && (lv === null || nv === null ? lv !== nv : !near(lv, nv))) plain.get(run)!.differs.push(`${k} ${lv} ${nv}`);
      }
      // CR-0024: the line the Single Scheme row reads, named and evidenced alike
      // W-241: Balanced by name (main's index 2 of five profiles; index 2 is Growth since CR-0025)
      const vm0 = buildIpsVM(N, IPS_PROFILES.indexOf('Balanced'), direct ? 'direct' : 'regular');
      const sn = vm0.rows.find((x) => x.key === 'snScheme')!;
      const lp = L.schemeParticulars ? L.schemeParticulars('Single Scheme exposure') : null;
      const le = L.schemeEvidence ? L.schemeEvidence() : null;
      const ne = schemeEvidence(N.snScheme);
      compared += 2; schemeCompared++;
      if (lp !== sn.particulars) diffs.push({ run, kind: 'particulars', field: 'snScheme', legacy: lp, new: sn.particulars });
      if (le !== ne) diffs.push({ run, kind: 'evidence', field: 'snScheme', legacy: le, new: ne });
      if (N.snScheme.v !== null && N.snScheme.line && N.snScheme.line.holdings.length > 1) merged.add(run);
      IPS_PROFILES.forEach((_, p) => {
        const vm = buildIpsVM(N, p, direct ? 'direct' : 'regular');
        IPS_ROWS.forEach((r, i) => {
          const lv = L.actuals[r[4]] ?? null;
          const lt = L.fmtActual(lv, r[5]);
          const ls = L.getDeviation(lv, r[3][p]!, r[5]);
          const la = lt === '--' ? MISSING_MARKER : lt;
          const lst = ls === '--' ? MISSING_MARKER : ls === 'Nil' ? 'Within' : ls;
          if (la !== vm.rows[i]!.actual) diffs.push({ run: `${run} ${IPS_PROFILES[p]}`, kind: 'text', field: r[4], legacy: la, new: vm.rows[i]!.actual });
          if (lst !== vm.rows[i]!.status) diffs.push({ run: `${run} ${IPS_PROFILES[p]}`, kind: 'status', field: r[4], legacy: lst, new: vm.rows[i]!.status });
        });
      });
    }
  }
});

function matches(p: unknown, v: unknown): boolean {
  if (p === '*') return true;
  if (p && typeof p === 'object' && (p as { type?: string }).type === 'number') return typeof v === 'number';
  if (p && typeof p === 'object' && Array.isArray((p as { re?: unknown }).re)) return new RegExp(((p as { re: string[] }).re)[0] as string).test(String(v));
  return JSON.stringify(p) === JSON.stringify(v);
}
const entriesFor = (d: Diff): Entry[] => ledger.entries.filter((e) => new RegExp(e.run).test(d.run) && (e.kind === '*' || e.kind === d.kind) && (e.field === '*' || new RegExp(`^(${e.field})$`).test(d.field)) && matches(e.legacy, d.legacy) && matches(e.new, d.new));

describe(`IPS profile parity (TZ=${process.env.TZ ?? 'system'})`, () => {
  test('the runs compared every row of every book', () => {
    assert.ok(runs >= 20, `${runs} runs`);
    assert.ok(compared >= 560, `${compared} actuals compared`);
    assert.equal(schemeCompared, runs, 'CR-0024: the Single Scheme line compared on every run');
    assert.ok([...merged].some((r) => r.startsWith('family-a ')), `CR-0024: family-a's row adds two holdings (${[...merged].join(', ')})`);
  });

  test('every difference is classified, and every ledger entry is used', () => {
    assert.equal(ledger.schema, 'parity-ledger-v1');
    const used = new Set<string>();
    const unclassified: string[] = [];
    for (const d of diffs) {
      const es = entriesFor(d);
      if (es.length === 0) unclassified.push(`${d.run} ${d.kind} ${d.field}: legacy=${JSON.stringify(d.legacy)} new=${JSON.stringify(d.new)}`);
      for (const e of es) used.add(e.id);
    }
    if (process.env.IPS_DUMP) fs.writeFileSync(process.env.IPS_DUMP, unclassified.join('\n'));
    assert.deepEqual(unclassified.slice(0, 20), [], `${unclassified.length} unclassified`);
    assert.deepEqual(ledger.entries.map((e) => e.id).filter((id) => !used.has(id)), [], 'unused ledger entries');
  });
});
test('CR-0025: the three profiles carry the live page\'s Conservative, Balanced and Aggressive bands, row for row', () => {
  assert.ok(liveTable, 'the live table was read');
  const { profs, rows } = liveTable!;
  const col = ['Conservative', 'Balanced', 'Aggressive'].map((n) => profs.indexOf(n));
  assert.ok(col.every((c) => c >= 0), profs.join(', '));
  assert.equal(rows.length, IPS_ROWS.length);
  IPS_ROWS.forEach((r, i) => {
    const live = rows[i] as unknown[];
    assert.equal(live[2], r[2], `row ${i + 1}'s particulars`);
    assert.deepEqual(col.map((c) => (live[3] as string[])[c]), [...r[3]], r[2]);
  });
  assert.deepEqual([...IPS_PROFILES], ['Conservative', 'Balanced', 'Growth']);
});
test('V-184 F2: on a book with no hybrid and look-through data for every equity and debt holding, Equity and Debt equal the live page', () => {
  const whole = [...plain].filter(([, v]) => !v.gap);
  assert.ok(whole.length >= 2, `${whole.length} such runs`);
  for (const [run, v] of whole) assert.deepEqual(v.differs, [], run);
});
