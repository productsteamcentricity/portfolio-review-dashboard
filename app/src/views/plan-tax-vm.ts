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
import { planTax, type PlanChange, type PlanLeftOutKind, type PlanSale, type PlanTax, type PlanTaxClient } from '../engine/tax/plan-tax.ts';
import { SURCHARGE_BANDS, TAX_RULES_V1 } from '../engine/tax/rules.ts';
import { formatIndian, displayRounded } from './format.ts';
import { clientKeyOf, taxAsOnOf, taxInputsOf, taxOfReview, type AifTable, type TaxChoice } from './tax-vm.ts';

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

export const PLAN_TAX = {
  title: 'Cost and Tax Impact',
  tableHead: 'TAX ON THE SALES OF THE PLAN, BY INVESTOR',
  textHead: 'HOW THE ESTIMATE IS MADE AND WHAT IT LEAVES OUT',
  /** The words of each column, in order. */
  heads: ['Investor', 'Value redeemed', 'Long-term gains', 'Short-term gains', 'Losses set off', 'Exemption applied', 'Gains at slab rate (not in the tax)', 'Tax before surcharge and cess', 'Surcharge and cess', 'Tax with surcharge and cess'],
  totalLabel: 'Total',
  exitLoad: 'Exit load: not assessed.',
  /** Where there is no figure: the sentence under Portfolio Actions, which says what is missing, and the picker's reason, which says what to load. */
  none: {
    file: { line: 'Tax on the sales: not assessed, as the transactions file is not loaded.', reason: 'Load the transactions file in section 1 (Uploads and inputs) to work out the tax of the plan' },
    date: { line: 'Tax on the sales: not assessed, as the review has no date to measure holding periods to.', reason: 'The tax of the plan needs a date to measure holding periods to: the review has none' },
    lots: { line: 'Tax on the sales: not assessed, as the transactions on file do not give the purchase lots of the holdings sold.', reason: 'The transactions file does not give the purchase lots of any holding the plan sells' },
    sale: { line: 'No holding is sold, so no tax or exit load arises.', reason: 'The plan sells nothing, so no tax arises' },
  },
  advice: 'Planning estimates, not tax advice.',
} as const;

export type PlanTaxVM =
  /** No figure: `actionsNote` is the sentence under Portfolio Actions, `reason` the picker's; `sells`: the plan sells something. */
  | { kind: 'none'; line: string; reason: string; actionsNote: string; sells: boolean }
  | {
    kind: 'tax';
    asOnText: string;
    rows: PlanTaxRow[];
    /** The family's row: the one row of a single investor, else the total. */
    all: PlanTaxRow;
    paragraphs: PlanTaxParagraph[];
    /** The footnote's sentences. */
    foot: string[];
    /** The sentence under Portfolio Actions, in place of "not assessed". */
    actionsNote: string;
    /** For the Review Snapshot (a later piece wires it): the tax with surcharge and cess, in rupees, null when not known, and its words. */
    headline: { taxTotal: number | null; tax: number | null; text: string; partial: boolean };
    engine: PlanTax;
  };

const WHY: Readonly<Record<PlanLeftOutKind, string>> = {
  'not-reconciled': 'the transactions on file do not account for the units held',
  'no-tax-class': 'no tax class could be set',
  'per-security': 'a portfolio service is taxed on each security it sells',
  'pass-through': 'an alternative fund passes its gains through by its own statement',
  'fund-level': 'an alternative fund of this kind is taxed inside the fund',
  'no-record': 'no purchase record',
};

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

/** What the Sec 198 exemption is and how much of it is taken as used already (D457 point 5). */
function exemptionText(t: PlanTax, labelOf: (id: ClientId | null) => string, choice: TaxChoice): string | null {
  const own = t.clients.filter((c) => c.setOff && c.setOff.pools.some((p) => p.s198));
  if (own.length === 0) return null;
  const limit = own.map((c) => c.setOff!.exemption.limit).find((v) => v.kind === 'value');
  if (!limit || limit.kind !== 'value') return 'No yearly exemption is applied to the long-term equity gains: its amount for this tax year is not on record.';
  const lead = `Long-term gains on equity (${t.fy >= 2026 ? 'Sec 198' : 'Sec 112A'}) are taxed above ${rupees(limit.v)} a person a year`;
  const used = own.map((c) => {
    const e = c.setOff!.exemption, typed = choice.used[clientKeyOf(c.clientId)] !== undefined;
    return { c, known: e.used.kind === 'value' && e.reason === null, v: e.used.kind === 'value' ? e.used.v : 0, typed };
  });
  const unknown = used.filter((u) => !u.known);
  const known = used.filter((u) => u.known);
  const parts: string[] = [];
  if (known.length > 0) {
    if (known.every((u) => u.v === 0)) parts.push(known.some((u) => u.typed) ? 'none of it is used so far this year' : 'none of it is taken as used so far this year, as no amount was entered');
    else if (known.length === 1 && t.clients.length === 1) parts.push(`${rupees(known[0]!.v)} of it is entered as used already this year`);
    else parts.push(`used already this year, as entered: ${known.map((u) => `${labelOf(u.c.clientId)} ${rupees(u.v)}`).join(', ')}`);
  }
  if (unknown.length > 0) parts.push(`no exemption is applied for ${list(unknown.map((u) => labelOf(u.c.clientId)))}, as the amount already used is not known`);
  return `${lead}; ${parts.join('; ')}.`;
}

function surchargeText(t: PlanTax, labelOf: (id: ClientId | null) => string): string | null {
  const steps = t.clients.filter((c) => c.step !== null);
  if (steps.length === 0) return null;
  const { cap, cessRate } = steps[0]!.step!;
  const bands = (SURCHARGE_BANDS.find((y) => t.fy >= y.fyFrom && t.fy <= y.fyTo)?.bands ?? []).filter((b) => b.rate <= cap + 1e-9);
  const scale = bands.length > 0 ? `nil up to ${bandAmount(bands[0]!.above)}, ${bands.map((b) => `${planRate(b.rate)} above ${bandAmount(b.above)}`).join(', ')}` : '';
  const said = (r: number): string => (r === 0 ? 'nil' : planRate(r));
  // each rate once, the highest first, with its investors; the last group of a longer family reads "the others"
  const rates = [...new Set(steps.map((c) => c.step!.rate))].sort((a, b) => b - a);
  const here = rates.length === 1 ? `here ${said(rates[0]!)}` : `here ${rates.map((r, i) => {
    const who = steps.filter((c) => c.step!.rate === r).map((c) => labelOf(c.clientId));
    return `${said(r)} for ${i === rates.length - 1 && who.length > 2 ? 'the others' : list(who)}`;
  }).join(', ')}`;
  return `Surcharge is taken by the size of these gains alone (${scale ? `${scale}; ` : ''}${here}); other income, not known here, can raise it to the ${planRate(cap)} cap on capital gains. Cess of ${planRate(cessRate)} is added on tax and surcharge. Marginal relief is not applied.`;
}

/** The gains at the slab rate: what is left of them, outside the tax figure, and the slab rate the order of set-off was worked with. */
function slabText(t: PlanTax, choice: TaxChoice): string | null {
  const own = t.clients.filter((c) => c.setOff !== null && c.setOff.pools.some((p) => p.rate === null && p.rateMissing === null));
  if (own.length === 0) return null;
  const left = t.family.slabGain ?? 0;
  const first = left > 1e-6 ? `Gains of ${planMoney(left)} are taxed at the investor's slab rate and are not included in the tax figure.` : 'The gains at the slab rate are taken up by losses, so none is left to tax.';
  const pcts = [...new Set(own.map((c) => c.setOff!.slab.pct))];
  // section 7 hands the engine its own default as an entry (views/tax-vm.ts taxInputsOf): "as entered" only for a typed rate
  const entered = own.every((c) => choice.slab[clientKeyOf(c.clientId)] !== undefined);
  const rate = pcts.length === 1 && pcts[0] !== null && pcts[0] !== undefined ? `the slab rate taken as ${planRate(pcts[0] / 100)}${entered ? ', as entered' : ''}` : pcts.every((p) => p !== null) ? 'the slab rate as entered for each investor' : null;
  return `${first}${rate ? ` A loss is set first against the gain taxed highest, with ${rate}.` : ''}`;
}

function leftOutText(t: PlanTax, labelOf: (id: ClientId | null) => string): string | null {
  const parts: string[] = [];
  if (t.leftOut.length > 0) {
    const by = new Map<PlanLeftOutKind, PlanSale[]>();
    for (const s of t.leftOut) by.set(s.leftOut as PlanLeftOutKind, [...(by.get(s.leftOut as PlanLeftOutKind) ?? []), s]);
    const total = t.leftOut.reduce((a, s) => a + s.value, 0);
    const groups = [...by].map(([kind, xs]) => {
      const shown = [...xs].sort((a, b) => b.value - a.value);
      const names = shown.slice(0, 4).map((s) => `${named(s.name)} (${t.clients.length > 1 ? `${labelOf(s.clientId)}, ` : ''}${planMoney(s.value)})`);
      return `${names.join(', ')}${shown.length > 4 ? ` and ${shown.length - 4} more` : ''}, as ${WHY[kind]}`;
    });
    parts.push(`${plural(t.leftOut.length, 'holding sold', 'holdings sold')}, worth ${planMoney(total)}, ${t.leftOut.length === 1 ? 'is' : 'are'} outside the gains and the tax: ${groups.join('; ')}.`);
  }
  const locked = t.sales.reduce((a, s) => a + s.other.locked, 0);
  if (locked > 1e-6) parts.push(`${planMoney(locked)} of the sales is in units still inside their lock-in, which cannot be sold yet and are in no figure.`);
  const noCost = t.clients.reduce((a, c) => a + (c.setOff?.gainUnknown ?? 0), 0);
  if (noCost > 0) parts.push(`The cost of ${plural(noCost, 'holding sold', 'holdings sold')} is not on file, so ${noCost === 1 ? 'its gain is' : 'their gains are'} not known and not counted.`);
  return parts.length ? parts.join(' ') : null;
}

/** No figure, and why. */
export function noPlanTax(why: keyof typeof PLAN_TAX.none): Extract<PlanTaxVM, { kind: 'none' }> {
  const { line, reason } = PLAN_TAX.none[why];
  return { kind: 'none', line, reason, actionsNote: why === 'sale' ? line : `${line} ${PLAN_TAX.exitLoad}`, sells: why !== 'sale' };
}

/** The view-model from the engine's result. */
export function planTaxVMOf(t: PlanTax, review: Review, choice: TaxChoice): PlanTaxVM {
  if (t.sales.length === 0) return noPlanTax('sale');
  if (t.worked === 0) return noPlanTax('lots');
  const labelOf = (id: ClientId | null): string => named(id === null ? '(unnamed)' : review.labels.clients[id] ?? t.clients.find((c) => c.clientId === id)?.clientLabel ?? 'Client');
  const order = new Map(review.clients.map((c, i) => [c.id as ClientId | null, i]));
  const clients = [...t.clients].sort((a, b) => (order.get(a.clientId) ?? 1e9) - (order.get(b.clientId) ?? 1e9));
  const noRate = (c: PlanTaxClient): boolean => c.setOff !== null && c.setOff.allSlab !== null;
  const rows = clients.map((c, i) => rowOf(`c${i}`, labelOf(c.clientId), false, c, noRate(c)));
  const all = clients.length === 1 ? rows[0]! : rowOf('total', PLAN_TAX.totalLabel, true, t.family, clients.filter((c) => c.setOff !== null).every(noRate));
  const asOnText = formatDay(t.asOn);
  const gf = t.sales.some((s) => s.lots.some((l) => l.grandfathered));
  const paragraphs: PlanTaxParagraph[] = [];
  const ex = exemptionText(t, labelOf, choice);
  paragraphs.push({
    id: 'how', lead: 'How it is worked.',
    text: `Each sale takes the oldest units first, at the values of ${asOnText}, as if the whole plan were carried out on that day. Rates: ${ratesText(t)}. ${ex ? `${ex} ` : ''}Gains are shown before losses; a loss is set against gains of the same investor only${clients.length > 1 ? ', never across the family' : ''}.${gf ? ' Units bought before 1 Feb 2018 are taken at their actual cost.' : ''}`,
  });
  const sur = surchargeText(t, labelOf);
  if (sur) paragraphs.push({ id: 'surcharge', lead: 'Surcharge and cess.', text: sur });
  const slab = slabText(t, choice);
  if (slab) paragraphs.push({ id: 'slab', lead: 'At the slab rate.', text: slab });
  const left = leftOutText(t, labelOf);
  if (left) paragraphs.push({ id: 'left-out', lead: 'Not included.', text: left });
  const unused = t.family.lossUnused ?? 0;
  paragraphs.push({
    id: 'outside', lead: 'Also outside this estimate.',
    text: `Exit load on the sales is not assessed. Gains already booked this tax year and losses brought forward are not counted, and every investor is taken as a resident individual.${unused > 1e-6 ? ` Losses of ${planMoney(unused)} that no gain of the plan takes can be carried forward.` : ''}`,
  });
  const partial = t.leftOut.length > 0 || (t.family.slabGain ?? 0) > 1e-6 || t.clients.some((c) => (c.setOff?.gainUnknown ?? 0) > 0 || c.sales.some((s) => s.other.value > 1e-6));
  const tot = all.taxTotal, base = all.tax;
  const without = [t.leftOut.length > 0 ? plural(t.leftOut.length, 'holding', 'holdings') + ' not assessed' : null, (t.family.slabGain ?? 0) > 1e-6 ? 'gains at the slab rate' : null].filter((x): x is string => x !== null);
  const figure = tot !== null ? `${planMoney(tot)} with surcharge and cess` : base !== null ? `${planMoney(base)} before surcharge and cess` : null;
  const text = figure === null
    ? (all.noRate ? `Tax on the sales: the gains of ${planMoney(t.family.slabGain ?? 0)} are taxed at the investor's slab rate, with no figure here.` : 'Tax on the sales: not assessed.')
    : `Estimated tax on the sales: ${figure}${without.length ? `, excluding ${without.join(' and ')}` : ''}.`;
  return {
    kind: 'tax', asOnText, rows, all, paragraphs,
    foot: [`Estimates at the values of ${asOnText}, on purchase lots rebuilt from the transactions on file.`, PLAN_TAX.advice],
    actionsNote: `${text} ${PLAN_TAX.exitLoad}`,
    headline: { taxTotal: tot, tax: base, text, partial },
    engine: t,
  };
}

/** Whether there is a tax figure another slide of the deck may lean on (D459), and whether it leaves some sales out; null: no figure. */
export const planTaxSaid = (t: PlanTaxVM | null | undefined): { part: boolean } | null => (t?.kind === 'tax' && (t.headline.taxTotal !== null || t.headline.tax !== null) ? { part: t.headline.partial } : null);

let memo: { key: readonly unknown[]; out: PlanTaxVM } | null = null;

/**
 * The plan's tax for the review: section 7's own lots (the transactions file accepted in section 1, the same as-on day and
 * the same entries of slab rate and exemption used), and what the plan does to each holding. The last result is kept.
 */
export function planTaxOfReview(review: Review | null, irr: IrrFileImport | null, valuationDay: DayNumber | null, choice: TaxChoice, changes: readonly PlanChange[],
  text: BlockText = domBlockText, aifUploaded: AifTable | null = null): PlanTaxVM {
  const sells = changes.some((c) => c.after < c.before);
  if (!review || !sells) return noPlanTax('sale');
  if (!irr) return noPlanTax('file');
  const asOn = taxAsOnOf(review, valuationDay, irr.asOn.kind === 'value' ? irr.asOn.v : null);
  if (!asOn) return noPlanTax('date');
  const tax = taxOfReview(review, irr, asOn.day, choice, text, aifUploaded);
  const key = [tax, changes, review, JSON.stringify(choice)];
  if (memo && memo.key.every((k, i) => k === key[i])) return memo.out;
  const inputs = taxInputsOf(choice, review, asOn.day);
  const t = planTax(tax.holdings.lots, review.holdings, changes, { asOn: asOn.day, inputs: { personYear: inputs.personYear, exemptionUsed: inputs.exemptionUsed }, table: TAX_RULES_V1 });
  const out = planTaxVMOf(t, review, choice);
  memo = { key, out };
  return out;
}
