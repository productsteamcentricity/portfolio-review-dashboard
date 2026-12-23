// covers: KI-546 KI-539 U-17 CIO-H2C (ticket W251)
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

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript

/** The grid, in basis points of the book; the ceiling is the Balanced profile's 75 on both dashboards. */
const GRID = [74.9, 75, 75.0001, 75.2, 75.49, 75.5, 76] as const;
/** The figure and status each IPS tab must print (the verdict is the status: "Within" or a signed distance). */
const EXPECTED: Readonly<Record<number, readonly [string, string]>> = {
  74.9: ['75 bps', 'Within'], 75: ['75 bps', 'Within'], 75.0001: ['75.0001 bps', '+0.0001 bps'], 75.2: ['75.2 bps', '+0.20 bps'],
  75.49: ['75.5 bps', '+0.49 bps'], 75.5: ['76 bps', '+0.50 bps'], 76: ['76 bps', '+1.00 bps'],
};
const FUND = 'Aditya Birla SL Large Cap Fund-Reg(G)';
const NOV = { text: '30 Nov 2026', day: ymdToDay(2026, 11, 30)! as number };
const BASE = bookBytes(loadSheetJS(), [bookRow({ name: FUND, asset: 'Equity', product: 'Mutual Funds', cat: 'Large Cap Fund', mv: 2e11, folio: 'W251-1' })]);

type Side = { actual: string; status: string; slide: [string, string]; cio: string[] };
const dec = new TextDecoder();
const unxml = (s: string): string => s.replace(/&apos;/g, '\'').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const sentences = (t: string): string[] => t.split('\n').map((l) => l.replace(/^(- |\d+\. )/, '')).flatMap((l) => l.split(/(?<=\.)\s+(?=[A-Z0-9])/));
/** Every string a page view-model holds. */
const strings = (x: unknown): string[] => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(strings) : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);
/** The CIO sentences that read the portfolio's cost against the profile's ceiling. */
const costSentences = (t: string): string[] => sentences(t).filter((s) => /ceiling/.test(s) && /basis points/.test(s));

async function newSide(bps: number): Promise<Side> {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'w251.xlsx', bytes: BASE });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: NOV.day });
  store.dispatch({ type: 'cost-er', name: FUND, bps });
  const s = store.get();
  const vm = ipsVMOf({ review: s.review!, lookthrough: s.lookthrough.result, choice: s.cost, erTable: ER, profile: s.ipsProfile, overrides: s.ipsAdjust.overrides });
  const row = vm.rows.find((r) => r.key === 'portCost')!;
  assert.equal(row.band, 'Max 75 bps', 'the new dashboard: the Balanced profile');
  // slide C-12 as the deck draws it from the same view-model
  const { inv } = await deckOf((pptx) => renderC12(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
  const slideRow = inv.slides.flatMap((x) => x.tables.find((tb) => tb.name === C12_NAMES.table)!.rows.map((rr) => rr.cells.map((c) => c.text))).find((rr) => rr[2] === 'Portfolio Cost')!;
  const r = cioRunOfState(s, REFS);
  if (!r || 'why' in r) throw new Error(`no new-dashboard CIO run: ${JSON.stringify(r)}`);
  // the eight pages of stages 2 and 3, every text their view-models hold
  const b2 = cioStage2OfState(s, REFS), b3 = cioStage3OfState(s, REFS);
  assert.ok(b2 && !('why' in b2) && b3 && !('why' in b3), 'the new dashboard: stages 2 and 3 are drawn');
  const staged = [...STAGE2_IDS.map((id) => cioStage2PageVM(b2 as CioStage2, id, cioStateOf(s))), ...STAGE3_IDS.map((id) => cioStage3PageVM(b3 as CioStage3, id, cioStateOf(s)))];
  return { actual: row.actual, status: row.status, slide: [slideRow[4]!, slideRow[5]!], cio: [...costSentences(pagesText(r as never)), ...[...new Set(strings(staged))].flatMap(costSentences)] };
}

async function liveSide(bps: number): Promise<Side> {
  const b: BookInput = { id: 'w251', base: BASE, asOn: NOV, family: 'Sample Family', plan: [], storage: { cost_overrides: JSON.stringify({ [FUND]: bps / 10000 }) } };
  const run = await runLive(b);
  assert.deepEqual(run.errors, [], 'the current page: no error');
  const g = globalThis as Any;
  const tab = /ips-part-cell[^>]*>Portfolio Cost<\/td><td class="ips-range-cell">([^<]*)<\/td><td class="ips-actual-cell">([^<]*)<\/td><td class="ips-dev-cell[^"]*">([^<]*)<\/td>/.exec(run.html['s-ips'] ?? '');
  assert.ok(tab, 'the current page draws the IPS tab\'s cost row');
  assert.equal(tab[1], 'Max 75 bps', 'the current page: the Balanced profile');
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
    ips: { profileIdx: 2, profs: I.profs, rows: I.rows, actuals: I.actuals, schemeLine: I.snSchemeOf ?? null },
    cost: { schemes: cd.schemes, isRegular: cd.isRegular, dist: cd.dist, fullWtdSum: g.__PORT_COST_FULL ?? null, overrides: { ...(g.COST_OVERRIDES ?? {}) } } });
  assert.ok(!('why' in out), `the current page's CIO run: ${JSON.stringify(out.why)}`);
  return { actual: unxml(tab[2]!), status: unxml(tab[3]!), slide: [ips[at + 2]!, ips[at + 3]!], cio: [...costSentences(g.ENGINE.insights.pagesText(out)), ...costSentences(deckCio)] };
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
    const n = await newSide(bps);
    const l = await liveSide(bps);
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
