// CR-0069 (W-297; U-72): section 7's block "Check of the year's sales" in words and cells, for the screen
// (ui/components/sales-check.tsx) and the workbook (exports/xlsx/sheets/tax-transactions.ts): the one line that answers whether
// the year's sales took place as reported, the sales that need a look first, then those that agree; and without a
// transactions file the report's own list with totals per scheme. The engine (engine/tax/sales-check.ts) joins, compares and
// adds up; nothing is computed here. Amounts are in rupees and paise and units to three decimals, as the two files state
// them, not in the review's display unit: this is a check against statements. Pure.

import { scrubText, type CgImport } from '../ingest/capital-gains.ts';
import type { IrrFileImport } from '../model/transactions.ts';
import type { Review } from '../model/review.ts';
import type { ClientId } from '../model/ids.ts';
import type { DayNumber } from '../model/value.ts';
import {
  amountGapPct, checkSales, gainOffOf, missedInReport, reportSales, salesPerScheme, salesTotal, UNITS_PER_ROW,
  type CheckedSale, type GainOff, type MissedKind, type OneSideReason, type ReportSale, type SaleCheck, type SaleOutcome, type SaleSide, type SchemeSales,
} from '../engine/tax/sales-check.ts';
import { roundUnits } from '../engine/tax/repeat-evidence.ts';
import { formatDay } from '../engine/dates.ts';
import { formatIndian, plainText, plural } from './format.ts';
import { listText } from './cg-slot.ts';
import type { CgYear } from './cg-year.ts';

export const SALES_CHECK_TITLE = 'Check of the year\u2019s sales';
export const SALES_ONLY = 'A capital gains report holds sales only: purchases are not checked by it.';
export const SALES_METHOD = 'One sale is one investor, one scheme and one date: the rows of its lots are added up. Units are compared first, then the amount. '
  + `The transactions file states no units: they are its amount divided by its price. So the units agree within ${UNITS_PER_ROW} for each row of the report and the rounding of that price and amount; `
  + 'and a sale also agrees when its units and its amount are both within 0.01%, or \u20b91 when that is more, the size of a small charge such as securities transaction tax. '
  + 'Anything larger is a difference. Where a file gives no units, the sale is checked on the amount, and where it gives no amount, on the units; the row says so. A switch out and a systematic withdrawal or transfer count as sales.';
export const SALES_LOAD = 'To check these sales, load and accept the transactions (IRR) file in section 1 (Uploads and inputs).';
export const SALES_NO_TYPES = 'The transactions file does not say which of its rows are sales, so nothing can be checked against it.';

const DASH = '\u2014';
/** Rupees and paise, and units to three decimals, as cell text; a dash alone for a figure not known. */
export const rupeesText = (v: number | null): string => (v === null ? DASH : formatIndian(v, 2));
export const saleUnitsText = (v: number | null): string => (v === null ? DASH : formatIndian(roundUnits(v), 3));
const rs = (v: number): string => `\u20b9${formatIndian(Math.abs(v), 2)}`;
const un = (v: number): string => formatIndian(Math.abs(v), 3);

/** The investor the review's scope names: undefined for the family, null for the holdings that name nobody. */
export function clientOfScope(scopeKey: string): ClientId | null | undefined {
  return scopeKey === 'unnamed' ? null : scopeKey.startsWith('client:') ? (scopeKey.slice('client:'.length) as ClientId) : undefined;
}

/** A name or a scheme as one of the two files spells it. A PAN in it is left out here: the reader of the transactions file keeps
 * its cells as they stand, where the readers of the base file and of the report take it out. */
const spelled = (t: string | null): string => plainText(scrubText(t ?? '').text);

/** An investor's name: for one of the review the analyst's name, else the base file's; for anyone else as the file spells it. */
export function investorName(review: Pick<Review, 'labels' | 'clients'>, x: { clientId: ClientId | null; investor: string | null; inReview: boolean }): string {
  const own = x.inReview && x.clientId !== null ? review.labels.clients[x.clientId] ?? review.clients.find((c) => c.id === x.clientId)?.label : undefined;
  return (own === undefined ? spelled(x.investor) : plainText(own)) || 'No investor named';
}

// ---------------------------------------------------------------------------------------------------------------
// The result of one sale

export const OUTCOME_TEXT: Readonly<Record<SaleOutcome, string>> = {
  agrees: 'Agrees', 'units-differ': 'Units differ', 'amount-differs': 'Amount differs', 'not-compared': 'Not compared',
  'repeats-open': 'Waiting for your answer', 'report-only': 'Only in the report', 'file-only': 'Only in the transactions file',
};
const WHY: Readonly<Record<Exclude<OneSideReason, 'after-the-file'>, string>> = {
  'investor-not-in-file': 'The transactions file has no row of this investor.',
  'scheme-not-in-file': 'The transactions file does not hold this scheme for the investor.',
  'no-sale-that-day-in-file': 'The transactions file holds the scheme, but no sale of it on this date.',
  'investor-not-in-report': 'The report holds no sale of this investor.',
  'scheme-not-in-report': 'The report holds no sale of this scheme by the investor.',
  'no-sale-that-day-in-report': 'The report holds the scheme, but no sale of it on this date.',
};
const NO_UNITS: Readonly<Record<'report' | 'file' | 'both', string>> = {
  report: 'Checked on the amount: the report states no units for it.',
  file: 'Checked on the amount: the transactions file gives no price for it, so its units are not known.',
  both: 'Checked on the amount: neither file gives its units.',
};
const NO_AMOUNT: Readonly<Record<'report' | 'file' | 'both', string>> = {
  report: 'Checked on the units: the report states no amount for it.',
  file: 'Checked on the units: the transactions file states no amount for it.',
  both: 'Checked on the units: neither file states its amount.',
};
/** What a side gives of a sale that has nothing in common with the other side. */
const givesText = (s: SaleSide): string => (s.units !== null ? (s.amount !== null ? 'the units and the amount' : 'the units only') : s.amount !== null ? 'the amount only' : 'neither the units nor the amount');
const SIDE: Readonly<Record<'report' | 'file', string>> = { report: 'the report', file: 'the transactions file' };
export const MERGER_NOTE = 'The report writes it as a merger of schemes: units exchanged, no sale for tax.';

/** A row whose units and prices do not give the gain it states. */
export const gainOffText = (g: GainOff): string =>
  `Row ${g.row} of the report: its units times the sale price less the cost price give ${g.worked < 0 ? 'a loss' : 'a gain'} of ${rs(g.worked)}; the report states ${g.stated < 0 ? 'a loss' : 'a gain'} of ${rs(g.stated)}.`;

/** The result of a sale in a few words, and the lines under it. */
export function saleResult(r: CheckedSale, fileEnd: DayNumber | null): { text: string; notes: string[] } {
  const notes: string[] = [];
  let text = OUTCOME_TEXT[r.outcome];
  const u = r.units, a = r.amount;
  if (r.outcome === 'units-differ' && u) {
    text = `Units differ by ${un(u.difference)}`;
    notes.push(a === null ? 'One of the files states no amount for it.' : a.agree ? 'The amounts agree.' : `The amount differs by ${rs(a.difference)}.`);
  } else if (r.outcome === 'amount-differs' && a) {
    text = `${u ? 'Units agree; the' : 'The'} amount differs by ${rs(a.difference)}`;
  } else if (r.outcome === 'not-compared' && r.report && r.file) {
    notes.push(`Nothing to compare: the report gives ${givesText(r.report)}, the transactions file ${givesText(r.file)}.`);
  } else if (r.outcome === 'repeats-open') {
    notes.push('The report writes rows of this sale more than once: say in section 1 how to count them.');
    if (r.once) notes.push(`Each repeated row counted once: ${saleUnitsText(r.once.units)} units, ${r.once.amount === null ? 'amount not known' : rs(r.once.amount)}.`);
    notes.push(r.fits === 'as-stated' ? 'Every row counted as stated, it agrees with the transactions file.' : r.fits === 'once' ? 'Each repeated row counted once, it agrees with the transactions file.' : 'Neither count agrees with the transactions file.');
  }
  if (r.close && a) {
    notes.push(a.difference === 0 ? 'The units of the transactions file, worked out from its amount and price, are within 0.01%.'
      : `The files are ${rs(a.difference)} apart, within 0.01%: the size of a small charge, such as securities transaction tax.`);
  }
  if (r.lower) notes.push(`A hint: the amount in ${SIDE[r.lower.side]} is lower by ${formatIndian(r.lower.pct, 2)}%, the size of an exit load.`);
  if (r.noUnits !== null && r.basis === 'amount') notes.push(NO_UNITS[r.noUnits]);
  if (r.noAmount !== null && r.outcome === 'agrees') notes.push(NO_AMOUNT[r.noAmount]);
  if (r.why !== null) notes.push(r.why === 'after-the-file' ? `The transactions file ends on ${fileEnd === null ? 'an earlier date' : formatDay(fileEnd)}.` : WHY[r.why]);
  if (r.otherDay !== null) notes.push(`${r.outcome === 'report-only' ? 'The transactions file' : 'The report'} has a sale of the same units and amount on ${formatDay(r.otherDay)}: perhaps this one under another date.`);
  if (r.otherName !== null) notes.push(`${r.outcome === 'report-only' ? 'The transactions file' : 'The report'} has a sale of the same units and amount on this date, named ${spelled(r.otherName)}: perhaps this one under another name.`);
  if (r.outcome !== 'agrees' && r.report !== null && r.report.rows > 1) notes.push(`${r.report.rows} rows of the report, added up.`);
  if (r.outcome !== 'agrees' && r.file !== null && r.file.rows > 1) notes.push(`${r.file.rows} rows of the transactions file, added up.`);
  if (r.repeatsLeftOut > 0) notes.push(`${plural(r.repeatsLeftOut, 'repeated row', 'repeated rows')} of the report left out, as you count ${r.repeatsLeftOut === 1 ? 'it' : 'them'} once.`);
  if (r.merger) notes.push(MERGER_NOTE);
  notes.push(...r.gainOff.map(gainOffText));
  return { text, notes };
}

/** The mergers of schemes among the sales counted, said once beside the count: null without one. */
export function mergersLine(mergers: number, sales: number): string | null {
  if (mergers === 0) return null;
  if (sales === 1) return 'The one sale is a merger of schemes: units exchanged, no sale for tax.';
  return `${mergers} of the ${sales} ${mergers === 1 ? 'is a merger' : 'are mergers'} of schemes: units exchanged, counted here but no sale for tax.`;
}

/** "62 of 64 sales agree; 2 are only in the report." Every sale of either file is counted once. */
export function salesHeadline(counts: Readonly<Record<SaleOutcome, number>>, period: string): string {
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  if (n === 0) return `Neither file holds a sale in ${period}.`;
  if (counts.agrees === n) return n === 1 ? 'The one sale agrees.' : `All ${n} sales agree.`;
  // of one sale only, its result is the sentence: "The one sale differs in units."
  const part = (k: SaleOutcome, one: string, many: string): string[] => (counts[k] === 0 ? [] : [n === 1 ? one : `${counts[k]} ${counts[k] === 1 ? one : many}`]);
  return `${n === 1 ? 'The one sale' : `${counts.agrees} of ${n} sales ${counts.agrees === 1 ? 'agrees' : 'agree'};`} ${listText([
    ...part('units-differ', 'differs in units', 'differ in units'), ...part('amount-differs', 'differs in amount', 'differ in amount'),
    ...part('report-only', 'is only in the report', 'are only in the report'), ...part('file-only', 'is only in the transactions file', 'are only in the transactions file'),
    ...part('not-compared', 'could not be compared', 'could not be compared'), ...part('repeats-open', 'waits for your answer on repeated rows', 'wait for your answer on repeated rows'),
  ])}.`;
}

/** The same in a few words, beside the link to the block at the top of section 7 (V-262 F15): "3 of 64 do not agree"; null without a
 * sale. A sale that is not compared, or waits for an answer, neither agrees nor differs: it is counted apart. */
export function salesInShort(counts: Readonly<Record<SaleOutcome, number>>): string | null {
  const n = Object.values(counts).reduce((a, b) => a + b, 0);
  const open = counts['not-compared'] + counts['repeats-open'], off = n - counts.agrees - open;
  if (n === 0) return null;
  if (n === 1) return `the one sale ${off ? 'does not agree' : open ? 'is not checked' : 'agrees'}`;
  if (off + open === 0) return `all ${n} agree`;
  return [...(off ? [`${off} of ${n} ${off === 1 ? 'does' : 'do'} not agree`] : []), ...(open ? [`${open}${off ? '' : ` of ${n}`} ${open === 1 ? 'is' : 'are'} not checked`] : [])].join(', ');
}

// ---------------------------------------------------------------------------------------------------------------
// The block

type Three = { report: string; file: string; difference: string };
export type SaleRowVM = {
  key: string; outcome: SaleOutcome;
  investor: string;
  /** True for an investor who is not one of the review. */
  outside: boolean;
  scheme: string;
  /** The transactions file's name of the scheme, when it spells it otherwise. */
  fileScheme: string | null;
  day: string;
  units: Three; amount: Three;
  result: string; notes: string[];
};
export type ListedSaleVM = { key: string; day: string; units: string; amount: string; cost: string; gain: string; loss: boolean; notes: string[] };
export type SchemeRowVM = {
  key: string; investor: string; outside: boolean; scheme: string; sales: string;
  units: string; amount: string; cost: string; gain: string; loss: boolean; notes: string[]; list: ListedSaleVM[];
};
export type SalesCheckVM = {
  title: string;
  /** The year shown, with the review's date while it is not over. */
  period: string;
  year: CgYear;
  /** The one line on top, and the same in a few words for the link to the block; null where nothing is checked. */
  headline: string;
  short: string | null;
  /** The lines under it: what is not checked, what was left out. */
  lines: string[];
} & (
  | { kind: 'check'; method: string; look: SaleRowVM[]; agreeing: SaleRowVM[] }
  /** Without a transactions file: the report's own list. `load`: true when loading one would give the check. */
  | { kind: 'list'; load: boolean; schemes: SchemeRowVM[]; total: { sales: string; amount: string; cost: string; gain: string; loss: boolean } | null }
);

export type SalesCheckInput = {
  cg: CgImport; irr: IrrFileImport | null; review: Pick<Review, 'clients' | 'labels'>;
  year: CgYear;
  asOnDay: DayNumber;
  scopeKey: string;
};

/** The engine's check of the year shown, over the investors of both files; the screen and the workbook share it. */
export function yearCheck(x: Omit<SalesCheckInput, 'irr'> & { irr: IrrFileImport }): SaleCheck {
  const client = clientOfScope(x.scopeKey);
  return checkSales({ report: x.cg, irr: x.irr, fy: x.year.fy, asOnDay: x.asOnDay, reviewClients: new Set(x.review.clients.map((c) => c.id)), ...(client === undefined ? {} : { client }) });
}

/** The sales of the year in the transactions file that the report does not hold whole, of the review's investors by the name
 * shown, and how many of each kind: the report's gains leave them out, or perhaps do. Empty without a file that says which of
 * its rows are sales. */
export type MissedSales = { investor: string; missed: MissedKind; sales: number };
export function missedSales(x: SalesCheckInput): MissedSales[] {
  const check = x.irr === null ? null : yearCheck({ ...x, irr: x.irr });
  const out = new Map<string, MissedSales>();
  for (const r of check !== null && check.fileHasTypes ? check.rows : []) {
    const missed = r.inReview ? missedInReport(r) : null;
    if (missed === null) continue;
    const investor = investorName(x.review, r);
    const k = `${missed} ${investor}`;
    out.set(k, { investor, missed, sales: (out.get(k)?.sales ?? 0) + 1 });
  }
  return [...out.values()];
}

/** The report's own sales of the year in the scope, up to the review's date and after it: by investor (the review's first),
 * scheme and date. */
export function yearSales(x: Omit<SalesCheckInput, 'irr'>): { sales: ReportSale[]; later: number } {
  const client = clientOfScope(x.scopeKey);
  const name = (s: ReportSale): string => investorName(x.review, s).toLowerCase();
  const all = reportSales(x.cg).filter((s) => s.fy === x.year.fy && (client === undefined || s.clientId === client));
  const sales = all.filter((s) => s.day <= x.asOnDay)
    .sort((a, b) => Number(b.inReview) - Number(a.inReview) || name(a).localeCompare(name(b)) || plainText(a.scheme).toLowerCase().localeCompare(plainText(b.scheme).toLowerCase()) || a.day - b.day);
  return { sales, later: all.length - sales.length };
}

function leftOutLines(l: SaleCheck['leftOut'], asOnDay: DayNumber): string[] {
  const out: string[] = [];
  if (l.laterInReport + l.laterInFile > 0) {
    const each = [...(l.laterInReport ? [`${l.laterInReport} in the report`] : []), ...(l.laterInFile ? [`${l.laterInFile} in the transactions file`] : [])];
    out.push(`Sales after ${formatDay(asOnDay)}, the date of this review, are left out: ${listText(each)}.`);
  }
  const file = [
    ...(l.transfersOut ? [plural(l.transfersOut, 'transfer out (units moved, none sold)', 'transfers out (units moved, none sold)')] : []),
    ...(l.zeroAmount ? [plural(l.zeroAmount, 'sale row of \u20b90', 'sale rows of \u20b90')] : []),
    ...(l.unknownType ? [plural(l.unknownType, 'row of a type the app does not know', 'rows of a type the app does not know')] : []),
  ];
  if (file.length) out.push(`Left out of the transactions file: ${listText(file)}.`);
  return out;
}

const spelt = (s: string): string => plainText(s).toLowerCase();

function saleRow(review: SalesCheckInput['review'], fileEnd: DayNumber | null) {
  return (r: CheckedSale): SaleRowVM => {
    const { text, notes } = saleResult(r, fileEnd);
    const three = (side: 'units' | 'amount', cell: (v: number | null) => string): Three =>
      ({ report: cell(r.report?.[side] ?? null), file: cell(r.file?.[side] ?? null), difference: cell(r[side]?.difference ?? null) });
    return {
      key: r.key, outcome: r.outcome, investor: investorName(review, r), outside: !r.inReview, scheme: spelled(r.scheme) || 'No scheme named',
      fileScheme: r.report !== null && r.fileScheme !== null && spelt(r.fileScheme) !== spelt(r.scheme) ? spelled(r.fileScheme) : null,
      day: formatDay(r.day), units: three('units', saleUnitsText), amount: three('amount', rupeesText), result: text, notes,
    };
  };
}

const listNotes = (s: ReportSale): string[] =>
  [...(s.once ? ['Rows written more than once: say in section 1 how to count them.'] : []), ...(s.merger ? [MERGER_NOTE] : []), ...gainOffOf(s.lots).map(gainOffText)];

function schemeRow(review: SalesCheckInput['review']) {
  return (g: SchemeSales): SchemeRowVM => ({
    key: g.key, investor: investorName(review, g), outside: !g.inReview, scheme: spelled(g.scheme) || 'No scheme named', sales: String(g.sales),
    units: saleUnitsText(g.units), amount: rupeesText(g.amount), cost: rupeesText(g.cost), gain: rupeesText(g.gain), loss: (g.gain ?? 0) < 0,
    notes: [
      ...(g.open ? [`${plural(g.open, 'sale has', 'sales have')} rows written more than once: the totals wait for your answer in section 1.`] : []),
      ...(g.mergers ? [`${plural(g.mergers, 'merger of schemes', 'mergers of schemes')}, no sale for tax: not in these figures.`] : []),
    ],
    list: g.list.map((s) => ({
      key: s.key, day: formatDay(s.day), units: saleUnitsText(s.figures.units), amount: rupeesText(s.figures.amount), cost: rupeesText(s.figures.cost),
      gain: s.merger ? DASH : rupeesText(s.figures.gain), loss: !s.merger && (s.figures.gain ?? 0) < 0,
      notes: listNotes(s),
    })),
  });
}

/** The block for the year and the scope shown. */
export function buildSalesCheckVM(x: SalesCheckInput): SalesCheckVM {
  const base = { title: SALES_CHECK_TITLE, period: x.year.period, year: x.year };
  const check = x.irr === null ? null : yearCheck({ ...x, irr: x.irr });
  if (x.irr !== null && check !== null && check.fileHasTypes) {
    const row = saleRow(x.review, x.irr.asOn.kind === 'value' ? x.irr.asOn.v : null);
    const off = check.rows.filter((r) => r.outcome === 'agrees' && r.gainOff.length > 0).length;
    const outside = new Set(check.rows.filter((r) => !r.inReview).map((r) => r.clientId ?? r.investor)).size;
    const mergers = mergersLine(check.rows.filter((r) => r.merger).length, check.rows.length);
    return {
      ...base, kind: 'check', headline: salesHeadline(check.counts, x.year.period), short: salesInShort(check.counts), method: SALES_METHOD,
      lines: [
        ...(mergers !== null ? [mergers] : []), SALES_ONLY,
        ...(off ? [`In ${plural(off, 'sale that agrees', 'sales that agree')} the report states a gain that its own units and prices do not give; ${off === 1 ? 'it stands' : 'they stand'} first, with the differences.`] : []),
        ...(outside ? [`${plural(outside, 'investor is', 'investors are')} not of this review; ${outside === 1 ? 'the name is' : 'the names are'} marked.`] : []),
        ...leftOutLines(check.leftOut, x.asOnDay),
      ],
      look: check.rows.filter((r) => r.outcome !== 'agrees' || r.gainOff.length > 0).map(row),
      agreeing: check.rows.filter((r) => r.outcome === 'agrees' && r.gainOff.length === 0).map(row),
    };
  }
  const { sales, later } = yearSales(x);
  const all = salesTotal(sales);
  const own = salesTotal(sales.filter((s) => s.inReview));
  return {
    ...base, kind: 'list', load: x.irr === null, short: null,
    headline: all.sales === 0 ? `The report holds no sale in ${x.year.period}.` : `The report holds ${plural(all.sales, 'sale', 'sales')} in ${x.year.period}${all.amount === null ? '' : `, for ${rs(all.amount)}`}.`,
    lines: [
      ...(x.irr === null ? [] : [SALES_NO_TYPES]), SALES_ONLY,
      ...(later ? [`${plural(later, 'sale', 'sales')} after ${formatDay(x.asOnDay)}, the date of this review, ${later === 1 ? 'is' : 'are'} left out.`] : []),
    ],
    schemes: salesPerScheme(sales).map(schemeRow(x.review)),
    total: own.sales === 0 ? null : { sales: String(own.sales), amount: rupeesText(own.amount), cost: rupeesText(own.cost), gain: rupeesText(own.gain), loss: (own.gain ?? 0) < 0 },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The same sales with their figures as numbers, for the workbook

export type SaleFigures = { units: number | null; amount: number | null; rows: number[] };
export type SaleFiguresRow = {
  investor: string; outside: boolean; scheme: string; day: DayNumber;
  result: string; notes: string[];
  report: SaleFigures | null; file: SaleFigures | null;
  /** The report less the transactions file; the amounts also as a percentage of the larger one. */
  unitsDifference: number | null; amountDifference: number | null; amountDifferencePct: number | null;
  /** The report's own cost and gain; null for a merger (no sale for tax) and while a question on repeated rows is open. */
  cost: number | null; gain: number | null;
};
export const NOT_CHECKED = 'Not checked';
const NOT_OF_REVIEW = 'Not an investor of this review.';
const paise = (v: number | null): number | null => (v === null ? null : Math.round(v * 100) / 100);
const units3 = (v: number | null): number | null => (v === null ? null : roundUnits(v));

/** Each sale of the year and the scope in the order of the screen: with its result where a transactions file holds sales to
 * check against, else the report's own, not checked. */
export function salesFigures(x: SalesCheckInput): SaleFiguresRow[] {
  const check = x.irr === null ? null : yearCheck({ ...x, irr: x.irr });
  const own = (open: boolean, merger: boolean, f: { cost: number | null; gain: number | null } | null) =>
    (open || merger || f === null ? { cost: null, gain: null } : { cost: paise(f.cost), gain: paise(f.gain) });
  if (x.irr !== null && check !== null && check.fileHasTypes) {
    const row = saleRow(x.review, x.irr.asOn.kind === 'value' ? x.irr.asOn.v : null);
    return check.rows.map((r) => {
      const v = row(r);
      return {
        investor: v.investor, outside: v.outside, scheme: v.scheme, day: r.day, result: v.result,
        notes: [...(v.outside ? [NOT_OF_REVIEW] : []), ...(v.fileScheme !== null ? [`The transactions file names it ${v.fileScheme}.`] : []), ...v.notes],
        report: r.report && { units: units3(r.report.units), amount: paise(r.report.amount), rows: r.reportRows },
        file: r.file && { units: units3(r.file.units), amount: paise(r.file.amount), rows: r.fileRows },
        unitsDifference: r.units?.difference ?? null, amountDifference: r.amount?.difference ?? null,
        amountDifferencePct: amountGapPct(r.report?.amount ?? null, r.file?.amount ?? null),
        ...own(r.outcome === 'repeats-open', r.merger, r.report),
      };
    });
  }
  return yearSales(x).sales.map((s) => ({
    investor: investorName(x.review, s), outside: !s.inReview, scheme: spelled(s.scheme) || 'No scheme named', day: s.day, result: NOT_CHECKED,
    notes: [...(s.inReview ? [] : [NOT_OF_REVIEW]), ...listNotes(s)],
    report: { units: units3(s.figures.units), amount: paise(s.figures.amount), rows: s.lots.map((l) => l.at.row) }, file: null,
    unitsDifference: null, amountDifference: null, amountDifferencePct: null, ...own(s.once !== null, s.merger, s.figures),
  }));
}
