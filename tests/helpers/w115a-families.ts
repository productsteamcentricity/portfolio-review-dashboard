// W-115a1: the synthetic families of the engine-text inventory (drafter T-22 / T-23, ticket check 19 with F18), each built
// through the real store (store.exportFrameDeck full), for the permanent deck scan (deck-engine-text-scan.ts). Invented names
// only; reference-data scheme names only where a match is wanted (the fixtures' own).

import { tickEverySlide } from './every-slide.ts';
import { baseWith } from './full-review.ts';
import { bookRow } from './lookthrough.ts';
import * as TF from './two-families.ts';
import * as mb from '../fixtures/make-books.ts';
import * as mm from '../fixtures/make-monitors.ts';
import { createStore, deckInputsOf, type AppState } from '../../app/src/ui/store.ts';
import { deckLookthroughOf } from '../../app/src/views/deck-picker-vm.ts';
import { memoryPrefs } from './sample-review.ts';
import { acknowledgeAllCatalogue } from './catalogue-ack.ts';
import { dayToIso, ymdToDay } from '../../app/src/engine/dates.ts';
import * as OV from '../../app/src/views/observations-vm.ts';

const C1 = 'Vela Client One', ADV = 'Vela Adviser North';
type O = Record<string, unknown>;
const row = (name: string, asset: string, mv: number, o: O = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: C1, dist: ADV, ...o } as never);
const MF = TF.MF_NAME, MF2 = TF.MF2_NAME, AIF = TF.AIF_NAME;
const inv = (n: string, cat: string, asset = 'Equity', mv = 6e6, o: O = {}) => row(n, asset, mv, { amc: 'Orion Invented Mutual Fund', folio: 'F' + n.length, cat, ...o });

export type Fam = { id: string; book?: unknown[]; bytes?: Uint8Array; asOn?: [number, number, number]; monitors?: 'all' | 'none' | 'garbage' | 'stale'; pack?: boolean; scopeClient?: string; irr?: Uint8Array; soa?: Uint8Array;
  /** W-115a2 fix: a picked deck of exactly these slides of the C-07/C-08/C-13/C-14 group (the others of the group off). */
  picks?: readonly string[];
  /** W-115b (ticket check 21 amendment 1): the analyst edits the first card of this rule that has a text before the deck is made. */
  edit?: string;
  /** W-115d1a: the overlap's ticked funds and threshold, an adviser scope by its label, and a picked deck of ONLY `picks`. */
  sel?: number[]; thr?: number; advisor?: string; only?: boolean };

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
/** W-232: `before`, an optional step on the store just before the deck is made (a test that unticks lines). */
export async function fullDeckOf(f: Fam, before?: (store: ReturnType<typeof createStore>) => void): Promise<{ bytes: Uint8Array; names: string[] }> {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: `${f.id}.xlsx`, bytes: f.bytes ?? baseWith(f.book! as never) });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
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
  if (f.edit) {
    const st = store.get() as never as { lookthrough: never; scopeKey: string; observations: { mode: never; edits: never }; review: { asOn: { v: never }; holdings: never }; performance: never };
    const comp = OV.compositionFor(st.lookthrough, st.scopeKey, st.observations.mode, dayToIso(st.review.asOn.v), { performance: st.performance, holdings: st.review.holdings } as never).composition;
    const card = OV.observationsVM(comp, st.observations.edits).groups.flatMap((g) => g.items).find((c) => c.ruleId === f.edit && c.text !== null);
    if (!card) throw new Error(`${f.id}: no ${f.edit} card to edit`);
    store.dispatch({ type: 'observation-edit', key: card.key, scopeKey: st.scopeKey, ruleId: card.ruleId, fingerprint: card.fingerprint, textGenerated: card.text, text: 'The analyst reworded this finding for the review.' } as never);
  }
  if (f.advisor) { const d = store.get().review!.distributors.find((x: { label: string }) => x.label === f.advisor)!; store.dispatch({ type: 'scope-picked', key: `advisor:${d.id}` } as never); }
  if (f.sel) store.dispatch({ type: 'overlap-funds', selected: f.sel } as never);
  if (f.thr !== undefined) store.dispatch({ type: 'overlap-threshold', pct: f.thr } as never);
  acknowledgeAllCatalogue(store);
  before?.(store);
  if (f.picks) for (const id of f.only ? [...Array.from({ length: 30 }, (_x, i) => `C-${String(i + 1).padStart(2, '0')}`), 'C-20:current'] /* C-20b: its slide id has its variant */ : ['C-07', 'C-08', 'C-13', 'C-14']) store.dispatch({ type: 'deck-pick', id, on: f.picks.includes(id) } as never);
  if (!f.picks) tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: f.picks ? 'picked' : 'full' } as never);
  if (out.kind !== 'deck') throw new Error(`${f.id}: no full deck`);
  const deck = saved.find((x: { kind: string }) => x.kind === 'pptx')!;
  const names = store.get().review!.holdings.map((h: { instrumentName: string }) => h.instrumentName);
  return { bytes: deck.bytes, names };
}

/** The plain sentence each family must print (so the scan cannot pass by absence): E1-E10 as decided (D103, D106, D109, D119).
 * W-115d1b re-pinned to one voice (the Moderator's decisions D148, D150, D151 under the owner's delegation of 10 Dec 2026; he can
 * overturn each; ticket check 27 amendments 1 to 3, 6). CR-0041 (the owner's brief 3.6 and C4; the Moderator's decision D332): a line
 * about what was not tested, found nothing or is not printed stands on no slide or notes page, so it left this list for NOT_ON_DECK. */
export const PRESENT: Readonly<Record<string, readonly string[]>> = {
  'F01-no-fund-matched': ['Value and gain.'],
  'F02-only-pms': ['Value and gain.'],
  'F03-only-shares': ['Value and gain.'],
  'F05-two-matched-overlap': ['Highest overlap. Aditya Birla SL Large Cap and Abakkus Flexi Cap hold 29.94% in common, the most of the equity funds compared.'],
  'F10-aif-mf-house-cap': ['A part of a finding on this slide is withheld; the other parts are printed.'],
  'F11-synthetic-book-pack-scope': ['Value and gain.', 'Asset allocation. Equity is 54.59% and debt is 45.41% of the value.'],
  'F12-two-families-zulu': ['A part of a finding on this slide is withheld; the other parts are printed.'],
  // W-115a2 W-185: the SWOT boxes of F16 and F17 print their own sentences (the live page's four boxes), no longer E9's pointer lines
  'F16-shares-partial-lookthrough': ['Data quality: partial coverage.', 'Concentration in Orion Invented Mutual Fund raises AMC-specific risk'],
  'F17-shares-three-sectors': ['the top 3 sectors (Bank 40.00%, FMCG 30.00%, IT 30.00% = 100.00% of the equity sleeve', 'Concentrated exposure to Bank (40.00% of equity)'],
  'F18-low-coverage-many-houses': ['Value and gain.'],
};
/** Every family: the review against the risk profile (D227). CR-0041 (the Moderator's decision D334): four decks said it on the Snapshot's
 * banner and the Asset Allocation insight only, which say it in the commentary's words now: F11 (one client's scope, no Asset Allocation
 * slide) on the CIO page. */
const PROFILE_LINE: Readonly<Record<string, string>> = {
  'F02-only-pms': 'Reviewed against the Balanced risk profile, the portfolio leans on equity alone.',
  'F03-only-shares': 'Reviewed against the Balanced risk profile, the portfolio leans on equity alone.',
  'F18-low-coverage-many-houses': 'Reviewed against the Balanced risk profile, the portfolio leans on equity alone.',
  'F11-synthetic-book-pack-scope': 'The mix of assets suits the Balanced profile.',
};
export const presentAll = (id: string): readonly string[] => [PROFILE_LINE[id] ?? ' risk profile, with '];
/** Every required sentence a deck lacks, in one list (never the first alone: a second one missing was hidden behind it, CR-0041). */
export const missingOf = (all: string, required: readonly string[]): string[] => required.filter((s) => !all.includes(s));
/** CR-0041, D334: the Snapshot names the largest sectors without a note on what the source does not classify; true while that part is
 * smaller than the last sector named. A deck where it is not is a fault (the figures are the engine's, for the deck's scope). */
export function sectorFaults(texts: readonly { part: string; text: string }[], s: AppState): string[] {
  const line = texts.find((t) => t.text.startsWith('Largest sectors. '))?.text;
  if (!line) return [];
  const e = deckLookthroughOf(deckInputsOf(s, 'compute')!, s.scopeKey)!.equity;
  const pct = (key: string): number => { const p = e.sectors.lines.find((l) => l.key === key)!.pct; return p.kind === 'value' ? p.v : NaN; };
  const last = pct(e.sectorTop3.keys.at(-1)!), printed = Number([...line.matchAll(/(\d+\.\d\d)%/g)].at(-1)![1]);
  const rest = e.sectors.lines.filter((l) => l.kind !== 'component' || e.sectorTop3.notRanked.some((x) => x.key === l.key)).reduce((n, l) => n + pct(l.key), 0);
  return [
    ...(Math.abs(last - printed) <= 0.0051 ? [] : [`the last sector named is printed at ${printed}%, the engine has ${last}%`]),
    ...(rest < last ? [] : [`the part without a sector is ${rest}%, the last sector named ${last}%`]),
  ];
}
/** CR-0041, D334: the Snapshot's highest overlap is the one the Overlap slide shows. */
export function overlapFaults(texts: readonly { part: string; text: string }[]): string[] {
  const said = texts.find((t) => t.text.startsWith('Highest overlap. '));
  if (!said) return [];
  const pct = said.text.match(/hold (\d+\.\d\d%) in common/)?.[1];
  const slide = texts.find((t) => t.part !== said.part && t.text.startsWith('Highest overlap among the equity funds: '));
  return pct && slide?.text.includes(pct) && texts.some((t) => t.part === slide.part && t.text.trim() === pct) ? [] : [`"${said.text}" against the Overlap slide "${slide?.text ?? 'none'}"`];
}
/** On no slide or notes page of any family (CR-0041; the owner's brief 3.6 and C4; the Moderator's decision D332): the two sentences
 * "This deck has no Observations slide." and "Some tests of this kind are not yet part of this review.", and every status line of the kind. The
 * screen and the workbook keep theirs (tests/workflows/w-115d1b-one-voice.test.ts). */
export const NOT_ON_DECK = /could not be assessed|found nothing|further findings?|not in this deck|A dash marks|has no Observations slide|run on the family only|not yet part of this review/;
export const notOnDeck = (texts: readonly { part: string; text: string }[]): string[] => texts.filter((t) => NOT_ON_DECK.test(t.text)).map((t) => `${t.part}: ${t.text.slice(0, 160)}`);

// ---- W-115b: the working marks off the client deck (the owner's ruling 24 of 10 Dec 2026; the Moderator's decisions D102,
// D111, D113, D122, D123, D126 under the owner's delegation of 10 Dec 2026, he can overturn each; ticket check 21 amendments
// 1, 4, 6 and the Moderator's addition (ii) of 13 Dec: a picked deck in the scan).
const f10Book = (): unknown[] => [row(AIF, 'Equity', 1e7, { product: 'AIF', amc: 'Vela AIF Trust', folio: 'A1', cat: 'Category III' }), row(MF, 'Equity', 4e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' }), row('Beta Flexi Cap Fund-Reg(G)', 'Equity', 1e7, { amc: '', folio: 'M4', cat: 'Flexi Cap Fund' })];
export function familiesW115b(): Fam[] {
  return [
    // amendment 4: two hybrid schemes whose company lines of 0 reach the company lead on C-15's notes page (reference-data names)
    { id: 'B01-hybrid-zero-lines', book: [row('ICICI Pru Multi Asset Allocation Fund(G)', 'Hybrid', 1e7, { amc: 'ICICI Prudential Mutual Fund', folio: 'H1', cat: 'Multi Asset Allocation Fund' }), row('HDFC Balanced Advantage Fund(G)', 'Hybrid', 1e7, { amc: 'HDFC Mutual Fund', folio: 'H2', cat: 'Balanced Advantage Fund' }), row('Aditya Birla SL Balanced Advantage Fund(G)', 'Hybrid', 8e6, { amc: 'Aditya Birla Sun Life Mutual Fund', folio: 'H3', cat: 'Balanced Advantage Fund' }), row('Alpha Liquid Fund-Reg(G)', 'Debt', 6e6, { amc: 'Vela South Mutual Fund', folio: 'L1', cat: 'Liquid Fund' })] },
    // amendment 1: F10 with the DIV-03 card edited by the analyst (the withheld sentence does not print; neither does the note)
    { id: 'B02-f10-edited-div03', book: f10Book(), edit: 'DIV-03' },
    // the Moderator's addition (ii): a picked deck, the Review Snapshot without the Observations slide
    { id: 'B03-f10-picked-no-observations', book: f10Book(), picks: ['C-07', 'C-08'] },
  ];
}
/** W-115b: sentences each family must print (deck forms), on any slide or notes page. The folded-lines figures of family-a
 * are the month's data (30 Nov 2026: 1 rating, 0.35%, and 26 issuers, 17.57%; 31 Oct 2026: 2 ratings, 0.64%, and 25 issuers,
 * 19.37%). */
// CR-0038 (the client-ready deck, for the deck only): the notes of method, the folded lines and the catch-all lines of C-15 and C-16 are
// no longer on their slides or notes; the screen and the workbook keep them.
// CR-0041 (the owner's brief 3.6; D334): the note "Not counted among the top three sectors" left the deck; sectorFaults holds why it may.
export const PRESENT_W115B: Readonly<Record<string, readonly string[]>> = {
  'F03-only-shares': ['The total number counts a stock once in each holding that owns it.'],
  // the fund weights from the base: 1.00 / 6.00 Crore = 16.67%, 4.00 / 6.00 = 66.67%
  'F10-aif-mf-house-cap': ['Fund weights: 3P INDIA EQUITY FUND 1 16.67%, Aditya Birla SL Large Cap Fund-Reg(G) 66.67% of the portfolio\'s market value.'],
  'F12-two-families-zulu': ['Fund weights: Aditya Birla SL Large Cap Fund-Reg(G) 27.37%, 3P INDIA EQUITY FUND 1 40.'],
  'family-a-all-classes': ['by value of the investments that hold debt, '],
  'B01-hybrid-zero-lines': ['The total number counts a stock once in each holding that owns it.'],
  'B02-f10-edited-div03': ['Fund weights: 3P INDIA EQUITY FUND 1 16.67%, Aditya Birla SL Large Cap Fund-Reg(G) 66.67% of the portfolio\'s market value.'],
  // CR-0041, D332: no pointer to the missing Observations slide (NOT_ON_DECK)
  'B03-f10-picked-no-observations': ['Value and gain.'],
};
/** W-115b: text that must be absent from every slide and notes page of every family (the marks' sentences and pointers). */
export const ABSENT_W115B: readonly string[] = ['Diagnosis withheld', 'the observations are in section 3 of the review', 'The three credit buckets and the lines beside them', 'Folding lines under 2%', 'as the live page does', 'this screen lists', 'Not counted among the largest sectors (the top sectors together above), though in the total and in the table, as a row of its own or inside the row Other sectors: Others 2.16%, inside the row Other sectors (a catch-all line of the source). The source\'s catch-all sector lines ("Others", "Miscellaneous") are never ranked. Concentration'];

// ---- W-115d1b (ticket "ADVERSARIAL CASES": K01 K03 K04 K16 K17 and F15 picked without C-11; with a client and an adviser scope and
// the crowded low-look-through book of the drafter's probe). Picked decks use `picks` (and `only` for a deck of exactly those).
const famBook = (id: string): unknown[] => families().find((f) => f.id === id)!.book!;
const f05Book = (): unknown[] => [row(MF, 'Equity', 2.5e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' }), row(MF2, 'Equity', 2e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund' }), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1e7, { amc: 'Vela South Mutual Fund', folio: 'M3', cat: 'Flexi Cap Fund' })];
export function familiesW115d1b(): Fam[] {
  return [
    { id: 'K01-f17-picked-c07-c14', book: famBook('F17-shares-three-sectors'), picks: ['C-07', 'C-14'] },
    { id: 'K03-f17-only-c14', book: famBook('F17-shares-three-sectors'), picks: ['C-14'], only: true },
    { id: 'K04-n05-picked-c07', book: [row('Choice Nifty 50 Index Fund-Reg(G)', 'Equity', 1e7, { amc: 'Choice Mutual Fund', folio: 'X1', cat: 'Index Fund' }), row('360 ONE ELSS Tax Saver Nifty 50 Index Fund-Reg(G)', 'Equity', 8e6, { amc: '360 ONE Mutual Fund', folio: 'X2', cat: 'ELSS' }), row('Sundaram ELSS Tax Saver Fund-Reg(G)', 'Equity', 7e6, { amc: 'Sundaram Mutual Fund', folio: 'X3', cat: 'ELSS' }), row('Sundaram Flexi Cap Fund-Reg(G)', 'Equity', 6e6, { amc: 'Sundaram Mutual Fund', folio: 'X4', cat: 'Flexi Cap Fund' })], picks: ['C-07'] },
    { id: 'K16-f05-threshold-99', book: f05Book(), thr: 99 },
    { id: 'K17-f05-one-fund-ticked', book: f05Book(), sel: [0] },
    { id: 'K19-f15-picked-c07-c13', book: famBook('F15-perf06-shares-missing'), picks: ['C-07', 'C-13'], only: true },
    { id: 'K10-client-picked-c07-c14', book: [row(AIF, 'Equity', 1e7, { product: 'AIF', amc: 'Vela AIF Trust', folio: 'A1', cat: 'Category III' }), row(MF, 'Equity', 4e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' }), row('Beta Flexi Cap Fund-Reg(G)', 'Equity', 1e7, { amc: '', folio: 'M4', cat: 'Flexi Cap Fund', client: 'Vela Client Two', dist: 'Vela Adviser South' })], scopeClient: C1, picks: ['C-07', 'C-14'] },
    { id: 'K11-zulu-adviser-picked-c07', bytes: TF.baseBytes(TF.ZULU), irr: TF.irrBytes(TF.ZULU), soa: TF.statementBytes(TF.ZULU), advisor: 'ZQ1-DIST', picks: ['C-07'] },
    { id: 'K13-shares-lowlt-many-houses', book: [row('HDFC Bank', 'Equity', 1.2e6, { product: 'Direct Equity', folio: 'D1', cat: 'Large Cap' }), ...['Aster', 'Bryony', 'Crocus', 'Dahlia', 'Erica', 'Freesia', 'Gerbera'].map((h, i) => row(`Orion Invented ${h} Equity Fund-Reg(G)`, 'Equity', 1.2e6, { amc: `${h} Invented Mutual Fund`, folio: 'H' + i, cat: 'Flexi Cap Fund' }))] },
  ];
}
