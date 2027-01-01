// CR-0063 (D457): the tax of the rebalancing plan as the deck says it: the view-model of the slide Cost and Tax Impact
// (exports/pptx/components/C-39-plan-tax.ts), of the tax sentence under Portfolio Actions (C-27) and of the figure a
// later piece gives the Review Snapshot. Every amount is the engine's (engine/tax/plan-tax.ts over section 7's lots,
// views/tax-vm.ts taxOfReview): nothing here computes a gain or a tax. Where the input is not there, one line says what
// to load: never silence, never an estimate from nothing. The words are a client's: "transactions on file", never a
// file's or a screen's name; no engine status word; amounts with their unit.

import type { Review } from '../model/review.ts';
import type { IrrFileImport } from '../model/transactions.ts';
import type { ClientId } from '../model/ids.ts';
import type { DayNumber, Value } from '../model/value.ts';
import { formatDay } from '../engine/dates.ts';
import { domBlockText, type BlockText } from '../data/refdata.ts';
import { planTax, type PlanChange, type PlanLeftOutKind, type PlanSale, type PlanTax, type PlanTaxClient, type PlanTaxContext, type PlanValueWhy } from '../engine/tax/plan-tax.ts';
import type { UnreconciledKind } from '../engine/tax/lots.ts';
import { SURCHARGE_BANDS, TAX_RULES_V1 } from '../engine/tax/rules.ts';
import { UNIT_STEP, UNIT_STEP_PAISE_MAX } from '../engine/plan-units.ts';
import { formatIndian, displayRounded } from './format.ts';
import { bookedGainsLine, clientKeyOf, FROM_REPORT, realisedLossLines, taxAsOnOf, taxInputsOf, taxOfReport, taxOfReview, TAX_GRANDFATHER_NOTE, type AifTable, type FromReport, type ReportTax, type TaxChoice } from './tax-vm.ts';
import type { CgImport } from '../ingest/capital-gains.ts';
import { taxYearLabel } from './cg-year.ts';

const CR = 1e7, LAKH = 1e5;
const RUPEE = String.fromCharCode(0x20b9);

/** An amount in rupees as a sentence or a cell prints it: in Crore when it prints as 1.00 Crore or more, else in Lakh. */
export function planMoney(rupees: number): string {
  const cr = displayRounded(Math.abs(rupees) / CR) >= 1;
  const t = formatIndian(rupees / (cr ? CR : LAKH));
  return `${t.startsWith('-') ? '-' : ''}${RUPEE}${t.replace('-', () => '')} ${cr ? 'Cr' : 'L'}`;
}
/** A whole amount of rupees with Indian grouping ("₹1,25,000"). */
const rupees = (v: number): string => `${RUPEE}${formatIndian(v, 0)}`;
/** A rate as a percentage without needless decimals ("12.5%", "20%"). */
export const planRate = (fraction: number): string => `${formatIndian(fraction * 100).replace(/\.?0+$/, () => '')}%`;
/** A band's amount in words ("₹50 lakh", "₹1 crore"). */
const bandAmount = (v: number): string => (v >= CR ? `${RUPEE}${formatIndian(v / CR, 2).replace(/\.00$/, () => '')} crore` : `${RUPEE}${formatIndian(v / LAKH, 2).replace(/\.00$/, () => '')} lakh`);
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** A fund's or an investor's name in a sentence: a long dash in it is a hyphen, never the comma of a sentence (D-029). */
const named = (s: string): string => s.replace(/[\u2013\u2014]/g, () => '-');
const list = (xs: readonly string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1] as string}`);

/** A row of the slide's table: one investor, or the total. A null amount is not known ("NA"); `noRate`: every gain is at the slab rate. */
export type PlanTaxRow = {
  key: string; label: string; total: boolean;
  redeemed: number; ltGains: number | null; stGains: number | null; lossUsed: number | null; exemptionUsed: number | null; slabGain: number | null;
  tax: number | null; extra: number | null; taxTotal: number | null; noRate: boolean;
};
export type PlanTaxParagraph = { id: string; lead: string; text: string };

/** Why a holding is worked on value (engine/tax/plan-tax.ts PlanValueWhy), as the slide, the screen and the sheet say it. */
const VALUE_WHY = {
  'no-units': 'no units on file',
  'no-price': 'a purchase without a price in the transactions file (a switch-in, as a rule)',
  // D487: such a holding HAS its units on file; the plan keeps it in rupees, and so does its tax
  'large-unit': `${UNIT_STEP} unit is worth more than ${rupees(UNIT_STEP_PAISE_MAX / 100)}`,
} as const satisfies Record<PlanValueWhy, string>;

export const PLAN_TAX = {
  title: 'Cost and Tax Impact',
  tableHead: 'TAX ON THE SALES OF THE PLAN, BY INVESTOR',
  textHead: 'HOW THE ESTIMATE IS MADE AND WHAT IT LEAVES OUT',
  /** The words of each column, in order. */
  heads: ['Investor', 'Value redeemed', 'Long-term gains', 'Short-term gains', 'Losses set off', 'Exemption applied', 'Gains at slab rate (not in the tax)', 'Tax before surcharge and cess', 'Surcharge and cess', 'Tax with surcharge and cess'],
  totalLabel: 'Total',
  exitLoad: 'Exit load: not assessed.',
  /** Where there is no figure: the sentence under Portfolio Actions, which says what is missing, and the picker's reason, which says what to load;
   * `why` (CR-0066): the same cause in a few words, for the workbook's line of a sheet left out. */
  none: {
    file: { line: 'Tax on the sales: not assessed, as the transactions file is not loaded.', reason: 'Load the transactions file in section 1 (Uploads and inputs) to work out the tax of the plan', why: 'the transactions file is not loaded' },
    date: { line: 'Tax on the sales: not assessed, as the review has no date to measure holding periods to.', reason: 'The tax of the plan needs a date to measure holding periods to: the review has none', why: 'the review has no date to measure holding periods to' },
    lots: { line: 'Tax on the sales: not assessed, as the transactions on file do not give the purchase lots of the holdings sold.', reason: 'The transactions file does not give the purchase lots of any holding the plan sells', why: 'the transactions on file do not give the purchase lots of the holdings sold' },
    sale: { line: 'No holding is sold, so no tax or exit load arises.', reason: 'The plan sells nothing, so no tax arises', why: 'no holding is sold' },
    /** The rule table does not hold the year of the valuation date (engine planRulesOpen): no figure at all, never half of one. */
    rules: { line: 'Tax on the sales: not assessed, as the tax rules for the year of the valuation date are not confirmed yet.', reason: 'The tax rules for the tax year of the valuation date are not confirmed yet: no tax of the plan is worked out', why: 'the tax rules for the year of the valuation date are not confirmed yet' },
    rulesMissing: { line: 'Tax on the sales: not assessed, as the tax rules for the year of the valuation date are not on record.', reason: 'The tax rules for the tax year of the valuation date are not on record: no tax of the plan is worked out', why: 'the tax rules for the year of the valuation date are not on record' },
  },
  /** D460: under Portfolio Actions with Cost and Tax Impact left out and no room for the basis of the figure. */
  hidden: 'Tax on the sales: not shown here.',
  hiddenNotice: 'The estimated tax of the plan is not printed under Portfolio Actions: its basis does not fit the footnote there. Tick Cost and Tax Impact to show the estimate.',
  /** CR-0066: the same, said in the slide picker under Cost and Tax Impact BEFORE the download (exports/pptx/screen-deck.ts withTaxNote). */
  hiddenBefore: 'Without this slide the deck does not print the estimated tax of the plan: its basis does not fit the footnote of Portfolio Actions.',
  advice: 'Planning estimates, not tax advice.',
  /** The owner's rule of 30 Dec 2026: the tax is worked on the number of units. `onUnitsShort`: the same in the footnote of Portfolio
   * Actions, where the room decides whether the figure is printed at all (D460). */
  onUnits: 'worked on the number of units sold, oldest first',
  onUnitsShort: 'on units, oldest first',
  /** A holding is worked on value for one of three reasons, each said of its own holdings in ONE sentence: the portfolio file gives
   * no units for it; or its units are on file and a purchase carries no price in the transactions, so the units of each purchase are not
   * known (both: engine/tax/lots.ts keeps the purchases in rupees); or its units are on file and 0.001 of one is worth too much for the
   * plan to sell it in such steps (D487, engine/plan-units.ts). The sale carries its reason (engine/tax/plan-tax.ts valueWhy). */
  valueWhy: VALUE_WHY,
  onValue: `worked on value: ${VALUE_WHY['no-units']}`,
  onValueNoPrice: `worked on value: ${VALUE_WHY['no-price']}`,
  /** CR-0074: a holding sold, worked on units, of which one purchase has no price (engine/tax/units-rest.ts). */
  unitsRest: 'its units are worked out as the rest of the units on file, taking the transactions file as complete',
  /** D487: what trades on an exchange is sold in whole units; said where the plan sells such a holding on units. */
  wholeUnit: ', or whole unit for what trades on an exchange',
  /** Where the purchases are kept in rupees, each is taken at the holding's average gain. `onValueSplitSome`: the same where another
   * holding is worked on value with its purchases in units (a large unit), each at its own gain: of that one it would be untrue. */
  onValueSplit: 'For a holding worked on value the split of the gain between long and short term is approximate.',
  onValueSplitSome: 'Where the units of each purchase are not known the split of the gain between long and short term is approximate.',
} as const;

export type PlanTaxVM =
  /** No figure: `actionsNote` is the sentence under Portfolio Actions, `reason` the picker's; `sells`: the plan sells something. */
  | { kind: 'none'; line: string; reason: string; why: string; actionsNote: string; sells: boolean }
  | {
    kind: 'tax';
    asOnText: string;
    rows: PlanTaxRow[];
    /** The family's row: the one row of a single investor, else the total. */
    all: PlanTaxRow;
    /** CR-0066: the investors of the rows, in their order: the row's key, the key the analyst's entries go by, and the name. */
    investors: PlanTaxInvestorRef[];
    /** CR-0069: with a capital gains report, the tax year it counts for here, or that it holds nothing of it; for the screen. */
    reportNote?: string;
    paragraphs: PlanTaxParagraph[];
    /** The footnote's sentences. */
    foot: string[];
    /** The sentence under Portfolio Actions, in place of "not assessed", in a deck that holds Cost and Tax Impact. */
    actionsNote: string;
    /** D460: the same with the basis of the figure in short, for a deck without that slide; `actionsHidden` where they have no room. */
    actionsAlone: string[];
    actionsHidden: string;
    /** What the estimate leaves out: the one list both the slide and the sentence under Portfolio Actions read. */
    leftOut: PlanTaxLeftOut[];
    /** How the sales are worked, as the slide's foot says it: on the number of units sold, or on value where no sale is on units. */
    way: string;
    /** For the Review Snapshot (a later piece wires it): the tax with surcharge and cess, in rupees, null when not known, and its words. */
    headline: { taxTotal: number | null; tax: number | null; text: string; partial: boolean;
      /** CR-0066: the line for the Review Snapshot's next steps, with what the figure leaves out; null where there is no figure to name.
       * A deck prints it only where it prints the figure with its basis (planTaxNextStep). */
      nextStep: string | null };
    engine: PlanTax;
  };

/** `usedFrom` (CR-0069): what of the yearly exemption the capital gains report says is used already; absent where it is not the report's. */
export type PlanTaxInvestorRef = { key: string; clientKey: string; clientId: ClientId | null; label: string; usedFrom?: string };

/** A thing the estimate leaves out: `short` is how the sentence under Portfolio Actions names it, `long` the slide's own sentence. */
export type PlanTaxLeftOut = { id: 'holdings' | 'no-cost' | 'no-unit' | 'locked' | 'no-term' | 'slab'; short: string; long: string };

export const PLAN_LEFT_OUT_WHY: Readonly<Record<PlanLeftOutKind, string>> = {
  'not-reconciled': 'the transactions on file do not account for the units held',
  'no-tax-class': 'no tax class could be set',
  'per-security': 'a portfolio service is taxed on each security it sells',
  'pass-through': 'an alternative fund passes its gains through by its own statement',
  'fund-level': 'an alternative fund of this kind is taxed inside the fund',
  'no-record': 'no purchase record',
};
/** A holding not reconciled whose cause is not the units of the transactions (the engine's kind of the gap, lots.ts): a folio merged
 * into it has no units in the portfolio file, so there is nothing to check the transactions against; or the holding is matched on the
 * amount invested (no units on file, or a purchase without a price) and that amount does not agree. */
export const PLAN_GAP_WHY: Readonly<Partial<Record<UnreconciledKind, string>>> = {
  unitsGap: 'the portfolio file leaves the units of a folio blank',
  value: 'the transactions on file do not account for the amount invested',
};
/** Why a sale is in no figure, as every reader says it. */
export const planLeftOutWhy = (s: Pick<PlanSale, 'leftOut' | 'gap'>): string => (s.leftOut === 'not-reconciled' && s.gap !== null ? PLAN_GAP_WHY[s.gap] : undefined) ?? PLAN_LEFT_OUT_WHY[s.leftOut as PlanLeftOutKind];
/** A sale on units whose amount comes to no unit: it takes no purchase, so nothing is sold of it (engine/tax/plan-tax.ts). */
export const planSaleNoUnit = (s: Pick<PlanSale, 'leftOut' | 'lots'>): boolean => s.leftOut === null && s.lots.length === 0;

const num = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);

function rowOf(key: string, label: string, total: boolean, c: Pick<PlanTaxClient, 'redeemed' | 'ltGains' | 'stGains' | 'lossUsed' | 'exemptionUsed' | 'slabGain' | 'tax' | 'surcharge' | 'cess' | 'total'>, noRate: boolean): PlanTaxRow {
  const s = num(c.surcharge), x = num(c.cess);
  return {
    key, label, total, redeemed: c.redeemed, ltGains: c.ltGains, stGains: c.stGains, lossUsed: c.lossUsed, exemptionUsed: c.exemptionUsed, slabGain: c.slabGain,
    tax: num(c.tax), extra: s === null || x === null ? null : s + x, taxTotal: num(c.total), noRate,
  };
}

/** The rates the plan's gains meet, by class: "Equity Mutual Funds: long term 12.5%, short term 20%". */
function ratesText(t: PlanTax): string {
  const by = new Map<string, string[]>();
  for (const c of t.clients) for (const p of c.setOff?.pools ?? []) {
    const word = `${p.term === 'LT' ? 'long term' : 'short term'} ${p.rate === null ? 'at the slab rate' : planRate(p.rate)}`;
    const have = by.get(p.cls) ?? [];
    if (!have.includes(word)) by.set(p.cls, [...have, word]);
  }
  return [...by].map(([cls, words]) => `${cls}: ${[...words].sort().join(', ')}`).join('; ');
}

/** How much of the yearly exemption is taken as used: for the slide's sentence and the short basis. */
type ExemptionState = { limit: number | null; known: Array<{ c: PlanTaxClient; v: number; typed: boolean; report: boolean }>; unknown: PlanTaxClient[] };
function exemptionState(t: PlanTax, choice: TaxChoice, from: FromReport | null): ExemptionState | null {
  const own = t.clients.filter((c) => c.setOff && c.setOff.pools.some((p) => p.s198));
  if (own.length === 0) return null;
  const limit = own.map((c) => c.setOff!.exemption.limit).find((v) => v.kind === 'value');
  const used = own.map((c) => {
    const e = c.setOff!.exemption;
    return { c, known: e.used.kind === 'value' && e.reason === null, v: e.used.kind === 'value' ? e.used.v : 0, typed: choice.used[clientKeyOf(c.clientId)] !== undefined, report: from?.exemption.has(clientKeyOf(c.clientId)) === true };
  });
  return { limit: limit && limit.kind === 'value' ? limit.v : null, known: used.filter((u) => u.known), unknown: used.filter((u) => !u.known).map((u) => u.c) };
}

/** What the Sec 198 exemption is and how much of it is taken as used already (D457 point 5). */
function exemptionText(t: PlanTax, labelOf: (id: ClientId | null) => string, choice: TaxChoice, from: FromReport | null): string | null {
  const x = exemptionState(t, choice, from);
  if (x === null) return null;
  if (x.limit === null) return 'No yearly exemption is applied to the long-term equity gains: its amount for this tax year is not on record.';
  const lead = `Long-term gains on equity (${t.fy >= 2026 ? 'Sec 198' : 'Sec 112A'}) are taxed above ${rupees(x.limit)} a person a year`;
  const unknown = x.unknown.map((c) => ({ c }));
  const known = x.known;
  const parts: string[] = [];
  const report = known.filter((u) => u.report);
  if (report.length > 0) {
    // CR-0069: the third case: the amount is the capital gains report's own, for the tax year of the review
    const amount = (v: number): string => (v === 0 ? 'nil' : rupees(v)), typed = known.filter((u) => u.typed), none = known.filter((u) => !u.report && !u.typed);
    if (t.clients.length === 1) parts.push(`${report[0]!.v === 0 ? 'none of it is used so far' : `${rupees(report[0]!.v)} of it is used already`} in ${taxYearLabel(t.fy)}, ${FROM_REPORT}`);
    else parts.push(`used already in ${taxYearLabel(t.fy)}, ${FROM_REPORT}: ${report.map((u) => `${labelOf(u.c.clientId)} ${amount(u.v)}`).join(', ')}`);
    if (typed.length > 0) parts.push(`as entered: ${typed.map((u) => `${labelOf(u.c.clientId)} ${amount(u.v)}`).join(', ')}`);
    if (none.length > 0) parts.push(`taken as unused for ${list(none.map((u) => labelOf(u.c.clientId)))}, as no amount was entered`);
  } else if (known.length > 0) {
    if (known.every((u) => u.v === 0)) parts.push(known.some((u) => u.typed) ? 'none of it is used so far this year' : 'none of it is taken as used so far this year, as no amount was entered');
    else if (known.length === 1 && t.clients.length === 1) parts.push(`${rupees(known[0]!.v)} of it is entered as used already this year`);
    else parts.push(`used already this year, as entered: ${known.map((u) => `${labelOf(u.c.clientId)} ${rupees(u.v)}`).join(', ')}`);
  }
  if (unknown.length > 0) parts.push(`no exemption is applied for ${list(unknown.map((u) => labelOf(u.c.clientId)))}, as the amount already used is not known`);
  return `${lead}; ${parts.join('; ')}.`;
}

/** CR-0069 (D508): what the plan adds to the tax on the gains an investor has already realised this year, by taking them to a higher
 * surcharge band (engine/tax/plan-tax.ts PlanSurcharge.realised): rupees, null where it is not known, undefined where it adds nothing. */
export function realisedLiftOf(c: Pick<PlanTaxClient, 'step'>): number | null | undefined {
  const r = c.step?.realised;
  return r === undefined || r.rate >= c.step!.rate - 1e-9 || (r.lift !== null && r.lift < 0.5) ? undefined : r.lift;
}
/** D549: the plan's gains at the slab rate can take those already realised at that rate to a band above the cap (engine/tax/plan-tax.ts
 * bandAboveCap), and no other sentence says that they reach a higher band. */
export const realisedOverCap = (c: Pick<PlanTaxClient, 'step' | 'overCap'>): boolean => c.overCap !== undefined && realisedLiftOf(c) === undefined;
/** The rule this app leaves out, said wherever a surcharge is (D548). */
export const NO_MARGINAL_RELIEF = 'Marginal relief is not applied.';
/** Such an amount in a sentence: "about ₹0.57 L", "under ₹0.01 L". */
export const planAbout = (v: number): string => (v < 500 ? `under ${planMoney(1000)}` : `about ${planMoney(v)}`);

function surchargeText(t: PlanTax, labelOf: (id: ClientId | null) => string): string | null {
  const steps = t.clients.filter((c) => c.step !== null);
  // D549: also for an investor whose every sale is at the slab rate, whose tax has no figure and no surcharge here
  const lifted = t.clients.filter(realisedOverCap).map((c) => labelOf(c.clientId));
  const above = (figure: string): string => (lifted.length === 0 ? '' : `The plan can take the gains already realised at the slab rate${t.clients.length > 1 ? ` by ${list(lifted)}` : ''} to a surcharge band above the ${planRate(TAX_RULES_V1.surcharge.capRate)} cap on capital gains: what this adds to their tax is ${figure}.`);
  if (steps.length === 0) return lifted.length === 0 ? null : `${above('in no figure here')} ${NO_MARGINAL_RELIEF}`;
  const { cap, cessRate } = steps[0]!.step!;
  const bands = (SURCHARGE_BANDS.find((y) => t.fy >= y.fyFrom && t.fy <= y.fyTo)?.bands ?? []).filter((b) => b.rate <= cap + 1e-9);
  const scale = bands.length > 0 ? `nil up to ${bandAmount(bands[0]!.above)}, ${bands.map((b) => `${planRate(b.rate)} above ${bandAmount(b.above)}`).join(', ')}` : '';
  const said = (r: number): string => (r === 0 ? 'nil' : planRate(r));
  // each rate once, the highest first, with its investors; the last group of a longer family reads "the others"
  const here = (own: readonly PlanTaxClient[]): string => {
    const rates = [...new Set(own.map((c) => c.step!.rate))].sort((a, b) => b - a);
    return rates.length === 1 ? said(rates[0]!) : rates.map((r, i) => {
      const who = own.filter((c) => c.step!.rate === r).map((c) => labelOf(c.clientId));
      return `${said(r)} for ${i === rates.length - 1 && who.length > 2 ? 'the others' : list(who)}`;
    }).join(', ');
  };
  // D508: the gains already realised this year count for the band of an investor of whom the capital gains report has some
  const sizeOf = (own: readonly PlanTaxClient[]): string => {
    const more = own.filter((c) => c.step!.realised !== undefined);
    return more.length === 0 ? 'by the size of these gains alone' : `by the size of these gains ${more.length === own.length ? 'and' : `and, for ${list(more.map((c) => labelOf(c.clientId)))},`} of those already realised this year, as in the capital gains report`;
  };
  // where the plan takes the gains already realised to a higher band, what that adds to THEIR tax is no part of the figure: said with
  // its amount where it is known whole, else without one
  const lifts = (own: readonly PlanTaxClient[]): string => {
    const up = own.flatMap((c) => { const v = realisedLiftOf(c); return v === undefined ? [] : [{ who: labelOf(c.clientId), v }]; });
    const open = up.filter((u) => u.v === null), known = up.flatMap((u) => (u.v === null ? [] : [{ who: u.who, v: u.v }]));
    const raised = (who: readonly string[], what: string): string => ` With the plan the gains already realised${who.length > 0 && steps.length > 1 ? ` by ${list(who)}` : ''} reach a higher surcharge band too: ${what} not in this figure.`;
    // every name once: two or three each with its amount; one, or a longer family, by name with one amount
    const each = known.length === 2 || known.length === 3;
    const more = each ? list(known.map((u, i) => `${planAbout(u.v)}${i === 0 ? ' more tax on them' : ''} for ${u.who}`)) : `${planAbout(known.reduce((a, u) => a + u.v, 0))} more tax on them${known.length > 1 ? ' in all' : ''}`;
    return `${known.length > 0 ? raised(each ? [] : known.map((u) => u.who), `${more},`) : ''}${open.length > 0 ? raised(open.map((u) => u.who), 'the surcharge this adds to their tax is') : ''}`;
  };
  const byGains = (own: readonly PlanTaxClient[]): string => `${sizeOf(own)}, after losses and before the exemption (${scale ? `${scale}; ` : ''}here ${here(own)}); other income, not known here, can raise it to the ${planRate(cap)} cap on capital gains.${lifts(own)}`;
  const tail = `${lifted.length === 0 ? '' : `${above('not in this figure')} `}Cess of ${planRate(cessRate)} is added on tax and surcharge. ${NO_MARGINAL_RELIEF}`;
  // D469: the rate an analyst entered for an investor takes the band's place; the text says which of the two was used, per investor where they differ
  const typed = steps.filter((c) => c.step!.entered !== null), banded = steps.filter((c) => c.step!.entered === null);
  if (typed.length === 0) return `Surcharge is taken ${byGains(banded)} ${tail}`;
  // a rate entered above the cap is held to it, and the rates printed are those applied; a gain the cap does not cover (engine: a rated
  // pool with no surcharge category) bears the rate as entered, and the text says so where such a gain is taxed
  const over = typed.filter((c) => (c.step!.entered as number) > cap + 1e-9);
  const atMost = over.length > 0 ? `, at most the ${planRate(cap)} cap on capital gains` : '';
  const open = over.some((c) => (c.setOff?.pools ?? []).some((p) => p.rate !== null && p.noSetOff && (p.left ?? 0) > 1e-9)) ? ' A gain the cap does not cover bears the rate as entered.' : '';
  if (banded.length === 0) return `Surcharge is taken at the rate entered${steps.length > 1 ? ' for each investor' : ''}${atMost}: ${here(typed)}.${open} ${tail}`;
  return `Surcharge is taken at the rate entered${atMost ? `${atMost},` : ''} for ${list(typed.map((c) => `${labelOf(c.clientId)} (${said(c.step!.rate)})`))}.${open} For ${banded.length > 2 ? 'the others' : list(banded.map((c) => labelOf(c.clientId)))} it is taken ${byGains(banded)} ${tail}`;
}

/** D469: how the surcharge is taken, in a few words, for the basis under Portfolio Actions. */
function surchargeBasis(t: PlanTax, labelOf: (id: ClientId | null) => string): string | null {
  const steps = t.clients.filter((c) => c.step !== null);
  if (steps.length === 0) return null;
  const typed = steps.filter((c) => c.step!.entered !== null);
  const counted = steps.some((c) => c.step!.realised !== undefined && c.step!.entered === null) ? 'the gains already realised this year counted and ' : '';
  if (typed.length === 0) return `${counted}other income taken as nil for the surcharge`;
  if (typed.length === steps.length) return 'surcharge at the rate entered';
  return `surcharge at the rate entered for ${list(typed.map((c) => labelOf(c.clientId)))}, ${counted}other income taken as nil for the others`;
}

/** The gains at the slab rate: what is left of them, outside the tax figure, and the slab rate the order of set-off was worked with. */
function slabText(t: PlanTax, choice: TaxChoice, left: PlanTaxLeftOut | undefined): string | null {
  const own = t.clients.filter((c) => c.setOff !== null && c.setOff.pools.some((p) => p.rate === null && p.rateMissing === null));
  if (own.length === 0) return left?.long ?? null;
  const first = left?.long ?? 'The gains at the slab rate are taken up by losses, so none is left to tax.';
  const pcts = [...new Set(own.map((c) => c.setOff!.slab.pct))];
  // section 7 hands the engine its own default as an entry (views/tax-vm.ts taxInputsOf): "as entered" only for a typed rate
  const entered = own.every((c) => choice.slab[clientKeyOf(c.clientId)] !== undefined);
  const rate = pcts.length === 1 && pcts[0] !== null && pcts[0] !== undefined ? `the slab rate taken as ${planRate(pcts[0] / 100)}${entered ? ', as entered' : ''}` : pcts.every((p) => p !== null) ? 'the slab rate as entered for each investor' : null;
  return `${first}${rate ? ` A loss is set first against the gain taxed highest, with ${rate}.` : ''}`;
}

/**
 * Sales by fund, the largest first, each fund ONCE with its amount: in a family with its investor, or with the number of its investors
 * where several sell it ("Fund (8 investors, ₹5.60 L)"), and with the number of holdings where an investor sells it from more than one.
 * At most four funds are named; the holdings of the others are counted.
 */
function salesNamed(t: PlanTax, labelOf: (id: ClientId | null) => string, xs: readonly PlanSale[]): string {
  const by = new Map<string, PlanSale[]>();
  for (const s of xs) by.set(named(s.name), [...(by.get(named(s.name)) ?? []), s]);
  const funds = [...by].map(([name, own]) => ({ name, own, value: own.reduce((a, s) => a + s.value, 0), who: [...new Set(own.map((s) => s.clientId))] })).sort((a, b) => b.value - a.value);
  const nameOf = (f: typeof funds[number]): string => {
    const who = f.who.length > 1 ? `${f.who.length} investors` : t.clients.length > 1 ? labelOf(f.who[0] as ClientId | null) : null;
    const holdings = f.own.length > f.who.length ? `${f.own.length} holdings` : null;
    return `${f.name} (${[who, holdings, planMoney(f.value)].filter((x) => x !== null).join(', ')})`;
  };
  const rest = funds.slice(4).reduce((a, f) => a + f.own.length, 0);
  return `${funds.slice(0, 4).map(nameOf).join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`;
}

/** What the estimate leaves out, each thing once: the slide prints every `long`, the sentence under Portfolio Actions every `short`. */
export function planTaxLeftOut(t: PlanTax, labelOf: (id: ClientId | null) => string): PlanTaxLeftOut[] {
  const parts: PlanTaxLeftOut[] = [];
  const some = (xs: readonly PlanSale[]): string => salesNamed(t, labelOf, xs);
  if (t.leftOut.length > 0) {
    // by the cause as it is said: two kinds of gap with one sentence are one group
    const by = new Map<string, PlanSale[]>();
    for (const s of t.leftOut) by.set(planLeftOutWhy(s), [...(by.get(planLeftOutWhy(s)) ?? []), s]);
    const total = t.leftOut.reduce((a, s) => a + s.value, 0);
    const groups = [...by].map(([why, xs]) => `${some(xs)}, as ${why}`);
    parts.push({ id: 'holdings', short: `${plural(t.leftOut.length, 'holding', 'holdings')} not assessed`,
      long: `${plural(t.leftOut.length, 'holding sold', 'holdings sold')}, worth ${planMoney(total)}, ${t.leftOut.length === 1 ? 'is' : 'are'} outside the gains and the tax: ${groups.join('; ')}.` });
  }
  // a holding sold from lots of which one has no cost: its gain is not known, so the whole sale is in no gain (plan-tax.ts soldRecord)
  const noCost = t.sales.filter((s) => s.leftOut === null && s.lots.some((l) => l.gain === null));
  if (noCost.length > 0) parts.push({ id: 'no-cost', short: `${plural(noCost.length, 'holding', 'holdings')} with no cost on file`,
    long: `The cost of ${plural(noCost.length, 'holding sold', 'holdings sold')}, worth ${planMoney(noCost.reduce((a, s) => a + s.value, 0))}, is not on file, so ${noCost.length === 1 ? 'its gain is' : 'their gains are'} not known and in no figure: ${some(noCost)}.` });
  // a sale on units whose amount comes to no unit: nothing is sold of it, and its amount stands in the value redeemed alone
  const noUnit = t.sales.filter(planSaleNoUnit);
  if (noUnit.length > 0) parts.push({ id: 'no-unit', short: `${plural(noUnit.length, 'sale that comes', 'sales that come')} to no unit`,
    long: `The amount of ${plural(noUnit.length, 'sale', 'sales')}, ${planMoney(noUnit.reduce((a, s) => a + s.value, 0))}, comes to no unit of the holding, so nothing is sold of ${noUnit.length === 1 ? 'it' : 'them'} and no gain arises: ${some(noUnit)}.` });
  const locked = t.sales.reduce((a, s) => a + s.other.locked, 0);
  if (locked > 1e-6) parts.push({ id: 'locked', short: 'units in lock-in', long: `${planMoney(locked)} of the sales is in units still inside their lock-in, which cannot be sold yet and are in no figure.` });
  const noTerm = t.sales.reduce((a, s) => a + s.other.value - s.other.locked, 0);
  if (noTerm > 1e-6) parts.push({ id: 'no-term', short: 'units with no holding period on file', long: `${planMoney(noTerm)} of the sales is in units whose holding period cannot be read from the transactions on file; they are in no figure.` });
  const slab = t.family.slabGain ?? 0;
  if (slab > 1e-6) parts.push({ id: 'slab', short: 'gains at the slab rate', long: `Gains of ${planMoney(slab)} are taxed at the investor's slab rate and are not included in the tax figure.` });
  return parts;
}

/** No figure, and why. */
export function noPlanTax(why: keyof typeof PLAN_TAX.none): Extract<PlanTaxVM, { kind: 'none' }> {
  const { line, reason, why: cause } = PLAN_TAX.none[why];
  return { kind: 'none', line, reason, why: cause, actionsNote: why === 'sale' ? line : `${line} ${PLAN_TAX.exitLoad}`, sells: why !== 'sale' };
}

/** The view-model from the engine's result. */
export function planTaxVMOf(t: PlanTax, review: Review, choice: TaxChoice, from: FromReport | null = null): PlanTaxVM {
  if (t.sales.length === 0) return noPlanTax('sale');
  if (t.rulesOpen !== null) return noPlanTax(t.rulesOpen === 'to-be-confirmed' ? 'rules' : 'rulesMissing');
  if (t.worked === 0) return noPlanTax('lots');
  const labelOf = (id: ClientId | null): string => named(id === null ? '(unnamed)' : review.labels.clients[id] ?? t.clients.find((c) => c.clientId === id)?.clientLabel ?? 'Client');
  const order = new Map(review.clients.map((c, i) => [c.id as ClientId | null, i]));
  const clients = [...t.clients].sort((a, b) => (order.get(a.clientId) ?? 1e9) - (order.get(b.clientId) ?? 1e9));
  const noRate = (c: PlanTaxClient): boolean => c.setOff !== null && c.setOff.allSlab !== null;
  const rows = clients.map((c, i) => rowOf(`c${i}`, labelOf(c.clientId), false, c, noRate(c)));
  const investors = clients.map((c, i): PlanTaxInvestorRef => {
    const used = from?.exemption.get(clientKeyOf(c.clientId))?.used ?? null;
    return { key: `c${i}`, clientKey: clientKeyOf(c.clientId), clientId: c.clientId, label: labelOf(c.clientId), ...(used === null ? {} : { usedFrom: `${used === 0 ? 'none' : rupees(used)} used already in ${taxYearLabel(t.fy)}, ${FROM_REPORT}` }) };
  });
  // the total has no tax figure where every investor with a set-off has all his gains at the slab rate (an investor of whom nothing is sold adds nil)
  const setOff = clients.filter((c) => c.setOff !== null);
  const all = clients.length === 1 ? rows[0]! : rowOf('total', PLAN_TAX.totalLabel, true, t.family, setOff.length > 0 && setOff.every(noRate));
  const asOnText = formatDay(t.asOn);
  // lots bought before 1 Feb 2018: the engine keeps their actual cost (lots.ts), so the tax on them may be overstated: said as the tax tab says it
  const gf = t.sales.flatMap((s) => s.lots.filter((l) => l.grandfathered));
  const paragraphs: PlanTaxParagraph[] = [];
  const ex = exemptionText(t, labelOf, choice, from);
  // CR-0069 (D502): the losses already realised this year are set off with the plan's own, and said; what the report counts of the year is not "not counted"
  const setOffs = clients.flatMap((c) => (c.setOff ? [c.setOff] : []));
  const realised = realisedLossLines(from, setOffs, labelOf, 'They are set off against the gains of the plan too.');
  const booked = bookedGainsLine(from, setOffs, labelOf, 'the plan');
  const entries = clients.flatMap((c) => { const e = c.clientId === null ? undefined : from?.exemption.get(clientKeyOf(c.clientId)); return e ? [e] : []; });
  const of = (list: ReadonlyArray<{ clientId: ClientId }> | undefined): boolean => clients.some((c) => list?.some((l) => l.clientId === c.clientId) === true);
  /** What of the report counts here, in the words of the screen's note. */
  const taken = [entries.some((e) => e.used !== null) ? 'the exemption already used' : null, of(from?.losses) ? 'the losses left' : null, of(from?.gains) ? 'the size of the gains, for the surcharge' : null].filter((x) => x !== null);
  const counted = taken.length > 0, unsaid = entries.some((e) => e.used === null);
  const rates = ratesText(t);
  // the owner's rule of 30 Dec 2026: worked on the number of units sold; a holding whose lots are kept in rupees is worked on value, and said
  const worked = t.sales.filter((s) => s.leftOut === null);
  const onValue = worked.filter((s) => !s.inUnits), anyUnits = worked.some((s) => s.inUnits);
  // ONE sentence names the holdings worked on value, each reason with its own holdings (the sale carries its reason)
  const whys = (Object.keys(PLAN_TAX.valueWhy) as PlanValueWhy[]).map((why) => ({ why, xs: onValue.filter((s) => s.valueWhy === why) })).filter((g) => g.xs.length > 0);
  const reasons = onValue.length === 0 ? '' : ` ${plural(onValue.length, 'holding sold is', 'holdings sold are')} worked on value: ${whys.map((g) => `${PLAN_TAX.valueWhy[g.why]} (${salesNamed(t, labelOf, g.xs)})`).join('; ')}.`;
  // approximate only where the purchases are kept in rupees: a holding with a large unit has them in units, each taken at its own gain
  const inRupees = onValue.filter((s) => s.valueWhy !== 'large-unit').length;
  const approx = inRupees === 0 ? '' : ` ${inRupees === onValue.length ? PLAN_TAX.onValueSplit : PLAN_TAX.onValueSplitSome}`;
  // CR-0074: one sentence where the units of a purchase without a price are the rest of the units on file
  const rest = worked.filter((s) => s.unitsRest);
  const restSaid = rest.length === 0 ? '' : ` One purchase of ${rest.length === 1 ? '1 holding' : `each of ${rest.length} holdings`} sold has no price on file, so ${PLAN_TAX.unitsRest}: ${salesNamed(t, labelOf, rest)}.`;
  const wholeToo = worked.some((s) => s.unitStep === 1) ? PLAN_TAX.wholeUnit : '';
  // the slide's foot: "no units on file" only where that is the reason of every sale; else the paragraph gives each reason
  const way = anyUnits ? PLAN_TAX.onUnits : `worked on value, oldest purchase first${whys.every((g) => g.why === 'no-units') ? ' (no units on file)' : ''}`;
  const wayShort = anyUnits ? PLAN_TAX.onUnitsShort : way;
  const byValue = `The amount of the plan is taken from the oldest purchases first, at the values of ${asOnText}, as if the whole plan were carried out on that day.`;
  const oneReason = whys.length === 1 ? `worked on value: ${PLAN_TAX.valueWhy[whys[0]!.why]}` : null;
  const first = anyUnits
    ? `Each sale is worked on the number of units sold: the amount of the plan at the value of one unit on ${asOnText}, to the nearest 0.001 unit${wholeToo}, taken from the oldest units first, as if the whole plan were carried out on that day.${restSaid}${reasons}${approx}`
    : oneReason !== null ? `Each sale is ${oneReason}. ${byValue}${approx}`
    : `${reasons.trim()} ${byValue}${approx}`;
  paragraphs.push({
    id: 'how', lead: 'How it is worked.',
    text: `${first} ${rates ? `Rates: ${rates}.` : 'The sales realise no gain, so no tax arises on them.'} ${ex ? `${ex} ` : ''}Gains are shown before losses; a loss is set against gains of the same investor only${clients.length > 1 ? ', never across the family' : ''}.${realised.map((x) => ` ${x}`).join('')}`,
  });
  const sur = surchargeText(t, labelOf);
  if (sur) paragraphs.push({ id: 'surcharge', lead: t.clients.some((c) => c.step !== null) ? 'Surcharge and cess.' : 'Surcharge.', text: sur });
  const leftOut = planTaxLeftOut(t, labelOf);
  const slab = slabText(t, choice, leftOut.find((x) => x.id === 'slab'));
  if (slab) paragraphs.push({ id: 'slab', lead: 'At the slab rate.', text: slab });
  if (gf.length > 0) paragraphs.push({ id: 'grandfather', lead: 'Bought before 1 Feb 2018.', text: `The sales take ${plural(gf.length, 'lot', 'lots')} bought before 1 Feb 2018, worth ${planMoney(gf.reduce((a, l) => a + l.value, 0))}. ${TAX_GRANDFATHER_NOTE}` });
  const notIn = leftOut.filter((x) => x.id !== 'slab');
  // said FIRST among the notes: whatever a later layout does with the room, what the figure leaves out is the last thing to give way
  if (notIn.length > 0) paragraphs.unshift({ id: 'left-out', lead: 'Not included.', text: notIn.map((x) => x.long).join(' ') });
  const unused = t.family.lossUnused ?? 0;
  paragraphs.push({
    id: 'outside', lead: 'Also outside this estimate.',
    text: `Exit load on the sales is not assessed. ${counted ? 'Of the gains already realised this tax year only the exemption used, the losses left and, for the surcharge, their size are counted: the tax on them is not in this figure, and all the gains and losses of the year set off together could be taxed less. Losses brought forward are not counted' : 'Gains already booked this tax year and losses brought forward are not counted'}, and every investor is taken as a resident individual.${unused > 1e-6 ? ` Losses of ${planMoney(unused)} meet no gain of the plan; ${counted ? 'what is left of them at the end of the year can be carried forward for up to eight tax years, when the return is filed by the due date' : 'whether they can be carried forward is not assessed'}.` : ''}${booked === null ? '' : ` ${booked}`}`,
  });
  const partial = leftOut.length > 0;
  const tot = all.taxTotal, base = all.tax;
  const amount = (v: number): string => (Math.abs(v) < 0.005 ? 'nil' : planMoney(v));
  const figure = tot !== null ? (Math.abs(tot) < 0.005 ? 'nil' : `${planMoney(tot)} with surcharge and cess`) : base !== null ? `${amount(base)} before surcharge and cess` : null;
  const excluding = leftOut.length ? `, excluding ${list(leftOut.map((x) => x.short))}` : '';
  const text = figure === null
    ? (all.noRate ? `Tax on the sales: the gains of ${planMoney(t.family.slabGain ?? 0)} are taxed at the investor's slab rate, with no figure here.` : 'Tax on the sales: not assessed.')
    : `Estimated tax on the sales, ${wayShort}: ${figure}${excluding}.`;
  // D460: the basis in short, for a deck that prints the figure without the slide
  const x = exemptionState(t, choice, from), byReport = x?.known.some((u) => u.report && u.v > 0) === true;
  const basis = [
    // beside sales on units, the holdings worked on value are counted here too (where every sale is on value the sentence itself says so)
    anyUnits && onValue.length > 0 ? `${plural(onValue.length, 'holding', 'holdings')} worked on value` : null,
    surchargeBasis(t, labelOf),
    x === null ? null : x.limit === null || x.unknown.length > 0 ? 'the yearly exemption not applied where its use is not known' : x.known.every((u) => u.v === 0) ? (x.known.every((u) => u.report) ? `the yearly exemption unused so far, ${FROM_REPORT}` : 'the yearly exemption taken as unused')
      : byReport ? `the yearly exemption less the amount used, ${FROM_REPORT}${x.known.some((u) => u.typed && u.v > 0) ? ' or as entered' : ''}` : 'the yearly exemption less the amount entered as used',
    setOffs.some((h) => (h.realisedLosses?.usedLt ?? 0) + (h.realisedLosses?.usedSt ?? 0) > 0.5) ? `losses already realised this year set off too, ${FROM_REPORT}` : null,
    gf.length > 0 ? 'tax on units bought before 1 Feb 2018 may be overstated' : null,
    'not tax advice',
  ].filter((s): s is string => s !== null);
  return {
    kind: 'tax', asOnText, rows, all, investors, paragraphs,
    ...(from === null ? {} : { reportNote: counted ? `The capital gains report counts here for ${taxYearLabel(t.fy)}, to ${asOnText}, for each investor: ${taken.join('; ')}.${unsaid ? ' Where it cannot say the exemption used, none is applied.' : ''}`
      : entries.length > 0 ? `The capital gains report has sales of ${taxYearLabel(t.fy)}, to ${asOnText}, but cannot say the exemption these investors have used: none is applied for them.`
      : `The capital gains report holds no sale of these investors in ${taxYearLabel(t.fy)} to ${asOnText}, the tax year of this plan: it changes nothing here.` }),
    foot: [`Estimates at the values of ${asOnText}, ${way}, on purchase lots rebuilt from the transactions on file.`, PLAN_TAX.advice],
    actionsNote: `${text} ${PLAN_TAX.exitLoad}`,
    actionsAlone: [text, `Basis: ${basis.join('; ')}.`, PLAN_TAX.exitLoad],
    actionsHidden: `${PLAN_TAX.hidden} ${PLAN_TAX.exitLoad}`,
    leftOut, way,
    headline: { taxTotal: tot, tax: base, text, partial, nextStep: figure === null ? null : `Tax on the sales, as estimated: ${figure}${excluding}.` },
    engine: t,
  };
}

/** Whether there is a tax figure another slide of the deck may lean on (D459), and whether it leaves some sales out; null: no figure. */
export const planTaxSaid = (t: PlanTaxVM | null | undefined): { part: boolean } | null => (t?.kind === 'tax' && (t.headline.taxTotal !== null || t.headline.tax !== null) ? { part: t.headline.partial } : null);

/**
 * D460: where a deck prints the estimated tax of the plan. A figure never stands without its basis in the same deck: on Cost and
 * Tax Impact ('slide'); that slide left out, under Portfolio Actions with the basis in short ('actions') while `keeps` says the
 * footnote has room for those sentences; else it is not printed at all ('hidden', and the adviser is told to tick the slide).
 * Null: the deck has no figure to print.
 */
export type PlanTaxPlace = 'slide' | 'actions' | 'hidden' | null;
export function planTaxPlace(t: PlanTaxVM | null | undefined, has: { slide: boolean; actions: boolean }, keeps: (sentences: readonly string[]) => boolean): PlanTaxPlace {
  if (t?.kind !== 'tax' || !planTaxSaid(t)) return null;
  if (has.slide) return 'slide';
  if (!has.actions) return null;
  return keeps(t.actionsAlone) ? 'actions' : 'hidden';
}
/** What Portfolio Actions prints of the plan's tax for that place; undefined: nothing is known of the plan's tax. */
export function planTaxActionsNote(t: PlanTaxVM | null | undefined, place: PlanTaxPlace): string | readonly string[] | undefined {
  if (!t) return undefined;
  return t.kind === 'tax' && place === 'actions' ? t.actionsAlone : t.kind === 'tax' && place === 'hidden' ? t.actionsHidden : t.actionsNote;
}

/** CR-0066: the Review Snapshot's line of next steps for that place: the figure is named only in a deck that prints it with its basis
 * (D460: on Cost and Tax Impact, or under Portfolio Actions with the basis in short); else null, and the Snapshot keeps its own words. */
export const planTaxNextStep = (t: PlanTaxVM | null | undefined, place: PlanTaxPlace): string | null => (t?.kind === 'tax' && (place === 'slide' || place === 'actions') ? t.headline.nextStep : null);

/**
 * The analyst's entries as the tax of a plan takes them: section 7's own (the slab rate that orders the set-off, the exemption
 * already used) and, for each investor, the surcharge rate entered (D469: it goes to the tax of the plan alone; section 7's own
 * figures do not read it). ONE mapping: the plan's tax (planTaxOfReview) and the same sales in stages (views/plan-stages-vm.ts
 * planStagesOfReview) take their entries from here, so that one entry moves Cost and Tax Impact, What to Sell, and When, the block
 * of section 6 and the workbook's sheet alike.
 */
export function planTaxInputsOf(choice: TaxChoice, review: Review, asOnDay: DayNumber, exemption?: ReportTax['exemption']): NonNullable<PlanTaxContext['inputs']> {
  const inputs = taxInputsOf(choice, review, asOnDay, exemption);
  return { personYear: inputs.personYear.map((p) => ({ ...p, surchargePct: choice.surcharge?.[clientKeyOf(p.clientId)] ?? null })), exemptionUsed: inputs.exemptionUsed };
}
/**
 * CR-0069 (D497, D502, D508): all that the tax of a plan is worked with, for both of its readers: the entries above and, `from` the
 * capital gains report accepted in section 1 (views/tax-vm.ts taxOfReport), the exemption it has used, the losses it leaves and the
 * gains its surcharge band counts, of this tax year. Null: no report, and the context is the one of before.
 */
export function planTaxContextOf(choice: TaxChoice, review: Review, asOnDay: DayNumber, from: ReportTax | null = null): PlanTaxContext {
  return { asOn: asOnDay, inputs: planTaxInputsOf(choice, review, asOnDay, from?.exemption), table: TAX_RULES_V1, ...(from ? { realisedLosses: from.losses, realisedGains: from.gains } : {}) };
}

let memo: { key: readonly unknown[]; out: PlanTaxVM } | null = null;

/**
 * The plan's tax for the review: section 7's own lots (the transactions file accepted in section 1, the same as-on day and
 * the same entries of slab rate and exemption used), and what the plan does to each holding. The last result is kept.
 * CR-0069: `report`, the capital gains report accepted in section 1: the exemption it has used and the losses it leaves this tax year,
 * as section 7's harvest reads them; without it nothing changes.
 */
export function planTaxOfReview(review: Review | null, irr: IrrFileImport | null, valuationDay: DayNumber | null, choice: TaxChoice, changes: readonly PlanChange[],
  text: BlockText = domBlockText, aifUploaded: AifTable | null = null, report: CgImport | null = null): PlanTaxVM {
  const sells = changes.some((c) => c.after < c.before);
  if (!review || !sells) return noPlanTax('sale');
  if (!irr) return noPlanTax('file');
  const asOn = taxAsOnOf(review, valuationDay, irr.asOn.kind === 'value' ? irr.asOn.v : null);
  if (!asOn) return noPlanTax('date');
  const tax = taxOfReview(review, irr, asOn.day, choice, text, aifUploaded, report);
  const from = report ? taxOfReport(review, report, irr, asOn.day, choice, text, aifUploaded) : null;
  // CR-0066: the screen asks at every draw, so the plan is known by what it does, not by the object that holds it: the tax is
  // worked once for a plan, the entries and the files, and read from here until one of them changes
  const key = [tax, changes.map((c) => `${c.holdingId}:${c.before}:${c.after}:${c.units ? `${c.units.before}>${c.units.after}` : ''}`).join('|'), review, JSON.stringify(choice), report];
  if (memo && memo.key.every((k, i) => k === key[i])) return memo.out;
  // D469, CR-0069: the entries with the surcharge rate entered for an investor, and what the report says: the one mapping the plan in stages reads too
  const t = planTax(tax.holdings.lots, review.holdings, changes, planTaxContextOf(choice, review, asOn.day, from));
  const out = planTaxVMOf(t, review, choice, from);
  memo = { key, out };
  return out;
}
