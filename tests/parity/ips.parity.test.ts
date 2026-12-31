// covers: U-17 E-51 OD-13 OD-10 KI-066 CR-0024 CR-0027 CR-0076
// Parity of section 2's IPS Profile compliance (app/src/engine/ips.ts, views/ips-vm.ts) with the live page's own getIPSData
// (11_app_ui.js, run headless by legacy-ui.ts on the legacy computeReview model), on the synthetic books: tools/make-sample-
// base.js's two families and their variants, the synthetic book, the look-through sweep (schemes of every analytics block)
// and an IPS book of its own (unlisted shares, a private-equity AIF, a real-estate fund, an international fund, a REIT, gold).
// Each book is run for the Regular and the Direct plan (the Portfolio Cost row reads the Cost tab's full-book cost of that
// plan on both sides). Every actual is compared, then for each of the five profiles the actual's text and the status text.
// CR-0024: the Single Scheme row's Particulars (the line it reads) and its evidence are compared too, text for text.
// Every difference must match an entry of tests/parity/ips-ledger.json and every entry must be used.
// CR-0027 round 2 (D268): on every scope (the family and each client) of every book here and of the hard books
// (tests/helpers/ips-hard-books.ts), on both pages, the four allocation rows add up to 100% less the hybrid holdings with no
// split on file (the amount stated under the table) and less the holdings the IPS has no class row for.
// CR-0076 (D494, D528): the rows on the ratings and the largest issuer follow the debt part of an arbitrage fund; the rows on a size, a
// sector or a stock are measured on the shares alone, without its cash. The rows as the new dashboard prints them are compared (IP-10
// names the difference), and, on a book that holds such a fund, the same rows on the funds as held ("<run> as held") are compared too,
// under the entries they had before: nothing that was compared is compared less.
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
import { IPS_PROFILES, IPS_ROWS, ipsActuals, ipsUnclassed, ipsUnsplitHybrid, type IpsActual, type IpsInput, type IpsKey } from '../../app/src/engine/ips.ts';
import { ipsActualsOf } from '../../app/src/engine/ips-arbitrage.ts';
import { computeAssetAllocation } from '../../app/src/engine/aggregate/allocation.ts';
import { computeTotals } from '../../app/src/engine/aggregate/totals.ts';
import { HARD_BOOKS } from '../helpers/ips-hard-books.ts';
import type { Review } from '../../app/src/model/review.ts';
import type { EquityLookthrough, HoldingLookthrough, LookthroughLine } from '../../app/src/model/lookthrough.ts';
import type { HoldingId } from '../../app/src/model/ids.ts';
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
/** V-184 F2: runs of a book with no hybrid: there both pages measure Equity and Debt as the class values (CR-0027, OD-13). */
const plain = new Map<string, { gap: boolean; differs: string[] }>();
/** CR-0027 round 2: each scope's four allocation rows, the share of the hybrids with no split on file and the share of the
 * holdings in no IPS class, on each page. */
const identities: Array<{ scope: string; page: 'live' | 'new'; sum4: number; unsplit: number; other: number; stated: number; sentence: string | null }> = [];
const ALLOC: IpsKey[] = ['effEq', 'effDebt', 'reit', 'commodity'];
/** CR-0076 (D494, D528): the rows on the make-up of the equity and of the debt. */
const COMPOSITION: IpsKey[] = ['lgCap', 'mdCap', 'smCap', 'rtSOV', 'rtAAA', 'rtAAp', 'rtAA', 'rtUR', 'snIssuer', 'snSector', 'snStock'];
/** CR-0076: each run, its rows printed and its rows on the funds as held; `split` when an arbitrage fund is counted by its parts; the family's equity analytics. */
const twoWays: Array<{ run: string; split: boolean; printed: Record<IpsKey, IpsActual>; held: Record<IpsKey, IpsActual>; equity: EquityLookthrough | null }> = [];
const CLASSES = ['Equity', 'Debt', 'Hybrid', 'REITs/InvITs', 'Commodity'];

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
  const identity = (id: string, bytes: Uint8Array, review: Review, byId: ReadonlyMap<HoldingId, HoldingLookthrough>): void => {
    const inc = review.holdings.filter(isIncluded);
    const clients = [...new Set(inc.map((h) => h.clientLabel).filter((c): c is string => !!c))].sort();
    for (const client of [null, ...clients]) {
      const hs = client === null ? inc : inc.filter((h) => h.clientLabel === client);
      const scope = `${id} ${client ?? 'family'}`;
      const totals = computeTotals(hs), assets = computeAssetAllocation(hs, totals);
      const total = totals.cmv.kind === 'value' ? totals.cmv.v : 0;
      if (total > 0) {
        const inp: IpsInput = { holdings: hs, totals, assets, liquidity: { lines: [] } as never, family: null, lookthroughs: byId, cost: null };
        const N = ipsActualsOf(inp);
        const cls = assets.assets.filter((b) => CLASSES.includes(b.asset)).reduce((t, b) => t + (b.line.cmv.kind === 'value' ? b.line.cmv.v : 0), 0);
        const U = ipsUnclassed(inp);
        identities.push({ scope, page: 'new', sum4: ALLOC.reduce((t, k) => t + (N[k].v ?? 0), 0), unsplit: ipsUnsplitHybrid(inp)?.share ?? 0, other: 1 - cls / total,
          stated: U?.share ?? 0, sentence: buildIpsVM(N, IPS_PROFILES.indexOf('Balanced'), 'regular', null, U).unclassed });
      }
      const { model } = legacyReview(host, bytes, hs);
      if (model && model.assetAllocation && model.totalCMV > 0) {
        const L = legacyIps(host, model, null), c = L.classCMV!;
        identities.push({ scope, page: 'live', sum4: ALLOC.reduce((t, k) => t + (L.actuals[k] ?? 0), 0), unsplit: L.unsplitHybrid!.share,
          other: 1 - (c.equity + c.debt + c.hybrid + c.reit + c.commodity) / model.totalCMV, stated: L.unclassed!.share, sentence: L.unclassedNote ?? null });
      }
    }
  };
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
    identity(f.id, f.bytes, review, byId);
    for (const direct of [false, true]) {
      runs++;
      const run = `${f.id} ${direct ? 'direct' : 'regular'}`;
      const lc = legacyCost(host, model, { direct });
      const L = legacyIps(host, model, lc.fullWtdSum);
      liveTable ??= { profs: L.profs, rows: L.rows };
      const cost = portfolioCost(review.holdings, { plan: direct ? 'direct' : 'regular', distributor: null, overrides: {} }, table);
      const inp: IpsInput = { holdings: review.holdings, totals: review.totals, assets: review.assets, liquidity: review.liquidity, family, lookthroughs: byId, cost };
      const N = ipsActualsOf(inp);
      const asHeld = family?.arbitrage?.asHeld ?? null;
      const held = asHeld ? ipsActuals({ ...inp, family: { ...family!, ...asHeld } }) : ipsActuals(inp);
      twoWays.push({ run, split: asHeld !== null, printed: N, held, equity: family?.equity ?? null });
      const noHybrid = !included.some((h) => /hybrid/i.test(`${h.assetClass} ${h.categoryLabel} ${h.productLabel}`) || (byId.get(h.id)?.equity && byId.get(h.id)?.debt));
      if (noHybrid) plain.set(run, { gap: included.some((h) => (h.assetClass === 'Equity' && !byId.get(h.id)?.equity) || (h.assetClass === 'Debt' && !byId.get(h.id)?.debt)), differs: [] });
      const versions: Array<[string, Record<IpsKey, IpsActual>]> = [[run, N], ...(asHeld ? [[`${run} as held`, held] as [string, Record<IpsKey, IpsActual>]] : [])];
      for (const [name, V] of versions) for (const r of IPS_ROWS) {
        const k = r[4] as IpsKey;
        const lv = L.actuals[k] ?? null, nv = V[k].v;
        compared++;
        if (lv === null || nv === null ? lv !== nv : !near(lv, nv)) diffs.push({ run: name, kind: 'actual', field: k, legacy: lv, new: nv === null ? V[k].why : nv });
        if (V !== N) continue;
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
      for (const [name, V] of versions) IPS_PROFILES.forEach((_, p) => {
        const vm = buildIpsVM(V, p, direct ? 'direct' : 'regular');
        IPS_ROWS.forEach((r, i) => {
          const lv = L.actuals[r[4]] ?? null;
          const lt = L.fmtActual(lv, r[5], r[3][p]!);   // W-251: with the row's band, as renderIPS
          const ls = L.getDeviation(lv, r[3][p]!, r[5]);
          const la = lt === '--' ? MISSING_MARKER : lt;
          const lst = ls === '--' ? MISSING_MARKER : ls === 'Nil' ? 'Within' : ls;
          if (la !== vm.rows[i]!.actual) diffs.push({ run: `${name} ${IPS_PROFILES[p]}`, kind: 'text', field: r[4], legacy: la, new: vm.rows[i]!.actual });
          if (lst !== vm.rows[i]!.status) diffs.push({ run: `${name} ${IPS_PROFILES[p]}`, kind: 'status', field: r[4], legacy: lst, new: vm.rows[i]!.status });
        });
      });
    }
  }
  for (const [id, book] of Object.entries(HARD_BOOKS)) {
    const bytes = bookBytes(host.XLSX, book);
    const review = reviewOf(w, { id, bytes }).review;
    const lt = lookthroughForReview(review, ctx, { ratingMap, amcCapPct: 20 });
    identity(`hard-${id}`, bytes, review, new Map(lt.holdings.map((x) => [x.holdingId, x])));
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
test('CR-0076 (D494, D528): only a book that holds an arbitrage fund counted by its parts prints other rows than on the funds as held, and only the rows on the make-up of the equity and the debt; the allocation and the cash row do not move', () => {
  const split = twoWays.filter((x) => x.split), whole = twoWays.filter((x) => !x.split);
  assert.ok(split.length >= 2 && split.every((x) => /^sweep /.test(x.run)), split.map((x) => x.run).join(', '));
  assert.ok(whole.length >= 18, `${whole.length} runs without one`);
  for (const x of whole) assert.deepEqual(x.printed, x.held, x.run);
  for (const x of split) {
    const moved = (Object.keys(x.printed) as IpsKey[]).filter((k) => x.printed[k].v !== x.held[k].v);
    assert.deepEqual(moved.filter((k) => !COMPOSITION.includes(k)), [], x.run);
    assert.ok(['lgCap', 'mdCap', 'smCap', 'snSector', 'snStock', 'rtAAA'].every((k) => moved.includes(k as IpsKey)), `${x.run}: ${moved.join(', ')}`);
    for (const k of [...ALLOC, 'cashEq', 'modDur'] as IpsKey[]) assert.deepEqual(x.printed[k], x.held[k], `${x.run} ${k}`);
    /* D528: the share Equity Analytics prints / (100 less the cash of arbitrage funds it prints) */
    const { marketCap, sectors } = x.equity!, pct = (l: LookthroughLine): number => { assert.ok(l.pct.kind === 'value'); return l.pct.v; };
    const cash = pct(marketCap.lines.at(-1)!), of = (l: LookthroughLine): number => pct(l) / (100 - cash);
    assert.equal(marketCap.lines.at(-1)!.key, 'beside:cash', x.run);
    for (const [k, label] of [['lgCap', 'Large Cap'], ['mdCap', 'Mid Cap'], ['smCap', 'Small Cap']] as const) assert.ok(near(x.printed[k].v!, of(marketCap.lines.find((l) => l.label === label)!)), `${x.run} ${k}`);
    const top = Math.max(...sectors.lines.filter((l) => l.kind === 'component').map(of));
    assert.ok(x.printed.snSector.v! <= top + 1e-9 && sectors.lines.some((l) => near(of(l), x.printed.snSector.v!)), `${x.run} snSector`);
  }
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
test('CR-0027 (OD-13, D268): the allocation rows of the two pages are equal on every run, the sweep\'s arbitrage funds included, but for a book the live reader does not read (IP-05) and labels that are no class name (IP-06)', () => {
  const FIELDS = ['effEq', 'effDebt', 'reit', 'commodity', 'listedOfEq', 'unlistedOfEq', 'dirUnlisted', 'fundUnlisted', 'intlEq'];
  const known = ledger.entries.filter((e) => ['IP-05', 'IP-06'].includes(e.id)).map((e) => new RegExp(e.run));
  const left = diffs.filter((d) => FIELDS.includes(d.field) && !known.some((re) => re.test(d.run))).map((d) => `${d.run} ${d.kind} ${d.field}: ${JSON.stringify(d.legacy)} / ${JSON.stringify(d.new)}`);
  assert.deepEqual(left.slice(0, 10), [], `${left.length} differences`);
  assert.ok(runs >= 20 && diffs.length > 0, 'the runs were made');
});
test('CR-0027 rounds 2 and 3 (D268 A, R2-2): on every scope of every book, on both pages, the four allocation rows + the unsplit hybrids + the unclassed holdings (each as the page states it) = 100%', () => {
  const off = identities.filter((x) => Math.abs(x.sum4 + x.unsplit + x.stated - 1) > 1e-6)
    .map((x) => `${x.scope} ${x.page}: rows ${(x.sum4 * 100).toFixed(4)}% + unsplit ${(x.unsplit * 100).toFixed(4)}% + unclassed ${(x.stated * 100).toFixed(4)}%`);
  assert.deepEqual(off.slice(0, 10), [], `${off.length} scopes off`);
  // the amount the page states is the holdings in no IPS class, computed apart (1 less the five classes' share)
  const notOther = identities.filter((x) => Math.abs(x.stated - x.other) > 1e-9).map((x) => `${x.scope} ${x.page}: stated ${x.stated} computed ${x.other}`);
  assert.deepEqual(notOther.slice(0, 10), [], `${notOther.length} scopes where the stated amount is not the holdings in no class`);
  // the sentence is printed exactly when the amount is not zero, in the same words on both pages
  const words = /^Holdings with no asset class for the IPS rows: Rs -?\d+\.\d\d Cr \(-?\d+\.\d\d% of the portfolio\), on no row\.$/;
  for (const x of identities) {
    if (x.stated === 0) assert.equal(x.sentence, null, `${x.scope} ${x.page}: nothing when the amount is zero`);
    else assert.match(x.sentence ?? '', words, `${x.scope} ${x.page}`);
  }
  const both = new Map<string, Record<string, string | null>>();
  for (const x of identities) both.set(x.scope, { ...(both.get(x.scope) ?? {}), [x.page]: x.sentence });
  const differ = [...both].filter(([, v]) => 'live' in v && 'new' in v && v['live'] !== v['new']);
  const known = ledger.entries.filter((e) => ['IP-05', 'IP-06'].includes(e.id)).map((e) => new RegExp(e.run));
  assert.deepEqual(differ.filter(([sc]) => !known.some((re) => re.test(`${sc} `))).map(([sc, v]) => `${sc}: ${v['live']} / ${v['new']}`).slice(0, 10), [], 'the same sentence on both pages');
  const scopes = new Set(identities.map((x) => x.scope));
  assert.ok(scopes.size >= 60, `${scopes.size} scopes`);
  for (const page of ['live', 'new'] as const) {
    assert.ok(identities.some((x) => x.page === page && x.unsplit > 0 && x.scope.startsWith('hard-H1b ')), `${page}: a scope with an unsplit hybrid and gold`);
    assert.ok(identities.some((x) => x.page === page && x.unsplit > 0 && x.scope.startsWith('hard-H3 ')), `${page}: funds of funds filed as Hybrid`);
    assert.ok(identities.some((x) => x.page === page && x.unsplit === 0 && x.scope.startsWith('hard-H2 ') && Math.abs(x.sum4 - 1) <= 1e-6), `${page}: arbitrage and equity savings funds count for no more than their value`);
    assert.ok(identities.some((x) => x.page === page && x.stated > 0 && x.scope.startsWith('ips-cases ')), `${page}: a holding in no IPS class (the AIF filed under Others), stated`);
    assert.ok(identities.some((x) => x.page === page && x.stated > 0 && x.scope.startsWith('hard-H4 ')), `${page}: the hard book with an AIF under Others, stated`);
  }
});
