// CR-0066: the tax of the rebalancing plan in full, for the block "Tax of this plan" of section 6 and for the workbook's sheet
// "Tax of the plan": the table the slide Cost and Tax Impact prints, and behind it every sale with the units sold and the
// lots they are taken from, the set-off of each investor and what is left out. One source for all three readers: the slide's
// view-model (views/plan-tax-vm.ts) and the engine's result it carries (engine/tax/plan-tax.ts). Nothing here works a gain or
// a tax: a figure is the engine's, placed in a line. The owner, 30 Dec 2026: the analyst plans in amounts, and "the back
// calculation and taxation sheet should show the units accordingly".

import type { ClientId } from '../model/ids.ts';
import type { DayNumber, Value } from '../model/value.ts';
import { formatDay } from '../engine/dates.ts';
import type { LotBucket } from '../engine/tax/lots.ts';
import { planSaleSold, type PlanSale, type PlanTaxClient } from '../engine/tax/plan-tax.ts';
import { displayRounded, formatIndian } from './format.ts';
import { PLAN_TAX, planLeftOutWhy, planMoney, planRate, planSaleNoUnit, type PlanTaxRow, type PlanTaxVM } from './plan-tax-vm.ts';
import { FROM_REPORT, type TaxChoice } from './tax-vm.ts';

type TaxOn = Extract<PlanTaxVM, { kind: 'tax' }>;

export const PLAN_TAX_DETAIL = {
  /** The block of section 6 and the sheet of the workbook. */
  title: 'Tax of this plan',
  sheet: 'Tax of the plan',
  unit: 'Amounts in ₹ Lakh, as on the slide Cost and Tax Impact',
  tableCaption: 'Tax on the sales of the plan, by investor (₹ Lakh)',
  basisTitle: 'How the estimate is made and what it leaves out',
  salesTitle: 'Sale by sale: the units sold and the purchases they are taken from',
  salesHeads: ['Investor', 'Fund', 'Bought on', 'Units', 'Cost a unit (₹)', 'Value a unit (₹)', 'Cost (₹)', 'Value (₹)', 'Gain (₹)', 'Term', 'Tax class'],
  sale: 'Sale',
  /** A sale's long- or short-term part in one tax class: the rows the investor's gains and losses add up from. */
  part: { long: 'Sale: the long-term part', short: 'Sale: the short-term part' },
  whole: 'The whole holding is sold.',
  lot: 'Purchase taken',
  /** D539: the units of a sale still inside their lock-in, which are no part of the sale: on a line of their own, and each such purchase. */
  locked: 'In lock-in: not sold, in no figure',
  lotLocked: 'Purchase in lock-in',
  onUnits: 'Worked on units',
  /** CR-0074: the same where the units of one purchase are the rest of the units on file. */
  onUnitsRest: `Worked on units; one purchase has no price on file: ${PLAN_TAX.unitsRest}`,
  /** A sale on units whose amount comes to no unit. */
  noUnit: 'Worked on units: the amount comes to no unit, so nothing is sold',
  /** With the reason of the sale (PLAN_TAX.valueWhy), as the slide gives it. */
  onValue: 'Worked on value',
  leftOut: 'Not in the gains and the tax',
  term: { long: 'Long term', short: 'Short term', locked: 'In lock-in: in no figure', unknown: 'No holding period on file: in no figure' } satisfies Record<LotBucket, string>,
  old: 'Bought before 1 Feb 2018: on actual cost',
  /** D469: the rate an analyst may enter for an investor and the tax year, in place of the band the plan's gains reach. */
  surchargeHead: 'Surcharge rate, if known (%)',
  /** The same field beside the slab rate in section 7. */
  surchargeHead7: 'Surcharge rate for the tax of the rebalancing plan, if known',
  surchargeHelp: 'Leave empty to take the surcharge by the size of the plan\'s own gains. A rate entered here is used instead, never above the cap on capital gains.',
  /** D508: with gains already realised this year in the capital gains report. */
  surchargeHelpReport: 'Leave empty to take the surcharge by the size of the plan\'s own gains and of those already realised this year, as in the capital gains report. A rate entered here is used instead, never above the cap on capital gains.',
  /** CR-0069: the line under "Losses set off", only where an investor has such a loss; `investorLines` are the lines every investor has. */
  realisedUsedLine: 'Of these, losses already realised this year',
  investorLines: {
    redeemed: PLAN_TAX.heads[1], ltGains: PLAN_TAX.heads[2], stGains: PLAN_TAX.heads[3], lossUsed: PLAN_TAX.heads[4], lossUnused: 'Losses not set off',
    exemptionUsed: PLAN_TAX.heads[5], slabGain: PLAN_TAX.heads[6], tax: PLAN_TAX.heads[7], surcharge: 'Surcharge', cess: 'Cess', extra: PLAN_TAX.heads[8], taxTotal: PLAN_TAX.heads[9],
  },
} as const;

// ---------------------------------------------------------------------------------------------------------------
// The table of the slide, as printed (one function for the slide, the screen and the sheet)

const MONEY = ['redeemed', 'ltGains', 'stGains', 'lossUsed', 'exemptionUsed', 'slabGain', 'tax', 'extra', 'taxTotal'] as const;
export type PlanTaxMoney = typeof MONEY[number];
export const PLAN_TAX_MONEY: readonly PlanTaxMoney[] = MONEY;
/** A row's amounts as printed, in hundredths of a ₹ Lakh; null: not known. */
export type PlanTaxPrinted = { row: PlanTaxRow; at: Record<PlanTaxMoney, number | null> };

/** A figure of the table, in hundredths of a ₹ Lakh: as it is (`x`, not rounded) and as the deck rounds it (`r`); `fixed`: an
 * amount of exactly nothing, which keeps its mark. */
type Cell = { x: number; r: number; fixed: boolean };
/** How far a printed figure stands from the figure itself, in millionths of a hundredth: whole numbers, so that sums compare exactly. */
const far = (p: number, x: number): number => Math.round(Math.abs(p - x) * 1e6);
/** Whether a cell may move by `a` hundredths: never an amount of nothing, never across nothing (a gain does not print as a loss). */
const may = (c: Cell, a: number): boolean => a === 0 || (!c.fixed && (c.r + a) * c.x >= 0);

/**
 * The rows that give or take ONE hundredth each so that a column adds up to its total as printed: those that come nearest to their
 * own figure by it (the rows nearest to rounding the other way), and of rows alike the first. Null: not that many rows can move.
 */
function takers(cells: readonly Cell[], miss: number): number[] | null {
  const a = Math.sign(miss);
  const order = cells.map((c, i) => ({ i, c })).filter((q) => may(q.c, a)).map((q) => ({ i: q.i, d: far(q.c.r + a, q.c.x) - far(q.c.r, q.c.x) })).sort((p, q) => p.d - q.d || p.i - q.i);
  return order.length < Math.abs(miss) ? null : order.slice(0, Math.abs(miss)).map((q) => q.i);
}

/**
 * The same for the tax before, and the tax with, surcharge and cess, taken together: "Surcharge and cess" is printed as the one less
 * the other, so the two columns choose their rows together, such that this difference too stays within `slack` hundredths of its
 * own rounded figure and never falls below nothing. Of all such choices: the one that leaves the three printed figures of the rows
 * nearest to the figures themselves, and of rows alike the first. Null: there is no such choice.
 */
function takersOfTwo(tax: readonly Cell[], all: readonly Cell[], extra: readonly Cell[], missTax: number, missAll: number, slack: number): { tax: number[]; all: number[] } | null {
  const n = tax.length, a = Math.sign(missTax), b = Math.sign(missAll), kt = Math.abs(missTax), ka = Math.abs(missAll);
  // a row takes a hundredth of both columns, of the tax alone, of the total alone, or of neither: in this order rows alike are served
  const WAYS = [[1, 1], [1, 0], [0, 1], [0, 0]] as const;
  const cost = (i: number, [u, v]: readonly [number, number]): number => {
    const t = tax[i]!, w = all[i]!, e = extra[i]!;
    if (!may(t, u * a) || !may(w, v * b)) return Infinity;
    const pe = w.r + v * b - t.r - u * a;
    if (Math.abs(pe - e.r) > slack || pe * e.x < 0 || (e.fixed && pe !== 0)) return Infinity;
    return far(t.r + u * a, t.x) + far(w.r + v * b, w.x) + far(pe, e.x);
  };
  // best[i][j][k]: the least distance over the rows from i on, with j hundredths of the tax and k of the total still to place
  const best: number[][][] = Array.from({ length: n + 1 }, () => Array.from({ length: kt + 1 }, () => new Array<number>(ka + 1).fill(Infinity)));
  best[n]![0]![0] = 0;
  for (let i = n - 1; i >= 0; i--) for (let j = 0; j <= kt; j++) for (let k = 0; k <= ka; k++) {
    for (const way of WAYS) if (way[0] <= j && way[1] <= k) best[i]![j]![k] = Math.min(best[i]![j]![k]!, cost(i, way) + best[i + 1]![j - way[0]]![k - way[1]]!);
  }
  if (!Number.isFinite(best[0]![kt]![ka]!)) return null;
  const out = { tax: [] as number[], all: [] as number[] };
  for (let i = 0, j = kt, k = ka; i < n; i++) {
    const way = WAYS.find((x) => x[0] <= j && x[1] <= k && cost(i, x) + best[i + 1]![j - x[0]]![k - x[1]]! === best[i]![j]![k])!;
    if (way[0] === 1) out.tax.push(i);
    if (way[1] === 1) out.all.push(i);
    j -= way[0]; k -= way[1];
  }
  return out;
}

/**
 * A column of amounts (in rupees) as this table prints it, in hundredths of a ₹ Lakh, adding up to its printed `total`: each amount
 * rounded by itself, and what the roundings miss of the total given or taken ONE hundredth a row by the rows nearest to rounding the
 * other way (`takers`). The rule of the table's own columns (planTaxPrinted), for a reader that prints the same investors on another
 * slide: What to Sell, and When (views/plan-stages-vm.ts), so that an investor reads one figure on both. Null: more hundredths are
 * missed than there are rows to give or take one each.
 */
export function planTaxColumn(rupees: readonly number[], total: number): number[] | null {
  const cells = rupees.map((v): Cell => ({ x: v / 1000, r: Math.round(displayRounded(v / 1e5) * 100), fixed: Math.abs(v) < 0.005 }));
  const out = cells.map((c) => c.r), miss = total - out.reduce((a, r) => a + r, 0);
  const to = miss === 0 ? [] : takers(cells, miss);
  if (to === null) return null;
  for (const i of to) out[i] = (out[i] as number) + Math.sign(miss);
  return out;
}

/**
 * The amounts as the table prints them: each the view-model's own figure in ₹ Lakh, rounded as the deck rounds. The table adds up
 * as printed, and no investor's figure stands more than one hundredth from its own rounded figure: where the investors' rounded
 * figures miss their total, the total keeps its own figure and the miss is SPREAD, one hundredth a row, over the rows nearest to
 * rounding the other way (never the whole miss on one row: a family of alike investors would show one of them a wrong figure).
 * "Surcharge and cess" is the printed tax with them less the printed tax before them, and those two columns are spread together
 * so that it, too, stays within a hundredth of its own figure. A column with a figure not known, or with a miss larger than
 * rounding explains (half a hundredth a row), is left as it is.
 */
export function planTaxPrinted(vm: Pick<TaxOn, 'rows' | 'all'>): PlanTaxPrinted[] {
  const cents = (v: number | null): number | null => (v === null ? null : Math.round(displayRounded(v / 1e5) * 100));
  const of = (row: PlanTaxRow): PlanTaxPrinted => ({ row, at: Object.fromEntries(MONEY.map((k) => [k, cents(row[k])])) as Record<PlanTaxMoney, number | null> });
  const rows = vm.rows.map(of), total = vm.all.total ? of(vm.all) : null;
  if (total) {
    const cell = (r: PlanTaxPrinted, k: PlanTaxMoney): Cell => ({ x: (r.row[k] as number) / 1000, r: r.at[k] as number, fixed: Math.abs(r.row[k] as number) < 0.005 });
    // the hundredths the rounded rows miss their total by: 0 where a figure is not known and where it is more than rounding explains
    const missOf = (k: PlanTaxMoney, own: readonly PlanTaxPrinted[]): number => {
      const sum = total.at[k];
      if (sum === null || own.length === 0 || own.some((r) => r.at[k] === null)) return 0;
      const miss = sum - own.reduce((a, r) => a + (r.at[k] as number), 0);
      return Math.abs(miss) > Math.ceil(own.length / 2) ? 0 : miss;
    };
    const give = (k: PlanTaxMoney, own: readonly PlanTaxPrinted[], to: readonly number[] | null, miss: number): void => { for (const i of to ?? []) own[i]!.at[k] = (own[i]!.at[k] as number) + Math.sign(miss); };
    const one = (k: PlanTaxMoney, own: readonly PlanTaxPrinted[], miss: number): void => { if (miss !== 0) give(k, own, takers(own.map((r) => cell(r, k)), miss), miss); };
    for (const k of MONEY) if (k !== 'tax' && k !== 'extra' && k !== 'taxTotal') one(k, rows, missOf(k, rows));
    // an investor whose every gain is at the slab rate has no tax figure and adds none to the total
    const own = rows.filter((r) => !r.row.noRate);
    const missTax = missOf('tax', own), missAll = missOf('taxTotal', own);
    if (missTax !== 0 || missAll !== 0) {
      const known = own.every((r) => r.at.tax !== null && r.at.taxTotal !== null && r.at.extra !== null);
      let two: ReturnType<typeof takersOfTwo> = null;
      if (known) for (const slack of [1, 2, 3]) if ((two = takersOfTwo(own.map((r) => cell(r, 'tax')), own.map((r) => cell(r, 'taxTotal')), own.map((r) => cell(r, 'extra')), missTax, missAll, slack))) break;
      if (two) { give('tax', own, two.tax, missTax); give('taxTotal', own, two.all, missAll); }
      else { one('tax', own, missTax); one('taxTotal', own, missAll); }
    }
  }
  const all = total ? [...rows, total] : rows;
  for (const r of all) if (r.at.tax !== null && r.at.taxTotal !== null) r.at.extra = r.at.taxTotal - r.at.tax;
  return all;
}

/** How a reader says an amount not known, an amount of nothing and a tax of nothing. */
export type PlanTaxWords = { unknown: string; none: string; nil: string };
/** The words of the slide (exports/pptx: DECK_EMPTY and C39_NIL, held together by a test), which the screen prints too. */
export const PLAN_TAX_WORDS: PlanTaxWords = { unknown: 'NA', none: '-', nil: 'Nil' };
export type PlanTaxLine = { key: string; total: boolean; cells: string[] };

/** The table's lines, in ₹ Lakh: the investor, then the nine amounts in the order of PLAN_TAX.heads. */
export function planTaxLines(vm: TaxOn, w: PlanTaxWords): PlanTaxLine[] {
  const said = (c: number): string => formatIndian(c / 100);
  // an amount of exactly nothing has its word; one that only rounds to nothing prints as 0.00
  const nothing = (v: number | null): boolean => v !== null && Math.abs(v) < 0.005;
  const amount = (c: number | null, v: number | null): string => (c === null ? w.unknown : c === 0 && nothing(v) ? w.none : said(c));
  // every gain at the slab rate: the tax is not known here (its own column and the text say why), never the mark of nothing
  const tax = (c: number | null, v: number | null, r: PlanTaxRow): string => (r.noRate ? w.unknown : c === null ? w.unknown : c === 0 && nothing(v) ? w.nil : said(c));
  return planTaxPrinted(vm).map(({ row: r, at }): PlanTaxLine => ({
    key: r.key, total: r.total,
    cells: [r.label, amount(at.redeemed, r.redeemed), amount(at.ltGains, r.ltGains), amount(at.stGains, r.stGains), amount(at.lossUsed, r.lossUsed), amount(at.exemptionUsed, r.exemptionUsed), amount(at.slabGain, r.slabGain),
      tax(at.tax, r.tax, r), tax(at.extra, r.extra, r), tax(at.taxTotal, r.taxTotal, r)],
  }));
}

// ---------------------------------------------------------------------------------------------------------------
// Behind the table: the sales with their lots, and each investor's ladder

/** A purchase lot a sale takes, or the part of one. */
export type PlanTaxLotLine = {
  boughtOn: DayNumber; boughtOnText: string;
  /** Units taken; null where the sale is worked on value (the sale's line says why). */
  units: number | null;
  /** The lot's own cost and value of one unit, rupees; null where worked on value, the cost also where it is not on file. */
  unitCost: number | null; unitValue: number | null;
  cost: number | null; value: number; gain: number | null;
  term: LotBucket; termText: string; cls: string | null;
  /** Which of the holding's tax records the lot is in (a holding split at 1 Apr 2023 has two). */
  record: number;
  /** Bought before 1 Feb 2018 in a class the grandfathering can cover: on actual cost. */
  old: boolean;
};

/**
 * The long- or short-term part of a sale in one of the holding's tax records: what the set-off takes as one gain or one loss. An
 * investor's long-term gains are these parts that close at a gain, added up; a part that closes at a loss stands under the losses.
 * The gain is not known where one purchase of the record has no cost on file (as the engine: the record then has no gain).
 */
export type PlanTaxPartLine = { term: 'long' | 'short'; termText: string; cls: string | null; units: number | null; value: number; gain: number | null };

/** One holding the plan sells from. */
export type PlanTaxSaleLine = {
  key: string; clientId: ClientId | null; investor: string; name: string;
  /** The units sold and the value of one unit, rupees; null where the holding has no units on file or the plan keeps it in rupees (a large unit). */
  units: number | null; unitValue: number | null;
  /** What is sold, rupees (D539): the amount the plan gives, less the units still inside a lock-in (`locked`), as the slides count it.
   * `whole`: the whole holding is sold, none of it in a lock-in. */
  value: number; whole: boolean;
  /** The units the plan names that are still inside their lock-in: not sold, in no figure, and no part of `units` and `value`. Null: none. */
  locked: { units: number | null; value: number } | null;
  way: 'units' | 'value' | 'left-out';
  /** How the sale is worked, or why it is in no figure. */
  wayText: string;
  /** The long- and short-term gain of the sale; null where not known (a lot with no cost, or a sale left out). */
  ltGain: number | null; stGain: number | null;
  /** The two together: the gain of the sale that is in the figures; null where either is not known. */
  gain: number | null;
  /** The value of the units the plan names that are in no figure: in lock-in (`locked`), or with no holding period on file. */
  outside: number;
  parts: PlanTaxPartLine[];
  lots: PlanTaxLotLine[];
};

/** A line of an investor's ladder: an amount in rupees (null: not known) and, for surcharge and cess, the rate. */
export type PlanTaxLadderLine = { id: keyof typeof PLAN_TAX_DETAIL.investorLines | 'realisedUsed' | 'locked'; label: string; amount: number | null; rate: number | null; note: string;
  /** The same figure as the slide's table prints it, in ₹ Lakh; null where the slide has no such column or the figure is not known. */
  printed: number | null };
/** A gain pool of an investor after the set-off: the class and the term, the gains before losses, what is left to tax and the rate. */
export type PlanTaxPoolLine = { cls: string; term: 'Long term' | 'Short term'; gains: number; left: number | null; rate: number | null; rateText: string };
export type PlanTaxInvestor = { key: string; clientKey: string | null; label: string; total: boolean;
  /** D469: the surcharge rate entered and the rate applied, both fractions; null: none entered, no surcharge step. */
  entered: number | null; applied: number | null;
  /** D519: the surcharge rate the plan's own gains would bear with nothing entered (the band they reach, at most the cap), a fraction; null: no surcharge step. */
  own: number | null;
  /** CR-0069 (D508): that band counts gains already realised this tax year, from the capital gains report; absent: the plan's gains alone. */
  ownRealised?: true;
  lines: PlanTaxLadderLine[]; pools: PlanTaxPoolLine[] };

export type PlanTaxDetail = { sales: PlanTaxSaleLine[]; investors: PlanTaxInvestor[] };

const num = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);

const sum = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);
const realisedUsedOf = (c: PlanTaxClient): number => (c.setOff?.realisedLosses?.usedLt ?? 0) + (c.setOff?.realisedLosses?.usedSt ?? 0);

function partsOf(s: PlanSale): PlanTaxPartLine[] {
  const out: PlanTaxPartLine[] = [];
  for (const record of [...new Set(s.lots.map((l) => l.record))].sort((a, b) => a - b)) {
    const own = s.lots.filter((l) => l.record === record);
    const known = own.every((l) => l.gain !== null);
    for (const term of ['long', 'short'] as const) {
      const lots = own.filter((l) => l.term === term);
      if (lots.length === 0) continue;
      out.push({ term, termText: PLAN_TAX_DETAIL.term[term], cls: lots[0]!.cls, units: s.inUnits ? sum(lots.map((l) => l.units)) : null, value: sum(lots.map((l) => l.value)), gain: known ? sum(lots.map((l) => l.gain as number)) : null });
    }
  }
  return out;
}

/** Units as the file gives them, without the noise of adding them up (as engine/tax/plan-stages.ts, which leaves the same units out). */
const tidyUnits = (units: number): number => Math.round(units * 1e6) / 1e6;

function saleLine(s: PlanSale, i: number, investor: string): PlanTaxSaleLine {
  const way: PlanTaxSaleLine['way'] = s.leftOut !== null ? 'left-out' : s.inUnits ? 'units' : 'value';
  const lt = s.leftOut !== null ? null : s.lt.gain, st = s.leftOut !== null ? null : s.st.gain;
  // D539: the sale is what can be sold. The units still inside a lock-in stand apart: in units as the purchases have them, or, for a
  // sale worked on value, their value at the value of one unit
  const per = s.perUnit, inLock = s.lots.filter((l) => l.term === 'locked');
  const lockedUnits = s.inUnits ? tidyUnits(sum(inLock.map((l) => l.units))) : per === null ? 0 : tidyUnits(s.other.locked / per);
  const locked = s.other.locked > 0 ? { units: s.units === null ? null : lockedUnits, value: s.other.locked } : null;
  return {
    key: `s${i}`, clientId: s.clientId, investor, name: s.name, units: s.units === null || locked === null ? s.units : tidyUnits(s.units - lockedUnits), unitValue: s.perUnit,
    value: planSaleSold(s), whole: s.whole && locked === null, locked, way,
    wayText: s.leftOut !== null ? `${PLAN_TAX_DETAIL.leftOut}: ${planLeftOutWhy(s)}` : planSaleNoUnit(s) ? PLAN_TAX_DETAIL.noUnit : s.inUnits ? (s.unitsRest ? PLAN_TAX_DETAIL.onUnitsRest : PLAN_TAX_DETAIL.onUnits)
      : s.valueWhy === null ? PLAN_TAX_DETAIL.onValue : `${PLAN_TAX_DETAIL.onValue}: ${PLAN_TAX.valueWhy[s.valueWhy]}`,
    ltGain: lt, stGain: st, gain: lt === null || st === null ? null : lt + st, outside: s.other.value,
    parts: s.leftOut !== null ? [] : partsOf(s),
    lots: s.lots.map((l): PlanTaxLotLine => ({
      boughtOn: l.day, boughtOnText: formatDay(l.day), units: s.inUnits ? l.units : null, unitCost: l.unitCost, unitValue: l.unitValue,
      cost: l.cost, value: l.value, gain: l.gain, term: l.term, termText: PLAN_TAX_DETAIL.term[l.term], cls: l.cls, record: l.record, old: l.grandfathered,
    })),
  };
}

/** `realisedUsed` (CR-0069): the losses already realised this year among those set off; its line only where there is one. */
function ladder(c: Pick<PlanTaxClient, 'redeemed' | 'locked' | 'ltGains' | 'stGains' | 'lossUsed' | 'lossUnused' | 'exemptionUsed' | 'slabGain' | 'tax' | 'surcharge' | 'cess' | 'total'>,
  step: PlanTaxClient['step'], at: Record<PlanTaxMoney, number | null> | null, realisedUsed: number, usedFrom = ''): PlanTaxLadderLine[] {
  const L = PLAN_TAX_DETAIL.investorLines;
  const p = (k: PlanTaxMoney): number | null => (at === null || at[k] === null ? null : (at[k] as number) / 100);
  const s = num(c.surcharge), x = num(c.cess);
  const line = (id: keyof typeof L | 'realisedUsed', amount: number | null, printed: number | null, rate: number | null = null, note = ''): PlanTaxLadderLine => ({ id, label: id === 'realisedUsed' ? PLAN_TAX_DETAIL.realisedUsedLine : L[id], amount, rate, note, printed });
  return [
    line('redeemed', c.redeemed, p('redeemed')),
    // D539: the units the plan names that are still inside their lock-in, on a line of their own: no part of the value redeemed, and in no column of the slide
    ...(c.locked > 0 ? [{ id: 'locked' as const, label: PLAN_TAX_DETAIL.locked, amount: c.locked, rate: null, note: '', printed: null }] : []),
    line('ltGains', c.ltGains, p('ltGains')), line('stGains', c.stGains, p('stGains')),
    line('lossUsed', c.lossUsed, p('lossUsed')), ...(realisedUsed > 0.5 ? [line('realisedUsed', realisedUsed, null, null, FROM_REPORT)] : []), line('lossUnused', c.lossUnused, null),
    line('exemptionUsed', c.exemptionUsed, p('exemptionUsed'), null, usedFrom), line('slabGain', c.slabGain, p('slabGain')),
    line('tax', num(c.tax), p('tax')),
    line('surcharge', s, null, step?.rate ?? null, step === null ? '' : step.entered !== null ? (step.entered > step.rate ? `${planRate(step.entered)} entered, held to the ${planRate(step.cap)} cap on capital gains` : 'the rate entered') : step.realised !== undefined ? `by the size of these gains and of ${planMoney(step.realised.gain)} already realised this year, other income taken as nil` : 'by the size of these gains alone, other income taken as nil'),
    line('cess', x, null, step?.cessRate ?? null, step === null ? '' : 'on tax and surcharge'),
    line('extra', s === null || x === null ? null : s + x, p('extra')),
    line('taxTotal', num(c.total), p('taxTotal')),
  ];
}

const KEPT = new WeakMap<TaxOn, PlanTaxDetail>();
/** Every sale with its lots, and each investor's ladder with the total: what stands behind the slide's table. Read once a view-model:
 * the block of section 6 asks at every draw, and the view-model is the same object until the plan or an entry changes. */
export function planTaxDetail(vm: TaxOn): PlanTaxDetail {
  let d = KEPT.get(vm);
  if (!d) KEPT.set(vm, d = detailOf(vm));
  return d;
}

function detailOf(vm: TaxOn): PlanTaxDetail {
  const t = vm.engine;
  const labelOf = (id: ClientId | null): string => vm.investors.find((x) => x.clientId === id)?.label ?? '';
  const printed = planTaxPrinted(vm);
  const investors: PlanTaxInvestor[] = vm.investors.map((who): PlanTaxInvestor => {
    const c = t.clients.find((x) => x.clientId === who.clientId) as PlanTaxClient;
    const pools = (c.setOff?.pools ?? []).map((q): PlanTaxPoolLine => ({
      cls: q.cls, term: q.term === 'LT' ? 'Long term' : 'Short term', gains: q.gross, left: q.left, rate: q.rate,
      rateText: q.rate !== null ? planRate(q.rate) : q.rateMissing !== null ? 'no rate on record' : 'slab rate',
    }));
    return { key: who.key, clientKey: who.clientKey, label: who.label, total: false, entered: c.step === null ? null : c.step.entered, applied: c.step === null ? null : c.step.rate, own: ownRate(c.step), ...(c.step?.realised !== undefined ? { ownRealised: true } : {}),
      lines: ladder(c, c.step, printed.find((x) => x.row.key === who.key)?.at ?? null, realisedUsedOf(c), who.usedFrom), pools };
  });
  if (vm.all.total) investors.push({ key: vm.all.key, clientKey: null, label: vm.all.label, total: true, entered: null, applied: null, own: null, lines: ladder(t.family, null, printed.find((x) => x.row.total)?.at ?? null, sum(t.clients.map(realisedUsedOf))), pools: [] });
  // the sales in the investors' order, each investor's in the plan's
  const order = new Map(vm.investors.map((x, i) => [x.clientId, i] as const));
  const sales = t.sales.map((s, i) => ({ s, i })).sort((a, b) => (order.get(a.s.clientId) ?? 1e9) - (order.get(b.s.clientId) ?? 1e9) || a.i - b.i).map(({ s, i }) => saleLine(s, i, labelOf(s.clientId)));
  return { sales, investors };
}

// ---------------------------------------------------------------------------------------------------------------
// D469: the surcharge rate an analyst enters for an investor and the tax year

/** The typed rate: a number from 0 to 100, commas, spaces and a trailing % dropped; a blank or anything else clears the entry (null), as section 7's fields. */
export function readSurcharge(raw: string): number | null {
  const v = String(raw ?? '').replace(/[,\s]/g, '').replace(/%$/, '');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(v)) return null;
  const n = Number(v);
  return n >= 0 && n <= 100 ? n : null;
}

/** The analyst's choices with one investor's surcharge rate set or cleared; with none left the choices are as they were before any was entered. */
export function withSurcharge(choice: TaxChoice, key: string, value: number | null): TaxChoice {
  const { [key]: _old, ...rest } = choice.surcharge ?? {};
  const next = value === null ? rest : { ...rest, [key]: value };
  const { surcharge: _was, ...bare } = choice;
  return Object.keys(next).length === 0 ? bare : { ...bare, surcharge: next };
}

// ---------------------------------------------------------------------------------------------------------------
// D519: a rate entered below the one the gains of the plan reach on their own

/** The surcharge rate the plan's own gains would bear with nothing entered: the band they reach, at most the cap on capital gains. */
function ownRate(step: PlanTaxClient['step']): number | null {
  return step === null ? null : Math.min(step.bandRate, step.cap);
}

/** D519: what the screen says beside an investor's surcharge box where the rate entered is below the one the gains of the plan reach
 * on their own (other income as a rule adds to them, so the tax is then likely to be understated). '' where nothing is entered, where
 * the entry is equal or above (a rate above the cap is held to it), and where the band is not known. On the screen only (the block
 * of section 6 and section 7), never on the client's slide. CR-0069: with a capital gains report whose gains the band counts, it says so. */
export function surchargeBelow(who: Pick<PlanTaxInvestor, 'entered' | 'applied' | 'own' | 'ownRealised'>): string {
  if (who.entered === null || who.applied === null || who.own === null || who.applied >= who.own - 1e-9) return '';
  return `Below the ${planRate(who.own)} that the gains of this plan ${who.ownRealised ? 'and those already realised this year reach' : 'reach on their own'}: the tax may be higher.`;
}

/** The same by the key the analyst's entries go by, for section 7's boxes: only the investors it is true of. */
export function surchargeBelowOf(vm: PlanTaxVM | null): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!vm || vm.kind !== 'tax') return out;
  for (const who of planTaxDetail(vm).investors) {
    const said = surchargeBelow(who);
    if (said !== '' && who.clientKey !== null) out[who.clientKey] = said;
  }
  return out;
}
