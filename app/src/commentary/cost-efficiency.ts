// CR-0055: what the Cost Efficiency slide (C-47) says, on its one page: the cost of the portfolio against the ceiling of its risk
// profile, the figures of its tiles, its five largest fees with everything else in one line, and what they mean, by rule. The figures
// are the cost section's own lines (insights/facts.ts Stage2CostFacts) and the cost page's table, which the workbook's Cost Efficiency
// sheet prints for every holding; here they are only picked, added up and printed. Everything is in one unit, Lakh: a fund's yearly
// fee is too small to read in Crore. A holding with no fee on file is in no total, and the footnote says how many there are and their value.

import type { PortfolioFacts, Stage2CostFacts, Stage2CostLine } from '../insights/facts.ts';
import { costOf, hasFees, isFee } from './cost-fees.ts';
import type { EvidenceTable } from '../insights/pages-stage2-tables.ts';
import { fundOfLine } from '../insights/pages-stage2-tables.ts';
import { ipsRowOf, profileOf } from '../insights/exposure.ts';
import { schemeName } from '../engine/match/scheme-key.ts';
import { readingOf } from '../insights/readings.ts';
import type { DisplayUnit } from '../model/review.ts';
import { PERF_06_LAG_HUNDREDTHS } from '../observations/rules/perf-06.ts';
import { fromCrore } from '../engine/units.ts';
import { displayRounded, formatIndian } from '../views/format.ts';
import type { S2DeckPage } from '../views/cio-stage2-vm.ts';
import { deckAmount, deckMoney, deckPct, deckUnitName } from '../exports/pptx/deck-format.ts';
import type { Scene } from './observations.ts';
import { advise, LEFT_ALONE, lineTarget, type PlanOnDeck } from './plan.ts';
import { checked, joinList, Said } from './say.ts';

/** D356: the unit of the slide, whatever the deck's. */
export const COST_UNIT: DisplayUnit = 'lakh';
/** The owner's number of fees shown one by one (28 Dec 2026). */
export const MOST_FEES = 5;
/** The least share of the yearly cost, percent, before the slide speaks of one fund's fee beside its results. */
export const LEAST_SHARE = 10;
/** Holdings with no disclosed fee that the footnote names. */
const MOST_NAMED = 3;
const RUPEES_PER_CR = 1e7;
const ASSUMED: Readonly<Record<string, string>> = { 'pms-default': 'PMS', 'aif-default': 'AIF' };

export type CostRow = { kind: 'fee' | 'others' | 'no-fee' | 'total'; name: string; value: string; ratio: string; fee: string };
export type CostTile = { id: 'total' | 'rate' | 'parts' | 'regular'; value: string; label: string; negative?: boolean };
export type CostSlideVM = {
  title: string;
  /** What the portfolio costs, against the ceiling. */
  lead: string;
  tiles: CostTile[];
  chart: { title: string; series: string; bars: Array<{ name: string; ratio: string; value: number }> };
  table: { title: string; head: [string, string, string, string]; rows: CostRow[] };
  /** What it means, by rule; then each line of the cost page ticked for the deck, in the analyst's words, as typed, where
   * he edited it. */
  meaning: Array<{ text: string; edited: boolean }>;
  /** The footnote's sentences, each with its shorter forms after it. */
  notes: Array<string | string[]>;
  setAside: S2DeckPage['setAside'];
};
export type CostSlideInput = {
  facts: PortfolioFacts;
  /** The page's tables, every column, as the workbook writes them (S2PageVM.fullTables). */
  full: readonly EvidenceTable[];
  page: S2DeckPage;
  /** The gap to the benchmark that the Performance slide prints, and the plans the deck shows (CR-0047). */
  regularGap: Scene['regularGap'];
  plans: readonly PlanOnDeck[];
};

const feeCr = (l: Stage2CostLine): number => (l.rupeesPerYear ?? 0) / RUPEES_PER_CR;
const sum = <T>(xs: readonly T[], of: (x: T) => number): number => xs.reduce((t, x) => t + of(x), 0);

const inUnit = (cr: number): number => displayRounded(fromCrore(cr, COST_UNIT));
/** The rest of a printed total after its printed parts, so that the rows add up to the total as printed; its own rounded figure where
 * roundings alone would take the rest below zero. */
function rest(totalCr: number, partsCr: readonly number[], ownCr: number): number {
  const left = displayRounded(inUnit(totalCr) - sum(partsCr, inUnit));
  return left < 0 && ownCr >= 0 ? inUnit(ownCr) : left;
}
/** Parts as they print, adding up to the total as it prints: each its own rounded figure, and the hundredths the roundings miss all on one
 * row, the largest of `takers` where given (the rows that gather holdings) and else the largest of all; of rows that print alike, the
 * last where it goes down, so that the order stays. More hundredths than parts are no rounding: the parts stay. */
export function addingUp(totalCr: number, partsCr: readonly number[], takers: readonly number[] = []): number[] {
  const out = partsCr.map(inUnit);
  const miss = Math.round((inUnit(totalCr) - sum(out, (x) => x)) * 100);
  if (miss === 0 || Math.abs(miss) > out.length) return out;
  const largest = (at: readonly number[]): number => at.reduce((a, b) => (out[b]! > out[a]! || (miss < 0 && out[b] === out[a]) ? b : a));
  const gather = takers.length > 0 ? largest(takers) : -1;
  const to = gather >= 0 && out[gather]! + miss / 100 >= 0 ? gather : largest(out.map((_x, i) => i));
  out[to] = displayRounded(out[to]! + miss / 100);
  return out;
}
/** The fees of the lines, one by one from the largest; two holdings of one short name keep their full names. */
function named(lines: readonly Stage2CostLine[]): Array<{ l: Stage2CostLine; name: string }> {
  const short = lines.map((l) => schemeName(l.name));
  return lines.map((l, i) => ({ l, name: short.filter((x) => x === short[i]).length > 1 ? l.name : short[i]! }));
}
const holdings = (n: number): string => `${formatIndian(n, 0)} ${n === 1 ? 'holding' : 'holdings'}`;

/** The holdings with no disclosed fee, the largest named; then without the names, where the footnote has no room for them. */
function leftOut(names: readonly string[], value: string): string[] {
  const start = `Not in the total: ${holdings(names.length)} of ${value} with no disclosed fee`, more = names.length - MOST_NAMED;
  const list = more > 0 ? `${names.slice(0, MOST_NAMED).join(', ')} and ${more} more` : joinList(names);
  return [`${start} (${list}${more > 0 ? ": see the workbook's Cost Efficiency sheet" : ''}).`, `${start}: see the workbook's Cost Efficiency sheet.`, `${start}.`];
}
/** What the Regular plans cost a year above their Direct plans, Crore: the column "Above Direct" of the workbook's table, added up. */
function regularOf(full: readonly EvidenceTable[]): { cr: number; n: number; of: number } {
  const rows = full.find((t) => t.id === 'cost.lines')?.rows.filter((r) => r.kind !== 'total') ?? [];
  const regular = rows.filter((r) => { const p = r.cells.plan; return p !== undefined && 't' in p && p.t === 'Regular'; });
  const both = regular.flatMap((r) => { const d = r.cells.diffRs; return d && 'n' in d ? [d.n / RUPEES_PER_CR] : []; });
  return { cr: sum(both, (x) => x), n: both.length, of: regular.length };
}

function leadOf(facts: PortfolioFacts, cost: Stage2CostFacts, totalCr: number, unknownCr: number): string {
  const said = new Said(COST_UNIT);
  const rate = said.pct(cost.totalBp / 100, 'cost');
  const base = inUnit(unknownCr) === 0 ? `${rate} of its value` : `${rate} of the ${said.money(cost.pricedCr, 'value with a fee')} whose fee is known or assumed`;
  const opening = `The portfolio costs ${said.money(totalCr, 'cost')} a year, ${base}`;
  const prof = facts.detail ? profileOf(facts.detail) : null;
  if (!prof || 'missing' in prof) return checked(`${opening}.`, said) ?? '';
  const ceiling = prof.p.costCeilingBp;
  // the verdict is the compliance table's own, where the scope has one
  const above = facts.detail && ipsRowOf(facts.detail, 'portCost') ? ipsRowOf(facts.detail, 'portCost')!.breach : cost.totalBp > ceiling;
  const over = said.gap((cost.totalBp - ceiling) / 100, 'cost above the ceiling');
  const side = above ? (over === '0 bps' ? 'above' : `${over} above`) : 'inside';
  return checked(`${opening}. That is ${side} the ceiling of ${said.pct(ceiling / 100, 'limit')} of the ${said.name(prof.p.profile)} profile.`, said) ?? '';
}

/** An engine line of the cost page in the slide's words and its one unit: an amount in Crore or in rupees is the same printed amount in Lakh,
 * no digit added: which unrounded figure it was made from is not known here, and is never guessed from another figure of the page. An analyst's
 * own words never come here. */
export function pageLine(text: string, split: { total: number; assumed: number; kinds: readonly string[] }): string {
  // the line on what is disclosed and what is assumed, in the figures of the tiles, its parts adding up to the ratio as printed
  if (/^On the cost against the profile's ceiling, /.test(text)) {
    if (split.kinds.length === 0) return 'All of this cost is disclosed by the funds; no fee is assumed for a PMS or an AIF.';
    const total = displayRounded(split.total), assumed = displayRounded(split.assumed);
    return `Of the ${deckPct(total)} a year, ${deckPct(displayRounded(total - assumed))} is disclosed by the funds and ${deckPct(assumed)} is assumed for ${joinList(split.kinds)}, which ${split.kinds.length === 1 ? 'has' : 'have'} no disclosed fee on file.`;
  }
  return text.replace(/\bRs (-?\d(?:[\d,]*\d)?)(\.\d+)?(?: (Cr|lakh)\b)?/g, (_m, whole: string, dec: string | undefined, unit: string | undefined) => {
    const digits = (dec ?? '.').length - 1, v = Number(`${whole.replace(/,/g, () => '')}${dec ?? ''}`), per = unit === 'Cr' ? 1 : unit === 'lakh' ? 100 : RUPEES_PER_CR;
    return `\u20b9${formatIndian((v / per) * 100, unit === 'Cr' ? Math.max(0, digits - 2) : unit === 'lakh' ? digits : 2)} L`;
  });
}

/** The largest fees paid on active funds that trail their benchmark, as the Performance slide prints them, on two periods or more by
 * the least gap the Observations call behind; a fund the Observations may call ahead of its category is left out, and so is a fee under
 * LEAST_SHARE of the cost. The largest is named first, and only the largest fee of all is said to come first. */
function trailing(x: CostSlideInput, top: ReadonlyArray<{ l: Stage2CostLine; name: string }>, printed: readonly number[], totalCr: number, more: number): string | null {
  const byName = fundOfLine(x.facts);
  const found = top.flatMap(({ l, name }, i) => {
    const f = l.source in ASSUMED ? undefined : byName.get(l.name);
    if (!f || f.passive !== false || (feeCr(l) / totalCr) * 100 < LEAST_SHARE || readingOf(f).reading === 'earns-its-place') return [];
    return (['1Y', '3Y', '5Y'] as const).filter((t) => (x.regularGap(f.key, t) ?? 0) >= PERF_06_LAG_HUNDREDTHS / 100 - 1e-9).length >= 2 ? [{ l, name, key: f.key, fee: printed[i]! }] : [];
  });
  if (found.length === 0) return null;
  const said = new Said(COST_UNIT);
  const names = joinList(found.map((f) => said.name(f.name)));
  const cr = sum(found, (f) => feeCr(f.l));
  // the fee as the table's row prints it, which a rounding of the column may have moved by a hundredth
  const paid = `${said.printed(`\u20b9${formatIndian(displayRounded(sum(found, (f) => f.fee)))} L`, 'fees')} a year${found.length > 1 ? ' between them' : ''}, ${said.pct((cr / totalCr) * 100, 'fees')} of the cost`;
  const first = found.length === 1
    ? `${names} costs ${paid}, and has trailed its benchmark on two or more periods of one, three and five years.`
    : `${more > 0 ? `Of the ${said.count(top.length, 'count')} largest fees, ${said.count(found.length, 'count')}` : `${said.count(found.length, 'count', true)} of the fees`} are paid on funds that have trailed their benchmarks on two or more periods of one, three and five years: ${names}. They cost ${paid}.`;
  const next = advise(x.plans, said, `A fee is earned only by a result above the benchmark, so ${found.length > 1 ? 'these fees are the ones to look at' : found[0]!.l === top[0]!.l ? 'this holding comes first' : 'this fee is one to look at'} when the cost is reviewed.`, LEFT_ALONE, found.map((f) => lineTarget(x.facts, f.key)));
  return checked(`${first} ${next}`, said);
}

/** How much of the cost the largest fees are, beside their share of the value. */
function weight(top: ReadonlyArray<{ l: Stage2CostLine; name: string }>, cost: Stage2CostFacts, totalCr: number, more: number): string | null {
  const said = new Said(COST_UNIT);
  const shares = (ls: readonly Stage2CostLine[]): [number, number] => [(sum(ls, feeCr) / totalCr) * 100, (sum(ls, (l) => l.cr) / cost.pricedCr) * 100];
  if (more > 0) {
    const [fee, value] = shares(top.map((t) => t.l));
    return checked(`The ${said.count(top.length, 'count')} largest fee lines are ${said.pct(fee, 'fees')} of the yearly cost, on ${said.pct(value, 'fees')} of the value.`, said);
  }
  if (top.length < 2) return null;
  const [fee, value] = shares([top[0]!.l]);
  const [a, b] = [displayRounded(fee), displayRounded(value)];
  return checked(`${said.name(top[0]!.name)} carries the largest fee: ${said.pct(fee, 'fees')} of the yearly cost, on ${said.pct(value, 'fees')} of the value. It ${a > b ? 'costs more than its size in the portfolio' : a < b ? 'costs less than its size in the portfolio' : 'costs what its size in the portfolio suggests'}.`, said);
}

/** The slide, or null where no holding has a fee. */
export function costSlideOf(x: CostSlideInput): CostSlideVM | null {
  const cost = costOf(x.facts);
  if (!cost || !hasFees(x.facts)) return null;
  const totalCr = (cost.totalBp / 1e4) * cost.pricedCr;
  const lines = cost.lines.filter((l) => l.cr !== 0);
  const fees = lines.filter(isFee).sort((a, b) => feeCr(b) - feeCr(a) || (a.name < b.name ? -1 : 1));
  const free = lines.filter((l) => l.er === 0), unknown = lines.filter((l) => l.er === null);
  const top = named(fees).slice(0, MOST_FEES), others = fees.slice(MOST_FEES);
  const valueOf = (l: Stage2CostLine): number => l.cr;
  const freeValue = sum(free, valueOf), otherValue = sum(others, valueOf), unknownCr = sum(unknown, valueOf);

  // the rows: each fee as it is, the rest of the printed total in the line that gathers the others
  const print = (v: number): string => formatIndian(v);
  // the hundredths a rounding misses: of the fees on the largest row, never on a tiny one; of the values on a row that gathers holdings, so
  // that no fund's own value moves, and only without such a row on the largest
  const n = top.length, gathers = [...(others.length > 0 ? [otherValue] : []), ...(free.length > 0 ? [freeValue] : [])];
  const fee = addingUp(totalCr, [...top.map((t) => feeCr(t.l)), ...(others.length > 0 ? [sum(others, feeCr)] : [])]);
  const value = addingUp(cost.pricedCr, [...top.map((t) => t.l.cr), ...gathers], gathers.map((_g, i) => n + i));
  const otherFee = fee[n] ?? 0;
  const rows: CostRow[] = [
    ...top.map(({ l, name }, i): CostRow => ({ kind: 'fee', name, value: print(value[i]!), ratio: `${deckPct(l.er! * 100)}${l.source in ASSUMED ? ' (assumed)' : ''}`, fee: print(fee[i]!) })),
    ...(others.length > 0 ? [{
      kind: 'others' as const, name: `All other holdings (${formatIndian(others.length, 0)})`, fee: print(otherFee),
      value: print(value[n]!), ratio: otherValue > 0 ? deckPct((sum(others, feeCr) / otherValue) * 100) : 'NA',
    }] : []),
    ...(free.length > 0 ? [{
      kind: 'no-fee' as const, name: `Holdings with no fund fee (${formatIndian(free.length, 0)})`, ratio: deckPct(0), fee: print(0),
      value: print(value.at(-1)!),
    }] : []),
    { kind: 'total', name: 'Total', value: deckAmount(cost.pricedCr, COST_UNIT), ratio: deckPct(cost.totalBp / 100), fee: deckAmount(totalCr, COST_UNIT) },
  ];
  const bars = [
    ...top.map(({ l, name }, i) => ({ name, ratio: deckPct(l.er! * 100), value: fee[i]! })),
    ...rows.filter((r) => r.kind === 'others').map((r) => ({ name: r.name, ratio: r.ratio, value: otherFee })),
  ];

  // the tiles
  const assumed = fees.filter((l) => l.source in ASSUMED);
  const disclosedCr = sum(fees.filter((l) => !(l.source in ASSUMED)), feeCr);
  const money = (v: number): string => deckMoney(v, COST_UNIT);
  const kinds = [...new Set(assumed.map((l) => ASSUMED[l.source]!))].sort().reverse();
  const row = x.facts.detail ? ipsRowOf(x.facts.detail, 'portCost') : null;
  const prof = x.facts.detail ? profileOf(x.facts.detail) : null;
  const ceiling = prof && !('missing' in prof) ? prof.p.costCeilingBp : null;
  const regular = regularOf(x.full);
  const suffix = COST_UNIT === 'lakh' ? 'L' : 'Cr';
  const tiles: CostTile[] = [
    { id: 'total', value: money(totalCr), label: 'Total cost a year' },
    { id: 'rate', value: deckPct(cost.totalBp / 100), label: ceiling === null ? 'Cost a year, of the value' : `Cost a year; ceiling ${deckPct(ceiling / 100)}`, ...(ceiling !== null && (row ? row.breach : cost.totalBp > ceiling) ? { negative: true } : {}) },
    ...(assumed.length > 0 && inUnit(disclosedCr) === 0 ? [{ id: 'parts' as const, value: money(totalCr), label: `Assumed for ${joinList(kinds)}; none disclosed` }]
      : assumed.length > 0 ? [{ id: 'parts' as const, value: `${money(disclosedCr)} + \u20b9${print(rest(totalCr, [disclosedCr], sum(assumed, feeCr)))} ${suffix}`, label: `Disclosed by funds + assumed for ${joinList(kinds)}` }]
      : [{ id: 'parts' as const, value: money(disclosedCr), label: 'Disclosed by the funds; none assumed' }]),
    ...(regular.n > 0 && inUnit(regular.cr) > 0 ? [{ id: 'regular' as const, value: money(regular.cr), label: `Regular plans over Direct, a year (${regular.n < regular.of ? `${regular.n} of ${regular.of} funds` : regular.n === 1 ? '1 fund' : `${regular.n} funds`})` }] : []),
  ];

  // what it means
  const rule = trailing(x, top, fee, totalCr, others.length) ?? weight(top, cost, totalCr, others.length);
  const meaning = [...(rule === null ? [] : [{ text: rule, edited: false }]), ...x.page.sections.flatMap((s) => s.items.map((i) => ({ text: i.edited ? i.text : pageLine(i.text, { total: cost.totalBp / 100, assumed: (sum(assumed, feeCr) / cost.pricedCr) * 100, kinds }), edited: i.edited })))];

  const rates = [...new Map(assumed.map((l) => [ASSUMED[l.source]!, l.er!]))].sort(([a], [b]) => (a < b ? 1 : -1));
  const typed = fees.filter((l) => l.source === 'analyst').length;
  return {
    title: x.page.title, lead: leadOf(x.facts, cost, totalCr, unknownCr), tiles,
    chart: { title: `Largest fees a year (${deckUnitName(COST_UNIT)}) and the cost ratio of each`, series: `Fee a year (${deckUnitName(COST_UNIT)})`, bars },
    table: { title: 'Cost by holding', head: ['Holding', `Value (${deckUnitName(COST_UNIT)})`, 'Cost ratio a year', `Fee a year (${deckUnitName(COST_UNIT)})`], rows },
    meaning,
    notes: [
      ...(unknown.length > 0 ? [leftOut(named([...unknown].sort((a, b) => b.cr - a.cr)).map((u) => u.name), money(unknownCr))] : []),
      ...(rates.length > 0 ? [`Assumed fee where none is disclosed: ${joinList(rates.map(([k, er]) => `${deckPct(er * 100)} for ${k}`))}.`] : []),
      ...(free.length > 0 ? ['Shares, bonds and other direct holdings carry no fund fee.'] : []),
      ...(typed > 0 ? [`The ratio of ${holdings(typed)} was entered for this review.`] : []),
      'Source: Expense Ratio file, on the value of each holding.',
    ],
    setAside: x.page.setAside,
  };
}
