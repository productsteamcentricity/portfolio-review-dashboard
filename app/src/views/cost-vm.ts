// The Portfolio Cost view-model (section 9; parity rows U-27, E-60; slide C-25): the figures of engine/cost.ts in the live
// page's formats (renderCost for the screen, the "Portfolio Cost PPT slide" for the deck), and the words of both. The screen
// and C-25 print what this gives; nothing else formats a cost figure.
//
// Differences from the live page, each named in the W-175 report: OD-9 (a scheme without a base ratio is a dash and a
// footnote, never an estimate; the live note on "SEBI category estimates" is replaced by what is true); the live note said
// "AIF default = 200 bps" while its code applies 250 bps: the note now says 250; the grand total's label carries no em dash
// (D-029).

import type { DisplayUnit } from '../model/review.ts';
import { deckAmount, deckMoney, deckUnitName } from '../exports/pptx/deck-format.ts';
import { displayRounded } from './format.ts';
import { AIF_DEFAULT, PMS_DEFAULT, type CostGroupKey, type CostPlan, type CostResult } from '../engine/cost.ts';

export const COST_TITLE = 'Portfolio Cost Analysis';
export const COST_COLS = ['Instrument', 'Category', 'CMV (Cr)', 'Weight', 'ER (bps)', 'Contribution (bps)'] as const;
export const COST_SLIDE_COLS = (unit: DisplayUnit): readonly string[] => ['Instrument', `CMV (${deckUnitName(unit)})`, 'Weight', 'Exp. Ratio (bps)', 'Contribution (bps)'];
export const PLAN_WORD: Readonly<Record<CostPlan, string>> = { regular: 'Regular', direct: 'Direct' };
export const ALL_DISTRIBUTORS = 'All Distributors';
export const REBASED = 'Re-based to this distributor';
export const EDIT_HINT = 'Type a ratio in any ER cell to override it. Double-click or clear the cell to reset.';

/** CR-0036: what a scheme with no ratio for the plan it is held in cannot have: a contribution, an average of nothing. */
export const NO_RATIO = 'NA';
/** CR-0068: the ratio of such a scheme. It stands under its own class all the same. */
export const FEE_NOT_GIVEN = 'Not given';
/** How a cost is worked, on the screen and the slide. */
export const COST_BASIS = 'each at the plan it is held in';
/** Both cost figures cover only the value that has a ratio (CR-0041); said only when some value has none and some has one. */
export const coverageSentence = (r: Pick<CostResult, 'covCmv' | 'totalCmv'>): string | null => (r.covCmv > 0 && r.covCmv < r.totalCmv - 1e-9
  ? `The weighted cost and the annual cost cover only the ${pct(r.covCmv / r.totalCmv, 1)} of the value that has a ratio.` : null);
/** CR-0068: the same share in the label of the total row: its value is the whole book's, its cost is of the value with a ratio. */
const coveredTotal = (label: string, r: Pick<CostResult, 'covCmv' | 'totalCmv'>): string => (coverageSentence(r) === null ? label : `${label} (COVERS ${pct(r.covCmv / r.totalCmv, 1)} OF THE VALUE)`);

const bps = (er: number, d: number): string => (er * 10000).toFixed(d);
const pct = (x: number, d: number): string => `${(x * 100).toFixed(d)}%`;
/** The fee taken for a PMS or an AIF of the reference data; one it does not hold has none. */
const ASSUMED_FEES = `A PMS in the reference data is taken at ${bps(PMS_DEFAULT, 0)} bps, an AIF at ${bps(AIF_DEFAULT, 0)} bps.`;

export type CostKpi = { id: 'cost-bps' | 'cost-pct' | 'annual' | 'coverage'; label: string; text: string };

export type CostRowVM =
  | { kind: 'group'; group: CostGroupKey; label: string }
  | { kind: 'scheme'; group: CostGroupKey; name: string; category: string; cmv: string; weight: string; erBps: string; contribution: string; edited: boolean; missing: boolean }
  | { kind: 'subtotal' | 'total'; label: string; cmv: string; weight: string; erBps: string; contribution: string };

export type CostSlideRow =
  | { kind: 'group'; label: string }
  | { kind: 'scheme' | 'subtotal' | 'total'; cells: [string, string, string, string, string] };

export type CostVM = {
  distributor: string | null;
  distributors: string[];
  kpis: CostKpi[];
  rows: CostRowVM[];
  notes: string[];
  /** The deck's (CR-0043): amounts in the deck's one unit, the weighted cost in whole basis points, as on the IPS slide. */
  slide: { title: string; unit: DisplayUnit; kpis: Array<{ id: string; label: string; text: string }>; rows: CostSlideRow[]; notes: string[] };
};

/** The sentence of OD-9: how many schemes have no ratio, so are out of the cost and the coverage. */
export function blankSentence(n: number): string {
  return n === 1
    ? `One instrument has no fee on record: its ratio is "${FEE_NOT_GIVEN}", its contribution ${NO_RATIO}, and it is left out of the cost and the coverage.`
    : `${n} instruments have no fee on record: their ratio is "${FEE_NOT_GIVEN}", their contribution ${NO_RATIO}, and they are left out of the cost and the coverage.`;
}

export function buildCostVM(r: CostResult, unit: DisplayUnit = 'crore'): CostVM {
  const t = r.totalCmv;
  const rows: CostRowVM[] = [];
  const total = totalText(r);
  for (const g of r.groups) {
    rows.push({ kind: 'group', group: g.key, label: g.key });
    for (const s of g.schemes) {
      rows.push({
        kind: 'scheme', group: g.key, name: s.name, category: s.category, cmv: s.cmv.toFixed(2), weight: pct(s.wt, 2),
        erBps: s.er != null ? bps(s.er, 1) : FEE_NOT_GIVEN, contribution: s.contrib != null ? bps(s.contrib, 2) : NO_RATIO,
        edited: s.edited, missing: s.er == null,
      });
    }
    rows.push({ kind: 'subtotal', label: `${g.key} Subtotal`, cmv: g.cmv.toFixed(2), weight: pct(g.cmv / t, 2), erBps: '', contribution: g.schemes.some((x) => x.er !== null) ? `${bps(g.contrib, 2)} bps` : NO_RATIO });
  }
  rows.push({
    kind: 'total', label: coveredTotal(r.distributor ? `${r.distributor}: WEIGHTED AVG COST` : 'PORTFOLIO WEIGHTED AVG COST', r),
    cmv: t.toFixed(2), weight: '100.00%', erBps: '', contribution: total(`${bps(r.wtdSum, 2)} bps`),
  });
  const kpis: CostKpi[] = [
    { id: 'cost-bps', label: 'Weighted Avg Cost', text: total(`${bps(r.wtdSum, 1)} bps`) },
    { id: 'cost-pct', label: 'Expense Ratio (%)', text: total(pct(r.wtdSum, 3)) },
    { id: 'annual', label: 'Est. Annual Cost', text: total(`Rs ${(r.wtdSum * r.covCmv).toFixed(2)} Cr`) },
    { id: 'coverage', label: 'Coverage', text: pct(r.covCmv / t, 1) },
  ];
  const notes = [
    `Mutual fund and SIF ratios are the base expense ratios of the Expense Ratio file, ${COST_BASIS}. ${ASSUMED_FEES} Bonds, deposits, unlisted and listed shares and Sovereign Gold Bonds carry no expense ratio. Edit any ER cell to override.`,
    ...(r.blanks > 0 ? [blankSentence(r.blanks)] : []),
    ...(coverageSentence(r) !== null ? [coverageSentence(r)!] : []),
    ...(r.distributor ? [`Showing only products distributed by ${r.distributor}; weights, KPIs and the downloadable slide are re-based to this distributor's CMV.`] : []),
  ];
  return { distributor: r.distributor, distributors: r.distributors, kpis, rows, notes, slide: slideOf(r, unit) };
}

/** The weighted cost as text; NA when no holding has a ratio: an average of nothing is no cost of nil. */
const totalText = (r: Pick<CostResult, 'covCmv'>) => (text: string): string => (r.covCmv > 0 ? text : NO_RATIO);

/** A subtotal's ER cell is empty: the live page adds up the schemes' ratios there, which is no ratio of anything. */
/** The live slide's rows: every scheme of a value, by class (a scheme with no ratio last in its own), largest ratio x CMV first; ratios in whole bps. */
function slideOf(r: CostResult, unit: DisplayUnit): CostVM['slide'] {
  const weighted = `${displayRounded(r.wtdSum * 10000, 0)} bps`;
  const t = r.totalCmv;
  const rows: CostSlideRow[] = [];
  const total = totalText(r);
  for (const g of r.groups) {
    const priced = g.schemes.filter((s) => s.cmv > 0).sort((a, b) => (b.er === null ? -1 : b.er * b.cmv) - (a.er === null ? -1 : a.er * a.cmv));
    if (priced.length === 0) continue;
    rows.push({ kind: 'group', label: g.key });
    let cmv = 0;
    let contrib = 0;
    for (const s of priced) {
      const wt = s.cmv / t;
      rows.push({ kind: 'scheme', cells: [s.name, deckAmount(s.cmv, unit), pct(wt, 2), s.er === null ? FEE_NOT_GIVEN : bps(s.er, 0), s.contrib === null ? NO_RATIO : bps(s.contrib, 2)] });
      cmv += s.cmv;
      contrib += s.contrib ?? 0;
    }
    rows.push({ kind: 'subtotal', cells: [`${g.key} Subtotal`, deckAmount(cmv, unit), pct(cmv / t, 2), '', priced.some((x) => x.er !== null) ? bps(contrib, 2) : NO_RATIO] });
  }
  rows.push({ kind: 'total', cells: [coveredTotal('TOTAL WEIGHTED AVG COST', r), deckAmount(t, unit), '100.00%', '', total(weighted)] });
  const notes = [
    'Weighted avg cost = Sum(Expense Ratio x share of the value that has a ratio).',
    `Mutual fund and SIF ratios: base expense ratios of the Expense Ratio file, ${COST_BASIS}. ${ASSUMED_FEES}`,
    ...(r.blanks > 0 ? [`${r.blanks === 1 ? 'One instrument has' : `${r.blanks} instruments have`} no fee on record: ${FEE_NOT_GIVEN}, left out of the cost (contribution ${NO_RATIO}).`] : []),
    ...(coverageSentence(r) !== null ? [coverageSentence(r)!] : []),
    ...(r.distributor ? [`Filtered to distributor: ${r.distributor} (weights re-based to this distributor).`] : []),
  ];
  return {
    // the distributor is named in the footnote, not the title: a long name would not fit the title band
    title: 'Portfolio cost analysis', unit,
    kpis: [
      { id: 'bps', label: 'Weighted Avg Cost', text: total(weighted) },
      { id: 'pct', label: 'Expense Ratio', text: total(pct(r.wtdSum, 3)) },
      { id: 'annual', label: 'Est. Annual Cost', text: total(deckMoney(r.wtdSum * r.covCmv, unit)) },
    ],
    rows, notes,
  };
}
