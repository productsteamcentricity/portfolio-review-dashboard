// CR-0067 (D465, D470, D471): the sales of the rebalancing plan in stages as the deck says them: the view-model of the slide What
// to Sell, and When (exports/pptx/components/C-32-plan-stages.ts), and the lines "All now" and "In stages" of Cost and Tax Impact
// (stageCompare). Every amount is the engine's (engine/tax/plan-stages.ts on section 7's lots): nothing here works out a gain or
// a tax. The slide has one unit: an amount is given in hundredths of a lakh of rupees, rounded as the deck rounds, and every
// column and every row adds up as printed (the rule of CR-0055): a total keeps its own figure, an investor's value is the one
// Cost and Tax Impact prints, and what rounding leaves over is spread over the sales (printed-sums.ts). In a sentence an amount
// under a hundredth of a lakh is given in rupees. The words are a client's; the app does the arithmetic and advises nothing.

import type { Review } from '../model/review.ts';
import type { IrrFileImport } from '../model/transactions.ts';
import type { CgImport } from '../ingest/capital-gains.ts';
import type { ClientId, HoldingId } from '../model/ids.ts';
import type { DayNumber } from '../model/value.ts';
import type { HoldingChange, SaleWhen, ScenarioRow } from '../model/scenario.ts';
import { isMutualFundHolding } from '../engine/classify/mutual-fund.ts';
import { formatDay } from '../engine/dates.ts';
import { rupeesWhy } from '../engine/plan-units.ts';
import { domBlockText, type BlockText } from '../data/refdata.ts';
import { planStages, stageDays, type PlanStages, type StageCompare, type StageDate, type StagedSale } from '../engine/tax/plan-stages.ts';
import type { PlanLeftOutKind, PlanTax } from '../engine/tax/plan-tax.ts';
import { TAX_RULES_V1 } from '../engine/tax/rules.ts';
import { displayRounded, formatIndian } from './format.ts';
import { NO_MARGINAL_RELIEF, planTaxContextOf, realisedLiftOf, realisedOverCap, type PlanTaxVM } from './plan-tax-vm.ts';
import { planTaxColumn } from './plan-tax-detail.ts';
import { spread } from './printed-sums.ts';
import { taxAsOnOf, taxOfReport, taxOfReview, type AifTable, type FromReport, type TaxChoice } from './tax-vm.ts';

const LAKH = 1e5;
/** How the sentence on the tax's basis opens (views/plan-tax-vm.ts actionsAlone). */
const BASIS = 'Basis: ';
const RUPEE = String.fromCharCode(0x20b9);

/** Half a rupee: an amount under it is nothing. */
const HALF = 0.5;

/** An amount as the slide prints it: hundredths of a lakh of rupees. */
export type Cents = number;
/** A tax on the slide: an amount; nil; nothing sold in the year; gains at the slab rate, which have no tax figure, and no other tax; not known. */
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
  /** D508: beside the slide in the picker where no unit has a later date: the plan sets every sale so, or none gains by waiting. */
  atOnce: { set: 'Every sale is set to now: the tax is on Cost and Tax Impact.', none: 'No sale has a later date: the tax is on Cost and Tax Impact.' },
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
    /** D508: why a deck holds the slide only when it is ticked: its one date is the review's, and Cost and Tax Impact has that tax. Null: a deck holds it by default. */
    onlyTicked: string | null;
    engine: PlanStages;
  };

const cents = (rupees: number): Cents => Math.round(displayRounded(rupees / LAKH) * 100);
/** "62.17 L" with the rupee sign: the unit of the slide. */
const lakh = (c: Cents): string => `${c < 0 ? '-' : ''}${RUPEE}${formatIndian(Math.abs(c) / 100)} L`;
/** An amount in a sentence, without its sign: "nil" where there is none, in whole rupees where the slide's unit would round it away, else as printed. */
const said = (exact: number, printed: Cents = cents(exact)): string => (Math.abs(exact) < HALF ? 'nil' : Math.abs(exact) < LAKH / 100 ? `${RUPEE}${formatIndian(Math.abs(exact), 0)}` : lakh(Math.abs(printed)));
const NO_SLAB = ', excluding gains at the slab rate';
/** A tax in a sentence. A nil beside gains at the slab rate says so in the same sentence, in the words of Portfolio Actions (V-260): it is not the tax on them. */
const taxSaid = (exact: number, printed: Cents, slab: number | null): string => `${said(exact, printed)}${Math.abs(exact) < HALF && (slab ?? 0) >= HALF ? NO_SLAB : ''}`;
const sum = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);
/** A financial year by its start year: "2026-27". */
export const stageYear = (fy: number): string => `${fy}-${String((fy + 1) % 100).padStart(2, '0')}`;
const list = (xs: readonly string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1] as string}`);
const orList = (xs: readonly string[]): string => `${xs.slice(0, -1).join(', ')}, or ${xs[xs.length - 1] as string}`;
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Two or three rounded figures that miss their total by rounding alone: the miss stands on the largest of them (the years of a tax and the investors, only where a hundredth a row cannot take it). */
function settled(parts: readonly Cents[], total: Cents): Cents[] {
  const out = [...parts], miss = total - sum(out);
  if (miss !== 0 && out.length > 0) out[out.reduce((m, x, i) => (Math.abs(x) > Math.abs(out[m] as number) ? i : m), 0)]! += miss;
  return out;
}

type Printed = { sales: Array<Array<Cents | null>>; groups: Array<Array<Cents | null>>; totals: Cents[]; whole: Cents };
/** Amounts by sale and column as printed: the sales add up to their investors, the investors to the total, the columns to the whole. A figure not known is in no total. */
function printed(values: ReadonlyArray<ReadonlyArray<number | null>>, group: readonly number[], groups: number, total?: Cents): Printed {
  const known = (xs: ReadonlyArray<number | null>): number[] => xs.filter((v): v is number => v !== null);
  const own = Array.from({ length: groups }, (_, g) => known(values.filter((_v, i) => group[i] === g).flat())), some = own.map((xs, g) => ({ xs, g })).filter((x) => x.xs.length > 0);
  // the investors as Cost and Tax Impact rounds its own (views/plan-tax-detail.ts planTaxColumn): what the roundings miss of the total is given or taken a
  // hundredth a row by the rows nearest to rounding the other way, never the whole of it on the largest, so that an investor reads one value on both slides
  const whole = total ?? cents(sum(own.flat())), each = planTaxColumn(some.map((x) => sum(x.xs)), whole) ?? settled(some.map((x) => cents(sum(x.xs))), whole);
  const sales = spread(values.map((row) => row.map((v) => (v === null ? null : (v * 100) / LAKH))), group, own.map((_xs, g) => each[some.findIndex((x) => x.g === g)] ?? 0));
  const at = (k: number, rows: ReadonlyArray<ReadonlyArray<number | null>>): Cents | null => { const xs = known(rows.map((r) => r[k] ?? null)); return xs.length === 0 ? null : sum(xs); };
  const columns = (values[0] ?? []).map((_v, k) => k);
  return { sales, groups: own.map((_xs, g) => columns.map((k) => at(k, sales.filter((_r, i) => group[i] === g)))), totals: columns.map((k) => at(k, sales) ?? 0), whole };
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

/** Why units of a sale go before they are long term (D470), and what of it is not in the row. `slab`: the losses leave its investor gains at the slab rate; `large`: its units on file are too large to sell a part of one (D487). */
function timingOf(s: StagedSale, lastDay: string, slab: boolean, large: boolean): string {
  const lots = s.parts.flatMap((p) => p.lots), whole = !lots.some((l) => l.term === 'long');
  const out: string[] = [];
  if (s.when !== null) out.push(pastMarch(s) ? 'set for March in the plan; units still short term then wait' : 'date set in the plan');
  if (s.early.includes('loss')) out.push(s.gain !== null && s.gain <= 0 ? 'at a loss, so it does not wait' : 'its units at a loss do not wait');
  if (s.early.includes('no-date')) out.push(`${whole ? '' : 'part of it '}still short term on ${lastDay}`);
  if (slab && s.taxes.some((t) => (t.tax ?? 0) > 0 && t.slabGain > 0)) out.push('part of its gain is at the slab rate, so not in its tax');
  if (s.leftOut !== null) out.push(WHY[s.leftOut]);
  else if (s.gain === null && s.parts.length > 0) out.push('no cost on file, so no gain or tax');
  if (s.locked.value > 0) out.push(s.parts.length === 0 ? 'in its lock-in, so not sold yet' : `${lakh(cents(s.locked.value))} more is in its lock-in`);
  if (s.leftOut === null && !s.inUnits && s.parts.length > 0) out.push(`${s.units !== null ? 'a purchase has no price' : large ? 'no divisible units' : 'no units'} on file, so worked on value`);
  return out.join('; ');
}

const dateLabel = (d: StageDate): string => `${d.key === 'now' ? 'Now,' : d.key === 'march' ? 'About' : 'From'} ${formatDay(d.day)}`;

/** The losses of the review's year that no gain of it takes and that could be set, carried forward, against a gain of the same investor in the next: a short-term loss against one that is taxed or at the slab rate, a long-term loss against a long-term gain alone. They are not carried over here. */
function lossesNotCarried(s: PlanStages): number {
  const own = s.years.find((y) => y.fy === s.fy), next = s.years.find((y) => y.fy !== s.fy);
  if (!own || !next) return 0;
  return sum(own.tax.clients.map((c) => {
    const then = next.tax.clients.find((x) => x.clientId === c.clientId), f = c.setOff?.figures;
    if (!f || !then) return 0;
    // CR-0069: a loss already realised this year stays in this year too (the next year's tax starts without it)
    const r = c.setOff?.realisedLosses, st = (f.stUnused ?? 0) + (r ? r.st - r.usedSt : 0), lt = (f.ltUnused ?? 0) + (r ? r.lt - r.usedLt : 0);
    const taxed = then.total.kind === 'value' && then.total.v > 0;
    return (taxed || (then.slabGain ?? 0) >= HALF ? st : 0) + (taxed && (then.ltGains ?? 0) > 0 ? lt : 0);
  }));
}
/** Whether a sale goes now because nothing is known of its lots: the plan sets no date. */
const notAssessed = (s: PlanStages): string[] => (s.sales.some((x) => x.leftOut !== null && x.when === null) ? ['not assessed'] : []);
/** What the losses leave of the gains at the slab rate, or of those that have a rate, and whether they take a part of them: an amount of what is left says so. */
const afterLosses = (ts: readonly PlanTax[], rated: boolean): { left: number; take: boolean } => {
  const pools = ts.flatMap((t) => t.clients.flatMap((c) => c.setOff?.pools ?? [])).filter((p) => (p.rate !== null) === rated && p.left !== null);
  return { left: sum(pools.map((p) => p.left as number)), take: pools.some((p) => p.gross - (p.left as number) >= HALF) };
};
const lossesTake = (ts: readonly PlanTax[]): boolean => afterLosses(ts, false).take;

/** Whether a year has no tax figure: the losses leave gains at the slab rate, and no other gain is taxed. That is not nil. */
const noFigure = (y: PlanStages['years'][number]): boolean => (y.total ?? 0) < HALF && y.tax.clients.some((c) => (c.slabGain ?? 0) >= HALF);
/** The tax on the dates where the two ways are not compared; null where there is none to give: a nil of one year is not it while the other year has no figure (V-260). */
const stagedTax = (s: PlanStages): number | null => (s.family.ways === 'apart' && (s.family.staged ?? 0) < HALF && s.years.some(noFigure) ? null : s.family.staged);

/** The two taxes as printed; `rest`: the tax on the dates over the gains that have a figure both ways; `turned`: that of the gains at the slab rate if sold now. The table has the two together. */
function printedWays(f: StageCompare): { now: Cents; then: Cents; rest: Cents; turned: Cents } {
  const then = cents(f.staged ?? 0), rest = cents((f.staged ?? 0) - f.turned.tax);
  return { now: cents(f.allNow ?? 0), then, rest, turned: then - rest };
}

/** How the surcharge is taken where a rate is entered for an investor (D469, D512): `at` stands after the word surcharge; `of` names those whose rate follows their gains, beside one whose rate is entered. Both empty where no rate is entered. */
function rateWords(s: PlanStages, labelOf: (id: ClientId | null) => string): { at: string; of: string } {
  const all = s.clients.filter((c) => c.surcharge !== null), typed = all.filter((c) => c.surcharge !== 'by-gains'), rest = all.filter((c) => c.surcharge === 'by-gains');
  if (typed.length === 0) return { at: '', of: '' };
  const names = (cs: typeof all, many: string): string => (cs.length <= 2 ? list(cs.map((c) => labelOf(c.clientId))) : many), cap = typed.some((c) => c.surcharge === 'capped') ? `, at most the ${formatIndian(TAX_RULES_V1.surcharge.capRate * 100, 0)}% cap on capital gains` : '';
  if (rest.length === 0) return { at: ` at the rate entered${typed.length > 1 ? ' for each investor' : ''}${cap}${cap === '' ? '' : ','}`, of: '' };
  return { at: ` (for ${names(typed, `${typed.length} of the ${all.length} investors`)} at the rate entered${cap})`, of: ` of ${names(rest, 'the investors with no rate entered')}` };
}

/** What the dates change in the tax, over the gains that have a figure both ways; and, in rupees, the part of it that is surcharge alone, which nobody is to read as certain. `of`: whose surcharge that is. */
function changeText(s: PlanStages, waits: Cents, gap: string, one: boolean, of: string): string {
  const less = s.family.less as number, band = s.family.band as number, until = `until ${s.dates.filter((d) => d.key !== 'now').length > 1 ? 'the later dates' : 'the later date'} and moves with the market`;
  const share = (less / sum(s.sales.flatMap((x) => x.parts.filter((p) => p.key !== 'now').map((p) => p.value)))) * 100;
  const change = Math.abs(less) < HALF ? `The ${one ? 'date changes' : 'dates change'} nothing in it.`
    : less < 0 ? `That is ${gap} more than selling everything now.`
      : s.family.turned.gain > 0 ? `That is ${gap} less; ${lakh(waits)} stays invested ${until}.`
        : `That is ${gap} less, ${share < 0.005 ? 'under 0.01' : formatIndian(share)}% of the ${lakh(waits)} that stays invested ${until}.`;
  // CR-0069 (D508): the band of this year counts the gains the capital gains report holds of it
  const counted = s.allNow.clients.some((c) => c.step?.realised !== undefined);
  const why = counted ? 'only because each year is read on its own gains, this year with those already realised, and other income is taken as nil' : 'only because each year\'s gains are read alone, with other income taken as nil', rest = less - band;
  // not named where it is under a hundredth of a lakh as printed and under a hundredth of the difference
  if (Math.abs(band) < HALF || (cents(Math.abs(band)) === 0 && Math.abs(band) < Math.abs(less) / 100)) return change;
  if (band > 0 && rest >= -HALF) return `${change} ${said(band) !== gap ? `${said(band)} of the ${gap} is not certain` : `${rest < HALF ? 'All' : 'Nearly all'} of it is uncertain`}: it is surcharge${of}, lower ${one ? 'then' : 'on these dates'} ${why}.`;
  // the same figure as printed, and the same way: nothing more to say
  if (rest * less > 0 && said(rest) === gap) return change;
  return `${change} At the surcharge rate of selling everything now, ${one ? 'waiting' : 'these dates'} would ${Math.abs(rest) < HALF ? 'change nothing' : `cost ${said(rest)} ${rest < 0 ? 'more' : 'less'}`}: the rate${of} differs ${why}.`;
}

/**
 * CR-0069 (D508): the plan can take the gains already realised this year to a higher surcharge band, and what that adds to THEIR tax is in no
 * figure of the plan (Cost and Tax Impact says it). Where the two ways differ in it, it weighs in the choice between them, so it is said here
 * too, with its amounts where both are known; empty where it adds nothing, or the same both ways. `when`: "on these dates".
 */
function realisedLiftText(s: PlanStages, when: string): string {
  const of = (cs: PlanTax['clients']) => cs.flatMap((c) => { const v = realisedLiftOf(c), over = realisedOverCap(c); return v === undefined && !over ? [] : [{ id: c.clientId, rate: c.overCap ?? c.step!.rate, v: v ?? null, over }]; }); // the band above the cap is that of the gains at the slab rate alone (D549)
  const now = of(s.allNow.clients), then = of(s.years.filter((y) => y.fy === s.fy).flatMap((y) => y.tax.clients));
  if (now.length === then.length && now.every((a) => then.some((b) => b.id === a.id && b.rate === a.rate))) return '';
  const lead = ' The gains already realised this year reach a higher surcharge band too', all = 'if everything is sold now', dated = `if sold ${when}`;
  if ([...now, ...then].every((x) => x.over)) return ` The gains already realised this year at the slab rate can reach a surcharge band above the ${formatIndian(TAX_RULES_V1.surcharge.capRate * 100, 0)}% cap on capital gains${then.length === 0 ? ` ${all}, and not ${dated}` : now.length === 0 ? ` ${dated}, and not ${all}` : ', not the same one both ways'}: what this adds to their tax is in no figure here.`; // D549
  if ([...now, ...then].some((x) => x.v === null)) return `${lead}${then.length === 0 ? ` ${all}, and not ${dated}` : now.length === 0 ? ` ${dated}, and not ${all}` : ', not the same one both ways'}: the surcharge this adds to their tax is in no figure here.`;
  const ways = [{ v: sum(now.map((x) => x.v ?? 0)), at: all }, { v: sum(then.map((x) => x.v ?? 0)), at: dated }], first = ways.findIndex((w) => w.v >= HALF);
  return `${lead}, which is in no figure here: ${ways.map((w, i) => `${w.v < HALF ? 'none' : `about ${said(w.v)}`}${i === first ? ' more tax on them' : ''} ${w.at}`).join(', ')}.`;
}

/** The words on the tax of the two ways, each figure as the slide prints it. `dates`: the value sold on each date, `years`: the tax of each year, as the table prints them. `booked` (CR-0069):
 * an investor of the plan has gains of this year already realised and still taxed, which a loss of the plan could meet: such a loss is said to find no gain of the plan. */
function taxText(s: PlanStages, dates: readonly Cents[], years: ReadonlyArray<Cents | null>, labelOf: (id: ClientId | null) => string, booked = false): string {
  const text = waysText(s, dates, years, labelOf, booked);
  // D548: just past a limit the law takes a part of the surcharge back; said wherever a surcharge is in a figure here, or in what a figure leaves out
  const some = [s.allNow, ...s.years.map((y) => y.tax)].some((t) => t.clients.some((c) => c.surcharge.kind === 'value' && c.surcharge.v >= HALF));
  return some || text.includes('surcharge band') ? `${text} ${NO_MARGINAL_RELIEF}` : text;
}
function waysText(s: PlanStages, dates: readonly Cents[], years: ReadonlyArray<Cents | null>, labelOf: (id: ClientId | null) => string, booked: boolean): string {
  const f = s.family, p = printedWays(f), later = s.dates.filter((d) => d.key !== 'now'), one = s.dates.length === 1, rate = rateWords(s, labelOf);
  const TAX = `the estimated tax with surcharge${rate.at} and cess`, SLAB = 'taxed at the investor\'s slab rate', both = later.length > 0 ? ', so the two ways are not compared' : '';
  const gains = `${said(f.slab.allNow ?? 0)}${lossesTake([s.allNow]) ? ' after losses' : ''}`;
  if (f.ways === 'unknown') return `The tax of some sales is not known${both}.`;
  const label = later.length > 0 ? dateLabel(later[0]!) : '', when = one ? label.charAt(0).toLowerCase() + label.slice(1) : 'on these dates';
  if (f.ways === 'slab') return `Every gain, ${gains}, is ${SLAB}, for which there is no figure here${both}.${later.length > 0 ? realisedLiftText(s, when) : ''}`;
  if (later.length === 0) return `${capital(TAX)} is ${taxSaid(f.allNow as number, p.now, f.slab.allNow)}. Every unit above is sold now: ${orList(['it is long term already', 'it would gain nothing by waiting', ...notAssessed(s).map((x) => `it is ${x}`), ...(s.sales.some((x) => x.when === 'now') ? ['the plan sets it so'] : [])])}.`;
  const parts = s.years.length > 1 && (f.staged ?? 0) >= HALF ? `: ${s.years.map((y, i) => `${noFigure(y) ? 'no figure' : said(y.total as number, years[i] as Cents)} for ${stageYear(y.fy)}`).join(' and ')}` : '';
  const unused = lossesNotCarried(s);
  const loss = `${unused >= HALF ? ` A loss of ${said(unused)} that finds no gain${booked ? ' of the plan' : ''} in ${stageYear(s.fy)} is not carried into ${stageYear(s.fy + 1)} here; carried forward, it could lower that year's tax.` : ''}${realisedLiftText(s, when)}`;
  if (f.ways === 'not-now') {
    const still = (f.slab.staged ?? 0) >= HALF ? `gains of ${said(f.slab.staged as number)} are still taxed at that rate; on the rest, long term by then,` : 'they are long term, and';
    // where losses take another part of the gains on the dates than now, the tax there is on another amount than the one just named
    const taxed = afterLosses(s.years.map((y) => y.tax), true), on = (f.staged as number) >= HALF && Math.abs(taxed.left - f.turned.gain) >= HALF ? `, on ${said(taxed.left)} of gains${taxed.take ? ' after losses' : ''}` : '';
    return `If everything is sold now, the gains, ${gains}, are ${SLAB}, for which there is no figure here${both}. Sold ${when}, ${still} ${TAX} is ${said(f.staged as number, p.then)}${on}${parts}.${loss}`;
  }
  if (f.ways === 'apart') {
    const it = f.allNow === null ? TAX : 'it', nil = s.years.filter((y) => !noFigure(y)), open = s.years.filter(noFigure), named = (ys: PlanStages['years']): string => list(ys.map((y) => stageYear(y.fy)));
    const then = stagedTax(s) !== null ? `${it} is ${said(f.staged as number, p.then)}${parts}` : nil.length > 0 ? `${it} is nil for ${named(nil)} and has no figure for ${named(open)}` : f.allNow === null ? 'none has' : 'it has no figure';
    return `If everything is sold now, ${f.allNow === null ? 'no gain has a tax figure' : `${TAX} is ${taxSaid(f.allNow, p.now, f.slab.allNow)}`}; sold ${when} ${then}. `
      + `The two are not compared: gains ${SLAB} are in neither, ${gains} if everything is sold now and ${said(f.slab.staged ?? 0)} if sold ${when}.${loss}`;
  }
  const waits = sum(s.dates.flatMap((d, i) => (d.key === 'now' ? [] : [dates[i]!]))), change = changeText(s, waits, said(f.less as number, p.now - p.rest), one, rate.of);
  // the gains at the slab rate both ways are beside both taxes; those that are not on the dates are named first
  const rest = (f.staged ?? 0) - f.turned.tax, now = taxSaid(f.allNow as number, p.now, f.slab.staged), then = (f.allNow as number) < HALF && rest < HALF ? 'nil as well' : taxSaid(rest, p.rest, f.slab.staged);
  if (f.turned.gain === 0) return `If everything is sold now, ${TAX} is ${now}; sold ${when} it is ${then}${parts}. ${change}${loss}`;
  const turned = said(f.turned.gain), on = (t: string): string => (t.endsWith(NO_SLAB) ? `${t},` : t);
  return `Without ${turned} of gains${lossesTake([s.allNow]) ? ', after losses,' : ''} that are ${SLAB} if sold now, ${TAX} is ${on(now)} if everything is sold now and ${on(then)} if sold ${when}. ${change} `
    + `The ${turned} is in neither total, having no figure if sold now; sold ${when} it is long term, with ${f.turned.tax < HALF ? 'no tax left on it after losses' : `${said(f.turned.tax, p.turned)} of the tax in the table`}.${loss}`;
}

/** What the tax leaves out, by its short names (views/plan-tax-vm.ts leftOut), the gains at the slab rate with their amount: on the dates as well, where some of them are long term by then. */
function leftOutText(s: PlanStages, tax: Extract<PlanTaxVM, { kind: 'tax' }>): string | null {
  const f = s.family, still = f.slab.staged ?? 0;
  const words = tax.leftOut.flatMap((x) => (x.id !== 'slab' || f.ways === 'unknown' ? [x.short] : []));
  // in every other case the paragraph on the tax names them
  if (f.ways === 'compared' && still >= HALF) words.push(`gains of ${said(still)}${lossesTake(s.years.map((y) => y.tax)) ? ' after losses,' : ''} taxed at the investor's slab rate`);
  return words.length === 0 ? null : `${capital(list(words))}.`;
}

// ---------------------------------------------------------------------------------------------------------------
// The lines for Cost and Tax Impact

/** A line of "All now" beside "In stages": hundredths of a lakh; null: not known, or there is no figure on that side. `difference`: in stages less all now.
 * `nothing` (CR-0082, V-274): the sides that are an amount of exactly nothing, not one that only rounds to it, so that a reader gives them the mark Cost and
 * Tax Impact's own table gives such an amount ("Nil" for a tax); absent where there is none. */
export type StageCompareSide = 'allNow' | 'staged' | 'difference';
export type StageCompareLine = { id: string; label: string; allNow: Cents | null; staged: Cents | null; difference: Cents | null; nothing?: readonly StageCompareSide[] };
/** Half a paisa: an amount under it is exactly nothing, as in the table of Cost and Tax Impact (views/plan-tax-detail.ts planTaxLines). */
const EXACT = 0.005;

/**
 * The two ways side by side: the value sold and the tax of each year, the gains by term before losses, and the tax in all. The gains at the slab
 * rate have a line of their own; the tax of those that are long term on their date stands apart, so that the last lines compare the same gains, and
 * have no difference where that cannot be. `byDate`: the value sold on each date as the slide prints it.
 */
export function stageCompare(s: PlanStages, byDate: readonly Cents[]): StageCompareLine[] {
  const line = (id: string, label: string, allNow: Cents | null, staged: Cents | null, difference = allNow === null || staged === null ? null : staged - allNow): StageCompareLine => ({ id, label, allNow, staged, difference });
  const known = (v: number | null): Cents | null => (v === null ? null : cents(v));
  const values = s.years.map((y) => sum(s.dates.map((d, k) => (y.keys.includes(d.key) ? byDate[k] as number : 0)))), value = sum(values);
  const add = (k: 'ltGains' | 'stGains'): Cents | null => (s.years.some((y) => y.tax.family[k] === null) ? null : cents(sum(s.years.map((y) => y.tax.family[k] as number))));
  const f = s.family, p = printedWays(f), all = known(f.allNow), taxes = yearTaxes(s).map((t, i) => (noFigure(s.years[i]!) ? null : t)), slab = Math.max(f.slab.allNow ?? 0, f.slab.staged ?? 0) >= HALF, apart = f.ways === 'compared' && f.turned.gain > 0;
  // what is sold now falls in the review's own year, whatever year the stages reach
  const years = s.years.some((y) => y.fy === s.fy) ? s.years : [{ fy: s.fy, rates: 'own' as const }, ...s.years];
  const at = <T>(fy: number, xs: readonly T[], none: T): T => { const i = s.years.findIndex((y) => y.fy === fy); return i < 0 ? none : xs[i] as T; };
  // CR-0082 (V-274): which sides of a line are an amount of exactly nothing; `was`: the amounts themselves, rupees (the difference: in stages less all now)
  const marked = (l: StageCompareLine, allNow: number | null, staged: number | null, difference: number | null = allNow === null || staged === null ? null : staged - allNow): StageCompareLine => {
    const was = { allNow, staged, difference };
    const nothing = (['allNow', 'staged', 'difference'] as const).filter((k) => l[k] === 0 && was[k] !== null && Math.abs(was[k] as number) < EXACT);
    return nothing.length > 0 ? { ...l, nothing } : l;
  };
  const sold = s.years.map((y) => y.value), gained = (k: 'ltGains' | 'stGains'): number | null => (s.years.some((y) => y.tax.family[k] === null) ? null : sum(s.years.map((y) => y.tax.family[k] as number)));
  const rest = (f.staged ?? 0) - f.turned.tax;
  // CR-0082 (V-274): every gain at the slab rate is a short-term gain (each class at that rate is always short term: data/refdata/TAX_RULES.json), so the line
  // stands under "Short-term gains" as a part of them. Were a long-term gain ever at the slab rate, it would keep its own name: it is no part of the line above it.
  const slabShort = [s.allNow, ...s.years.map((y) => y.tax)].every((t) => t.clients.every((c) => (c.setOff?.pools ?? []).every((q) => q.rate !== null || q.rateMissing !== null || q.term === 'ST' || q.gross < HALF)));
  return [
    ...years.map((y) => marked(line(`value-${y.fy}`, `Value sold in ${stageYear(y.fy)}`, y.fy === s.fy ? value : 0, at(y.fy, values, 0)), y.fy === s.fy ? sum(sold) : 0, at(y.fy, sold, 0))),
    marked(line('long', 'Long-term gains', known(s.allNow.family.ltGains), add('ltGains')), s.allNow.family.ltGains, gained('ltGains')),
    marked(line('short', 'Short-term gains', known(s.allNow.family.stGains), add('stGains')), s.allNow.family.stGains, gained('stGains')),
    ...(slab ? [marked(line('slab', slabShort ? `Of these, at the slab rate${lossesTake([s.allNow, ...s.years.map((y) => y.tax)]) ? ' after losses' : ''}, in no tax figure` : 'Gains at the slab rate, in no tax figure', known(f.slab.allNow), known(f.slab.staged)), f.slab.allNow, f.slab.staged)] : []),
    ...years.map((y) => marked(line(`tax-${y.fy}`, taxLabel(y), y.fy === s.fy ? all : 0, at(y.fy, taxes, 0)), y.fy === s.fy ? f.allNow : 0, at(y.fy, s.years.map((x) => (noFigure(x) ? null : x.total)), 0))),
    ...(apart ? [marked(line('turned', 'Of it on gains at the slab rate if sold now', null, p.turned), null, f.turned.tax)] : []),
    marked(line('tax', apart ? 'Tax on the other gains, with surcharge and cess' : 'Tax with surcharge and cess', all, apart ? p.rest : known(stagedTax(s)), f.ways === 'compared' ? p.rest - p.now : null),
      f.allNow, apart ? rest : stagedTax(s), f.ways === 'compared' && f.allNow !== null ? rest - f.allNow : null),
    ...(f.band !== null && cents(Math.abs(f.band)) !== 0 ? [line('band', 'Of the difference, surcharge alone', null, null, -cents(f.band))] : []),
  ];
}

const taxLabel = (y: { fy: number; rates: 'own' | 'this-year' }): string => `Tax ${stageYear(y.fy)}${y.rates === 'this-year' ? ', at today\'s rates' : ''}`;
/** The tax of each year as printed: the years add up to the tax in stages. CR-0082 (V-274): what their roundings miss of it is given or taken a hundredth a
 * year by the years nearest to rounding the other way, the rule of the investors of Cost and Tax Impact (views/plan-tax-detail.ts planTaxColumn, rule 11 of
 * CR-0066), never the whole of it on the largest year; a year of exactly nothing keeps its mark. */
function yearTaxes(s: PlanStages): Array<Cents | null> {
  const own = s.years.map((y) => (y.total === null ? null : cents(y.total)));
  if (s.family.staged === null || own.some((x) => x === null)) return own;
  const total = cents(s.family.staged);
  return planTaxColumn(s.years.map((y) => y.total as number), total) ?? settled(own as Cents[], total);
}

// ---------------------------------------------------------------------------------------------------------------
// The view-model

/** The view-model from the engine's result. `tax`: the plan's tax as Cost and Tax Impact says it; `rowsOf`: the plan's rows of a holding, `place` their order; `from`: what the capital gains report says (CR-0069). */
export function planStagesVMOf(s: PlanStages, tax: Extract<PlanTaxVM, { kind: 'tax' }>, review: Review, rowsOf: ReadonlyMap<HoldingId, readonly string[]>, place: ReadonlyMap<string, number>, from: FromReport | null = null): PlanStagesVM {
  if (s.dates.length === 0) return { kind: 'none', reason: PLAN_STAGES.locked };
  const order = new Map(review.clients.map((c, i) => [c.id as ClientId | null, i]));
  const labelOf = (id: ClientId | null): string => (id === null ? '(unnamed)' : review.labels.clients[id] ?? s.clients.find((c) => c.clientId === id)?.clientLabel ?? 'Client');
  const clients = [...new Set(s.sales.map((x) => x.clientId))].sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9));
  const at = (x: StagedSale): number => Math.min(...(rowsOf.get(x.holdingId) ?? []).map((id) => place.get(id) ?? 1e9), 1e9);
  // an investor's sales in the order of the plan's rows, as Portfolio Actions lists them
  const sales = clients.flatMap((c) => s.sales.filter((x) => x.clientId === c).map((x, i) => ({ x, i })).sort((a, b) => at(a.x) - at(b.x) || a.i - b.i).map((y) => y.x));
  const group = sales.map((x) => clients.indexOf(x.clientId)), groups = clients.length, held = new Map(review.holdings.map((h) => [h.id, h]));
  const largeUnits = (x: StagedSale): boolean => { const h = held.get(x.holdingId); return h !== undefined && rupeesWhy(h) === 'large-unit'; };

  const partOf = (x: StagedSale, d: StageDate) => x.parts.find((p) => p.key === d.key) ?? null;
  const values = printed(sales.map((x) => s.dates.map((d) => partOf(x, d)?.value ?? null)), group, groups), byDate = values.totals;
  const gains = printed(sales.map((x) => [x.parts.length === 0 ? null : x.gain]), group, groups);
  const yearly = yearTaxes(s);
  /** Whether the losses of a year leave an investor gains at the slab rate: his tax of that year is then not nil, though it has no figure. */
  const slabIn = (y: PlanStages['years'][number], c: ClientId | null): boolean => (y.tax.clients.find((x) => x.clientId === c)?.slabGain ?? 0) >= HALF;
  const taxes = s.years.map((y, j) => {
    const own = sales.map((x) => x.taxes.find((t) => t.fy === y.fy) ?? null), sold = sales.map((x) => x.parts.some((p) => y.keys.includes(p.key)));
    const total = yearly[j] as Cents | null, col = printed(own.map((t) => [total === null ? null : t?.tax ?? null]), group, groups, total ?? 0);
    const cells = sales.map((x, i): StageTaxCell => {
      const t = own[i]!;
      if (!sold[i]) return 'none';
      if (t === null || t.tax === null) return 'unknown';
      if (t.tax === 0) return t.slabGain > 0 && slabIn(y, x.clientId) ? 'slab' : 'nil';
      return col.sales[i]![0] ?? cents(t.tax);
    });
    /** A line over several sales: their tax added up where one of them has a figure, else what they say. */
    const over = (g: number | null, figure: Cents | null): StageTaxCell => {
      const some = cells.filter((c, i) => c !== 'none' && (g === null || group[i] === g));
      if (some.length === 0) return 'none';
      if (some.some((c) => typeof c === 'number')) return figure ?? 'unknown';
      return some.includes('slab') ? 'slab' : some.includes('nil') ? 'nil' : 'unknown';
    };
    return { cells, groups: clients.map((_c, g) => over(g, total === null ? null : col.groups[g]![0] ?? null)), total: over(null, total) };
  });

  const days = stageDays(s.asOn), lastDay = formatDay(days.nextTo);
  const rowAt = (values_: ReadonlyArray<Cents | null>): Pick<StageRow, 'at' | 'units' | 'value'> => ({ at: values_.map((v) => (v === null ? null : { units: null, value: v })), units: null, value: sum(values_.map((v) => v ?? 0)) });
  const rows: StageRow[] = [];
  clients.forEach((c, g) => {
    if (groups > 1) rows.push({ key: `c${g}`, kind: 'investor', name: labelOf(c), rowIds: [], nav: null, ...rowAt(values.groups[g]!), gain: gains.groups[g]![0] ?? null, tax: taxes.map((t) => t.groups[g]!), timing: '' });
    sales.forEach((x, i) => {
      if (group[i] !== g) return;
      const own = s.dates.map((d, k) => { const p = partOf(x, d); return p === null ? null : { units: p.units, value: values.sales[i]![k] as Cents }; });
      rows.push({ key: x.holdingId, kind: 'sale', name: x.name, rowIds: rowsOf.get(x.holdingId) ?? [], nav: x.perUnit, at: own, units: x.units, value: sum(own.map((p) => p?.value ?? 0)), gain: gains.sales[i]![0] ?? null, tax: taxes.map((t) => t.cells[i]!), timing: timingOf(x, lastDay, s.years.some((y) => slabIn(y, x.clientId)), largeUnits(x)) });
    });
  });
  if (sales.length > 1) rows.push({ key: 'total', kind: 'total', name: PLAN_STAGES.totalLabel, rowIds: [], nav: null, ...rowAt(byDate), gain: gains.sales.every((x) => x[0] === null) ? null : gains.whole, tax: taxes.map((t) => t.total), timing: '' });

  const asOnText = formatDay(s.asOn), march = s.dates.find((d) => d.key === 'march'), later = s.dates.find((d) => d.key === 'later');
  const assumed = s.years.find((y) => y.rates === 'this-year'), nextOwn = s.years.find((y) => y.fy !== s.fy && y.rates === 'own' && (y.tax.family.exemptionUsed ?? 0) >= HALF);
  const oneUnit = sales.every((x) => { const h = held.get(x.holdingId); return h !== undefined && isMutualFundHolding(h); }) ? PLAN_STAGES.oneUnit.funds : PLAN_STAGES.oneUnit.any;
  const paragraphs: StageParagraph[] = [{ id: 'tax', lead: !later && !march ? 'Tax.' : s.dates.length > 1 ? 'Tax, all now or on these dates.' : 'Tax, all now or on this date.', text: taxText(s, byDate, yearly, labelOf, from?.taxed.some((g) => s.allNow.clients.some((c) => c.clientId === g.clientId)) === true) }];
  const without = leftOutText(s, tax);
  if (without) paragraphs.push({ id: 'left-out', lead: s.family.ways === 'compared' && (later || march) ? 'In neither total.' : 'Not in the tax.', text: without });
  const basis = tax.actionsAlone.find((t) => t.startsWith(BASIS));
  if (basis) paragraphs.push({ id: 'basis', lead: 'Basis of the tax.', text: capital(basis.slice(BASIS.length)) });
  if (later || march) paragraphs.push({
    id: 'dates', lead: 'How the dates are set.',
    text: `Each unit is sold ${s.dates.length > 1 ? 'on the first of these dates on which it is' : 'once it is'} long term, the oldest units first. Units ${orList(['at a loss', `short term ${s.dates.length > 1 ? 'on every date' : 'even then'}`, ...notAssessed(s)])}, do not wait.${s.sales.some((x) => x.when !== null) ? ` Where the plan sets a date, that date stands${s.sales.some(pastMarch) ? '; of a sale set for March, units still short term then wait' : ''}.` : ''}`,
  });
  const rest = s.sales.filter((x) => x.unitsRest).length;
  return {
    kind: 'stages', asOnText, oneUnit, rows, paragraphs, engine: s, compare: stageCompare(s, byDate),
    onlyTicked: later || march ? null : s.sales.every((x) => x.when === 'now') ? PLAN_STAGES.atOnce.set : PLAN_STAGES.atOnce.none,
    dates: s.dates.map((d) => ({ ...d, label: dateLabel(d) })), years: s.years.map((y) => ({ fy: y.fy, label: taxLabel(y) })),
    foot: [
      `${oneUnit}: market value over units on ${asOnText}${later || march ? ', used for every date; later amounts move with the market' : ''}.`,
      march ? `${dateLabel(march)}: a few days before the financial year ends; confirm the dealing day.` : null,
      assumed ? `${stageYear(assumed.fy)}: its rules are not confirmed; this year's rates are used and no exemption is assumed for that year.` : null,
      nextOwn ? `${stageYear(nextOwn.fy)}: by its own rules, with that year's exemption taken as unused.` : null,
      // CR-0074, in few words: the foot gives up its last lines where it is too long, and the last is the one on advice (review V-294, F1)
      rest > 0 ? `${rest === 1 ? 'One purchase' : `In ${rest} holdings one purchase`} has no price: its units are the rest of those on file, taking the transactions as complete.` : null,
      'Tax: with surcharge and cess, shared over the funds by their taxed gain.',
      'Exit load: not assessed. Planning estimates, not tax advice.',
    ].filter((t): t is string => t !== null),
  };
}

/**
 * D529: what Cost and Tax Impact has to say of the two ways where a deck prints them there and leaves this slide out, so that no figure stands without
 * its basis (D460). First the dates and how they are set and what is assumed of a later year: this slide's paragraph on the dates and the lines of its
 * footnote that speak of a date or a year. Then this slide's own paragraph on the tax, which carries what the figures
 * of the dates leave open (a surcharge that is not certain, a loss that is not carried over). Every word is this slide's: nothing is said there that
 * is not said here. What neither total has is not repeated: that slide names it for its own figures.
 * CR-0082 (V-274): the footnote's line on the value of a unit opens with the name of a column of this slide ("NAV:"), which Cost and Tax Impact does not
 * have, so it is left out there; that slide's own footnote says on which day's values its estimates stand. `unit`: the reader shows the value of a unit
 * (the block of section 6 and the sheet "Tax of the plan", views/plan-two-ways.ts) and keeps the line.
 */
export function stagesAlone(vm: Extract<PlanStagesVM, { kind: 'stages' }>, unit = false): StageParagraph[] {
  const lower = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
  const dates = `${vm.dates.length > 1 ? 'The dates' : 'The date'}: ${vm.dates.map((d) => lower(d.label)).join('; ')}.`;
  const set = vm.paragraphs.find((p) => p.id === 'dates')?.text ?? '';
  const foot = vm.foot.filter((t) => (unit && t.startsWith(`${vm.oneUnit}: `)) || vm.dates.some((d) => t.startsWith(`${d.label}: `)) || vm.engine.years.some((y) => t.startsWith(`${stageYear(y.fy)}: `)));
  return [{ id: 'dates', lead: 'In stages.', text: [dates, set, ...foot].filter((t) => t !== '').join(' ') }, ...vm.paragraphs.filter((p) => p.id === 'tax')];
}

/** The adviser's date of a sale: "When to sell" in its row of the plan. */
const whenOf = (r: ScenarioRow): SaleWhen | null => (r.action === 'Exit' || r.action === 'Partial Rebalance' ? r.when ?? null : null);

let memo: { key: readonly unknown[]; out: PlanStagesVM } | null = null;

/** The plan's sales in stages for the review, on the lots, the day and the entries of its tax (views/plan-tax-vm.ts planTaxOfReview: `tax`). The last result is kept. */
export function planStagesOfReview(tax: PlanTaxVM, review: Review | null, irr: IrrFileImport | null, valuationDay: DayNumber | null, choice: TaxChoice, changes: readonly HoldingChange[], plan: readonly ScenarioRow[],
  text: BlockText = domBlockText, aifUploaded: AifTable | null = null, report: CgImport | null = null): PlanStagesVM {
  if (tax.kind === 'none') return { kind: 'none', reason: tax.reason };
  const asOn = review && irr ? taxAsOnOf(review, valuationDay, irr.asOn.kind === 'value' ? irr.asOn.v : null) : null;
  if (!review || !irr || !asOn) return { kind: 'none', reason: PLAN_STAGES.locked };
  const key = [tax, changes, plan, review];
  if (memo && memo.key.every((k, i) => k === key[i])) return memo.out;
  // CR-0069: the capital gains report counts here as in the plan's tax: one context for both (views/plan-tax-vm.ts), this tax year's alone
  const from = report ? taxOfReport(review, report, irr, asOn.day, choice, text, aifUploaded) : null;
  const lots = taxOfReview(review, irr, asOn.day, choice, text, aifUploaded, report).holdings.lots;
  const rowsOf = new Map(changes.map((c) => [c.holdingId, c.rowIds as readonly string[]] as const)), byId = new Map(plan.map((r) => [r.id as string, r] as const));
  const when = new Map(changes.flatMap((c) => { const w = c.rowIds.map((id) => byId.get(id)).flatMap((r) => (r ? whenOf(r) ?? [] : [])); return w.length > 0 ? [[c.holdingId, w[0] as SaleWhen] as const] : []; }));
  const s = planStages(lots, review.holdings, changes, { ...planTaxContextOf(choice, review, asOn.day, from), when });
  const out = planStagesVMOf(s, tax, review, rowsOf, new Map(plan.map((r, i) => [r.id as string, i])), from);
  memo = { key, out };
  return out;
}
