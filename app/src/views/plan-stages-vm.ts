// CR-0067 (D465, D470, D471): the sales of the rebalancing plan in stages as the deck says them: the view-model of the slide What
// to Sell, and When (exports/pptx/components/C-32-plan-stages.ts), and the lines "All now" and "In stages" of Cost and Tax Impact
// (stageCompare). Every amount is the engine's (engine/tax/plan-stages.ts on section 7's lots): nothing here works out a gain or
// a tax. The slide has one unit: an amount is given in hundredths of a lakh of rupees, rounded as the deck rounds, and every
// column and every row adds up as printed (the rule of CR-0055): a total keeps its own figure, and what rounding leaves over
// stands on the largest line under it. The words are a client's; the app does the arithmetic and advises nothing.

import type { Review } from '../model/review.ts';
import type { IrrFileImport } from '../model/transactions.ts';
import type { ClientId, HoldingId } from '../model/ids.ts';
import type { DayNumber } from '../model/value.ts';
import type { HoldingChange, SaleWhen, ScenarioRow } from '../model/scenario.ts';
import { isMutualFundHolding } from '../engine/classify/mutual-fund.ts';
import { formatDay } from '../engine/dates.ts';
import { domBlockText, type BlockText } from '../data/refdata.ts';
import { planStages, stageDays, type PlanStages, type StageDate, type StagedSale } from '../engine/tax/plan-stages.ts';
import type { PlanLeftOutKind } from '../engine/tax/plan-tax.ts';
import { TAX_RULES_V1 } from '../engine/tax/rules.ts';
import { displayRounded, formatIndian } from './format.ts';
import type { PlanTaxVM } from './plan-tax-vm.ts';
import { taxAsOnOf, taxInputsOf, taxOfReview, type AifTable, type TaxChoice } from './tax-vm.ts';

const LAKH = 1e5;
/** How the sentence on the tax's basis opens (views/plan-tax-vm.ts actionsAlone). */
const BASIS = 'Basis: ';
const RUPEE = String.fromCharCode(0x20b9);

/** An amount as the slide prints it: hundredths of a lakh of rupees. */
export type Cents = number;
/** A tax on the slide: an amount; nil; nothing sold in the year; every gain at the slab rate; not known. */
export type StageTaxCell = Cents | 'nil' | 'none' | 'slab' | 'unknown';

/** A row of the slide's table: an investor's line over its sales (a family), one sale, or the total. */
export type StageRow = {
  key: string; kind: 'investor' | 'sale' | 'total'; name: string;
  /** The rows of the plan that sell the holding, for the reason the deck prints beside it. */
  rowIds: readonly string[];
  /** The review's value of one unit, rupees; null: no units on file, or a line of several funds. */
  nav: number | null;
  /** By date, in the order of `dates`; null: nothing is sold on it. Units null: not on file, or a line of several funds. */
  at: ReadonlyArray<{ units: number | null; value: Cents } | null>;
  units: number | null; value: Cents;
  /** Gain less loss; null: not known. */
  gain: Cents | null;
  /** By financial year, in the order of `years`. */
  tax: readonly StageTaxCell[];
  /** Why units go before they are long term, why the sale has no gain, what of it cannot be sold; empty: nothing to say. It follows the plan's own reason in a sentence, so it opens in lower case. */
  timing: string;
};

/** `basis`: how the tax is worked, in short, for a deck without Cost and Tax Impact (D460). */
export type StageParagraph = { id: 'tax' | 'left-out' | 'basis' | 'dates'; lead: string; text: string };

export const PLAN_STAGES = {
  title: 'What to Sell, and When',
  tableHead: 'UNITS TO SELL ON EACH DATE, BY FUND',
  tableHeadOnce: 'UNITS TO SELL, BY FUND',
  /** Over the text: several dates, one later date, or everything sold now. */
  textHead: { dates: 'WHAT THE DATES CHANGE', date: 'WHAT THE DATE CHANGES', now: 'THE TAX OF SELLING NOW' },
  heads: { name: 'Instrument', units: 'Units', value: 'Value', all: 'All dates', gain: 'Gain', why: 'Rationale' },
  /** The value of one unit: of funds, and where a sale is no mutual fund (a share, a bond). */
  oneUnit: { funds: 'NAV', any: 'NAV or price' },
  totalLabel: 'Total',
  locked: 'Every unit the plan sells is still inside its lock-in, so there is nothing to sell yet',
} as const;

export type PlanStagesVM =
  /** No slide: `reason` is the picker's. */
  | { kind: 'none'; reason: string }
  | {
    kind: 'stages';
    asOnText: string;
    /** The dates in use, with their words over the columns ("Now, 30 Sep 2026"). */
    dates: Array<StageDate & { label: string }>;
    /** The financial years with a sale, with the words over their tax ("Tax 2026-27"). */
    years: Array<{ fy: number; label: string }>;
    /** What the value of one unit is called (PLAN_STAGES.oneUnit). */
    oneUnit: string;
    rows: StageRow[];
    /** In the order they matter; only `dates` gives way where the slide has no room. */
    paragraphs: StageParagraph[];
    foot: string[];
    compare: StageCompareLine[];
    engine: PlanStages;
  };

const cents = (rupees: number): Cents => Math.round(displayRounded(rupees / LAKH) * 100);
/** "62.17 L" with the rupee sign: the unit of the slide. */
const lakh = (c: Cents): string => `${c < 0 ? '-' : ''}${RUPEE}${formatIndian(Math.abs(c) / 100)} L`;
const sum = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);
/** A financial year by its start year: "2026-27". */
export const stageYear = (fy: number): string => `${fy}-${String((fy + 1) % 100).padStart(2, '0')}`;
const list = (xs: readonly string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1] as string}`);
const orList = (xs: readonly string[]): string => `${xs.slice(0, -1).join(', ')}, or ${xs[xs.length - 1] as string}`;
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Rounded figures that miss their total by rounding alone: the miss stands on the largest of them (CR-0055). */
function settled(parts: readonly Cents[], total: Cents): Cents[] {
  const out = [...parts], miss = total - sum(out);
  if (miss !== 0 && out.length > 0) out[out.reduce((m, x, i) => (Math.abs(x) > Math.abs(out[m] as number) ? i : m), 0)]! += miss;
  return out;
}

/** A column as printed: the sales under their investors and the investors under the total. A figure not known is in no total. */
function column(values: ReadonlyArray<number | null>, group: readonly number[], groups: number, whole?: Cents): { sales: Array<Cents | null>; groups: Array<Cents | null>; total: Cents } {
  const own = Array.from({ length: groups }, (_, g) => values.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v !== null && group[x.i] === g));
  const total = whole ?? cents(sum(own.flat().map((x) => x.v)));
  const known = own.map((xs, g) => ({ xs, g })).filter((x) => x.xs.length > 0);
  const sales: Array<Cents | null> = values.map(() => null), by: Array<Cents | null> = own.map(() => null);
  const each = settled(known.map((x) => cents(sum(x.xs.map((y) => y.v)))), total);
  known.forEach(({ xs, g }, k) => {
    by[g] = each[k] as number;
    settled(xs.map((x) => cents(x.v)), each[k] as number).forEach((c, j) => { sales[xs[j]!.i] = c; });
  });
  return { sales, groups: by, total };
}

// ---------------------------------------------------------------------------------------------------------------
// The words

const WHY: Readonly<Record<PlanLeftOutKind, string>> = {
  'not-reconciled': 'purchases not on file, so no gain or tax',
  'no-record': 'purchases not on file, so no gain or tax',
  'no-tax-class': 'no tax class on file, so no gain or tax',
  'per-security': 'taxed by its own rules, not in these figures',
  'pass-through': 'taxed by its own rules, not in these figures',
  'fund-level': 'taxed by its own rules, not in these figures',
};

/** A sale the plan sets for March ("In March, once long term", D483) with units still short term then: they wait for the next year. */
const pastMarch = (s: StagedSale): boolean => s.when === 'march' && s.parts.some((p) => p.key === 'later');

/** Why units of a sale go before they are long term (D470), and what of it is not in the row. */
function timingOf(s: StagedSale, lastDay: string): string {
  const lots = s.parts.flatMap((p) => p.lots), whole = !lots.some((l) => l.term === 'long');
  const out: string[] = [];
  if (s.when !== null) out.push(pastMarch(s) ? 'set for March in the plan; units still short term then wait' : 'date set in the plan');
  if (s.early.includes('loss')) out.push(s.gain !== null && s.gain <= 0 ? 'at a loss, so it does not wait' : 'its units at a loss do not wait');
  if (s.early.includes('no-date')) out.push(`${whole ? '' : 'part of it '}still short term on ${lastDay}`);
  if (s.leftOut !== null) out.push(WHY[s.leftOut]);
  else if (s.gain === null && s.parts.length > 0) out.push('no cost on file, so no gain or tax');
  if (s.locked.value > 0) out.push(s.parts.length === 0 ? 'in its lock-in, so not sold yet' : `${lakh(cents(s.locked.value))} more is in its lock-in`);
  if (s.leftOut === null && !s.inUnits && s.parts.length > 0) out.push(`${s.units === null ? 'no units' : 'a purchase has no price'} on file, so worked on value`);
  return out.join('; ');
}

const dateLabel = (d: StageDate): string => `${d.key === 'now' ? 'Now,' : d.key === 'march' ? 'About' : 'From'} ${formatDay(d.day)}`;

/** The losses of the review's year that no gain of it takes and that could be set, carried forward, against a taxed gain of the same investor in the next: a long-term loss against a long-term gain alone. They are not carried over here. */
function lossesNotCarried(s: PlanStages): number {
  const own = s.years.find((y) => y.fy === s.fy), next = s.years.find((y) => y.fy !== s.fy);
  if (!own || !next) return 0;
  return sum(own.tax.clients.map((c) => {
    const then = next.tax.clients.find((x) => x.clientId === c.clientId), f = c.setOff?.figures;
    if (!f || !then || then.total.kind !== 'value' || !(then.total.v > 0)) return 0;
    return (f.stUnused ?? 0) + ((then.ltGains ?? 0) > 0 ? f.ltUnused ?? 0 : 0);
  }));
}
/** Whether a sale goes now because nothing is known of its lots: the plan sets no date. */
const notAssessed = (s: PlanStages): string[] => (s.sales.some((x) => x.leftOut !== null && x.when === null) ? ['not assessed'] : []);
/** A tax in a sentence: an amount, or "nil" where there is none. */
const taxSaid = (exact: number, printed: Cents): string => (exact === 0 ? 'nil' : lakh(printed));

/** The words on the tax of the two ways, each figure as the slide prints it. */
function taxText(s: PlanStages, dates: ReadonlyArray<{ value: Cents }>, years: ReadonlyArray<Cents | null>): string {
  const { allNow, staged } = s.family;
  if (!s.clients.some((c) => c.taxed)) return 'Every gain is taxed at the investor\'s slab rate, for which there is no figure here, so the two ways are not compared.';
  if (allNow === null || staged === null) return 'The tax of some sales is not known, so the two ways are not compared.';
  const now = cents(allNow), then = cents(staged), less = now - then;
  const first = `the estimated tax with surcharge and cess is ${taxSaid(allNow, now)}`;
  const later = s.dates.filter((d) => d.key !== 'now');
  if (later.length === 0) return `${capital(first)}. Every unit above is sold now: ${orList(['it is long term already', 'it would gain nothing by waiting', ...notAssessed(s).map((x) => `it is ${x}`), ...(s.sales.some((x) => x.when === 'now') ? ['the plan sets it so'] : [])])}.`;
  const waits = sum(s.dates.flatMap((d, i) => (d.key === 'now' ? [] : [dates[i]!.value])));
  const parts = s.years.length > 1 && staged > 0 ? `: ${s.years.map((y, i) => `${taxSaid(y.total as number, years[i] as Cents)} for ${stageYear(y.fy)}`).join(' and ')}` : '';
  const change = less === 0 ? 'The dates change nothing in it.'
    : less < 0 ? `That is ${lakh(-less)} more than selling everything now.`
      : `That is ${lakh(less)} less, ${formatIndian((less / waits) * 100)}% of the ${lakh(waits)} that stays invested until ${later.length > 1 ? 'the later dates' : 'the later date'} and moves with the market.`;
  const unused = cents(lossesNotCarried(s));
  const loss = unused > 0 ? ` A loss of ${lakh(unused)} that finds no gain in ${stageYear(s.fy)} is not carried into ${stageYear(s.fy + 1)} here; carried forward, it could lower that year's tax.` : '';
  const only = s.dates.length > 1 ? null : dateLabel(later[0]!);
  return `If everything is sold now, ${first}; sold ${only === null ? 'on these dates' : only.charAt(0).toLowerCase() + only.slice(1)} it is ${taxSaid(staged, then)}${parts}. ${change}${loss}`;
}

// ---------------------------------------------------------------------------------------------------------------
// The lines for Cost and Tax Impact

/** A line of "All now" beside "In stages": hundredths of a lakh; null: not known. `difference`: in stages less all now. */
export type StageCompareLine = { id: string; label: string; allNow: Cents | null; staged: Cents | null; difference: Cents | null };

/** The two ways side by side: the value sold and the tax of each year, the gains by term before losses, and the tax in all. */
export function stageCompare(s: PlanStages): StageCompareLine[] {
  const line = (id: string, label: string, allNow: Cents | null, staged: Cents | null): StageCompareLine => ({ id, label, allNow, staged, difference: allNow === null || staged === null ? null : staged - allNow });
  const known = (v: number | null): Cents | null => (v === null ? null : cents(v));
  const value = cents(sum(s.years.map((y) => y.value))), values = settled(s.years.map((y) => cents(y.value)), value);
  const add = (k: 'ltGains' | 'stGains'): Cents | null => (s.years.some((y) => y.tax.family[k] === null) ? null : cents(sum(s.years.map((y) => y.tax.family[k] as number))));
  const all = known(s.family.allNow), staged = known(s.family.staged), taxes = yearTaxes(s);
  // what is sold now falls in the review's own year, whatever year the stages reach
  const years = s.years.some((y) => y.fy === s.fy) ? s.years : [{ fy: s.fy, rates: 'own' as const }, ...s.years];
  const at = <T>(fy: number, xs: readonly T[], none: T): T => { const i = s.years.findIndex((y) => y.fy === fy); return i < 0 ? none : xs[i] as T; };
  return [
    ...years.map((y) => line(`value-${y.fy}`, `Value sold in ${stageYear(y.fy)}`, y.fy === s.fy ? value : 0, at(y.fy, values, 0))),
    line('long', 'Long-term gains', known(s.allNow.family.ltGains), add('ltGains')),
    line('short', 'Short-term gains', known(s.allNow.family.stGains), add('stGains')),
    ...years.map((y) => line(`tax-${y.fy}`, taxLabel(y), y.fy === s.fy ? all : 0, at(y.fy, taxes, 0))),
    line('tax', 'Tax with surcharge and cess', all, staged),
  ];
}

const taxLabel = (y: { fy: number; rates: 'own' | 'this-year' }): string => `Tax ${stageYear(y.fy)}${y.rates === 'this-year' ? ', at today\'s rates' : ''}`;
/** The tax of each year as printed: the years add up to the tax in stages. */
function yearTaxes(s: PlanStages): Array<Cents | null> {
  const own = s.years.map((y) => (y.total === null ? null : cents(y.total)));
  return s.family.staged === null || own.some((x) => x === null) ? own : settled(own as Cents[], cents(s.family.staged));
}

// ---------------------------------------------------------------------------------------------------------------
// The view-model

/** The view-model from the engine's result. `tax`: the plan's tax as Cost and Tax Impact says it; `rowsOf`: the plan's rows of a holding, `place` their order. */
export function planStagesVMOf(s: PlanStages, tax: Extract<PlanTaxVM, { kind: 'tax' }>, review: Review, rowsOf: ReadonlyMap<HoldingId, readonly string[]>, place: ReadonlyMap<string, number>): PlanStagesVM {
  if (s.dates.length === 0) return { kind: 'none', reason: PLAN_STAGES.locked };
  const order = new Map(review.clients.map((c, i) => [c.id as ClientId | null, i]));
  const labelOf = (id: ClientId | null): string => (id === null ? '(unnamed)' : review.labels.clients[id] ?? s.clients.find((c) => c.clientId === id)?.clientLabel ?? 'Client');
  const clients = [...new Set(s.sales.map((x) => x.clientId))].sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9));
  const at = (x: StagedSale): number => Math.min(...(rowsOf.get(x.holdingId) ?? []).map((id) => place.get(id) ?? 1e9), 1e9);
  // an investor's sales in the order of the plan's rows, as Portfolio Actions lists them
  const sales = clients.flatMap((c) => s.sales.filter((x) => x.clientId === c).map((x, i) => ({ x, i })).sort((a, b) => at(a.x) - at(b.x) || a.i - b.i).map((y) => y.x));
  const group = sales.map((x) => clients.indexOf(x.clientId)), groups = clients.length;

  const partOf = (x: StagedSale, d: StageDate) => x.parts.find((p) => p.key === d.key) ?? null;
  const byDate = settled(s.dates.map((d) => cents(sum(sales.map((x) => partOf(x, d)?.value ?? 0)))), cents(sum(sales.map((x) => x.value))));
  const values = s.dates.map((d, k) => column(sales.map((x) => partOf(x, d)?.value ?? null), group, groups, byDate[k]));
  const gains = column(sales.map((x) => x.gain), group, groups);
  const yearly = yearTaxes(s);
  const taxes = s.years.map((y, j) => {
    const own = sales.map((x) => x.taxes.find((t) => t.fy === y.fy) ?? null), sold = sales.map((x) => x.parts.some((p) => y.keys.includes(p.key)));
    const total = yearly[j] as Cents | null, col = column(own.map((t) => (total === null ? null : t?.tax ?? null)), group, groups, total ?? 0);
    const cell = (i: number): StageTaxCell => {
      const t = own[i]!;
      if (!sold[i]) return 'none';
      if (t === null || t.tax === null) return 'unknown';
      if (t.tax === 0) return t.slabGain > 0 ? 'slab' : 'nil';
      return col.sales[i] ?? cents(t.tax);
    };
    const cells = sales.map((_x, i) => cell(i));
    /** A line over several sales: their tax added up where one of them has a figure, else what they all say. */
    const over = (xs: readonly StageTaxCell[], figure: Cents | null): StageTaxCell => {
      const some = xs.filter((c) => c !== 'none');
      if (some.length === 0) return 'none';
      if (some.some((c) => typeof c === 'number')) return figure ?? 'unknown';
      return some.includes('nil') ? 'nil' : some.includes('slab') ? 'slab' : 'unknown';
    };
    return { cells, groups: clients.map((_c, g) => over(cells.filter((_x, i) => group[i] === g), total === null ? null : col.groups[g] ?? null)), total: over(cells, total) };
  });

  const days = stageDays(s.asOn), lastDay = formatDay(days.nextTo);
  const rowAt = (values_: ReadonlyArray<Cents | null>): Pick<StageRow, 'at' | 'units' | 'value'> => ({ at: values_.map((v) => (v === null ? null : { units: null, value: v })), units: null, value: sum(values_.map((v) => v ?? 0)) });
  const rows: StageRow[] = [];
  clients.forEach((c, g) => {
    if (groups > 1) rows.push({ key: `c${g}`, kind: 'investor', name: labelOf(c), rowIds: [], nav: null, ...rowAt(values.map((v) => v.groups[g] ?? null)), gain: gains.groups[g] ?? null, tax: taxes.map((t) => t.groups[g]!), timing: '' });
    sales.forEach((x, i) => {
      if (group[i] !== g) return;
      const own = s.dates.map((d, k) => { const p = partOf(x, d); return p === null ? null : { units: p.units, value: values[k]!.sales[i] as Cents }; });
      rows.push({ key: x.holdingId, kind: 'sale', name: x.name, rowIds: rowsOf.get(x.holdingId) ?? [], nav: x.perUnit, at: own, units: x.units, value: sum(own.map((p) => p?.value ?? 0)), gain: gains.sales[i] ?? null, tax: taxes.map((t) => t.cells[i]!), timing: timingOf(x, lastDay) });
    });
  });
  if (sales.length > 1) rows.push({ key: 'total', kind: 'total', name: PLAN_STAGES.totalLabel, rowIds: [], nav: null, ...rowAt(byDate), gain: gains.groups.every((x) => x === null) ? null : gains.total, tax: taxes.map((t) => t.total), timing: '' });

  const asOnText = formatDay(s.asOn), march = s.dates.find((d) => d.key === 'march'), later = s.dates.find((d) => d.key === 'later');
  const assumed = s.years.find((y) => y.rates === 'this-year');
  const held = new Map(review.holdings.map((h) => [h.id, h])), oneUnit = sales.every((x) => { const h = held.get(x.holdingId); return h !== undefined && isMutualFundHolding(h); }) ? PLAN_STAGES.oneUnit.funds : PLAN_STAGES.oneUnit.any;
  const paragraphs: StageParagraph[] = [{ id: 'tax', lead: !later && !march ? 'Tax.' : s.dates.length > 1 ? 'Tax, all now or on these dates.' : 'Tax, all now or on this date.', text: taxText(s, byDate.map((value) => ({ value })), yearly) }];
  if (tax.leftOut.length > 0) paragraphs.push({ id: 'left-out', lead: 'Not in the tax.', text: `${capital(list(tax.leftOut.map((x) => x.short)))}.` });
  const basis = tax.actionsAlone.find((t) => t.startsWith(BASIS));
  if (basis) paragraphs.push({ id: 'basis', lead: 'Basis of the tax.', text: capital(basis.slice(BASIS.length)) });
  if (later || march) paragraphs.push({
    id: 'dates', lead: 'How the dates are set.',
    text: `Each unit is sold ${s.dates.length > 1 ? 'on the first of these dates on which it is' : 'once it is'} long term, the oldest units first. Units ${orList(['at a loss', `short term ${s.dates.length > 1 ? 'on every date' : 'even then'}`, ...notAssessed(s)])}, do not wait.${s.sales.some((x) => x.when !== null) ? ` Where the plan sets a date, that date stands${s.sales.some(pastMarch) ? '; of a sale set for March, units still short term then wait' : ''}.` : ''}`,
  });
  return {
    kind: 'stages', asOnText, oneUnit, rows, paragraphs, engine: s, compare: stageCompare(s),
    dates: s.dates.map((d) => ({ ...d, label: dateLabel(d) })), years: s.years.map((y) => ({ fy: y.fy, label: taxLabel(y) })),
    foot: [
      `${oneUnit}: market value over units on ${asOnText}${later || march ? ', used for every date; later amounts move with the market' : ''}.`,
      march ? `${dateLabel(march)}: a few days before the financial year ends; confirm the dealing day.` : null,
      assumed ? `${stageYear(assumed.fy)}: its rules are not confirmed; this year's rates are used and no exemption is assumed for that year.` : null,
      'Tax: with surcharge and cess, shared over the funds by their taxed gain.',
      'Exit load: not assessed. Planning estimates, not tax advice.',
    ].filter((t): t is string => t !== null),
  };
}

/** The adviser's date of a sale: "When to sell" in its row of the plan. */
const whenOf = (r: ScenarioRow): SaleWhen | null => (r.action === 'Exit' || r.action === 'Partial Rebalance' ? r.when ?? null : null);

let memo: { key: readonly unknown[]; out: PlanStagesVM } | null = null;

/** The plan's sales in stages for the review, on the lots, the day and the entries of its tax (views/plan-tax-vm.ts planTaxOfReview: `tax`). The last result is kept. */
export function planStagesOfReview(tax: PlanTaxVM, review: Review | null, irr: IrrFileImport | null, valuationDay: DayNumber | null, choice: TaxChoice, changes: readonly HoldingChange[], plan: readonly ScenarioRow[],
  text: BlockText = domBlockText, aifUploaded: AifTable | null = null): PlanStagesVM {
  if (tax.kind === 'none') return { kind: 'none', reason: tax.reason };
  const asOn = review && irr ? taxAsOnOf(review, valuationDay, irr.asOn.kind === 'value' ? irr.asOn.v : null) : null;
  if (!review || !irr || !asOn) return { kind: 'none', reason: PLAN_STAGES.locked };
  const key = [tax, changes, plan, review];
  if (memo && memo.key.every((k, i) => k === key[i])) return memo.out;
  const lots = taxOfReview(review, irr, asOn.day, choice, text, aifUploaded).holdings.lots, inputs = taxInputsOf(choice, review, asOn.day);
  const rowsOf = new Map(changes.map((c) => [c.holdingId, c.rowIds as readonly string[]] as const)), byId = new Map(plan.map((r) => [r.id as string, r] as const));
  const when = new Map(changes.flatMap((c) => { const w = c.rowIds.map((id) => byId.get(id)).flatMap((r) => (r ? whenOf(r) ?? [] : [])); return w.length > 0 ? [[c.holdingId, w[0] as SaleWhen] as const] : []; }));
  const s = planStages(lots, review.holdings, changes, { asOn: asOn.day, inputs: { personYear: inputs.personYear, exemptionUsed: inputs.exemptionUsed }, table: TAX_RULES_V1, when });
  const out = planStagesVMOf(s, tax, review, rowsOf, new Map(plan.map((r, i) => [r.id as string, i])));
  memo = { key, out };
  return out;
}
