// covers: KI-546 KI-555 KI-539 U-17 CIO-H2C (ticket W251)
// W-251 (KI-546, the owner's ruling of 23 Dec 2026, "Above 75 is a breach"): the IPS Portfolio Cost row against its ceiling
// is judged on the figure as computed on both dashboards (75.2 against Max 75 bps is above the ceiling; exactly 75 is
// inside), and the figure printed beside the verdict is on the verdict's side (KI-539's rule: whole basis points, or the first
// of one to four decimals that prints it above; a distance above never prints as nil).
// One synthetic book of one fund, its ratio set by the analyst so that the whole book's cost is each figure of a boundary grid
// around the Balanced ceiling of 75 bps, run on both dashboards whole: the new dashboard's store (section 2's IPS table and
// slide C-12 from its view-model, the CIO pages from the store's run) and the current page (tests/parity/both-live.ts: its own
// UI script draws the IPS tab, its exporters write the deck with the IPS slide and the CIO page, and its ENGINE.insights
// writes the CIO pages). On each: the row's verdict, its printed figure and its status are the same on the two IPS tabs and
// slides, and every CIO sentence that reads the cost against the ceiling states the row's verdict and prints its figure.
// Round 2 (D273): the cost is judged at four decimals of a basis point, so 75.00004 is inside and 75.0001 above; and a book of two
// funds whose ratios are both exactly on the ceiling (a weighted cost that can come out a hair above it in binary arithmetic)
// reads inside at every ceiling a profile carries on each dashboard (new: 50, 75, 110; current: 50, 60, 75, 90, 110).
// KI-555: the same rule at an analyst's own ceiling of 500, 750 and 1000 bps, on the new dashboard whole (the current page has no
// field for an own ceiling).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { runLive, type BookInput } from '../parity/both-live.ts';
import { createStore, cioRunOfState, cioStage2OfState, cioStage3OfState, cioStateOf } from '../../app/src/ui/store.ts';
import { cioStage2PageVM, STAGE2_IDS, type CioStage2 } from '../../app/src/views/cio-stage2-vm.ts';
import { cioStage3PageVM, STAGE3_IDS, type CioStage3 } from '../../app/src/views/cio-stage3-vm.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { ER, REFS } from '../parity/cio-both.ts';
import { pagesText } from '../../app/src/insights/legacy-entry.ts';
import { ipsVMOf } from '../../app/src/views/ips-vm.ts';
import { C12_NAMES, renderC12 } from '../../app/src/exports/pptx/components/C-12-ips-compliance.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { deckOf } from '../exports/pptx/sheet-deck.ts';
import { unzip } from '../helpers/unzip.ts';
import { portfolioCost } from '../../app/src/engine/cost.ts';
import { IPS_PROFILES } from '../../app/src/engine/ips.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript

/** The grid, in basis points of the book; the ceiling is the Balanced profile's 75 on both dashboards. */
const GRID = [74.9, 75, 75.00004, 75.0001, 75.2, 75.49, 75.5, 76, 200.02493, 230.2250292, 247.7550292] as const;   // the last three: KI-555, a cost far above the ceiling
/** The figure and status each IPS tab must print (the verdict is the status: "Within" or a signed distance). */
const EXPECTED: Readonly<Record<number, readonly [string, string]>> = {
  74.9: ['75 bps', 'Within'], 75: ['75 bps', 'Within'], 75.00004: ['75 bps', 'Within'], 75.0001: ['75.0001 bps', '+0.0001 bps'], 75.2: ['75.2 bps', '+0.20 bps'],
  75.49: ['75.5 bps', '+0.49 bps'], 75.5: ['76 bps', '+0.50 bps'], 76: ['76 bps', '+1.00 bps'],
  200.02493: ['200 bps', '+125.03 bps'], 230.2250292: ['230 bps', '+155.23 bps'], 247.7550292: ['248 bps', '+172.76 bps'],
};
const FUND = 'Aditya Birla SL Large Cap Fund-Reg(G)';
const NOV = { text: '30 Nov 2026', day: ymdToDay(2026, 11, 30)! as number };
const FUND2 = '360 ONE Liquid Fund-Reg(G)';
const BASE = bookBytes(loadSheetJS(), [bookRow({ name: FUND, asset: 'Equity', product: 'Mutual Funds', cat: 'Large Cap Fund', mv: 2e11, folio: 'W251-1' })]);
/** Round 2: two funds, Rs 14,670 Cr and Rs 5,330 Cr. The weighted cost is a sum of ratio x value over the priced value (CR-0036), and on
 * this split it lands a hair above 50 and 110 (the review V-220's split, 13,700 and 6,300, no longer does). */
const BASE2 = bookBytes(loadSheetJS(), [bookRow({ name: FUND, asset: 'Equity', product: 'Mutual Funds', cat: 'Large Cap Fund', mv: 0.533e11, folio: 'W251-1' }),
  bookRow({ name: FUND2, asset: 'Debt', product: 'Mutual Funds', cat: 'Liquid', mv: 1.467e11, folio: 'W251-2' })]);
/** The current page's five ceilings, by its profile index (getIPSData PROFS). */
const LIVE_CEILINGS = [50, 60, 75, 90, 110] as const;
type Case = { base: Uint8Array; ratios: Record<string, number>; ceiling: number; own?: boolean };
const one = (bps: number): Case => ({ base: BASE, ratios: { [FUND]: bps }, ceiling: 75 });
/** The raw weighted cost each page computed, in basis points (round 2: the two-fund books). */
const raw: Array<{ page: string; ceiling: number; bps: number }> = [];

type Side = { actual: string; status: string; slide: [string, string]; cio: string[]; band: string };
const dec = new TextDecoder();
const unxml = (s: string): string => s.replace(/&apos;/g, '\'').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const sentences = (t: string): string[] => t.split('\n').map((l) => l.replace(/^(- |\d+\. )/, '')).flatMap((l) => l.split(/(?<=\.)\s+(?=[A-Z0-9])/));
/** Every string a page view-model holds. */
const strings = (x: unknown): string[] => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
/** The CIO sentences that read the portfolio's cost against the profile's ceiling. */
const costSentences = (t: string): string[] => sentences(t).filter((s) => /ceiling/.test(s) && /basis points/.test(s));

/** The new dashboard on a case, at the profile whose ceiling is the case's; null when no profile carries that ceiling. */
async function newSide(c: Case): Promise<Side | null> {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'w251.xlsx', bytes: c.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: NOV.day });
  for (const [name, bps] of Object.entries(c.ratios)) store.dispatch({ type: 'cost-er', name, bps });
  if (c.own) store.dispatch({ type: 'ips-limit', key: 'portCost', band: { min: 0, max: c.ceiling } });
  const vmAt = (profile: number) => { const s = store.get(); return ipsVMOf({ review: s.review!, lookthrough: s.lookthrough.result, choice: s.cost, erTable: ER, profile, overrides: s.ipsAdjust.overrides }); };
  const p = IPS_PROFILES.findIndex((_, i) => vmAt(i).rows.find((r) => r.key === 'portCost')!.band === `Max ${c.ceiling} bps`);
  if (p < 0) return null;
  if (!c.own) store.dispatch({ type: 'ips-profile', profile: p });   // an own band stands on the profile it was set on
  const s = store.get();
  const vm = vmAt(s.ipsProfile);
  const row = vm.rows.find((r) => r.key === 'portCost')!;
  if (Object.keys(c.ratios).length > 1) raw.push({ page: 'new', ceiling: c.ceiling, bps: portfolioCost(s.review!.holdings, { ...s.cost, distributor: null }, ER).fullWtdSum * 1e4 });
  // slide C-12 as the deck draws it from the same view-model
  const { inv } = await deckOf((pptx) => renderC12(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
  const slideRow = inv.slides.flatMap((x) => x.tables.find((tb) => tb.name === C12_NAMES.table)!.rows.map((rr) => rr.cells.map((c) => c.text))).find((rr) => rr[2] === 'Portfolio Cost')!;
  const r = cioRunOfState(s, REFS);
  if (!r || 'why' in r) throw new Error(`no new-dashboard CIO run: ${JSON.stringify(r)}`);
  // the eight pages of stages 2 and 3, every text their view-models hold
  const b2 = cioStage2OfState(s, REFS), b3 = cioStage3OfState(s, REFS);
  assert.ok(b2 && !('why' in b2) && b3 && !('why' in b3), 'the new dashboard: stages 2 and 3 are drawn');
  const staged = [...STAGE2_IDS.map((id) => cioStage2PageVM(b2 as CioStage2, id, cioStateOf(s))), ...STAGE3_IDS.map((id) => cioStage3PageVM(b3 as CioStage3, id, cioStateOf(s)))];
  return { actual: row.actual, status: row.status, slide: [slideRow[4]!, slideRow[5]!], cio: [...costSentences(pagesText(r as never)), ...[...new Set(strings(staged))].flatMap(costSentences)], band: row.band };
}

async function liveSide(c: Case): Promise<Side> {
  const pi = LIVE_CEILINGS.indexOf(c.ceiling as never);
  const b: BookInput = { id: 'w251', base: c.base, asOn: NOV, family: 'Sample Family', plan: [],
    storage: { cost_overrides: JSON.stringify(Object.fromEntries(Object.entries(c.ratios).map(([n, bps]) => [n, bps / 10000]))), ips_profile_idx: String(pi) } };
  const run = await runLive(b);
  assert.deepEqual(run.errors, [], 'the current page: no error');
  const g = globalThis as Any;
  const tab = /ips-part-cell[^>]*>Portfolio Cost<\/td><td class="ips-range-cell">([^<]*)<\/td><td class="ips-actual-cell">([^<]*)<\/td><td class="ips-dev-cell[^"]*">([^<]*)<\/td>/.exec(run.html['s-ips'] ?? '');
  assert.ok(tab, 'the current page draws the IPS tab\'s cost row');
  if (Object.keys(c.ratios).length > 1) raw.push({ page: 'current', ceiling: c.ceiling, bps: (g.__PORT_COST_FULL as number) * 1e4 });
  const z = unzip(run.deck).files;
  const slides = [...z.keys()].filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((x, y) => +x.match(/\d+/)![0] - +y.match(/\d+/)![0])
    .map((n) => (dec.decode(z.get(n)!).match(/<a:t>[^<]*<\/a:t>/g) ?? []).map((q) => unxml(q.slice(5, -6))));
  const ips = slides.filter((s) => /^IPS PROFILE COMPLIANCE/.test(s[0] ?? '')).flat();
  const at = ips.lastIndexOf('Portfolio Cost');   // the Particulars cell (the Asset Type cell before it reads the same)
  assert.ok(at >= 0, 'the current page\'s deck has the IPS slide\'s cost row');
  const deckCio = slides.filter((s) => /^PORTFOLIO OBSERVATIONS( \(\d+\/\d+\))?$/.test(s[0] ?? '')).flat().join('\n');
  // the CIO pages as the page's cioRun hands the engine its IPS table and cost section (Balanced, the family)
  const model = run.model;
  const I = g.getIPSData(model);
  const cd = g.__COST_DATA;
  const out = g.ENGINE.insights.run({ model, familyModel: null, scopeKey: 'family', asOf: '2026-11-30', ref: g.REFDATA, erTable: g.MF_ER_TABLE ?? null,
    ips: { profileIdx: pi, profs: I.profs, rows: I.rows, actuals: I.actuals, schemeLine: I.snSchemeOf ?? null },
    cost: { schemes: cd.schemes, isRegular: cd.isRegular, dist: cd.dist, fullWtdSum: g.__PORT_COST_FULL ?? null, overrides: { ...(g.COST_OVERRIDES ?? {}) } } });
  assert.ok(!('why' in out), `the current page's CIO run: ${JSON.stringify(out.why)}`);
  return { actual: unxml(tab[2]!), status: unxml(tab[3]!), slide: [ips[at + 2]!, ips[at + 3]!], cio: [...costSentences(g.ENGINE.insights.pagesText(out)), ...costSentences(deckCio)], band: tab[1]! };
}

/** The verdict a CIO cost sentence states (null: it states none, as the cost page's line on the disclosed part), and the
 * figure it prints for the cost. */
function readSentence(s: string): { above: boolean | null; bps: string | null } {
  const above = /above the [^.]*ceiling/.test(s), inside = /(inside|within) the [^.]*ceiling/.test(s);
  assert.ok(!(above && inside), `one verdict in: ${s}`);
  const m = /(\d+(?:\.\d+)?) basis points a year/.exec(s);
  return { above: above ? true : inside ? false : null, bps: m ? m[1]! : null };
}

for (const bps of GRID) {
  test(`W-251 (KI-546): a cost of ${bps} bps against Max 75 bps, the same verdict and figure on both dashboards`, async () => {
    const [actual, status] = EXPECTED[bps]!;
    const n = (await newSide(one(bps)))!;
    const l = await liveSide(one(bps));
    assert.deepEqual([n.band, l.band], ['Max 75 bps', 'Max 75 bps'], 'the Balanced profile on both');
    assert.deepEqual([n.actual, n.status], [actual, status], `the new dashboard's IPS tab at ${bps}`);
    assert.deepEqual([l.actual, l.status], [actual, status], `the current page's IPS tab at ${bps}`);
    assert.deepEqual(n.slide, [actual, status], `slide C-12 at ${bps}`);
    assert.deepEqual(l.slide, [actual, status], `the current page's IPS slide at ${bps}`);
    const above = status !== 'Within';
    for (const [who, xs] of [['new', n.cio], ['current', l.cio]] as const) {
      for (const s of xs) {
        const r = readSentence(s);
        if (r.above !== null) assert.equal(r.above, above, `${who} dashboard's CIO sentence at ${bps} states the row's verdict: ${s}`);
        if (r.bps !== null) assert.equal(`${r.bps} bps`, actual, `${who} dashboard's CIO sentence at ${bps} prints the row's figure: ${s}`);
      }
    }
    // on this Rs 20,000 Cr book a cost from 75.2 bps is material above the ceiling (Rs 40 lakh a year): the pages say it
    if (bps >= 75.2 || !above) {
      assert.ok(n.cio.length > 0, `new dashboard: a CIO sentence reads the cost at ${bps}`);
      assert.ok(l.cio.length > 0, `current page: a CIO sentence reads the cost at ${bps}`);
    }
    console.log(`# ${bps}: ${actual} | ${status} | CIO sentences on the cost: new ${n.cio.length}, current ${l.cio.length}`);
  });
}

// Round 2 (D273): two funds whose ratios are both exactly on the ceiling read inside, at every ceiling each page carries
for (const ceiling of LIVE_CEILINGS) {
  test(`W-251 round 2: two funds both at ${ceiling} bps read inside Max ${ceiling} bps on both dashboards`, async () => {
    const c: Case = { base: BASE2, ratios: { [FUND]: ceiling, [FUND2]: ceiling }, ceiling };
    const want = [`${ceiling} bps`, 'Within'];
    const l = await liveSide(c);
    assert.equal(l.band, `Max ${ceiling} bps`);
    assert.deepEqual([l.actual, l.status], want, `the current page's IPS tab at ${ceiling}`);
    assert.deepEqual(l.slide, want, `the current page's IPS slide at ${ceiling}`);
    const n = await newSide(c);
    for (const [who, side] of [['current', l], ['new', n]] as const) {
      if (side === null) continue;
      if (who === 'new') { assert.deepEqual([side.actual, side.status], want, `the new dashboard's IPS tab at ${ceiling}`); assert.deepEqual(side.slide, want, `slide C-12 at ${ceiling}`); }
      assert.ok(side.cio.length > 0, `${who}: a CIO sentence reads the cost at ${ceiling}`);
      for (const s of side.cio) {
        const r = readSentence(s);
        if (r.above !== null) assert.equal(r.above, false, `${who} dashboard's CIO sentence at ${ceiling} reads inside: ${s}`);
        if (r.bps !== null) assert.equal(`${r.bps} bps`, want[0], `${who} dashboard's CIO sentence at ${ceiling} prints the row's figure: ${s}`);
      }
    }
    assert.equal(n === null, ![50, 75, 110].includes(ceiling), 'the new dashboard carries 50, 75 and 110');
  });
}
// KI-555: an analyst's own ceiling, up to the highest the new dashboard accepts
for (const ceiling of [500, 750, 1000]) {
  test(`KI-555: an own ceiling of ${ceiling} bps on the new dashboard: on it is inside, 0.0001 bps above it is above`, async () => {
    const at = (bps: number): Case => ({ base: BASE, ratios: { [FUND]: bps }, ceiling, own: true });
    const cases: ReadonlyArray<readonly [Case, string, string]> = [
      [at(ceiling), `${ceiling} bps`, 'Within'],
      [{ base: BASE2, ratios: { [FUND]: ceiling, [FUND2]: ceiling }, ceiling, own: true }, `${ceiling} bps`, 'Within'],
      [at(ceiling + 0.0001), `${ceiling}.0001 bps`, '+0.0001 bps'],
      [at(ceiling + 0.2), `${ceiling}.2 bps`, '+0.20 bps'],
    ];
    for (const [c, actual, status] of cases) {
      const n = (await newSide(c))!;
      assert.equal(n.band, `Max ${ceiling} bps`);
      assert.deepEqual([n.actual, n.status], [actual, status], 'the IPS tab');
      assert.deepEqual(n.slide.map((x) => x.trim()), [actual, status], 'slide C-12');
      // 0.0001 bps above is no material sum on this book, so no page states it; every other case has a sentence that reads the cost
      assert.equal(n.cio.length > 0, !actual.includes('.0001'), `the CIO sentences on the cost at ${actual}: ${n.cio.length}`);
      for (const s of n.cio) {
        const r = readSentence(s.replace(/(\d),(?=\d{3})/g, '$1'));   // a sentence groups its digits: 1,000
        if (r.above !== null) assert.equal(r.above, status !== 'Within', `the CIO sentence states the row's verdict: ${s}`);
        if (r.bps !== null) assert.equal(`${r.bps} bps`, actual, `the CIO sentence prints the row's figure: ${s}`);
      }
    }
  });
}
test('W-251 round 2: the two-fund books reach a weighted cost a hair above the ceiling (the case is exercised)', () => {
  console.log(`# raw weighted costs: ${raw.map((x) => `${x.page} ${x.ceiling}: ${x.bps}`).join('; ')}`);
  assert.ok(raw.some((x) => x.page === 'new' && x.bps > x.ceiling), 'on the new dashboard');
  assert.ok(raw.some((x) => x.page === 'current' && x.bps > x.ceiling), 'on the current page');
});
