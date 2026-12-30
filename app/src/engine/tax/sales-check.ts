// CR-0069 (W-297): the sales of the capital gains report, one by one, and their check against the transactions (IRR) file.
//
// ONE SALE is one investor, one scheme and one sale date: the report writes a row per lot sold (and per folio), so several
// rows of one investor, scheme and date are one sale. The scheme is the report's own label, letter case and spacing folded
// (tax-class.ts `schemeKeyOf`, the key of the analyst's scheme inputs). A repeated row the analyst answered "once" is left
// out; while a question about repeated rows of a sale is open, the sale holds both readings (every row as stated, and each
// distinct row once) and says so, and nothing is chosen for the analyst (design docs/new-build/capital-gains-upload.md §6).
//
// THE CHECK (checkSales) lays the sales of one financial year of both files side by side:
//   - a sale of the transactions file is a redemption, a systematic withdrawal, a switch out or a systematic transfer out
//     (SALE_KINDS): several rows of one investor, scheme and date are one sale. A transfer out moves units and sells none:
//     it is left out and counted; so are a sale row of amount 0 and a row whose type the app does not know;
//   - an investor is joined as the realised gains' reconciliation joins him (reconcile.ts `clientBridge`); a scheme of the
//     report to the investor's own instrument of the same name, then by the matcher (engine/match/instrument.ts), never to
//     an instrument that names another plan or option, and two schemes never to one instrument;
//   - UNITS FIRST (the owner's rule of 30 Dec 2026: tax is always worked on units), then the amount, within reconcile.ts's
//     tolerance (`reconcileTolerance`, in whole paise). Units both files state agree to 0.001 for each row of the report
//     (UNITS_PER_ROW). The transactions file states none: its units are its amount divided by its price, as the lots are
//     worked (lots.ts), so they are held to that and to the rounding of its price and amount (`roundingOf`); and where units
//     had to be worked out, a sale also agrees when its units and its amount are both within 0.01%, or Rs 1 when that is
//     more (`close`): a charge as small as the securities transaction tax is no difference. Anything larger is one. An amount
//     lower by up to 3% (LOAD_PCT), the size of an exit load, is pointed out as a hint, never as a finding (`lower`);
//   - where a side has no units (a product priced in rupees) the check is on the amount, and where one has no amount, on the
//     units; the result says so (`basis`, `noUnits`, `noAmount`). Nothing is compared only where they have nothing in common;
//   - a sale of one file only says why: the investor, the scheme or a sale on that day is not in the other file; and where the
//     other file has a sale of the same units and amount under another date (within a week) or another name of the scheme (the
//     same day, and no other sale fits), it points to it. Nothing is joined by it: "perhaps" is the reader's to settle.
// A row of the report whose units times the sale price less the cost price do not give the gain it states, within the
// design's tolerance, is named with the sale (`gainOff`). Purchases are not checked: the report holds sales only.
//
// Money in rupees and units as the report states them. A figure whose rows do not all state it is null (not known), never a
// partial sum. The gain is Sell Amount less Invested Value, the figure every tax figure of the app stands on (design §4).
// Pure: no globals, no clock. The result holds client data: it is shown on screen and in the workbook, never logged.

import type { CgImport, CgLot, CgRead } from '../../ingest/capital-gains.ts';
import { amountTolerance, financialYearOf } from '../../ingest/capital-gains.ts';
import type { IrrFileImport, Transaction, TransactionKind } from '../../model/transactions.ts';
import type { ClientId } from '../../model/ids.ts';
import type { DayNumber } from '../../model/value.ts';
import { ymdToDay } from '../dates.ts';
import { keyOf, normaliseLabel } from '../ids.ts';
import { matchInstrumentDetail, optionOf, type TokenCache } from '../match/instrument.ts';
import { nameKey } from '../match/normalize.ts';
import { wordsOf } from '../match/owner-aliases.ts';
import { isMergerPattern } from './lot-class.ts';
import { clientBridge, paiseDifference, reconcileTolerance, withinTolerance, type HeldScheme } from './reconcile.ts';
import { roundUnits } from './repeat-evidence.ts';
import { schemeKeyOf } from './tax-class.ts';

// ---------------------------------------------------------------------------------------------------------------
// The sales of the report

/** What one side says of a sale: its rows, units and amount (rupees); null: not every row states it. */
export type SaleSide = {
  rows: number; units: number | null; amount: number | null;
  /** Units worked out as amount divided by price: how far the rounding of the two can move them. Absent: the file states them. */
  rounding?: number;
};

/** A sale as the report states it: the side's figures with the cost and the gain (Sell Amount less Invested Value). */
export type ReportSaleFigures = SaleSide & { cost: number | null; gain: number | null };

export type ReportSale = {
  /** The investor, scheme and date of the sale, as one key. */
  key: string;
  clientId: ClientId | null;
  /** The investor as the report spells the name; null when the rows name nobody. */
  investor: string | null;
  /** True when the investor is a client of the review. */
  inReview: boolean;
  /** The scheme as the report's first row of the sale spells it. */
  scheme: string;
  day: DayNumber;
  /** The financial year of the sale: its start year and its label ("Tax year 2026-27"). */
  fy: number;
  fyLabel: string;
  /** The rows of the sale in file order, the repeats answered "once" left out. */
  lots: CgLot[];
  /** The figures over `lots`. */
  figures: ReportSaleFigures;
  /** Rows left out because the analyst counts the repeated rows once. */
  repeatsLeftOut: number;
  /** While a question about repeated rows of this sale is open: the figures with each distinct row counted once; else null. */
  once: ReportSaleFigures | null;
  /** True when every row is a merger of schemes as the report writes one (design §5): units exchanged, no sale for tax. */
  merger: boolean;
};

const numOf = (r: CgRead<number>): number | null => (r.kind === 'value' ? r.v : null);

/** The sum of a figure over the rows, or null when a row does not state it. */
function sumOf<T>(rows: readonly T[], cell: (x: T) => number | null): number | null {
  let sum = 0;
  for (const x of rows) {
    const v = cell(x);
    if (v === null) return null;
    sum += v;
  }
  return sum;
}

function figuresOf(lots: readonly CgLot[]): ReportSaleFigures {
  return {
    rows: lots.length,
    units: sumOf(lots, (l) => numOf(l.units)), amount: sumOf(lots, (l) => numOf(l.saleValue)),
    cost: sumOf(lots, (l) => numOf(l.purchaseValue)), gain: sumOf(lots, (l) => numOf(l.realised)),
  };
}

/** The rows kept, grouped into sales by a key, in the order their first rows stand in the file. */
function salesBy(imp: CgImport, keep: (l: CgLot) => boolean, key: (l: CgLot) => string): ReportSale[] {
  const labelOf = new Map<ClientId, string>(imp.persons.map((p) => [p.clientId, p.label]));
  const open = new Set(imp.events.filter((e) => e.answer === null).map((e) => e.id));
  const groups = new Map<string, CgLot[]>();
  for (const l of imp.lots) {
    if (!keep(l)) continue;
    const k = key(l);
    const g = groups.get(k);
    if (g) g.push(l);
    else groups.set(k, [l]);
  }
  return [...groups].map(([k, all]): ReportSale => {
    const lots = all.filter((l) => !l.excludedAsRepeat);
    const first = all[0]!;
    // Only the rows of a folio whose question is open are read twice; a repeat of an answered one is settled above.
    const undecided = (l: CgLot): boolean => l.duplicateOf !== null && open.has(l.eventId);
    return {
      key: k, clientId: first.clientId, investor: (first.clientId === null ? undefined : labelOf.get(first.clientId)) ?? first.accountLabel,
      inReview: first.inReview, scheme: first.schemeLabel, day: first.saleDate, fy: first.financialYear.start, fyLabel: first.financialYear.label,
      lots, figures: figuresOf(lots), repeatsLeftOut: all.length - lots.length,
      once: lots.some(undecided) ? figuresOf(lots.filter((l) => !undecided(l))) : null,
      merger: all.every(isMergerPattern),
    };
  });
}

/** The sales of the report in the order their first rows stand in the file. */
export function reportSales(imp: CgImport): ReportSale[] {
  return salesBy(imp, () => true, (l) => keyOf([l.clientId, schemeKeyOf(l.schemeLabel), String(l.saleDate)]));
}

/** The financial years the report holds a sale in, newest first. */
export function reportYears(sales: readonly Pick<ReportSale, 'fy' | 'fyLabel'>[]): Array<{ fy: number; label: string; sales: number }> {
  const by = new Map<number, { fy: number; label: string; sales: number }>();
  for (const s of sales) {
    const y = by.get(s.fy);
    if (y) y.sales++;
    else by.set(s.fy, { fy: s.fy, label: s.fyLabel, sales: 1 });
  }
  return [...by.values()].sort((a, b) => b.fy - a.fy);
}

/** The totals of a set of sales. A merger of schemes is no sale for tax: it is counted apart and in no figure. A figure is null
 * when a sale does not state it, when there is no sale, or while a question about repeated rows is open (`open` counts them). */
export type SalesTotal = { sales: number; units: number | null; amount: number | null; cost: number | null; gain: number | null; open: number; mergers: number };

export function salesTotal(sales: readonly ReportSale[]): SalesTotal {
  const own = sales.filter((s) => !s.merger);
  const open = own.filter((s) => s.once !== null).length;
  const total = (pick: (f: ReportSaleFigures) => number | null): number | null => (open > 0 || own.length === 0 ? null : sumOf(own, (s) => pick(s.figures)));
  return { sales: own.length, units: total((f) => f.units), amount: total((f) => f.amount), cost: total((f) => f.cost), gain: total((f) => f.gain), open, mergers: sales.length - own.length };
}

/** One investor's sales of a scheme with their totals. */
export type SchemeSales = SalesTotal & { key: string; clientId: ClientId | null; investor: string | null; inReview: boolean; scheme: string; list: ReportSale[] };

/** The sales added up per investor and scheme, in the order of the list given. */
export function salesPerScheme(sales: readonly ReportSale[]): SchemeSales[] {
  const groups = new Map<string, ReportSale[]>();
  for (const s of sales) {
    const k = keyOf([s.clientId, schemeKeyOf(s.scheme)]);
    const g = groups.get(k);
    if (g) g.push(s);
    else groups.set(k, [s]);
  }
  return [...groups].map(([key, list]) => {
    const first = list[0]!;
    return { key, clientId: first.clientId, investor: first.investor, inReview: first.inReview, scheme: first.scheme, list, ...salesTotal(list) };
  });
}

/** A row of the report whose units times (sale price less cost price) do not give its gain: the row's number in the file. */
export type GainOff = { row: number; worked: number; stated: number };

/** The rows of a sale whose gain does not follow from their units and prices, within the design's tolerance (§4: Rs 1 or
 * 0.01% of the sale amount, the larger). A price the reader worked from the amounts proves nothing and is not used. */
export function gainOffOf(lots: readonly CgLot[]): GainOff[] {
  return lots.flatMap((l) => {
    const units = numOf(l.units), sale = numOf(l.salePrice), cost = numOf(l.purchasePrice);
    const stated = numOf(l.statement.realised) ?? numOf(l.realised);
    if (units === null || sale === null || cost === null || stated === null || l.salePriceDerived || l.purchasePriceDerived) return [];
    const worked = units * (sale - cost);
    return withinTolerance(paiseDifference(worked, stated), amountTolerance(numOf(l.saleValue) ?? units * sale)) ? [] : [{ row: l.at.row, worked, stated }];
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The check against the transactions file

/** The kinds of the transactions file that are a sale of units. */
export const SALE_KINDS: ReadonlySet<TransactionKind> = new Set<TransactionKind>(['redemption', 'swp', 'switch-out', 'stp-out']);
const UNKNOWN_KINDS: ReadonlySet<TransactionKind> = new Set<TransactionKind>(['untyped', 'unrecognised']);

/** The units a sale may differ by for each row of the report: a unit is stated to three decimals. */
export const UNITS_PER_ROW = 0.001;
/** An amount lower by no more than this share of the other is the size of an exit load. */
export const LOAD_PCT = 3;
/** Two sales of the same units within a week, on two dates, are pointed out as perhaps one sale. */
export const NEAR_DAYS = 7;

/**
 * agrees; units-differ; amount-differs (the units agree, or are not known); not-compared (the two sides have nothing in
 * common: neither units nor an amount that both state); repeats-open (the report repeats rows of the sale and the question is not answered); report-only;
 * file-only.
 */
export type SaleOutcome = 'agrees' | 'units-differ' | 'amount-differs' | 'not-compared' | 'repeats-open' | 'report-only' | 'file-only';
export const SALE_OUTCOMES: readonly SaleOutcome[] = ['units-differ', 'amount-differs', 'report-only', 'file-only', 'not-compared', 'repeats-open', 'agrees'];

/** Why a sale is in one file only. */
export type OneSideReason =
  | 'investor-not-in-file' | 'scheme-not-in-file' | 'after-the-file' | 'no-sale-that-day-in-file'
  | 'investor-not-in-report' | 'scheme-not-in-report' | 'no-sale-that-day-in-report';

/** One figure of both sides: report less file, the difference allowed, and whether it is within it. */
export type SideDifference = { difference: number; tolerance: number; agree: boolean };

export type CheckedSale = {
  key: string;
  /** The review's id when the investor is one of the review, else the transactions file's when joined, else the report's. */
  clientId: ClientId | null;
  /** The name as the transactions file spells it when joined, else the report. */
  investor: string | null;
  inReview: boolean;
  /** The scheme as the report spells it, else as the transactions file does. */
  scheme: string;
  /** The transactions file's spelling, when it has the scheme. */
  fileScheme: string | null;
  day: DayNumber;
  fy: number;
  fyLabel: string;
  report: ReportSaleFigures | null;
  once: ReportSaleFigures | null;
  file: SaleSide | null;
  outcome: SaleOutcome;
  /** What the sale was checked on: units, or the amount where a side has no units; null when nothing was compared. */
  basis: 'units' | 'amount' | null;
  /** The side without units, when the check is on the amount. */
  noUnits: 'report' | 'file' | 'both' | null;
  /** The side without an amount, when the units alone can be compared. */
  noAmount: 'report' | 'file' | 'both' | null;
  units: SideDifference | null;
  amount: SideDifference | null;
  /** True when it agrees only within 0.01% or Rs 1, on units that had to be worked out: the size of a small charge. */
  close: boolean;
  /** A difference in which one side's amount is lower by the size of an exit load: the side, and by how much (percent). */
  lower: { side: 'report' | 'file'; pct: number } | null;
  why: OneSideReason | null;
  /** With an open question: the reading that agrees with the transactions file; null when neither does. */
  fits: 'as-stated' | 'once' | null;
  /** On a sale of one file only: the day the other file has a sale of the same scheme that agrees with it, within a week. */
  otherDay: DayNumber | null;
  /** On a sale of one file only: the name of the one sale of the other file that agrees with it on that day, under another scheme name. */
  otherName: string | null;
  /** True when the report writes the sale as a merger of schemes. */
  merger: boolean;
  gainOff: GainOff[];
  /** The rows of the sale in each file, as the file numbers them. */
  reportRows: number[];
  fileRows: number[];
  /** Rows of the report left out because the analyst counts the repeated rows once. */
  repeatsLeftOut: number;
};

export type SaleCheckInput = {
  report: CgImport;
  irr: IrrFileImport;
  /** The financial year checked (its start year). */
  fy: number;
  /** The review's date: later sales of both files are left out and counted; null: no limit. */
  asOnDay: DayNumber | null;
  /** The review's investors, to mark a sale only the transactions file has. */
  reviewClients: ReadonlySet<ClientId>;
  /** One investor only, by the review's id (null: the rows that name nobody); absent: every investor of both files. */
  client?: ClientId | null;
};

export type SaleCheck = {
  fy: number;
  fyLabel: string;
  /** The differences first, then the sales that agree; each by investor, scheme and date. */
  rows: CheckedSale[];
  counts: Record<SaleOutcome, number>;
  leftOut: {
    /** Sales of the year after the review's date, in each file. */
    laterInReport: number; laterInFile: number;
    /** Rows of the transactions file in the year: a transfer out, a sale of amount 0, a type the app does not know. */
    transfersOut: number; zeroAmount: number; unknownType: number;
  };
  /** False when no row of the transactions file says what kind it is: its sales cannot be told from its purchases. */
  fileHasTypes: boolean;
  /** The schemes of the transactions file that the report holds under another name (F16): each has a sale so found, and none that the report
   * leaves out. By the file's own client id and name, for the rule that compares the two files scheme by scheme (reconcile.ts). */
  renamed: HeldScheme[];
};

/** The plan a name states: Direct, Regular, or neither. */
function planOf(name: string): 'direct' | 'regular' | null {
  const w = ` ${wordsOf(name)} `;
  return w.includes(' direct ') ? 'direct' : w.includes(' regular ') || w.includes(' reg ') ? 'regular' : null;
}
/** The option a name states (growth only when written), or neither. */
function statedOption(name: string): string | null {
  const o = optionOf(name);
  return o !== 'growth' || / (?:growth|gr|g) /.test(` ${wordsOf(name)} `) ? o : null;
}
/** How well two names' plan and option agree: -1 when either contradicts, else the number both state alike. */
function planFit(a: string, b: string): number {
  let fit = 0;
  for (const [x, y] of [[planOf(a), planOf(b)], [statedOption(a), statedOption(b)]] as const) {
    if (x === null || y === null) continue;
    if (x !== y) return -1;
    fit++;
  }
  return fit;
}

/**
 * The instrument of an investor's transactions that each scheme of the report names (label to name). The same spelling
 * first, then the same name with the plan and option words aside (the best agreement of plan and option), then the matcher
 * over the instruments left, the best score first. A name of another plan or option is never taken, and two schemes never
 * share an instrument.
 */
function joinSchemes(labels: readonly string[], names: readonly string[], cache: TokenCache): Map<string, string> {
  const out = new Map<string, string>();
  /** Each instrument joined, with the first label that took it. */
  const taken = new Map<string, string>();
  const take = (label: string, name: string): void => { out.set(label, name); if (!taken.has(name)) taken.set(name, label); };
  const sameName = (a: string, b: string): boolean => nameKey(a) !== '' && nameKey(a) === nameKey(b) && planFit(a, b) >= 0;
  for (const l of labels) {
    const same = names.find((n) => normaliseLabel(n) === normaliseLabel(l));
    if (same !== undefined) take(l, same);
  }
  for (const l of labels) {
    if (out.has(l)) continue;
    // Taken already: only where the label that has it is another spelling of this one.
    const same = names.filter((n) => sameName(l, n) && (!taken.has(n) || sameName(l, taken.get(n)!))).sort((a, b) => planFit(l, b) - planFit(l, a))[0];
    if (same !== undefined) take(l, same);
  }
  const tries = labels.filter((l) => !out.has(l))
    .map((l) => ({ l, hit: matchInstrumentDetail(l, '', names.filter((n) => !taken.has(n) && planFit(l, n) >= 0), cache) }))
    .sort((a, b) => (b.hit.shared ?? 0) - (a.hit.shared ?? 0) || (b.hit.jaccard ?? 0) - (a.hit.jaccard ?? 0));
  for (const t of tries) if (t.hit.key !== null && !taken.has(t.hit.key)) take(t.l, t.hit.key);
  return out;
}

/** The units of a row of the transactions file: its amount divided by its price; null without a price. */
function fileUnits(t: Transaction): number | null {
  return t.price.kind === 'value' && t.price.v > 0 ? Math.abs(t.amountRupees) / t.price.v : null;
}

/** The decimals a price is stated to, two at the least (paise). */
function decimalsOf(price: number): number {
  const s = String(price);
  const dot = s.indexOf('.');
  return s.includes('e') ? 20 : Math.max(2, dot < 0 ? 0 : s.length - dot - 1);
}
/** How far the rounding of a price, to the decimals it states, and of an amount, to a paisa, can move the units worked from them. */
export function roundingOf(amount: number, price: number): number {
  return (0.005 + (Math.abs(amount) / price) * 0.5 * 10 ** -decimalsOf(price)) / price;
}

export type Compared = Pick<CheckedSale, 'basis' | 'noUnits' | 'noAmount' | 'units' | 'amount' | 'close' | 'lower'> & { outcome: 'agrees' | 'units-differ' | 'amount-differs' | 'not-compared' };

/** The report's amount less the file's, as a percentage of the larger one; null without both. */
export function amountGapPct(report: number | null, file: number | null): number | null {
  if (report === null || file === null) return null;
  const most = Math.max(Math.abs(report), Math.abs(file));
  return most === 0 ? 0 : (paiseDifference(report, file) / most) * 100;
}

/** One sale of both files: units first, and the amount once the units agree or where a side has none (see the header). */
export function compareSides(report: SaleSide, file: SaleSide): Compared {
  const ru = report.units, fu = file.units, ra = report.amount, fa = file.amount;
  const units = ru === null || fu === null ? null : (() => {
    const difference = roundUnits(roundUnits(ru) - roundUnits(fu));
    const tolerance = UNITS_PER_ROW * Math.max(1, report.rows) + (report.rounding ?? 0) + (file.rounding ?? 0);
    return { difference, tolerance, agree: withinTolerance(difference, tolerance) };
  })();
  const amount = ra === null || fa === null ? null : (() => {
    const difference = paiseDifference(ra, fa);
    const tolerance = reconcileTolerance(ra, fa, report.rows);
    return { difference, tolerance, agree: withinTolerance(difference, tolerance) };
  })();
  const noUnits = units !== null ? null : ru === null && fu === null ? 'both' : ru === null ? 'report' : 'file';
  const noAmount = amount !== null ? null : ra === null && fa === null ? 'both' : ra === null ? 'report' : 'file';
  // Units worked out from an amount and a price: within 0.01% of the units, or the units Rs 1 buys, when the amounts agree.
  const worked = report.rounding !== undefined || file.rounding !== undefined;
  const close = units !== null && !units.agree && worked && amount !== null && amount.agree && fa !== null && fa > 0
    && withinTolerance(units.difference, Math.max(0.0001 * Math.max(ru!, fu!), fu! / fa));
  // Units that agree are enough where a side states no amount.
  const outcome = units !== null && !units.agree && !close ? 'units-differ' : amount !== null ? (amount.agree ? 'agrees' : 'amount-differs') : units !== null ? 'agrees' : 'not-compared';
  const pct = amount === null || amount.agree || Math.max(ra ?? 0, fa ?? 0) <= 0 ? null : Math.abs(amountGapPct(ra, fa)!);
  return {
    basis: units !== null ? 'units' : amount !== null ? 'amount' : null, noUnits, noAmount, units, amount, outcome, close,
    lower: pct !== null && pct <= LOAD_PCT ? { side: amount!.difference > 0 ? 'file' : 'report', pct } : null,
  };
}

type FileSale = { clientId: ClientId; investor: string; scheme: string | null; day: DayNumber; rows: Transaction[] };

/** Checks each sale of one financial year of the report against the transactions file (see the header). */
export function checkSales(input: SaleCheckInput): SaleCheck {
  const { report, irr, fy, asOnDay } = input;
  const investors = new Map<ClientId, string>();
  const names = new Map<ClientId, string[]>();
  for (const t of irr.fund) {
    if (!investors.has(t.clientId)) investors.set(t.clientId, t.clientLabel);
    if (t.instrumentName === null) continue;
    const l = names.get(t.clientId) ?? [];
    if (!l.includes(t.instrumentName)) l.push(t.instrumentName);
    names.set(t.clientId, l);
  }
  const bridge = clientBridge(report, [...investors].map(([clientId, clientLabel]) => ({ clientId, clientLabel })));
  // One id for an investor of both files: the review's when the report's name is one of the review, else the file's own.
  const reviewId = new Map<ClientId, ClientId>();
  for (const p of report.persons) {
    const f = bridge(p.clientId);
    if (p.inReview && f !== null && !reviewId.has(f)) reviewId.set(f, p.clientId);
  }
  const idOfFile = (c: ClientId): ClientId => reviewId.get(c) ?? c;
  const idOfReport = (c: ClientId | null): ClientId | null => { const f = bridge(c); return f === null ? c : idOfFile(f); };
  // The schemes of each investor, joined once over every year of both files: a scheme not sold this year is still known.
  const labels = new Map<ClientId, string[]>();
  const inReport = new Set<ClientId>();
  for (const l of report.lots) {
    const c = bridge(l.clientId);
    if (c === null) continue;
    inReport.add(c);
    const list = labels.get(c) ?? [];
    if (!list.some((x) => schemeKeyOf(x) === schemeKeyOf(l.schemeLabel))) list.push(l.schemeLabel);
    labels.set(c, list);
  }
  const cache: TokenCache = new Map();
  const nameOf = new Map<string, string>();
  const joinedNames = new Set<string>();
  for (const [c, list] of labels) {
    for (const [label, name] of joinSchemes(list, names.get(c) ?? [], cache)) {
      nameOf.set(keyOf([c, schemeKeyOf(label)]), name);
      joinedNames.add(keyOf([c, normaliseLabel(name)]));
    }
  }
  const fileNameOf = (l: CgLot): string | null => { const c = bridge(l.clientId); return c === null ? null : nameOf.get(keyOf([c, schemeKeyOf(l.schemeLabel)])) ?? null; };
  /** The scheme part of a sale's key, of either file: the file's instrument when joined, else the report's own label. */
  const schemeKey = (l: CgLot): string => { const n = fileNameOf(l); return n === null ? `report ${schemeKeyOf(l.schemeLabel)}` : `file ${normaliseLabel(n)}`; };
  const keyOfLot = (l: CgLot): string => keyOf([idOfReport(l.clientId), schemeKey(l), String(l.saleDate)]);
  const later = (d: DayNumber): boolean => asOnDay !== null && d > asOnDay;
  const inScope = (c: ClientId | null): boolean => input.client === undefined || c === input.client;
  const ofYear = (l: CgLot): boolean => l.financialYear.start === fy && inScope(idOfReport(l.clientId));

  const leftOut: SaleCheck['leftOut'] = { laterInReport: 0, laterInFile: 0, transfersOut: 0, zeroAmount: 0, unknownType: 0 };
  const sales = salesBy(report, (l) => ofYear(l) && !later(l.saleDate), keyOfLot);
  leftOut.laterInReport = new Set(report.lots.filter((l) => ofYear(l) && later(l.saleDate)).map(keyOfLot)).size;

  const fileSales = new Map<string, FileSale>();
  const laterSales = new Set<string>();
  let typed = 0;
  for (const t of irr.fund) {
    if (!UNKNOWN_KINDS.has(t.kind) && t.kind !== 'valuation') typed++;
    if (!inScope(idOfFile(t.clientId)) || financialYearOf(t.day).start !== fy) continue;
    const key = keyOf([idOfFile(t.clientId), t.instrumentName === null ? 'file' : `file ${normaliseLabel(t.instrumentName)}`, String(t.day)]);
    if (later(t.day)) { if (SALE_KINDS.has(t.kind) && t.amountRupees !== 0) laterSales.add(key); continue; }
    if (t.kind === 'transfer-out') { leftOut.transfersOut++; continue; }
    if (UNKNOWN_KINDS.has(t.kind)) { if (t.amountRupees !== 0) leftOut.unknownType++; continue; }
    if (!SALE_KINDS.has(t.kind)) continue;
    if (t.amountRupees === 0) { leftOut.zeroAmount++; continue; }
    const s = fileSales.get(key);
    if (s) s.rows.push(t);
    else fileSales.set(key, { clientId: t.clientId, investor: t.clientLabel, scheme: t.instrumentName, day: t.day, rows: [t] });
  }
  leftOut.laterInFile = laterSales.size;
  const sideOf = (s: FileSale): SaleSide => {
    const units = sumOf(s.rows, fileUnits);
    const rounding = units === null ? {} : { rounding: s.rows.reduce((a, t) => a + (t.price.kind === 'value' ? roundingOf(t.amountRupees, t.price.v) : 0), 0) };
    return { rows: s.rows.length, units, amount: sumOf(s.rows, (t) => Math.abs(t.amountRupees)), ...rounding };
  };
  const fileEnd = irr.asOn.kind === 'value' ? irr.asOn.v : null;

  const NONE = { basis: null, noUnits: null, noAmount: null, units: null, amount: null, close: false, lower: null } as const;
  const rows: CheckedSale[] = sales.map((s): CheckedSale => {
    const f = fileSales.get(s.key);
    fileSales.delete(s.key);
    const c = bridge(s.clientId);
    const fileScheme = fileNameOf(s.lots[0]!);
    const clientId = idOfReport(s.clientId);
    const base = {
      key: s.key, clientId, investor: c === null ? s.investor : investors.get(c) ?? s.investor, inReview: clientId !== null && input.reviewClients.has(clientId), scheme: s.scheme, fileScheme,
      day: s.day, fy: s.fy, fyLabel: s.fyLabel, report: s.figures, once: s.once, merger: s.merger, gainOff: gainOffOf(s.lots), otherDay: null, otherName: null,
      reportRows: s.lots.map((l) => l.at.row), fileRows: f ? f.rows.map((t) => t.at.row) : [], repeatsLeftOut: s.repeatsLeftOut,
    };
    if (!f) {
      const why: OneSideReason = c === null ? 'investor-not-in-file' : fileScheme === null ? 'scheme-not-in-file' : fileEnd !== null && s.day > fileEnd ? 'after-the-file' : 'no-sale-that-day-in-file';
      return { ...base, ...NONE, file: null, outcome: 'report-only', why, fits: null };
    }
    const file = sideOf(f);
    const stated = compareSides(s.figures, file);
    if (s.once === null) return { ...base, ...stated, file, why: null, fits: null };
    const fits = stated.outcome === 'agrees' ? 'as-stated' : compareSides(s.once, file).outcome === 'agrees' ? 'once' : null;
    return { ...base, ...NONE, file, outcome: 'repeats-open', why: null, fits };
  });
  const fyLabel = financialYearOf(ymdToDay(fy, 4, 1)!).label;
  const filed: Array<{ row: CheckedSale; clientId: ClientId; scheme: string | null }> = [];
  for (const [key, f] of fileSales) {
    const why: OneSideReason = !inReport.has(f.clientId) ? 'investor-not-in-report' : f.scheme === null || !joinedNames.has(keyOf([f.clientId, normaliseLabel(f.scheme)])) ? 'scheme-not-in-report' : 'no-sale-that-day-in-report';
    const clientId = idOfFile(f.clientId);
    const row: CheckedSale = {
      key, clientId, investor: f.investor, inReview: input.reviewClients.has(clientId), scheme: f.scheme ?? '', fileScheme: f.scheme, day: f.day, fy, fyLabel,
      report: null, once: null, file: sideOf(f), outcome: 'file-only', ...NONE, why, fits: null, otherDay: null, otherName: null, merger: false, gainOff: [],
      reportRows: [], fileRows: f.rows.map((t) => t.at.row), repeatsLeftOut: 0,
    };
    rows.push(row);
    filed.push({ row, clientId: f.clientId, scheme: f.scheme });
  }
  pairOtherDays(rows);
  pairOtherNames(rows);
  const renamed = filed.flatMap((x) => (x.row.otherName !== null && x.scheme !== null
    && !filed.some((y) => y.clientId === x.clientId && normaliseLabel(y.scheme) === normaliseLabel(x.scheme) && missedInReport(y.row) === 'sale') ? [{ clientId: x.clientId, scheme: x.scheme }] : []));
  const text = (s: string | null): string => normaliseLabel(s);
  rows.sort((a, b) => Number(a.outcome === 'agrees') - Number(b.outcome === 'agrees') || Number(b.inReview) - Number(a.inReview)
    || text(a.investor).localeCompare(text(b.investor)) || text(a.scheme).localeCompare(text(b.scheme)) || a.day - b.day);
  return { fy, fyLabel, rows, counts: countOutcomes(rows), leftOut, fileHasTypes: typed > 0, renamed };
}

/** Points a sale only the report has to a sale only the transactions file has: the same scheme, units and amount, within a week. */
function pairOtherDays(rows: readonly CheckedSale[]): void {
  const same = (c: Compared): boolean => c.outcome === 'agrees' && c.amount !== null;
  const used = new Set<CheckedSale>();
  for (const r of rows) {
    if (r.outcome !== 'report-only' || r.report === null || r.why !== 'no-sale-that-day-in-file') continue;
    const near = rows.filter((f) => f.outcome === 'file-only' && !used.has(f) && f.clientId === r.clientId && f.fileScheme !== null
      && normaliseLabel(f.fileScheme) === normaliseLabel(r.fileScheme) && Math.abs(f.day - r.day) <= NEAR_DAYS && same(compareSides(r.report!, f.file!)))
      .sort((a, b) => Math.abs(a.day - r.day) - Math.abs(b.day - r.day))[0];
    if (!near) continue;
    used.add(near);
    r.otherDay = near.day;
    near.otherDay = r.day;
  }
}

/**
 * Points a sale only the report has to the sale only the transactions file has of the same investor, day, units and amount under
 * another name: a fund or its house renamed (V-262, F16). Both files must give the units (two funds are often sold for the same
 * round amount on one day), neither name may state another plan or option (a new name changes neither), and each of the two sales
 * must fit no other. The names are not joined: the two sales stay two.
 */
function pairOtherNames(rows: readonly CheckedSale[]): void {
  const alone = (r: CheckedSale, only: SaleOutcome): boolean => r.outcome === only && r.clientId !== null && r.otherDay === null;
  const reported = rows.filter((r) => alone(r, 'report-only'));
  const filed = rows.filter((f) => alone(f, 'file-only') && f.fileScheme !== null);
  const fits = (r: CheckedSale, f: CheckedSale): boolean => {
    if (f.clientId !== r.clientId || f.day !== r.day || planFit(r.scheme, f.fileScheme!) < 0) return false;
    const c = compareSides(r.report!, f.file!);
    return c.outcome === 'agrees' && c.units !== null && c.amount !== null;
  };
  for (const r of reported) {
    const [f, ...more] = filed.filter((x) => fits(r, x));
    if (f === undefined || more.length > 0 || reported.some((x) => x !== r && fits(x, f))) continue;
    r.otherName = f.fileScheme;
    f.otherName = r.scheme;
  }
}

/** What the report does not hold of a sale of the transactions file: the sale; some of its units; or perhaps nothing, where the
 * check points to a sale of the report under another date or another name. Null where the report holds it whole. */
export type MissedKind = 'sale' | 'units' | 'other-date' | 'other-name';
export function missedInReport(r: Pick<CheckedSale, 'outcome' | 'otherDay' | 'otherName' | 'units'>): MissedKind | null {
  if (r.outcome === 'file-only') return r.otherDay !== null ? 'other-date' : r.otherName !== null ? 'other-name' : 'sale';
  return r.outcome === 'units-differ' && r.units !== null && r.units.difference < 0 ? 'units' : null;
}

/**
 * The investors whose sales of the year the report does not hold whole: the transactions file has a sale that the report leaves
 * out, or more units of one. A sale the check points to under another date or name is not left out. Empty where the file does not
 * say which of its rows are sales. What the report gives of such an investor's year (the exemption used) is then not known.
 */
export function shortInReport(check: SaleCheck): Set<ClientId> {
  const short = (r: CheckedSale): boolean => { const m = missedInReport(r); return m === 'sale' || m === 'units'; };
  return new Set((check.fileHasTypes ? check.rows : []).flatMap((r) => (r.clientId !== null && short(r) ? [r.clientId] : [])));
}

/** How many sales each result has. */
export function countOutcomes(rows: readonly Pick<CheckedSale, 'outcome'>[]): Record<SaleOutcome, number> {
  const n: Record<SaleOutcome, number> = { agrees: 0, 'units-differ': 0, 'amount-differs': 0, 'not-compared': 0, 'repeats-open': 0, 'report-only': 0, 'file-only': 0 };
  for (const r of rows) n[r.outcome]++;
  return n;
}
