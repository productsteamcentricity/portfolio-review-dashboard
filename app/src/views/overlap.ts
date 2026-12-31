// The overlap view-model (views/overlap-vm.ts): the matrix, the pairs at or above the threshold, the quick-select chips,
// the counts, the legend and the funds held without a company list, all from the engine's OverlapResult and the
// OverlapSelection it computed (engine/overlap.ts selectOverlap). Selects, orders, labels and formats; never adds,
// subtracts or divides.
//
// A fund held without a company list is not in the matrix and is in no percentage: it is listed on its own, with the
// engine's reason, and a note says it is not at 0% overlap. Overlap uses the weights a fund actually holds, as the engine
// does, also for a hybrid fund.
//
// W-85: the colour bands cut at 15%, 35% and 50% (the owner's ruling of 7 Dec 2026, "15 / 35 / 50 everywhere", KI-401),
// judged by one function (overlapHeatBandOf) that the screen, slide C-17 and the Overlap sheet all call. When a hybrid fund is
// in the overlap shown, a note names it (hybridFundsNote). The one sentence that says how a hybrid fund is
// measured (OVERLAP_MEASURE_NOTE) is the owner's own, his ruling of Dec 2026 (KI-402), merging two older sentences; the
// words "This applies to:" and the naming of the funds are a default awaiting the owner.
//
// CR-0076 (D491): arbitrage funds are in no overlap ("Leave them out", the owner, 30 Dec 2026). They are in no matrix, no pair and no
// chip, and not among the funds without a company list; where one is held, one sentence says so (OVERLAP_ARBITRAGE_NOTE).

import type { Holding } from '../model/holding.ts';
import type { ClientId, DistributorId, HoldingId } from '../model/ids.ts';
import type { OverlapFund, OverlapPair, OverlapResult, OverlapSelection } from '../model/lookthrough.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { Value } from '../model/value.ts';
import { SAME_PORTFOLIO_PCT, withoutCompanyList } from '../engine/overlap.ts';
import { STATUS } from '../model/status.ts';
import { formatDay } from '../engine/dates.ts';
import { STATUS_PHRASE, displayCount, displayPct, displayRounded, plainText, plural } from './format.ts';
import { NoteBook, makeFigure } from './overlap-figure.ts';
import { uploadMarkOf } from './lookthrough.ts'; // W-81b: section 4's mark of a fund read from the uploaded statement
import { uploadDateFromOf } from '../engine/lookthrough/client-uploads.ts'; // W-95: the source of a statement's date
import type {
  ChipDimension, HeatBand, HeatLegendEntry, OverlapCellVM, OverlapChipVM, OverlapFundVM, OverlapNotCoveredVM, OverlapPairRowVM, OverlapVM,
} from './overlap-vm.ts';

/** What the view reads of a holding: the fund's label and the values the chips group by. */
export type OverlapHolding = Pick<Holding, 'id' | 'instrumentName' | 'assetClass' | 'product' | 'categoryLabel' | 'clientId' | 'clientLabel' | 'distributorId' | 'distributorLabel'>;

export type OverlapViewInput = {
  result: OverlapResult;
  selection: OverlapSelection;
  /** The scope's holdings (at least those of its funds and of its funds without a company list). */
  holdings: readonly OverlapHolding[];
  unit?: DisplayUnit;
};

/**
 * A fund whose listed companies add up to less than this share of the whole fund is "listed in part": its overlaps are the
 * least they can be (KI-030). The author's value (the engine's "same portfolio" line, 99.5): DEFAULT AWAITING THE OWNER
 * (W-08 overlap question 2).
 */
export const LISTED_IN_PART_BELOW_PCT = SAME_PORTFOLIO_PCT;

/** W-37 (review V-27 F1): the most rows the list of pairs at or above the threshold draws; the rest are counted, not drawn
 * (the 207-fund family has 17,672 pairs at or above 1%). The author's value: DEFAULT AWAITING THE OWNER. */
export const PAIRS_LIST_MAX = 200;

/** What a client or adviser scope does to the overlap (the live page's sentence, in plain words). Printed by the screen
 * (ui/components/overlap-matrix.tsx) and, at a client or adviser scope, by the workbook's Overlap sheet (W-118b2 fix 1). */
export const OVERLAP_SCOPE_NOTE = 'The scope picks the funds it holds; each overlap is of the two whole funds\' portfolios and is not re-based to the scope.';

/** W-98 (KI-402): how a hybrid fund is measured, one sentence: the owner's ruling "Merge into one" (Dec 2026),
 * his words as shown with that option; it replaces the two older sentences (W-37's gross measure and W-85's whole fund). The
 * measure itself is the engine's, not changed. CR-0076 (D491): without his words "or arbitrage", which are true of no fund any more. */
export const OVERLAP_MEASURE_NOTE = 'A hybrid fund is measured on the whole fund: its shares as held, before short futures are netted off (gross); its debt and cash count as "no overlap".';

/** CR-0076 (D491): said once, only where an arbitrage fund is held. */
export const OVERLAP_ARBITRAGE_NOTE = 'Arbitrage funds are left out: their shares are counted as cash.';
/** CR-0076: the date sentence where the arbitrage funds are the only funds with a company list: none of them is compared. */
const NONE_COMPARED = 'No fund is compared here, so there is no data date to show.';

const pctText = (v: number, method: string): string => displayPct({ kind: 'value', v, unit: 'pct', prov: { sources: [], method } }).text;
const countText = (n: number): string => displayCount({ kind: 'value', v: n, unit: 'count', prov: { sources: [], method: 'a count' } }).text;

/** The diagonal reads 100 by definition (OverlapPair). */
const SELF_TEXT = '100.00%';

/** A band of an overlap figure (the screen's class name, slide C-17's fill and the Overlap sheet's Band all follow it). */
export type OverlapHeatBand = Exclude<HeatBand, 'self' | 'none' | 'no-figure'>;

/** Each heat band from this overlap up, percent number (a pair with at least one company in common; a pair with none is
 * 'none' on the screen). The cut-offs are the owner's ruling of 7 Dec 2026, "15 / 35 / 50 everywhere" (KI-401): the screen,
 * slide C-17 and the Overlap sheet read them from here. */
export const HEAT_BAND_FROM_PCT: Readonly<Record<OverlapHeatBand, number>> = { low: 0, medium: 15, high: 35, 'very-high': 50 };
const HEAT_FROM = Object.entries(HEAT_BAND_FROM_PCT) as ReadonlyArray<readonly [OverlapHeatBand, number]>;
/** The decimals an overlap figure prints with ("35.00%"). */
const OVERLAP_PRINT_DECIMALS = 2;

/**
 * W-85: the band of an overlap figure, percent number, judged on the figure AS PRINTED (rounded to two decimals by the display
 * rule, displayRounded), so a band never disagrees with the figure beside it: 34.995 prints 35.00% and is in the band from 35.
 * A band begins at its cut-off (35.00 is in the band from 35). That basis (the printed figure, not the unrounded one) is a
 * DEFAULT AWAITING THE OWNER (W-85 owner question 1); on the engine's figures, already rounded to two decimals, both read
 * alike. A figure that is not a finite number has no band: it is refused, never read as 0.
 */
export function overlapHeatBandOf(pct: number): OverlapHeatBand {
  if (!Number.isFinite(pct)) throw new RangeError(`an overlap of ${String(pct)} has no band`);
  const printed = displayRounded(pct, OVERLAP_PRINT_DECIMALS);
  let band: OverlapHeatBand = 'low';
  for (const [b, from] of HEAT_FROM) if (printed >= from) band = b;
  return band;
}

const bandLabel = (b: OverlapHeatBand): string => {
  const keys = HEAT_FROM.map(([k]) => k);
  const i = keys.indexOf(b);
  const from = pctWhole(HEAT_BAND_FROM_PCT[b]);
  const next = keys[i + 1];
  if (i === 0) return `Under ${pctWhole(HEAT_BAND_FROM_PCT[next!])}`;
  return next === undefined ? `${from} or more` : `${from} to under ${pctWhole(HEAT_BAND_FROM_PCT[next])}`;
};
/** "15%": a cut-off as the legend names it (whole numbers). */
function pctWhole(v: number): string { return `${String(v)}%`; }

/** The legend; the four bands' words are built from HEAT_BAND_FROM_PCT ("Under 15%", "15% to under 35%", "35% to under 50%",
 * "50% or more"), so they cannot drift from the cut-offs. */
export const HEAT_LEGEND: readonly HeatLegendEntry[] = [
  { band: 'self', label: 'The same fund' },
  { band: 'none', label: 'No company in common' },
  ...HEAT_FROM.map(([b]): HeatLegendEntry => ({ band: b, label: bandLabel(b) })),
];

/** The legend's words of a band ("15% to under 35%"). */
export const heatBandLabel = (b: OverlapHeatBand): string => HEAT_LEGEND.find((e) => e.band === b)!.label;

/** The band of a pair: 'none' when the two funds have no company in common (the count, never the rounded figure); 'no-figure'
 * when the engine gives no figure (or one that is not a finite number); else by the figure as printed (overlapHeatBandOf). */
export function heatBand(x: Value<number>, commonCompanies: number | null): HeatBand {
  if (commonCompanies === 0) return 'none';
  if (x.kind === 'missing' || !Number.isFinite(x.v)) return 'no-figure';
  return overlapHeatBandOf(x.v);
}

/**
 * W-85, W-98: the list of the hybrid funds ("This applies to: n. label; ...", numbered as in the matrix) that follows the
 * measure sentence (OVERLAP_MEASURE_NOTE), or null when none is named. The
 * words "This applies to:" and the naming of the funds are a DEFAULT AWAITING THE OWNER (W-85 owner question 5). (An arbitrage
 * fund, which the look-through routes as hybrid, is in no overlap: CR-0076.) The engine's flag is read as given
 * (`hybrid === true`); a fund is never named on a guess.
 */
export function hybridFundsNote(named: ReadonlyArray<{ number: number; label: string }>): string | null {
  if (named.length === 0) return null;
  return `This applies to: ${named.map((f) => `${f.number}. ${f.label}`).join('; ')}.`;
}

const CHIP_TITLE: Readonly<Record<ChipDimension, string>> = {
  assetClass: 'Asset class', product: 'Product', category: 'Category', client: 'Client', distributor: 'Distributor',
};
const CHIP_ORDER: readonly ChipDimension[] = ['assetClass', 'product', 'category', 'client', 'distributor'];

/** The chip title of a dimension, for the group heading ("Asset class"). */
export const chipDimensionTitle = (d: ChipDimension): string => CHIP_TITLE[d];

/** The funds picked by the chips: the union of the funds of each chip, in index order. */
export function chipUnion(chips: readonly OverlapChipVM[], activeIds: readonly string[]): number[] {
  const on = new Set(activeIds);
  const out = new Set<number>();
  for (const c of chips) if (on.has(c.id)) for (const i of c.fundIndexes) out.add(i);
  return [...out].sort((a, b) => a - b);
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function chipsOf(funds: readonly OverlapFund[], held: ReadonlyMap<HoldingId, OverlapHolding>, selected: ReadonlySet<number>): OverlapChipVM[] {
  const clientLabel = new Map<ClientId, string>();
  const distributorLabel = new Map<DistributorId, string>();
  for (const h of held.values()) {
    if (h.clientId !== null && h.clientLabel !== null) clientLabel.set(h.clientId, plainText(h.clientLabel));
    if (h.distributorId !== null && h.distributorLabel !== null) distributorLabel.set(h.distributorId, plainText(h.distributorLabel));
  }
  /* dimension -> value id -> label and funds */
  const groups = new Map<ChipDimension, Map<string, { label: string; funds: Set<number> }>>(CHIP_ORDER.map((d) => [d, new Map()]));
  const put = (d: ChipDimension, id: string, label: string, fund: number): void => {
    const g = groups.get(d)!;
    const e = g.get(id) ?? { label, funds: new Set<number>() };
    e.funds.add(fund);
    g.set(id, e);
  };
  for (const f of funds) {
    for (const id of f.holdingIds) {
      const h = held.get(id);
      if (!h) continue;
      if (h.assetClass !== null) put('assetClass', h.assetClass, h.assetClass, f.index);
      if (h.product.trim() !== '') put('product', h.product, plainText(h.product), f.index);
      if (h.categoryLabel !== null && h.categoryLabel.trim() !== '') put('category', h.categoryLabel, plainText(h.categoryLabel), f.index);
    }
    for (const c of f.clientIds) put('client', c, clientLabel.get(c) ?? 'Client without a name', f.index);
    for (const d of f.distributorIds) put('distributor', d, distributorLabel.get(d) ?? 'Distributor without a name', f.index);
  }
  const out: OverlapChipVM[] = [];
  for (const d of CHIP_ORDER) {
    const chips = [...groups.get(d)!].map(([id, e]): OverlapChipVM => {
      const fundIndexes = [...e.funds].sort((a, b) => a - b);
      return { id: `${d}:${id}`, dimension: d, label: e.label, fundIndexes, selectedCount: fundIndexes.filter((i) => selected.has(i)).length };
    });
    out.push(...chips.sort((a, b) => byText(a.label, b.label) || byText(a.id, b.id)));
  }
  return out;
}

export function buildOverlapVM(input: OverlapViewInput): OverlapVM {
  const { result, selection } = input;
  const unit = input.unit ?? 'crore';
  const notes = new NoteBook();
  const held = new Map<HoldingId, OverlapHolding>(input.holdings.map((h) => [h.id, h]));
  for (const i of selection.selected) {
    if (result.funds[i] === undefined) throw new RangeError(`the overlap has no fund ${String(i)}`);
  }
  const selected = new Set(selection.selected);

  const labels = result.funds.map((f: OverlapFund) => plainText(f.label));

  const funds: OverlapFundVM[] = result.funds.map((f) => {
    const listedInPart = f.listedPct.kind === 'value' && f.listedPct.v < LISTED_IN_PART_BELOW_PCT;
    const fig = (field: string, x: Value<number>, kind: 'money' | 'pct' | 'count', extra: string[] = []) => makeFigure(notes, unit, `overlap.fund.${f.index}.${field}`, x, kind, extra);
    const listedNote = listedInPart ? [notes.add('listed-in-part', LISTED_IN_PART_NOTE)] : [];
    const listedPct = fig('listedPct', f.listedPct, 'pct', listedNote);
    return {
      index: f.index, number: f.index + 1, label: labels[f.index]!, holdingCount: f.holdingIds.length,
      cmv: fig('cmv', f.cmv, 'money'),
      companies: fig('companies', { kind: 'value', v: f.companies, unit: 'count', prov: { sources: [], method: 'engine: distinct companies in the fund\'s portfolio' } }, 'count'),
      companiesText: plural(f.companies, 'company', 'companies'),
      listedPct, listedInPart, listedMark: listedInPart ? `${listedPct.display.text} in named companies` : null,
      selected: selected.has(f.index),
    };
  });

  const pairOf = new Map<string, OverlapPair>(result.pairs.map((p) => [`${p.a}|${p.b}`, p]));
  const rows = [...selected].sort((a, b) => a - b);
  const cells: OverlapCellVM[][] = rows.map((r) => rows.map((c): OverlapCellVM => {
    if (r === c) return { key: `overlap.cell.${r}.${c}`, kind: 'self', row: r, col: c, figure: null, text: SELF_TEXT, heat: 'self', commonCompanies: null, commonText: null, commonShown: false };
    const p = pairOf.get(`${Math.min(r, c)}|${Math.max(r, c)}`);
    const pct: Value<number> = p ? p.pct : { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'the engine has no figure for this pair' };
    const figure = makeFigure(notes, unit, `overlap.cell.${r}.${c}`, pct, 'pct');
    const n = p?.commonCompanies ?? null;
    return {
      key: figure.key, kind: 'pair', row: r, col: c, figure, text: figure.display.text, heat: heatBand(pct, n), commonCompanies: n,
      commonText: commonWords(n), commonShown: n !== null && figure.display.text === ZERO_TEXT,
    };
  }));

  const pairs: OverlapPairRowVM[] = selection.pairs.slice(0, PAIRS_LIST_MAX).map((p) => ({
    key: `overlap.pair.${p.a}.${p.b}`, a: p.a, b: p.b, labelA: labels[p.a] ?? '', labelB: labels[p.b] ?? '',
    figure: makeFigure(notes, unit, `overlap.pair.${p.a}.${p.b}.pct`, p.pct, 'pct'), heat: heatBand(p.pct, p.commonCompanies), commonCompanies: p.commonCompanies,
  }));

  /* CR-0076: an arbitrage fund is not among the funds without a company list: it is left out by rule, which one sentence says */
  const without = withoutCompanyList(result.notCovered), leftOut = without.length < result.notCovered.length;
  const notCovered: OverlapNotCoveredVM[] = without.map((e) => ({
    key: `overlap.notcovered.${e.holdingId}`, holdingId: e.holdingId, label: held.has(e.holdingId) ? plainText(held.get(e.holdingId)!.instrumentName) : 'A fund held',
    cmv: makeFigure(notes, unit, `overlap.notcovered.${e.holdingId}.cmv`, e.cmv, 'money', [notCoveredNote(notes)]), reason: plainText(e.reason),
  }));

  const u = result.unavailable;
  const unavailable = u === null ? null : { status: u.status, text: `Overlap is ${STATUS_PHRASE[u.status]}: ${plainText(u.reason)}.` };
  notes.add('overlap-def', `The overlap of two funds is the sum, over the companies both hold, of the smaller of the two weights, each as a share of the whole fund. A pair from ${pctText(SAME_PORTFOLIO_PCT, 'the engine\'s line')} up prints 100.00%: the engine reads the two as the same portfolio.`);

  const thresholdText = pctText(selection.thresholdPct, 'the analyst\'s threshold');
  const all = selection.pairs.length;
  const pairsListText = all === 0 ? null : all <= PAIRS_LIST_MAX
    ? `Showing ${all === 1 ? 'the 1 pair' : `all ${countText(all)} pairs`} at or above ${thresholdText}, largest first.`
    : `Showing ${countText(pairs.length)} of ${countText(all)} pairs at or above ${thresholdText}, the largest first: the list stops at ${countText(PAIRS_LIST_MAX)} rows; a higher threshold or fewer funds ticked lists fewer pairs.`;

  /* W-85: the hybrid funds among the funds ticked, only when a matrix is drawn (two or more ticked); the screen and slide C-17
     both read this one field */
  const hybridFundIndexes = rows.length >= 2 ? rows.filter((i) => result.funds[i]!.hybrid === true) : [];
  const hybridNote = hybridFundsNote(hybridFundIndexes.map((i) => ({ number: i + 1, label: labels[i]! })));

  return {
    meta: { unit, thresholdPct: selection.thresholdPct, thresholdText },
    // W-260: the funds of the matrix, once it is drawn: a fund left unticked is not dated under it
    asOn: leftOut && result.funds.length === 0 ? NONE_COMPARED : asOnSentence(rows.length >= 2 ? rows.map((i) => result.funds[i]!) : result.funds, labels),
    measureNote: OVERLAP_MEASURE_NOTE,
    hybridNote,
    hybridFundIndexes,
    hybridsNotTicked: rows.length >= 2 ? result.funds.filter((f, i) => f.hybrid === true && !rows.includes(i)).length : 0,
    funds,
    matrix: { fundIndexes: rows, cells },
    pairs,
    pairsListText,
    counts: { funds: result.funds.length, selected: selected.size, pairsAmongSelected: selection.pairsAmongSelected, pairsShown: all, pairsListed: pairs.length, notCovered: notCovered.length },
    chips: chipsOf(result.funds, held, selected),
    legend: HEAT_LEGEND.map((e) => ({ ...e })),
    notCovered,
    ...(leftOut ? { arbitrageNote: OVERLAP_ARBITRAGE_NOTE } : {}),
    unavailable,
    notes: notes.list(),
  };
}

function notCoveredNote(notes: NoteBook): string {
  return notes.add('not-covered', 'Funds held without a company list are not in the matrix and are in no percentage here; they are not at 0% overlap.');
}

/** "2 of 3 pairs among the 3 selected funds are at or above 45.00%" (W-37, review V-28 F5: with its verb). W-163 (the
 * Moderator's decision D189 (2) U2 under the owner's delegation of 10 Dec 2026; he can overturn it): a client slide (`deck`)
 * says "these funds" ("among these 3 funds"); the screen and the workbook keep "selected". */
export function overlapCountSentence(vm: OverlapVM, deck = false): string {
  const n = vm.counts.pairsAmongSelected;
  const k = vm.counts.selected;
  // D191 (2): at a threshold of 0 a client slide says only how many pairs the funds form ("The 2 funds form 1 pair.")
  if (deck && vm.meta.thresholdPct === 0) return `The ${countText(k)} ${k === 1 ? 'fund forms' : 'funds form'} ${countText(n)} ${n === 1 ? 'pair' : 'pairs'}`;
  const among = deck ? (k === 1 ? 'the 1 fund' : `these ${countText(k)} funds`) : `the ${countText(k)} ${k === 1 ? 'selected fund' : 'selected funds'}`;
  return `${countText(vm.counts.pairsShown)} of ${countText(n)} ${n === 1 ? 'pair' : 'pairs'} among ${among} ${vm.counts.pairsShown === 1 ? 'is' : 'are'} at or above ${vm.meta.thresholdText}`;
}

/** A pair cell that prints this is told apart by its words (`commonShown`). */
const ZERO_TEXT = '0.00%';

/** "1 company in common", "No company in common"; null when the engine gives no count. */
function commonWords(n: number | null): string | null {
  if (n === null) return null;
  return n === 0 ? 'No company in common' : `${plural(n, 'company', 'companies')} in common`;
}

/** W-37 (review V-28 F2): what a fund marked under the line has, true for a hybrid fund as for an equity fund. */
export const LISTED_IN_PART_NOTE = `A fund marked "in named companies" has less than ${pctText(LISTED_IN_PART_BELOW_PCT, 'default')} of its value in companies its source names; the rest is debt, cash or holdings the source does not name. Only named companies count in an overlap: debt and cash add nothing to it, and where the rest holds shares that are not named, the overlap shown is the least it can be.`;

/**
 * W-37 (review V-28 F4): the data date of the company lists, as each fund's record gives it. A record with no date (the hybrid
 * analytics record none) is counted and said so: it is lent no other date. W-39 (review V-33 F3): where some funds record a
 * date and some none, the ones with none are named, with the number they carry in the matrix ("6. Nu Hybrid Fund").
 * W-81b: a fund read from the uploaded client statement with the date the analyst typed is not counted among the recorded
 * dates; it is named with its matrix number and section 4's mark, as slide C-17 names it ("1. Alpha (uploaded statement,
 * 15 Nov 2026)"). Without such a fund the sentence is exactly as before. Wording a default awaiting the owner.
 * W-95: where the date of such a fund was not typed (the base file's latest Valuation Date, or the review's as-on date), the
 * sentence says which, from the source of the mark's date; the typed sentence is unchanged. Wording a default.
 */
function asOnSentence(funds: readonly OverlapFund[], labels: readonly string[]): string {
  if (funds.length === 0) return 'No fund here has a company list, so there is no data date to show.';
  const dates: string[] = [];
  const undated: string[] = [];
  const typed: string[] = [];
  const from = new Set<string>();
  for (const f of funds) {
    if (f.asOn.kind !== 'value') { undated.push(`${f.index + 1}. ${labels[f.index] ?? ''}`); continue; }
    const mark = uploadMarkOf(f.provider, f.asOn);
    if (mark !== undefined) { typed.push(`${f.index + 1}. ${labels[f.index] ?? ''} (${mark})`); from.add(uploadDateFromOf(f.asOn) ?? 'typed'); continue; }
    const d = formatDay(f.asOn.v);
    if (!dates.includes(d)) dates.push(d);
  }
  if (dates.length === 0 && typed.length === 0) return undated.length === 0 ? '' : 'The company lists of these funds record no date.';
  const none = undated.length === 0 ? '' : undated.length === 1
    ? `the company list of 1 fund records no date: ${undated[0]}.`
    : `the company lists of ${countText(undated.length)} funds record no date: ${undated.join('; ')}.`;
  if (typed.length === 0) return `Company lists as on ${dates.join(', ')}${none === '' ? '.' : `; ${none}`}`;
  const which = from.size !== 1 ? 'the date its mark gives' : from.has('valuation') ? 'the latest Valuation Date in the base file'
    : from.has('as-on') ? 'the review\'s as-on date' : 'the date the analyst typed';
  const up = typed.length === 1
    ? `the company list of 1 fund is read from an uploaded statement, with ${which}: ${typed[0]}`
    : `the company lists of ${countText(typed.length)} funds are read from an uploaded statement, with ${from.size !== 1 ? 'the date each mark gives' : which}: ${typed.join('; ')}`;
  const head = dates.length > 0 ? `Company lists as on ${dates.join(', ')}; ${up}` : `${up.charAt(0).toUpperCase()}${up.slice(1)}`;
  return `${head}${none === '' ? '.' : `; ${none}`}`;
}
