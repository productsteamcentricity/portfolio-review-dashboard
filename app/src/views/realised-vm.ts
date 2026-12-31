// CR-0069 (W-297; U-72): section 7's block "Gains already realised in the year", from the capital gains report: per investor
// the short- and long-term gains and losses of the year, the exemption they have used and what is left of it, and the
// indicative tax on them, with the rates only the analyst can give asked for in place. One view-model for the screen
// (ui/components/realised-gains.tsx), the workbook (exports/xlsx/sheets/tax-transactions.ts) and a slide: every cell holds the
// engine's value in rupees, unrounded, beside its text. The figures are engine/tax/report-year.ts's; nothing is computed
// here. No rate is assumed: a rate not typed leaves the tax before surcharge, or a dash with the reason. Pure.

import type { CgImport } from '../ingest/capital-gains.ts';
import type { Review } from '../model/review.ts';
import type { ClientId } from '../model/ids.ts';
import type { DayNumber, Value } from '../model/value.ts';
import type { ReviewTaxStatement } from '../engine/tax/review-tax.ts';
import { reportYearOf, type ReportYear, type ReportYearPerson, type YearMark } from '../engine/tax/report-year.ts';
import { NO_PERSON } from '../engine/tax/rollup.ts';
import { cessRateFor, surchargeCapFor, surchargeMaxFor, TAX_RULES_V1, type SurchargeCategory } from '../engine/tax/rules.ts';
import { SLAB_MAX_PCT_HARVEST } from '../engine/tax/harvest.ts';
import type { MissedKind } from '../engine/tax/sales-check.ts';
import { formatDay, ymdToDay } from '../engine/dates.ts';
import type { Figure } from './overview-vm.ts';
import { displayNumber, formatIndian, plainText, plural } from './format.ts';
import { listText, totalsWarning } from './cg-slot.ts';
import { clientOfScope, investorName, type MissedSales } from './sales-check-vm.ts';
import type { CgYear } from './cg-year.ts';
import { ratesOf, type ReportRates, type TaxChoice } from './tax-vm.ts';
import { NO_MARGINAL_RELIEF } from './plan-tax-vm.ts';

export const REALISED_TITLE = 'Gains already realised in the year';
export const REALISED_SOURCE = 'From the capital gains report, in rupees: the sale amount of each row less its cost. Losses are set off, the exemption applied and the tax worked out for each investor alone.';
export const REALISED_LABEL = `Indicative, not tax advice; rules as in the tax-rule table of ${formatDay(TAX_RULES_V1.approved)}; resident individual assumed.`;
const NOT_COUNTED = 'Not counted: losses brought forward from earlier years, other income, the unused basic exemption, the rebate, and the income levels at which a surcharge starts.';

/** A rate the tax needs, as typed; `note`: what waits for it, or how the entry is limited. */
export type RateAsk = { value: number | null; note: string | null };
export type RealisedRowVM = {
  key: string;
  investor: string;
  clients: ClientId[];
  shortGain: Figure; shortLoss: Figure; longGain: Figure; longLoss: Figure; net: Figure;
  exemptionUsed: Figure; exemptionLeft: Figure;
  tax: Figure; surcharge: Figure; cess: Figure; total: Figure;
  /** True while the total leaves the surcharge out. */
  beforeSurcharge: boolean;
  /** The rates typed for the investor and the year (tax-vm.ts withRates), and the boxes to show; null: not needed. */
  rates: ReportRates;
  slab: RateAsk | null; surchargeRate: RateAsk | null; regime: { value: ReportRates['regime']; note: string | null } | null;
};
/** One rate of the year and what it taxes, for one investor. */
export type RealisedBucketVM = { key: string; investor: string; at: string; gain: Figure; setOff: Figure; exemption: Figure; taxable: Figure; tax: Figure };
export type RealisedVM = {
  title: string;
  /** The year shown, with the review's date while it is not over. */
  period: string;
  year: CgYear;
  headline: string;
  /** That the rows do not add up to the report's own totals; null when they do. */
  warning: string | null;
  source: string;
  rows: RealisedRowVM[];
  /** The review's investors added up, each worked alone; null for one investor. `surchargeNotOf`: the investors whose surcharge
   * the total leaves out while it holds another's; empty when it holds every one or none. */
  total: (Omit<RealisedRowVM, 'clients' | 'exemptionLeft' | 'rates' | 'slab' | 'surchargeRate' | 'regime'> & { surchargeNotOf: string[] }) | null;
  /** The investors of the report who are not of this review: their gains, apart, in no sum. */
  outside: RealisedRowVM[];
  lines: string[];
  buckets: RealisedBucketVM[];
  /** What the analyst should confirm: a class taken by default, a row that could not be taxed. */
  confirm: string[];
  notes: string[];
};

export type RealisedInput = {
  statement: ReviewTaxStatement; cg: CgImport; review: Pick<Review, 'clients' | 'labels'>;
  year: CgYear; asOnDay: DayNumber; choice: TaxChoice; scopeKey: string;
  /** True when a harvest of the holdings is shown under the block (a transactions file is accepted). */
  harvest: boolean;
  /** The sales of the year that the report does not hold whole (sales-check-vm.ts missedSales): in no figure here. */
  missed: readonly MissedSales[];
};

const rupees = (key: string, value: Value<number>): Figure => ({ key, value, shown: value, display: displayNumber(value, 0), notes: [] });
const rs = (v: number): string => `\u20b9${formatIndian(Math.abs(v), 0)}`;
/** The amount of a complete or partial value above half a rupee; null when there is none to speak of. */
const some = (v: Value<number>): number | null => (v.kind === 'value' && Math.abs(v.v) >= 0.5 ? v.v : null);

// ---------------------------------------------------------------------------------------------------------------
// What to confirm: the engine's marks on the rows, in words

const FUND_HOUSE = 'confirm it with the fund house';
const MARK_WORDS: Readonly<Record<string, (s: string, one: boolean, rows: string) => string>> = {
  'usual-bucket-default': (s, one) => `${s}: ${one ? 'its' : 'their'} tax class is the usual one for such a fund; ${FUND_HOUSE}.`,
  'category-default-to-confirm': (s, one) => `${s}: taken as equity-oriented by ${one ? 'its' : 'their'} category (sectoral or thematic). A fund that invests mainly in foreign shares is not: ${FUND_HOUSE}.`,
  'tax-class-from-statement': (s, one) => `${s}: ${one ? 'its' : 'their'} tax class is the one the report states; ${FUND_HOUSE}.`,
  'no-tax:tax-class-not-set': (s, one, r) => `${s}: ${one ? 'its' : 'their'} tax class is not known, so ${r} not in the tax. The fund house\u2019s year-end tax classification gives it.`,
  'no-tax:listed-flag-missing': (s, one, r) => `${s}: whether ${one ? 'it is' : 'they are'} listed is not known, so ${r} not in the tax.`,
  'no-tax:cost-input-missing': (s, _one, r) => `${s}: the cost for tax of units held since before 1 Apr 2001, or received as a gift or inheritance, is not known, so ${r} not in the tax.`,
  'no-tax:cost-missing': (s, _one, r) => `${s}: the report leaves the cost blank, so ${r} not in the tax.`,
  'no-tax:amount-missing': (s, _one, r) => `${s}: the report leaves an amount blank, so ${r} not in the tax.`,
  'no-tax:no-valid-key': (s, _one, r) => `${s}: the purchase date is not known or is after the sale, so ${r} not in the tax.`,
  'no-tax:rule-to-be-confirmed': (s, _one, r) => `${s}: a tax rule of this year is still to be confirmed, so ${r} not in the tax.`,
  'no-tax:old-law-lower-undefined': (s, _one, r) => `${s}: under the law up to 10 Jul 2014 the two ways to work the tax do not give a lower one, so ${r} not in the tax.`,
  'no-tax:outside-rule-table': (s, _one, r) => `${s}: sold before 1 Oct 2004, the first day of the tax rules, so ${r} not in the tax.`,
  'elss-early-sale': (s) => `${s}: sold inside the three-year lock-in; check the dates.`,
  'stripping-candidate': (s) => `${s}: a loss soon after the purchase may fall under the rules on dividend or bonus stripping; it is counted as any other loss.`,
  'grandfathering-value-not-supplied': (s) => `${s}: units bought before 1 Feb 2018, for which the report gives no value on 31 Jan 2018; the actual cost is used, so the gain may be overstated.`,
  'successor-reset': (s) => `${s}: units received in a merger start on the day of the merger, so their cost and holding period may have been reset; they are taken as the report states them.`,
  'successor-not-reset': (s) => `${s}: units received in a taxable merger still carry their first purchase date, so the gain of the merger may be counted twice; they are taken as the report states them.`,
  'non-taxable-transfers': (s) => `${s}: a merger of schemes, taken as units exchanged and no sale for tax. A switch you or the client chose is a sale: check which it was.`,
  'merger-taxable': (s) => `${s}: a merger of schemes, taxed as a sale on its date.`,
};

const confirmLines = (marks: readonly YearMark[]): string[] => Object.entries(MARK_WORDS).flatMap(([id, words]) => {
  const m = marks.find((x) => x.id === id);
  if (!m) return [];
  const names = m.schemes.map(plainText);
  const s = names.length > 4 ? `${names.slice(0, 3).join('; ')} and ${names.length - 3} more schemes` : names.length > 1 ? `${names.slice(0, -1).join('; ')} and ${names[names.length - 1]}` : names[0] ?? 'A scheme';
  return [words(s, names.length === 1, m.rows === 1 ? 'the row is' : `${m.rows} rows are`)];
});

// ---------------------------------------------------------------------------------------------------------------
// The investors

/** The names of the persons, as the review shows its investors; two persons of one name keep the report's number. */
function namesOf(review: RealisedInput['review'], persons: readonly ReportYearPerson[]): Map<string, string> {
  const bare = (p: ReportYearPerson): string => (p.clients.length > 0
    ? `${listText(p.clients.map((id) => investorName(review, { clientId: id, investor: null, inReview: true })))}${p.clients.length > 1 ? ' (one PAN)' : ''}`
    : p.key === NO_PERSON ? 'No investor named' : plainText(p.label).replace(/ \(Person \d+\)$/, ''));
  const seen = persons.map(bare);
  return new Map(persons.map((p, i) => {
    const n = /^person:(\d+)$/.exec(p.key)?.[1];
    return [p.key, seen.filter((x) => x === seen[i]).length > 1 && n !== undefined ? `${seen[i]} (person ${n} of the report)` : seen[i]!];
  }));
}

/** The gains taxed at the slab rate, before set-off. */
const slabGainOf = (p: ReportYearPerson): number => p.py.buckets.reduce((a, b) => a + (b.rate === 'slab' && b.gain.kind === 'value' ? b.gain.v : 0), 0);

/** Where the law holds the surcharge under the rate applied, and on which tax: "15% on the tax at 12.5% and 20%"; null where it
 * does not (gains at the slab rate have no such cap). */
function surchargeCap(p: ReportYearPerson, fy: number): string | null {
  const applied = p.py.surchargeApplied;
  if (applied === null) return null;
  const at = new Set<number>();
  let cap = 0;
  for (const b of p.py.buckets) {
    if (b.rate === 'slab' || b.surchargeCategory === null || some(b.values.tax) === null) continue;
    const c = surchargeCapFor(TAX_RULES_V1, fy, b.surchargeCategory as SurchargeCategory);
    if (c.status !== 'capped' || c.cap * 100 > applied - 1e-9) continue;
    cap = Math.round(c.cap * 1e4) / 100;
    at.add(b.rate);
  }
  return at.size === 0 ? null : `${cap}% on the tax at ${listText([...at].sort((a, b) => a - b).map((r) => `${r}%`))}`;
}

function rowOf(x: RealisedInput, y: ReportYear, names: ReadonlyMap<string, string>) {
  return (p: ReportYearPerson): RealisedRowVM => {
    const { py, tax } = p;
    const k = (part: string): string => `cg.${p.key}.${part}`;
    // one investor of the review: the rates are kept under that investor, unless the report has the name under two PANs
    const alone = p.clients.length === 1 && y.persons.filter((q) => q.clients.includes(p.clients[0]!)).length === 1;
    const rates = ratesOf(x.choice, { ...(alone ? { clientId: p.clients[0]!, personKey: p.clients[0]!, personSource: null } : { clientId: null, personKey: py.personKey, personSource: py.personSource }), fy: y.fy }, x.year.own);
    const ask = p.inReview && !y.insufficient;
    const slabGain = slabGainOf(p);
    const max = surchargeMaxFor(TAX_RULES_V1, y.fy, rates.regime);
    const taxed = !(tax.tax.kind === 'value' && tax.tax.coverage === undefined && tax.tax.v === 0);
    const wantsSurcharge = ask && taxed && !(max.status === 'ok' && max.max === 0) && max.status !== 'to-be-confirmed' && max.status !== 'outside-table';
    const held = py.estimate.surchargeLabel !== null && py.estimate.surchargeLabel.includes('regime');
    const limited = rates.slab !== null && (rates.slab > SLAB_MAX_PCT_HARVEST || rates.slab < 0);
    const applied = py.surchargeApplied, cap = surchargeCap(p, y.fy);
    const heldTo = [...(applied !== null && rates.surcharge !== null && Math.abs(applied - rates.surcharge) > 1e-9 ? [`to ${applied}%`] : []), ...(cap === null ? [] : [`to ${cap}`])];
    return {
      key: p.key, investor: names.get(p.key)!, clients: p.clients,
      shortGain: rupees(k('shortGain'), p.short.gain), shortLoss: rupees(k('shortLoss'), p.short.loss),
      longGain: rupees(k('longGain'), p.long.gain), longLoss: rupees(k('longLoss'), p.long.loss), net: rupees(k('net'), py.realised),
      exemptionUsed: rupees(k('exemptionUsed'), py.exemption.applied), exemptionLeft: rupees(k('exemptionLeft'), p.exemptionLeft),
      tax: rupees(k('tax'), tax.tax), surcharge: rupees(k('surcharge'), tax.surcharge), cess: rupees(k('cess'), tax.cess), total: rupees(k('total'), tax.total),
      beforeSurcharge: tax.beforeSurcharge, rates,
      slab: ask && slabGain > 0 ? { value: rates.slab, note: rates.slab === null ? `${rs(slabGain)} of gains are taxed at it` : limited ? `limited to ${rates.slab < 0 ? 0 : SLAB_MAX_PCT_HARVEST}%` : null } : null,
      surchargeRate: wantsSurcharge ? {
        value: rates.surcharge,
        note: rates.surcharge === null ? 'not typed' : held ? 'waits for the tax regime' : heldTo.length ? `limited ${heldTo.join(', and ')}` : null,
      } : null,
      regime: wantsSurcharge && (held || rates.regime !== null) ? { value: rates.regime, note: held ? 'a rate above 25% depends on it' : null } : null,
    };
  };
}

const TERM = { long: 'Long term', short: 'Short term' } as const;
function bucketsOf(p: ReportYearPerson, name: string): RealisedBucketVM[] {
  return p.py.buckets.map((b, i) => {
    const k = `cg.${p.key}.b${i}`;
    return {
      key: k, investor: name,
      at: `${TERM[b.term]}, ${b.rate === 'slab' ? (p.py.slab.pct === null ? 'at the slab rate' : `at the slab rate, ${p.py.slab.pct}%`) : `at ${b.rate}%`}`,
      gain: rupees(`${k}.gain`, b.gain), setOff: rupees(`${k}.setOff`, b.setOff), exemption: rupees(`${k}.exemption`, b.values.exemption),
      taxable: rupees(`${k}.taxable`, b.taxable), tax: rupees(`${k}.tax`, b.values.tax),
    };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The sentences

/** The investors whose surcharge the family's total leaves out, while it holds the one of another. */
function surchargeNotOf(rows: readonly RealisedRowVM[]): string[] {
  const held = rows.some((r) => !r.beforeSurcharge && some(r.surcharge.value) !== null);
  return held ? rows.filter((r) => r.beforeSurcharge && r.total.value.kind === 'value').map((r) => r.investor) : [];
}
/** "Client A", "Client A and Client B", "5 investors". */
export const whose = (names: readonly string[]): string => (names.length > 3 ? `${names.length} investors` : listText(names));

function headlineOf(x: RealisedInput, y: ReportYear | null, rows: readonly RealisedRowVM[]): string {
  const period = x.year.period;
  if (y === null) return `The report holds no sale in ${period}.`;
  const f = y.family;
  if (f === null) return `The report holds no sale of this review\u2019s investors in ${period}.`;
  if (y.insufficient) return `The gains of ${period} wait for your answer in section 1: the report writes rows of a sale more than once.`;
  if (f.realised.kind === 'missing') return `The gains of ${period} are not known: the report leaves their amounts or costs blank.`;
  const net = `Net ${f.realised.v < 0 ? 'loss' : 'gain'} of ${rs(f.realised.v)} realised in ${period}`;
  const t = f.tax.total;
  const not = surchargeNotOf(rows);
  if (t.kind === 'value') return `${net}; indicative tax ${rs(t.v)}${not.length ? `, before the surcharge of ${whose(not)}` : f.tax.beforeSurcharge ? ', before surcharge' : ''}${t.coverage === undefined ? '' : ', on part of the gains'}.`;
  const wait = rows.filter((r) => r.slab !== null && r.slab.value === null).map((r) => r.investor);
  return wait.length ? `${net}; the tax waits for the slab rate of ${listText(wait)}.` : `${net}; the tax on it cannot be worked out: see what to confirm below.`;
}

const perhapsUnder = (another: 'date' | 'name') => (s: string, one: boolean): string =>
  `${s} in the transactions file ${one ? `is perhaps one that the report has under another ${another}: if it is another sale, its gain is` : `are perhaps sales that the report has under another ${another}: if they are other sales, their gains are`} not in these figures.`;
/** What these gains leave out, or perhaps do, as the check of the year's sales finds it: a line for each kind, the certain ones first. */
const MISSED: ReadonlyArray<readonly [MissedKind, (sales: string, one: boolean) => string]> = [
  ['sale', (s, one) => `${s} ${one ? 'is only in the transactions file: its gain is' : 'are only in the transactions file: their gains are'} not in these figures.`],
  ['units', (s, one) => `${s} ${one ? 'has' : 'have'} more units in the transactions file than in the report: the gain on the rest is not in these figures.`],
  ['other-date', perhapsUnder('date')],
  ['other-name', perhapsUnder('name')],
];

function linesOf(x: RealisedInput, y: ReportYear, names: ReadonlyMap<string, string>): string[] {
  const out: string[] = [];
  const own = y.persons.filter((p) => p.inReview);
  for (const [kind, words] of MISSED) {
    const those = x.missed.filter((m) => m.missed === kind);
    const n = those.reduce((a, m) => a + m.sales, 0);
    if (n > 0) out.push(words(`${plural(n, 'sale', 'sales')} of ${whose(those.map((m) => m.investor))}`, n === 1));
  }
  if (clientOfScope(x.scopeKey) === undefined) {
    const sold = new Set(own.flatMap((p) => p.clients));
    const without = x.review.clients.filter((c) => !sold.has(c.id)).map((c) => investorName(x.review, { clientId: c.id, investor: c.label, inReview: true }));
    if (without.length) out.push(`No sale in the report this year for ${without.length > 6 ? `${without.length} investors of the review` : listText(without)}.`);
  }
  const over = ymdToDay(y.fy + 1, 3, 31)! <= x.asOnDay;
  const left = own.flatMap((p) => {
    const st = some(p.py.unabsorbed.st), lt = some(p.py.unabsorbed.lt);
    const parts = [...(st === null ? [] : [`${rs(st)} short term`]), ...(lt === null ? [] : [`${rs(lt)} long term`])];
    return parts.length ? [`${names.get(p.key)!}, ${parts.join(' and ')}`] : [];
  });
  if (left.length) {
    out.push(`Losses left after set-off: ${left.join('; ')}. ${over ? 'They can be carried forward for up to eight tax years, when the return is filed by the due date.'
      : `They can still be set off against gains later in the year${x.harvest && x.year.own ? '; the harvest below sets them off first' : ''}.`}`);
  }
  for (const p of own) {
    if (p.noTerm.rows === 0) continue;
    const g = some(p.noTerm.gain);
    out.push(`${names.get(p.key)!}: ${plural(p.noTerm.rows, 'row is', 'rows are')} in the net figure only, as the term is not known${g === null ? '' : ` (a ${g < 0 ? 'loss' : 'gain'} of ${rs(g)})`}.`);
  }
  const merged = own.reduce((a, p) => a + (some(p.py.nonTaxable) ?? 0), 0);
  if (merged !== 0) out.push(`Mergers of schemes are no sale for tax: a ${merged < 0 ? 'loss' : 'gain'} of ${rs(merged)} on them is in no figure here.`);
  return out;
}

function notesOf(y: ReportYear, names: ReadonlyMap<string, string>, rows: readonly RealisedRowVM[]): string[] {
  const own = y.persons.filter((p) => p.inReview);
  const many = own.length > 1;
  const of = (p: ReportYearPerson): string => (many ? `${names.get(p.key)!}: ` : '');
  const out = ['Whether a gain is long or short term follows the tax rules for the class of the scheme and the dates of the row, not the report\u2019s own split.'];
  for (const p of own) {
    const s = p.py.statementSplit;
    if (s.lotsDiffering > 0 && s.st.kind === 'value' && s.lt.kind === 'value') out.push(`${of(p)}the report itself states ${signed(s.st.v)} short term and ${signed(s.lt.v)} long term; ${plural(s.lotsDiffering, 'row differs', 'rows differ')} from it in the term or the taxable gain.`);
    const ex = some(p.py.exempt);
    if (ex !== null) out.push(`${of(p)}${rs(ex)} of long-term ${ex < 0 ? 'losses' : 'gains'} are exempt in full under the law of that year.`);
    const a = p.py.alternatives;
    if (a.anniversaryLongTerm?.kind === 'value') out.push(`${of(p)}units sold on the very anniversary of their purchase count as short term; as long term, the tax before surcharge and cess would be ${rs(a.anniversaryLongTerm.v)}.`);
    if (a.fy2425OtherOrder?.kind === 'value') out.push(`${of(p)}the exemption is used on the gains taxed at 12.5% first; the Act sets no order. Used on the gains taxed at 10% first, the tax before surcharge and cess would be ${rs(a.fy2425OtherOrder.v)}.`);
    if (a.oldLawYearTotal?.kind === 'value') out.push(`${of(p)}under the law up to 10 Jul 2014 the lower of two taxes is taken for each row; taken for the year as a whole, the tax before surcharge and cess would be ${rs(a.oldLawYearTotal.v)}.`);
  }
  const limit = own[0]?.py.exemption.limit;
  if (limit?.kind === 'value') out.push(`The exemption is ${rs(limit.v)} for each person in this year, applied after losses are set off. It is shared with listed shares and other units that are not in this report, which may have used part of it.`);
  const cess = cessRateFor(TAX_RULES_V1, y.fy);
  if (cess.status === 'ok') out.push(`Cess is ${Math.round(cess.rate * 1e6) / 1e4}% of the tax and the surcharge.`);
  if (rows.some((r) => some(r.surcharge.value) !== null)) out.push(NO_MARGINAL_RELIEF); // D548: wherever a surcharge is in a figure
  return [...out, NOT_COUNTED, REALISED_LABEL];
}
const signed = (v: number): string => (v < 0 ? `a loss of ${rs(v)}` : rs(v));

/** The block for the year and the scope shown. */
export function buildRealisedVM(x: RealisedInput): RealisedVM {
  const client = clientOfScope(x.scopeKey);
  const y = reportYearOf(x.statement, x.cg, x.year.fy, client);
  const names = namesOf(x.review, y?.persons ?? []);
  const all = y ? y.persons.map(rowOf(x, y, names)) : [];
  const inReview = new Set((y?.persons ?? []).filter((p) => p.inReview).map((p) => p.key));
  const rows = all.filter((r) => inReview.has(r.key));
  const f = y?.family ?? null;
  const own = y ? y.persons.filter((p) => p.inReview) : [];
  return {
    title: REALISED_TITLE, period: x.year.period, year: x.year, source: REALISED_SOURCE,
    headline: headlineOf(x, y, rows), warning: y === null ? null : totalsWarning(x.cg), rows, outside: all.filter((r) => !inReview.has(r.key)),
    total: f !== null && f.persons > 1 ? {
      key: 'family', investor: 'All, each worked out alone',
      shortGain: rupees('cg.family.shortGain', f.short.gain), shortLoss: rupees('cg.family.shortLoss', f.short.loss),
      longGain: rupees('cg.family.longGain', f.long.gain), longLoss: rupees('cg.family.longLoss', f.long.loss), net: rupees('cg.family.net', f.realised),
      exemptionUsed: rupees('cg.family.exemptionUsed', f.exemptionUsed),
      tax: rupees('cg.family.tax', f.tax.tax), surcharge: rupees('cg.family.surcharge', f.tax.surcharge), cess: rupees('cg.family.cess', f.tax.cess), total: rupees('cg.family.total', f.tax.total),
      beforeSurcharge: f.tax.beforeSurcharge, surchargeNotOf: surchargeNotOf(rows),
    } : null,
    lines: y ? linesOf(x, y, names) : [],
    buckets: y && !y.insufficient ? own.flatMap((p) => bucketsOf(p, names.get(p.key)!)) : [],
    confirm: y && !y.insufficient ? confirmLines(y.marks) : [],
    notes: y ? notesOf(y, names, all) : [REALISED_LABEL],
  };
}
