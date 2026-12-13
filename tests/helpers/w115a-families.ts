// W-115a1: the synthetic families of the engine-text inventory (drafter T-22 / T-23, ticket check 19 with F18), each built
// through the real store (store.exportFrameDeck full), for the permanent deck scan (deck-engine-text-scan.ts). Invented names
// only; reference-data scheme names only where a match is wanted (the fixtures' own).

import { baseWith } from './full-review.ts';
import { bookRow } from './lookthrough.ts';
import * as TF from './two-families.ts';
import * as mb from '../fixtures/make-books.ts';
import * as mm from '../fixtures/make-monitors.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from './sample-review.ts';
import { acknowledgeAllCatalogue } from './catalogue-ack.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';

const C1 = 'Vela Client One', ADV = 'Vela Adviser North';
type O = Record<string, unknown>;
const row = (name: string, asset: string, mv: number, o: O = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: C1, dist: ADV, ...o } as never);
const MF = TF.MF_NAME, MF2 = TF.MF2_NAME, AIF = TF.AIF_NAME;
const inv = (n: string, cat: string, asset = 'Equity', mv = 6e6, o: O = {}) => row(n, asset, mv, { amc: 'Orion Invented Mutual Fund', folio: 'F' + n.length, cat, ...o });

export type Fam = { id: string; book?: unknown[]; bytes?: Uint8Array; asOn?: [number, number, number]; monitors?: 'all' | 'none' | 'garbage' | 'stale'; pack?: boolean; scopeClient?: string; irr?: Uint8Array; soa?: Uint8Array;
  /** W-115a2 fix: a picked deck of exactly these slides of the C-07/C-08/C-13/C-14 group (the others of the group off). */
  picks?: readonly string[] };

export function families(): Fam[] {
  const fams: Fam[] = [
    { id: 'F01-no-fund-matched', book: [inv('Orion Invented Large Cap Fund-Reg(G)', 'Large Cap Fund'), inv('Orion Invented Liquid Fund-Reg(G)', 'Liquid Fund', 'Debt'), inv('Orion Invented Balanced Fund-Reg(G)', 'Balanced Advantage Fund', 'Hybrid')] },
    { id: 'F02-only-pms', book: [row('Alpha', 'Equity', 2e7, { product: 'PMS', amc: 'Alpha Advisors', folio: 'P1', cat: 'Multi Cap' }), row('Orion Invented Value PMS', 'Equity', 1e7, { product: 'PMS', amc: 'Orion Advisors', folio: 'P2', cat: 'Multi Cap' })] },
    { id: 'F03-only-shares', book: [row('HDFC Bank', 'Equity', 5e6, { product: 'Direct Equity', folio: 'D1', cat: 'Large Cap' }), row('Orion Invented Industries Ltd.', 'Equity', 3e6, { product: 'Direct Equity', folio: 'D2', cat: 'Small Cap' })] },
    { id: 'F04-one-holding', book: [row(MF, 'Equity', 2.5e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' })] },
    { id: 'F05-two-matched-overlap', book: [row(MF, 'Equity', 2.5e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' }), row(MF2, 'Equity', 2e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund' }), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1e7, { amc: 'Vela South Mutual Fund', folio: 'M3', cat: 'Flexi Cap Fund' })] },
    { id: 'F06-no-benchmark', book: [row('Alpha Liquid Fund-Reg(G)', 'Debt', 6e6, { amc: 'Vela South Mutual Fund', folio: 'L1', cat: 'Liquid Fund' }), inv('Orion Invented Balanced Fund-Reg(G)', 'Balanced Advantage Fund', 'Hybrid'), inv('Orion Invented Ultra Short Fund-Reg(G)', 'Ultra Short Duration Fund', 'Debt')] },
    { id: 'F07-stale-monitors', monitors: 'stale', book: [row(MF, 'Equity', 2.5e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' }), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1e7, { amc: 'Vela South Mutual Fund', folio: 'M3', cat: 'Flexi Cap Fund' }), row('Alpha Liquid Fund-Reg(G)', 'Debt', 6e6, { amc: 'Vela South Mutual Fund', folio: 'L1', cat: 'Liquid Fund' })] },
    { id: 'F08-refused-monitor', monitors: 'garbage', book: [row(MF, 'Equity', 2.5e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' }), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1e7, { amc: 'Vela South Mutual Fund', folio: 'M3', cat: 'Flexi Cap Fund' })] },
    { id: 'F09-no-monitors', monitors: 'none', book: [row(MF, 'Equity', 2.5e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' }), row(MF2, 'Equity', 2e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund' })] },
    { id: 'F10-aif-mf-house-cap', book: [row(AIF, 'Equity', 1e7, { product: 'AIF', amc: 'Vela AIF Trust', folio: 'A1', cat: 'Category III' }), row(MF, 'Equity', 4e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' }), row('Beta Flexi Cap Fund-Reg(G)', 'Equity', 1e7, { amc: '', folio: 'M4', cat: 'Flexi Cap Fund' })] },
    { id: 'F11-synthetic-book-pack-scope', book: [...mb.SYNTHETIC_BOOK], pack: true, scopeClient: 'Sample Client A' },
    { id: 'F12-two-families-zulu', bytes: TF.baseBytes(TF.ZULU), irr: TF.irrBytes(TF.ZULU), soa: TF.statementBytes(TF.ZULU) },
    { id: 'F13-debt-only-invented', book: [inv('Orion Invented Corporate Bond Fund-Reg(G)', 'Corporate Bond Fund', 'Debt', 8e6), inv('Orion Invented Gilt Fund-Reg(G)', 'Gilt Fund', 'Debt', 4e6), inv('Orion Invented Liquid Fund-Reg(G)', 'Liquid Fund', 'Debt', 3e6)] },
    { id: 'F14-gold-and-cash', book: [row('Alpha Gold ETF', 'Commodity', 3e6, { amc: 'Vela South Mutual Fund', folio: 'G1', cat: 'Gold ETF' }), inv('Orion Invented Silver FoF-Reg(G)', 'Silver FoF', 'Commodity', 2e6), row(MF, 'Equity', 1e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' })] },
    { id: 'F15-perf06-shares-missing', book: [row('Alpha Liquid Fund-Reg(G)', 'Debt', 6e6, { amc: 'Vela South Mutual Fund', folio: 'L1', cat: 'Liquid Fund' }), row('Beta Liquid Fund-Reg(G)', 'Debt', -1e6, { amc: 'Vela West Mutual Fund', folio: 'L2', cat: 'Liquid Fund', invested: 1e5 })] },
    { id: 'F16-shares-partial-lookthrough', book: [row('HDFC Bank', 'Equity', 3.5e6, { product: 'Direct Equity', folio: 'D1', cat: 'Large Cap' }), row('Infosys', 'Equity', 3e6, { product: 'Direct Equity', folio: 'D2', cat: 'Large Cap' }), inv('Orion Invented Flexi Cap Fund-Reg(G)', 'Flexi Cap Fund', 'Equity', 3.5e6)] },
    { id: 'F17-shares-three-sectors', book: [row('HDFC Bank', 'Equity', 4e6, { product: 'Direct Equity', folio: 'D1', cat: 'Large Cap' }), row('Infosys', 'Equity', 3e6, { product: 'Direct Equity', folio: 'D2', cat: 'Large Cap' }), row('ITC', 'Equity', 3e6, { product: 'Direct Equity', folio: 'D3', cat: 'Large Cap' })] },
    { id: 'F18-low-coverage-many-houses', book: [row('HDFC Bank', 'Equity', 1.5e6, { product: 'Direct Equity', folio: 'D1', cat: 'Large Cap' }), row('Infosys', 'Equity', 1.5e6, { product: 'Direct Equity', folio: 'D2', cat: 'Large Cap' }), ...['Aster', 'Bryony', 'Crocus', 'Dahlia', 'Erica', 'Freesia'].map((h, i) => row(`Orion Invented ${h} Flexi Cap Fund-Reg(G)`, 'Equity', 1.2e6, { amc: `${h} Invented Mutual Fund`, folio: 'H' + i, cat: 'Flexi Cap Fund' }))] },
  ];
  const host = mb.loadLegacyHost();
  const s = mb.sampleFixtures(host);
  for (const f of mb.overviewVariants(host.XLSX, s.book, 'family-a')) if (f.id === 'family-a-fifty' || f.id === 'family-a-all-classes') fams.push({ id: f.id, bytes: f.bytes });
  return fams;
}

/** Builds the family's full deck through the real store; the deck's bytes and the review's holding names. */
export async function fullDeckOf(f: Fam): Promise<{ bytes: Uint8Array; names: string[] }> {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: `${f.id}.xlsx`, bytes: f.bytes ?? baseWith(f.book! as never) });
  store.dispatch({ type: 'accept' });
  const ao = f.asOn ?? [2026, 9, 30];
  store.dispatch({ type: 'as-on', day: ymdToDay(ao[0], ao[1], ao[2])! });
  if (store.get().upload.stage !== 'review') throw new Error(`${f.id}: base refused`);
  if (f.irr) { store.dispatch({ type: 'irr-picked', fileName: 'ext-irr.xlsx', bytes: f.irr }); store.dispatch({ type: 'irr-accept' }); }
  const mode = f.monitors ?? 'all';
  if (mode === 'all') for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  if (mode === 'garbage') store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'monitor-regular.xlsx', bytes: new Uint8Array([80, 75, 3, 4, 1, 2, 3]) });
  if (mode === 'stale') {
    const r = mm.regularMonitor('2025-Jan-02'), d = mm.directMonitor('2025-Jan-02');
    store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'monitor-regular.xlsx', bytes: TF.xlsxOf(r.names, r.sheets, true) });
    store.dispatch({ type: 'monitor-picked', kind: 'mf-direct', fileName: 'monitor-direct.xlsx', bytes: TF.xlsxOf(d.names, d.sheets, true) });
  }
  if (f.soa) { store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'ext-statement.xlsx', bytes: f.soa }); store.dispatch({ type: 'client-upload-date', day: ymdToDay(2026, 9, 15)! }); }
  if (f.pack) { const p = TF.pack('2026-11-15'); scr.offer(p); await store.screenerPick(p.summary.fileName, new Uint8Array(1)); }
  if (f.scopeClient) {
    const c = store.get().review!.clients.find((x: { label: string }) => x.label === f.scopeClient);
    if (c) store.dispatch({ type: 'scope-picked', key: `client:${c.id}` } as never);
  }
  acknowledgeAllCatalogue(store);
  if (f.picks) for (const id of ['C-07', 'C-08', 'C-13', 'C-14']) store.dispatch({ type: 'deck-pick', id, on: f.picks.includes(id) } as never);
  const out = await store.exportFrameDeck({ kind: f.picks ? 'picked' : 'full' } as never);
  if (out.kind !== 'deck') throw new Error(`${f.id}: no full deck`);
  const deck = saved.find((x: { kind: string }) => x.kind === 'pptx')!;
  const names = store.get().review!.holdings.map((h: { instrumentName: string }) => h.instrumentName);
  return { bytes: deck.bytes, names };
}

/** The plain sentence each family must print (so the scan cannot pass by absence): E1-E10 as decided (D103, D106, D109, D119). */
export const PRESENT: Readonly<Record<string, readonly string[]>> = {
  'F01-no-fund-matched': ['Overlap: could not be assessed: fewer than two funds of the scope have a company list.', 'Fund quality: could not be assessed: no fund could be compared with its benchmark on any reading.', '1 other test did not fire.'],
  'F02-only-pms': ['Concentration: could not be assessed: this scope holds no mutual fund of positive value; this scope has no equity looked through.', 'Fund quality: could not be assessed: this scope holds no mutual fund of positive value.', 'No observation of this scope fired; of the 10 tests, 10 could not be assessed on the data supplied.'],
  'F03-only-shares': ['Concentration: 2 findings fired; their texts are not in this deck.', 'Overlap: could not be assessed: the scope holds fewer than two funds with equity.', '2 findings fired; their texts are not printed; of the 8 tests, 8 could not be assessed on the data supplied.'],
  'F05-two-matched-overlap': ['Overlap: no finding on the data supplied. No pair of the 2 funds with a company list is at or above 35.00%'],
  'F10-aif-mf-house-cap': ['A part of a finding on this slide is withheld; the other parts are printed.'],
  'F11-synthetic-book-pack-scope': ['Concentration: could not be assessed: this scope has no equity looked through.', '2 tests are run on the family only.', '7 could not be assessed on the data supplied, 1 did not fire and 2 are run on the family only.', 'the asset allocation is drawn for the family only:'],
  'F12-two-families-zulu': ['A part of a finding on this slide is withheld; the other parts are printed.'],
  // W-115a2 (C-14, E9: D103, D106, D109; ticket check 19 amendment 9): the SWOT footnote and box of F16 and F17
  'F16-shares-partial-lookthrough': ['Data quality: partial coverage.', 'Strengths: no test of this review feeds this quadrant.', 'Weaknesses, the other tests behind it: 4 could not be assessed and 1 did not fire.', 'Opportunities: no finding on the data supplied; 1 of the tests behind it could not be assessed.', '3 fired observations belong here; their SWOT wording is not written yet. They are on the Observations slide.'],
  'F17-shares-three-sectors': ['Weaknesses, the other tests behind it: 6 could not be assessed.', '2 fired observations belong here; their SWOT wording is not written yet. They are on the Observations slide.'],
  'F18-low-coverage-many-houses': ['Concentration: a finding fired; its text is not in this deck.', '1 finding fired; its text is not printed; of the 9 tests, 7 could not be assessed on the data supplied and 2 did not fire.'],
};
/** Every family: the banner (E10) and the not-built tail (D102). */
export const PRESENT_ALL: readonly string[] = ['No overall verdict is written in this review.', 'Some tests are not built yet.'];
