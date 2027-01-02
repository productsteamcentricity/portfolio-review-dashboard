// CR-0082: the two ways of the plan's sales, "All now" beside "In stages", for the screen (the block "Tax of this plan" of section 6)
// and the workbook (the sheet "Tax of the plan"), so that the analyst sees before the export what the client's slides will say and
// can check the numbers behind them. One calculation, three readers: every figure here is one the engine or a slide's view-model
// already holds. The family's lines are those of the plan in stages (views/plan-stages-vm.ts stageCompare), printed by the one
// function the slide Cost and Tax Impact uses too (twoWaysLines). An investor's tax of selling now is the figure Cost and Tax Impact
// prints for him, and his tax of each year in stages the figure What to Sell, and When prints: no figure is worked anew, and none is
// rounded a second time. The basis is that slide's own words (stagesAlone). For the sheet: every sale by the date it is sold on, and
// under it the purchases sold on that date with their units and their term on that date (the engine's own parts and lots).
// Nothing is given where no sale has a later date: the two ways are then one (D508), and the plan's tax says it all.

import type { ClientId } from '../model/ids.ts';
import type { DayNumber } from '../model/value.ts';
import { formatDay } from '../engine/dates.ts';
import { formatIndian } from './format.ts';
import { PLAN_TAX_DETAIL, PLAN_TAX_WORDS, planTaxLines, planTaxPrinted, type PlanTaxWords } from './plan-tax-detail.ts';
import { NO_MARGINAL_RELIEF, PLAN_TAX, type PlanTaxVM } from './plan-tax-vm.ts';
import { stagesAlone, type PlanStagesVM, type StageCompareLine, type StageCompareSide, type StageRow, type StageTaxCell } from './plan-stages-vm.ts';
import { WHEN_LABEL, WHEN_OPTIONS } from './worksheet-vm.ts';

type TaxOn = Extract<PlanTaxVM, { kind: 'tax' }>;
type StagesOn = Extract<PlanStagesVM, { kind: 'stages' }>;

const lower = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
const capital = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export const PLAN_TWO_WAYS = {
  title: 'All now, or in stages',
  /** Over the family's lines, on the screen and on the slide. */
  heads: ['Metric', 'All now', 'In stages', 'Difference'],
  caption: 'All now, or in stages (₹ Lakh), as on the slide Cost and Tax Impact',
  investorsCaption: 'By investor (₹ Lakh): the tax if everything is sold now, as on Cost and Tax Impact, and the tax of each year in stages, as on What to Sell, and When',
  investor: 'Investor',
  /** A tax of gains at the slab rate, which have no figure: the word of What to Sell, and When (held to the slide's by a test). */
  slab: 'Slab rate',
  basisTitle: 'How the dates are set, and what is assumed',
  /** Which sales have a date set by the adviser, under the basis. */
  setLead: `${WHEN_LABEL}, as set in the plan.`,
  /** The sheet: the words of its first column for the two tables, and of its lines. */
  tables: { ways: 'All now, or in stages', stages: 'In stages, by date' },
  allInvestors: 'All investors',
  way: ['all now', 'in stages', 'difference'],
  sale: 'Sale, in stages',
  /** A purchase under the date it is sold on: "Purchase sold about 25 Mar 2027". */
  lot: (sold: string): string => `Purchase ${lower(sold)}`,
  /** Beside a cell the slide prints as a word because it has no figure. */
  printedAs: (word: string): string => `On the slide: ${word}`,
  sheetNote: 'The lines "All now, or in stages" give each figure as the slides print it, in ₹ Lakh: the lines of all investors and an investor\'s tax if everything is sold now as on Cost and Tax Impact, an investor\'s tax of each year in stages as on What to Sell, and When. The lines "In stages, by date" give what is behind them in rupees: each sale, what it sells on each date, every purchase sold on that date with its units and its term on that date, and the tax that falls to the sale in each financial year.',
} as const;

/** A line as printed: its cells, and the figure behind each in ₹ Lakh. A figure is null where there is none: it is not known, the side
 * has no figure of its kind, or the tax is of gains at the slab rate. An amount of nothing is the figure 0, whatever word prints it. */
export type TwoWaysLine = { key: string; total: boolean; cells: string[]; figures: Array<number | null> };

/**
 * The lines of the two ways as printed, for the slide, the screen and the sheet: each amount is the line's own, in hundredths of a
 * ₹ Lakh. A figure that is not known reads "NA": never "Nil", and never the mark of nothing. An amount of exactly nothing (the line
 * says which of its sides are: `nothing`) keeps the mark the table of the investors gives such an amount on the same slide: "Nil" on
 * a line of a tax, "-" on any other line; one that only rounds to nothing in the unit reads 0.00. What is sold, and taxed, in a year
 * in which that way sells nothing is nothing by its meaning and reads "-", as What to Sell, and When marks a year without a sale:
 * a later year if everything is sold now, and a year the stages sell nothing in. A side that has no figure of its kind is empty (the
 * part of the difference that is surcharge alone; the tax apart on gains that are at the slab rate if sold now). `fy`: the review's
 * financial year (the year everything falls in if sold now).
 */
export function twoWaysLines(compare: readonly StageCompareLine[], fy: number, w: PlanTaxWords = PLAN_TAX_WORDS): TwoWaysLine[] {
  const apart = (id: string): boolean => id === 'band' || id === 'turned';
  const laterYear = (id: string): boolean => /^(value|tax)-\d+$/.test(id) && Number(id.slice(id.indexOf('-') + 1)) !== fy;
  const ofTax = (id: string): boolean => apart(id) || id === 'tax' || /^tax-\d+$/.test(id);
  /** The years the stages sell nothing in: the value sold there is exactly nothing. */
  const idle = new Set(compare.filter((l) => /^value-\d+$/.test(l.id) && l.staged === 0 && l.nothing?.includes('staged') === true).map((l) => l.id.slice('value-'.length)));
  return compare.map((l): TwoWaysLine => {
    const of = (side: StageCompareSide, now = false): { cell: string; figure: number | null } => {
      const v = l[side];
      if (v === null) return { cell: apart(l.id) ? '' : w.unknown, figure: null };
      const unsold = (now && laterYear(l.id)) || (side === 'staged' && /^tax-\d+$/.test(l.id) && idle.has(l.id.slice('tax-'.length)));
      const mark = v !== 0 ? null : unsold ? w.none : l.nothing?.includes(side) ? (ofTax(l.id) ? w.nil : w.none) : null;
      return { cell: mark ?? formatIndian(v / 100), figure: v / 100 };
    };
    const three = [of('allNow', true), of('staged'), of('difference')];
    return { key: l.id, total: l.id === 'tax', cells: [l.label, ...three.map((x) => x.cell)], figures: three.map((x) => x.figure) };
  });
}

export type PlanTwoWays = {
  /** The family's lines: the second table of Cost and Tax Impact, cell for cell. */
  lines: TwoWaysLine[];
  /** A family only (one investor: the lines above are his): the investors and, last, the total. `heads`: over the columns of the
   * screen's table; `lines`: the same figures named as the lines above are ("Tax 2026-27: in stages"), for the sheet. */
  investors: { heads: string[]; lines: string[]; rows: TwoWaysLine[] } | null;
  /** The basis: the dates and how they are set, the value of a unit used for every date, what is assumed of a later year; the slide's
   * paragraph on the tax; and, where the adviser has set the date of a sale, which sales. */
  notes: Array<{ id: string; lead: string; text: string }>;
};

/** The investor of a line of What to Sell, and When that stands over several sales: of the sale that follows it. */
function clientOf(s: StagesOn, row: StageRow): ClientId | null | undefined {
  const next = s.rows.slice(s.rows.indexOf(row) + 1).find((r) => r.kind === 'sale');
  return next ? s.engine.sales.find((x) => x.holdingId === next.key)?.clientId : undefined;
}

/** A tax of a year as What to Sell, and When prints it. Nothing sold in the year and a tax of nothing are the figure 0. */
const yearCell = (c: StageTaxCell): { cell: string; figure: number | null } => (typeof c === 'number' ? { cell: formatIndian(c / 100), figure: c / 100 }
  : c === 'nil' ? { cell: PLAN_TAX_WORDS.nil, figure: 0 } : c === 'none' ? { cell: PLAN_TAX_WORDS.none, figure: 0 }
    : { cell: c === 'slab' ? PLAN_TWO_WAYS.slab : PLAN_TAX_WORDS.unknown, figure: null });

function investorsOf(tax: TaxOn, s: StagesOn): PlanTwoWays['investors'] {
  const own = s.rows.filter((r) => r.kind === 'investor'), total = s.rows.find((r) => r.kind === 'total');
  if (own.length === 0) return null;
  const lines = planTaxLines(tax, PLAN_TAX_WORDS), printed = planTaxPrinted(tax), last = PLAN_TAX.heads.length - 1;
  /** The tax with surcharge and cess of selling everything now, as Cost and Tax Impact prints it in its line `i`. */
  const now = (i: number): { cell: string; figure: number | null } => {
    if (i < 0) return { cell: PLAN_TAX_WORDS.unknown, figure: null };
    const cell = lines[i]!.cells[last]!, c = printed[i]!.at.taxTotal;
    return { cell, figure: c === null || cell === PLAN_TAX_WORDS.unknown ? null : c / 100 };
  };
  /** CR-0088: every sale of the investor is known and every gain of it is at the slab rate, so the "NA" of the tax if sold now and the "Slab rate" of the years are one tax. */
  const slabOnly = (id: ClientId | null | undefined): boolean => {
    const c = s.engine.allNow.clients.find((x) => x.clientId === id), pools = c?.setOff?.pools.filter((q) => q.gross >= 0.005) ?? [];
    const known = !!c && c.slabGain !== null && c.leftOutValue < 0.005 && c.sales.every((x) => x.leftOut === null);
    return known && pools.length > 0 && pools.every((q) => q.rate === null && q.rateMissing === null);
  };
  const line = (key: string, isTotal: boolean, label: string, at: number, r: StageRow, slab = false): TwoWaysLine => {
    const sold = now(at), cells = [slab && sold.cell === PLAN_TAX_WORDS.unknown && r.tax.includes('slab') ? { cell: PLAN_TWO_WAYS.slab, figure: null } : sold, ...r.tax.map(yearCell)];
    return { key, total: isTotal, cells: [label, ...cells.map((x) => x.cell)], figures: cells.map((x) => x.figure) };
  };
  const rows = own.map((r): TwoWaysLine => {
    const id = clientOf(s, r), ref = id === undefined ? undefined : tax.investors.find((x) => x.clientId === id);
    return line(r.key, false, ref?.label ?? r.name, ref ? lines.findIndex((l) => l.key === ref.key) : -1, r, slabOnly(id));
  });
  if (total) rows.push(line('total', true, total.name, lines.findIndex((l) => l.total), total));
  return {
    heads: [PLAN_TWO_WAYS.investor, `${PLAN_TWO_WAYS.heads[1]}: ${PLAN_TAX.heads[last]}`, ...s.years.map((y) => `${PLAN_TWO_WAYS.heads[2]}: ${y.label}`)],
    lines: [`${PLAN_TAX.heads[last]}: ${PLAN_TWO_WAYS.way[0]}`, ...s.years.map((y) => `${y.label}: ${PLAN_TWO_WAYS.way[1]}`)], rows,
  };
}

/** The words of "When to sell" for a date the adviser has set. */
const whenWord = (when: string): string => WHEN_OPTIONS.find((o) => o.value === when)?.label ?? when;

/** Which sales have their date set in the plan, under the word set; null: none has. A fund is named once a word, with its investors
 * where several investors sell it; at most five funds a word, then how many more. */
function setInPlan(s: StagesOn, investor: (id: ClientId | null) => string): string | null {
  const sales = s.engine.sales, set = sales.filter((x) => x.when !== null);
  if (set.length === 0) return null;
  const shared = (name: string): boolean => new Set(sales.filter((x) => x.name === name).map((x) => x.clientId)).size > 1;
  return WHEN_OPTIONS.flatMap((o) => {
    const own = set.filter((x) => x.when === o.value);
    if (own.length === 0) return [];
    const names = [...new Set(own.map((x) => x.name))].map((n) => (shared(n) ? `${n} (${[...new Set(own.filter((x) => x.name === n).map((x) => investor(x.clientId)))].join(', ')})` : n));
    const more = names.length - 5;
    return [`${o.label}: ${names.slice(0, 5).join('; ')}${more > 0 ? ` and ${more} more` : ''}.`];
  }).join(' ');
}

const investorOf = (tax: TaxOn, s: StagesOn) => (id: ClientId | null): string => tax.investors.find((x) => x.clientId === id)?.label ?? s.engine.clients.find((c) => c.clientId === id)?.clientLabel ?? '';

let kept: { tax: PlanTaxVM; stages: PlanStagesVM; out: PlanTwoWays } | null = null;

/** The two ways for the screen and the sheet; null where no sale has a later date, or the plan's tax or its stages have no figure. The last result is kept. */
export function planTwoWays(tax: PlanTaxVM | null | undefined, stages: PlanStagesVM | null | undefined): PlanTwoWays | null {
  if (!tax || tax.kind !== 'tax' || !stages || stages.kind !== 'stages' || stages.onlyTicked !== null) return null;
  if (kept && kept.tax === tax && kept.stages === stages) return kept.out;
  const set = setInPlan(stages, investorOf(tax, stages));
  // D548: said once in the block and once on the sheet, in the plan's own paragraph on the surcharge, as on the slide (C-39)
  const once = tax.paragraphs.some((p) => p.text.includes(NO_MARGINAL_RELIEF));
  const out: PlanTwoWays = {
    lines: twoWaysLines(stages.compare, stages.engine.fy), investors: investorsOf(tax, stages),
    // the block and the sheet show the value of a unit, so they keep that slide's line on it, which Cost and Tax Impact leaves out (stagesAlone)
    notes: [...stagesAlone(stages, true).map((p) => (once ? { ...p, text: p.text.replace(` ${NO_MARGINAL_RELIEF}`, () => '') } : p)), ...(set === null ? [] : [{ id: 'set', lead: PLAN_TWO_WAYS.setLead, text: set }])],
  };
  kept = { tax, stages, out };
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Behind the lines, for the sheet: every sale by date, with its purchases

/** A purchase, or the part of one, sold on a date: its units and its term on that date. Units null: the sale is worked on value. */
export type TwoWaysLot = { boughtOn: DayNumber; units: number | null; unitCost: number | null; unitValue: number | null; cost: number | null; value: number; gain: number | null; termText: string; cls: string | null; old: boolean };
/** What one holding sells on one date. `sold`: "Sold from 6 May 2027", as What to Sell, and When names the date. */
export type TwoWaysPart = { sold: string; units: number | null; value: number; gain: number | null; note: string; lots: TwoWaysLot[] };
/** One holding the plan sells. */
export type TwoWaysSale = {
  key: string; investor: string; name: string;
  /** The units the plan sells, less those in a lock-in; the value of one unit; the value and the gain of its parts. Null: not on file, or not known. */
  units: number | null; unitValue: number | null; value: number; gain: number | null;
  /** Why it goes when it goes, as What to Sell, and When says it in its line; before it the word of "When to sell" where the adviser has set it. */
  note: string;
  /** In the order of their dates; none for a sale wholly in its lock-in. */
  parts: TwoWaysPart[];
  /** The tax that falls to it in each financial year in which units of it are sold, rupees (null: not known, or its gains are at the slab rate). */
  taxes: Array<{ label: string; tax: number | null; note: string }>;
};

/** The sales of the plan by date, in the order of What to Sell, and When. `tax`: for the investors' names as Cost and Tax Impact has them. */
export function planTwoWaysSales(tax: TaxOn, s: StagesOn): TwoWaysSale[] {
  const investor = investorOf(tax, s);
  return s.rows.filter((r) => r.kind === 'sale').flatMap((r): TwoWaysSale[] => {
    const x = s.engine.sales.find((y) => y.holdingId === r.key);
    if (!x) return [];
    return [{
      key: r.key, investor: investor(x.clientId), name: x.name, units: x.units, unitValue: x.perUnit, value: x.value, gain: x.gain,
      note: capital([x.when === null ? '' : `${WHEN_LABEL}: ${whenWord(x.when)}`, r.timing].filter((t) => t !== '').join('; ')),
      parts: x.parts.map((p): TwoWaysPart => ({
        sold: `Sold ${lower(s.dates.find((d) => d.key === p.key)?.label ?? p.key)}`, units: p.units, value: p.value, gain: p.gain,
        note: p.longFrom === null ? '' : `The units that waited for this date are long term from ${formatDay(p.longFrom)}`,
        lots: p.lots.map((l): TwoWaysLot => ({ boughtOn: l.day, units: x.inUnits ? l.units : null, unitCost: l.unitCost, unitValue: l.unitValue, cost: l.cost, value: l.value, gain: l.gain, termText: PLAN_TAX_DETAIL.term[l.term], cls: l.cls, old: l.grandfathered })),
      })),
      taxes: x.taxes.map((t) => {
        const j = s.years.findIndex((y) => y.fy === t.fy);
        // V-290: where the slide says "Slab rate" for the sale in that year, its tax is not known: no figure, never a zero
        const slab = r.tax[j] === 'slab';
        return {
          label: s.years[j]?.label ?? String(t.fy), tax: slab ? null : t.tax,
          note: [slab ? PLAN_TWO_WAYS.printedAs(PLAN_TWO_WAYS.slab) : t.tax === null ? PLAN_TWO_WAYS.printedAs(PLAN_TAX_WORDS.unknown) : '', t.slabGain > 0 ? `Gains at the slab rate before losses, in no tax figure: ₹${formatIndian(t.slabGain)}` : ''].filter((n) => n !== '').join('; '),
        };
      }),
    }];
  });
}
