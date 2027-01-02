// Base-file parser (architecture §7 `ingest/base-file.ts`; parity rows E-01, E-02; PRD R-IN-1, R-IN-8).
//
// A port of the legacy parseBaseRows (index.html, 07_engine.js) with the accepted decisions applied. Every
// difference from the legacy output is classified in tests/parity/base-file-ledger.json:
//   - header search: the sheet named "Base File" first, then every other sheet in order; a header row anywhere in
//     the first 20 rows; the sheet used is named, and every skipped row is reported by reason (KI-074);
//   - XIRR units (OD-3, KI-005): percent-formatted cells are read as percentages automatically; an unformatted
//     column whose values are all below 1.5 in size raises an analyst question and its values stay missing until it
//     is answered (never a guess); otherwise the column holds percent numbers, as the template says;
//   - asset (OD-7): the five legacy allocation classes (REITs/InvITs included) as labelled; "Fixed Income" and
//     "Debt Funds" are Debt; a blank or unrecognised Asset Name stays unknown with a notice, never Equity
//     (engine/classify/asset.ts);
//   - no market value (OD-8, KI-057): the holding is excluded from every total and listed, never shown at zero; a
//     market value that is not a number (INVALID SOURCE DATA) counts as none; a market value of 0 is a real zero and
//     is included, as in the legacy (open with the owner, docs/DATA_DICTIONARY.md §8);
//   - blank invested value stays missing (KI-007); merged folios with a blank invested value, gain or units leave
//     that total missing instead of partial (KI-113), and the holding names it in `mergeGaps`;
//   - Allocation (%) is not read: weights are computed from market values by the engine (KI-093, OD-22), and the
//     file's own rupee columns are not echoed (OD-22);
//   - money in more than one column (KI-147, config/money-columns.ts): text that is not an amount in the column the
//     reader would use makes the amount INVALID SOURCE DATA and no later column stands in (the owner's answer of
//     24 Oct 2026); a blank or placeholder cell passes to the next column with a notice; a later column whose amount
//     differs from the one used by more than 0.005 Cr is warned; for the file's own gain or loss, which no figure
//     uses (OD-18), both notices are Information only (D-039);
//   - clients and distributors are keyed on the label as spelt, as the legacy keys them; labels that key a holding's
//     client or distributor and differ only in letter case stay separate, with the Warning
//     base-file.entity-case-variant (D-039; the owner's question beside BF-26); a joint-holder label that differs from
//     a client only in letter case is not linked to it, with an Information notice;
//   - total rows (D-041 point 3, KI-142, KI-148): a row whose Instrument Name is "Total" or "Grand Total" (any letter
//     case, spaces collapsed) is skipped, as the live page skips it, with the Warning base-file.total-row-skipped; a
//     fund whose name only begins with "Total" is still a holding;
//   - merged folios' purchase date and holding days (D-041 point 2, KI-148): the earliest purchase date, whatever
//     the row order; holding days recomputed from it when the folios count to one date, else blank with a notice;
//   - a negative market value is read as written (the legacy figures) and warned (D-039);
//   - Account Name (the 17-column template of 26 Nov 2026; the Moderator's default D1 (a) of 27 Nov 2026, not yet the
//     owner's ruling): a column headed exactly "Account Name" is kept on the holding as given and shown; no figure, no
//     grouping and no id uses it, and the merge key has no account, so merged folios under more than one account name
//     stay one holding, with an Information result. A PAN in the cell is removed at read, as the capital-gains reader
//     removes it, and counted in an Information result; no account name, result or skipped-row label holds it (the
//     file's own bytes stay in memory for a re-read, as for every upload). The legacy reads no such column, so
//     nothing is compared in the ledger;
//   - the client, holder, guardian and Instrument Name cells are cut by the same rule (name-people.ts; CR-0078), as the transactions file's are,
//     so that the two files still join, and counted in one Information result;
//   - "Valuation Date" (W-95, the owner's rulings of 8 and 10 Dec 2026, "Latest Valuation Date (Recommended)"): read ONLY to
//     date a PMS/AIF client statement the analyst uploads without a date. The latest readable date of the column over the
//     holding rows is `latestValuationDate`; a cell is read with the Purchase Date's strictness (an Excel date or day, month,
//     four-digit year text; never guessed), and an unreadable cell is no date, with no result and no count. No holding, no
//     figure and no result of the import changes (the review's values stay as of its as-on date). A date later than the
//     review's as-on date is taken with no comment (the owner's "Accept silently" of 7 Dec 2026). No stale-row warning is
//     built: KI-320 stays open.
// Column aliases, the money-unit precedence (Cr., then Lakh, then rupees) and the merge key (client, instrument,
// product, distributor) are the legacy ones. Pure function: no globals, no network, no clock unless injected.

import type { Cell, Sheet, Workbook } from './workbook.ts';
import type { NumberRead } from './cells.ts';
import type { MoneyUnit } from '../engine/units.ts';
import type { DayNumber, MissingValue, Provenance, Value } from '../model/value.ts';
import type {
  AccountId, ClientId, DistributorId, FolioId, HoldingId, SourceFileId,
} from '../model/ids.ts';
import type { RowRef, SheetAttempt, SkipReason, SkippedRow } from '../model/source.ts';
import type { AssetClass, FolioLine, Holding, MergeGap, RupeeAmounts } from '../model/holding.ts';
import type { Account, Client, Distributor, Folio, HoldingMode, Ownership } from '../model/ownership.ts';
import type {
  Severity, ValidationResult, ValidationScope, XirrUnitChoice, XirrUnitQuestion,
} from '../model/validation.ts';
import type { AuditEntry } from '../model/audit.ts';
import type {
  BaseField, BaseFileCounts, BaseFileImport, ColumnUse, MoneyField, MoneyFinding,
} from '../model/base-file.ts';
import { STATUS } from '../model/status.ts';
import { cellText, findHeaderRow } from './workbook.ts';
import { readDate, readNumber } from './cells.ts';
import { toCrore, fractionToPct } from '../engine/units.ts';
import { missing, present } from '../engine/value.ts';
import { impliedDay, shortKind } from '../engine/returns/rows-xirr.ts';
import { idFactory, keyOf, normaliseLabel } from '../engine/ids.ts';
import { readAssetLabel } from '../engine/classify/asset.ts';
import { mergedDateAndDays, mergedXirr, sumAll } from './merge-folios.ts';
import { defaultOwnership, ownershipFromColumns, parseHoldingMode } from '../engine/ownership.ts';
import { MONEY_COLUMN_RULE } from '../config/money-columns.ts';
import { PAN_REPLACEMENT, cutPan, scrubText } from './capital-gains.ts';
import { cutName, keepRegister, cellLabel, isNumbered, mixedNames, MIXED_NAMES, numbered, registerOf, type Cut } from './name-people.ts';

export const BASE_FILE_PARSER_VERSION = 'base-file@1';
/** Rows searched for the header on each sheet (KI-074; the audit's fix asks for about 20, the legacy read 5). */
export const HEADER_SCAN_ROWS = 20;
/** OD-3: an unformatted XIRR column whose values are all below this size is ambiguous and the analyst is asked. */
export const XIRR_FRACTION_LIMIT = 1.5;
/** The template's sheet name, tried first (the legacy precedence). */
export const PREFERRED_SHEET = 'Base File';
/** The product of a row whose Product Name is blank: the legacy default, flagged on the holding. */
export const DEFAULT_PRODUCT = 'Mutual Funds';

/** The import record's types live in model/base-file.ts (decision C-01); re-exported so importers are unchanged. */
export type {
  BaseField, BaseFileCounts, BaseFileImport, ColumnUse, MoneyField, MoneyFinding,
} from '../model/base-file.ts';

/** CR-0036: the merged folios' XIRR and benchmark XIRR, with the rate their contribution uses when they state no one XIRR. */
function foldedReturns<M extends FolioLine>(members: M[], prov: Provenance): Pick<Holding, 'xirr' | 'bmXirr' | 'contributionRate' | 'folioRates' | 'folioLines'> {
  const x = mergedXirr(members, (m) => m.xirr, prov);
  const b = mergedXirr(members, (m) => m.bmXirr, prov);
  const of = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);
  const split = (x.value.kind === 'missing' && x.rate.kind === 'value') || (b.value.kind === 'missing' && b.rate.kind === 'value');
  return { xirr: x.value, bmXirr: b.value, ...(x.value.kind === 'missing' && x.rate.kind === 'value' ? { contributionRate: x.rate } : {}),
    ...(split ? { folioRates: members.map((m) => ({ xirr: of(m.xirr), bmXirr: of(m.bmXirr) })),
      folioLines: members.map((m) => ({ cmv: m.cmv, invested: m.invested, purchaseDate: m.purchaseDate, xirr: m.xirr, bmXirr: m.bmXirr, ...(m.rupees ? { rupees: m.rupees } : {}) })) } : {}) };
}

/** CR-0056: the amount of a rupee column; a cell that holds none is null (what is wrong with it, readMoney says). */
function rupeesOf(row: Cell[], col: number | undefined): number | null {
  if (col === undefined) return null;
  const n = readNumber(row[col]);
  return n.kind === 'number' && !n.percentText ? n.v : null;
}

/** CR-0056: a holding's rupee amounts, kept only where its Crore amounts are rounded ones (RupeeAmounts). */
function roundedRupees(members: ReadonlyArray<Pick<FolioLine, 'cmv' | 'invested' | 'rupees'>>): { rupees?: RupeeAmounts } {
  const sum = (pick: (r: RupeeAmounts) => number | null): number | null => members.reduce<number | null>((s, m) => { const v = m.rupees ? pick(m.rupees) : null; return s === null || v === null ? null : s + v; }, 0);
  const cr = (pick: (m: Pick<FolioLine, 'cmv' | 'invested'>) => Value<number>): number => members.reduce((s, m) => { const v = pick(m); return s + (v.kind === 'value' ? v.v : 0); }, 0);
  const r: RupeeAmounts = { invested: sum((x) => x.invested), cmv: sum((x) => x.cmv) };
  const off = (a: number | null, b: number): boolean => a !== null && Math.abs(a / 1e7 - b) > 1e-9;
  return off(r.invested, cr((m) => m.invested)) || off(r.cmv, cr((m) => m.cmv)) ? { rupees: r } : {};
}

const has = (h: string, s: string): boolean => h.indexOf(s) >= 0;
const isCr = (h: string): boolean => has(h, 'cr');
const isLk = (h: string): boolean => has(h, 'lakh') || has(h, 'lac');
/* The platform's holding report (MOD-04, 26 Nov 2026) puts "Invested Price" before "Invested Value" and "Realized
   Gain/Loss" before "Total Gain/Loss": a price is never the invested value, and a realised gain (the whole word, so
   "Unrealized" is not caught) is never the gain or loss of the holding. */
const isInvested = (h: string): boolean => has(h, 'invested') && !has(h, 'price');
const REALISED = /(^|[^a-z])reali[sz]ed([^a-z]|$)/;
const isGain = (h: string): boolean => has(h, 'gain') && !REALISED.test(h);

/**
 * Header predicates on the lower-cased, space-collapsed header text; the first matching column wins, after any column
 * whose heading is exactly the field's (EXACT_HEADINGS). The legacy ones are copied from 07_engine.js parseBaseRows
 * (including its loose "cr" test), except that a price is never an invested value and a realised gain never the gain
 * or loss (isInvested, isGain; the holding report's layout).
 */
const FIELD_PREDICATES: ReadonlyArray<readonly [BaseField, (h: string) => boolean]> = [
  ['client', (h) => h === 'client name' || has(h, 'client')],
  ['name', (h) => has(h, 'instrument')],
  ['pdate', (h) => has(h, 'purchase') && (has(h, 'date') || has(h, 'dt'))],
  ['cat', (h) => has(h, 'category')],
  ['asset', (h) => h === 'asset name' || (has(h, 'asset') && has(h, 'name'))],
  ['folio', (h) => has(h, 'folio')],
  ['amc', (h) => h === 'amc'],
  ['product', (h) => has(h, 'product')],
  ['dist', (h) => has(h, 'distributor')],
  ['units', (h) => h === 'units'],
  ['invR', (h) => isInvested(h) && !isCr(h) && !isLk(h)],
  ['mvR', (h) => has(h, 'market value') && !isCr(h) && !isLk(h)],
  ['glR', (h) => isGain(h) && !isCr(h) && !isLk(h)],
  ['invLk', (h) => isInvested(h) && isLk(h)],
  ['mvLk', (h) => has(h, 'market value') && isLk(h)],
  ['glLk', (h) => isGain(h) && isLk(h)],
  ['invCr', (h) => isInvested(h) && isCr(h)],
  ['cmvCr', (h) => has(h, 'market value') && isCr(h)],
  ['glCr', (h) => isGain(h) && isCr(h)],
  ['alloc', (h) => has(h, 'allocation')],
  ['xirr', (h) => has(h, 'xirr') && !has(h, 'bm')],
  ['bmxirr', (h) => has(h, 'bmxirr') || (has(h, 'bm') && has(h, 'xirr'))],
  ['days', (h) => has(h, 'holding') && has(h, 'day')],
  ['liq', (h) => h === 'liquidity' || (has(h, 'liquid') && !has(h, 'structure'))],
  ['holder2', (h) => /^(second|2nd|joint) holder( name)?$|^joint holder 1$|^holder 2( name)?$/.test(h)],
  ['holder3', (h) => /^(third|3rd) holder( name)?$|^joint holder 2$|^holder 3( name)?$/.test(h)],
  ['guardian', (h) => /^guardian( name)?$/.test(h)],
  ['mode', (h) => /^(mode of holding|holding mode)$/.test(h)],
  /* the owner's answer of 25 Nov 2026: the column is headed "ISIN" (any letter case); a heading with ISIN as a whole word
     ("ISIN Code") is also read, the first such column winning */
  ['isin', (h) => h === 'isin' || /(^|[^a-z0-9])isin([^a-z0-9]|$)/.test(h)],
  /* the 17-column template of 26 Nov 2026: the column headed exactly "Account Name"; "Account Source Code" and any other
     heading are not it. Read, kept and shown only (the Moderator's default D1 (a), not yet the owner's ruling; see the
     header). */
  ['accountName', (h) => h === 'account name'],
  /* W-95: the template's "Valuation Date" (also "Valuation Dt"); read only to date an undated client statement */
  ['vdate', (h) => has(h, 'valuation') && (has(h, 'date') || has(h, 'dt'))],
];

/** A money field's exact headings, with any trailing unit in brackets dropped: preferred over a partial match. */
const EXACT_HEADINGS: Partial<Record<BaseField, readonly string[]>> = {
  invR: ['invested value', 'invested amount'], invLk: ['invested value', 'invested amount'], invCr: ['invested value', 'invested amount'],
  mvR: ['market value', 'current market value'], mvLk: ['market value', 'current market value'], cmvCr: ['market value', 'current market value'],
  glR: ['total gain/loss', 'total gain / loss', 'gain/loss'], glLk: ['total gain/loss', 'total gain / loss', 'gain/loss'],
  glCr: ['total gain/loss', 'total gain / loss', 'gain/loss'],
};
const withoutUnit = (h: string): string => h.replace(/ *[(][^)]*[)] *$/, '').trim();

type Columns = Partial<Record<BaseField, number>>;

export type BaseFileOptions = {
  /** SHA-256 of the file, computed by the caller (the source register id). */
  sourceId: SourceFileId;
  /** The analyst's answers to open questions (OD-3), by field. */
  answers?: Partial<Record<'xirr' | 'bmXirr', XirrUnitChoice>>;
  /** Clock for the audit entries (ISO 8601); defaults to the system clock. */
  now?: () => string;
};

// ---------------------------------------------------------------------------------------------------------------

/** The legacy header test: the row's text mentions both "instrument" and "client". */
function isHeaderRow(texts: string[]): boolean {
  const joined = texts.join('|');
  return joined.indexOf('instrument') >= 0 && joined.indexOf('client') >= 0;
}

function mapColumns(headerTexts: string[]): Columns {
  const cols: Columns = {};
  for (const [field, pred] of FIELD_PREDICATES) {
    const exact = EXACT_HEADINGS[field];
    let j = exact ? headerTexts.findIndex((h) => pred(h) && exact.includes(withoutUnit(h))) : -1;
    if (j < 0) j = headerTexts.findIndex((h) => pred(h));
    if (j >= 0) cols[field] = j;
  }
  return cols;
}

const TOTAL_RE = /^(grand\s*|sub\s*-?\s*)?totals?\b/i;
/**
 * An Instrument Name that marks a total row of the book (D-041 point 3, the live page's rule `^(grand ?)?total$`):
 * "Total" or "Grand Total" in any letter case, on the text with its spaces collapsed and trimmed.
 */
export const TOTAL_ROW_NAME_RE = /^(grand ?)?total$/i;
const MONEY_FIELDS: readonly BaseField[] = ['invCr', 'cmvCr', 'glCr', 'invLk', 'mvLk', 'glLk', 'invR', 'mvR', 'glR'];

/** A skipped row; `named` marks a total row named "Total" or "Grand Total" in the Instrument Name column. */
type RowClass = { kind: 'holding' } | { kind: 'skip'; reason: SkipReason; hasMoney: boolean; named: boolean };

function classifyRow(row: Cell[], cols: Columns, headerTexts: string[]): RowClass {
  const texts = row.map((c) => cellText(c));
  if (texts.every((t) => t === '')) return { kind: 'skip', reason: 'blank-row', hasMoney: false, named: false };
  const name = cols.name === undefined ? '' : (texts[cols.name] ?? '');
  const hasMoney = MONEY_FIELDS.some((f) => cols[f] !== undefined && readNumber(row[cols[f]!]).kind === 'number');
  if (name === '') {
    const total = row.some((c) => c !== null && c !== undefined && c.t === 's' && TOTAL_RE.test(cellText(c)));
    return { kind: 'skip', reason: total ? 'total-row' : 'no-instrument-name', hasMoney, named: false };
  }
  const sameAsHeader = (f: BaseField): boolean =>
    cols[f] === undefined || (texts[cols[f]!] ?? '').toLowerCase() === headerTexts[cols[f]!];
  if (sameAsHeader('name') && sameAsHeader('client')) return { kind: 'skip', reason: 'repeated-header', hasMoney: false, named: false };
  // A total row of the book is never a holding: it would double every total (KI-142, D-041 point 3).
  if (TOTAL_ROW_NAME_RE.test(name)) return { kind: 'skip', reason: 'total-row', hasMoney, named: true };
  return { kind: 'holding' };
}

type SheetScan = {
  sheet: Sheet;
  headerIndex: number;
  headerTexts: string[];
  headerLabels: string[];
  cols: Columns;
  holdingRows: number[];
  skipped: Array<{ r: number; reason: SkipReason; hasMoney: boolean; named: boolean }>;
};

function scanSheet(sheet: Sheet, headerIndex: number): SheetScan {
  const headerRow = sheet.rows[headerIndex] ?? [];
  const headerLabels = headerRow.map((c) => cellText(c));
  const headerTexts = headerLabels.map((t) => t.toLowerCase());
  const cols = mapColumns(headerTexts);
  const holdingRows: number[] = [];
  const skipped: SheetScan['skipped'] = [];
  for (let r = headerIndex + 1; r < sheet.rows.length; r++) {
    const k = classifyRow(sheet.rows[r] ?? [], cols, headerTexts);
    if (k.kind === 'holding') holdingRows.push(r);
    else skipped.push({ r, reason: k.reason, hasMoney: k.hasMoney, named: k.named });
  }
  return { sheet, headerIndex, headerTexts, headerLabels, cols, holdingRows, skipped };
}

/** "Base File" first (exact name, as the legacy), then the other sheets in workbook order. */
function sheetOrder(sheets: Sheet[]): Sheet[] {
  const first = sheets.filter((s) => s.name === PREFERRED_SHEET);
  return first.concat(sheets.filter((s) => s.name !== PREFERRED_SHEET));
}

// ---------------------------------------------------------------------------------------------------------------
// Validation results

class Issues {
  readonly list: ValidationResult[] = [];
  private n = 0;

  add(ruleId: string, severity: Severity, scope: ValidationScope, message: string,
    extra: { decision?: string; count?: number; resolution?: ValidationResult['resolution'];
      status?: ValidationResult['status'] } = {}): void {
    this.n++;
    const r: ValidationResult = {
      id: `${ruleId}:${this.n}`,
      ruleId,
      scope,
      message,
      severity,
      blocksPublication: severity === 'Blocking',
      resolution: extra.resolution ?? 'none',
      status: extra.status ?? 'open',
    };
    if (extra.decision) r.decision = extra.decision;
    if (extra.count !== undefined) r.count = extra.count;
    this.list.push(r);
  }
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const quoteList = (items: string[], max = 10): string => {
  const shown = items.slice(0, max).map((s) => `"${s}"`).join(', ');
  return items.length > max ? `${shown} and ${items.length - max} more` : shown;
};

// ---------------------------------------------------------------------------------------------------------------
// Row reading

type RowRecord = {
  r: number;
  at: RowRef;
  clientLabel: string | null;
  name: string;
  categoryLabel: string | null;
  assetLabel: string | null;
  folio: string | null;
  amcLabel: string | null;
  productLabel: string | null;
  distributorLabel: string | null;
  liquidity: string | null;
  /** A well-formed ISIN of the row (12 characters, upper case), or null. */
  isin: string | null;
  /** "Account Name" as given (whitespace collapsed), or null. */
  accountName: string | null;
  purchaseDate: Value<DayNumber>;
  units: Value<number>;
  invested: Value<number>;
  cmv: Value<number>;
  fileGain: Value<number>;
  /** CR-0056: the amounts of the rupee columns, where the file has them. */
  rupees?: RupeeAmounts;
  holdingDays: Value<number>;
  xirr: Value<number>;
  bmXirr: Value<number>;
  holder2: string | null;
  holder3: string | null;
  guardian: string | null;
  modeText: string | null;
  /** What the money columns of each field said on this row (KI-147 notices). */
  money: Record<MoneyField, MoneyRead>;
};

type InvalidTally = Map<string, number>;

type MoneyColumn = { header: string; unit: MoneyUnit };

/** What the reader did with the money columns of one field on one row (KI-147). */
type MoneyRead = {
  value: Value<number>;
  /** The header whose number was used; null when none was. */
  from: string | null;
  /** The unit of the column used; null when none was. */
  fromUnit: MoneyUnit | null;
  /** Earlier columns of the field that were blank (text null) or held a placeholder, before the one used. */
  passedOver: Array<{ header: string; text: string | null }>;
  /** The column whose text is not an amount: the amount is INVALID SOURCE DATA; `later` are the columns not used. */
  invalid: { header: string; unit: MoneyUnit; text: string; later: MoneyColumn[] } | null;
  /** Later columns of the field whose number differs from the one used by more than the tolerance. */
  disagree: Array<{ header: string; unit: MoneyUnit; otherCr: number }>;
};

function bump(t: InvalidTally, header: string): void {
  t.set(header, (t.get(header) ?? 0) + 1);
}

const ISIN_FORM = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;

/** The cell as an ISIN: trimmed, upper case, in the ISIN form (two letters, nine letters or digits, one digit); else null,
 * never a guess (CLAUDE.md rule 3). */
function isinOrNull(row: Cell[], col: number | undefined): string | null {
  if (col === undefined) return null;
  const t = cellText(row[col]).toUpperCase();
  return ISIN_FORM.test(t) ? t : null;
}

/** The ISIN of a holding: the one its member rows carry (merged folios of one instrument share it). No field at all
 * when no row carries one, so a file without an ISIN column reads exactly as before; and none when the rows carry
 * different ISINs (CHAT-008's S3-1): the identifier is not guessed, the name decides, and the reader says so. */
function isinOfMembers(members: ReadonlyArray<{ isin: string | null }>): { isin?: string } {
  const found = [...new Set(members.map((m) => m.isin).filter((i): i is string => i !== null))];
  return found.length === 1 ? { isin: found[0]! } : {};
}

/** True when a holding's member rows carry more than one ISIN. */
function isinsDisagree(members: ReadonlyArray<{ isin: string | null }>): boolean {
  return new Set(members.map((m) => m.isin).filter((i): i is string => i !== null)).size > 1;
}

/** The Account Names of a holding's member rows: each different name once, in file order. No field at all when no row
 * carries one, so a file without the column reads exactly as before. Kept and shown only (the Moderator's default
 * D1 (a); see the header). */
function accountNamesOfMembers(members: ReadonlyArray<{ accountName: string | null }>): { accountNames?: string[] } {
  const found = [...new Set(members.map((m) => m.accountName).filter((a): a is string => a !== null))];
  return found.length > 0 ? { accountNames: found } : {};
}

/** An Account Name or client cell with every "[PAN: ...]" tag and PAN-shaped token removed (the capital-gains reader's rule,
 * scrubText: the platform writes such a tag in the Account Name of its capital-gains statement); `pans` counts the
 * cells that held one. Null when nothing is left. */
function cutCellOf(row: Cell[], col: number | undefined, pans: { cells: number }): string | null {
  const t = textOrNull(row, col);
  return t === null ? null : cutPan(t, pans);
}

function textOrNull(row: Cell[], col: number | undefined): string | null {
  if (col === undefined) return null;
  const t = cellText(row[col]);
  return t === '' ? null : t;
}

function readPlainNumber(
  row: Cell[], col: number | undefined, header: string | undefined, unit: 'units' | 'days', what: string,
  prov: (m: string) => Provenance, invalid: InvalidTally,
): Value<number> {
  if (col === undefined || header === undefined) {
    return missing(STATUS.NOT_AVAILABLE, `the base file has no ${what} column`);
  }
  const n = readNumber(row[col]);
  return numberValue(n, header, unit, (v) => v, prov, invalid);
}

function numberValue(
  n: NumberRead, header: string, unit: 'units' | 'days' | 'cr', convert: (v: number) => number,
  prov: (m: string) => Provenance, invalid: InvalidTally,
): Value<number> {
  if (n.kind === 'number') return present(convert(n.v), unit, prov(`base-file "${header}"`));
  if (n.kind === 'empty') return missing(STATUS.NOT_AVAILABLE, `"${header}" is blank`, prov(`base-file "${header}"`));
  if (n.kind === 'placeholder') {
    return missing(STATUS.NOT_AVAILABLE, `"${header}" says "${n.text}"`, prov(`base-file "${header}"`));
  }
  bump(invalid, header);
  return missing(STATUS.INVALID_SOURCE, `"${header}" holds "${n.text}", which is not a number`, prov(`base-file "${header}"`));
}

/**
 * Money in Crore, with the legacy precedence per row: the Cr. column, then Lakh, then rupees (pickCr), under the
 * KI-147 rule (config/money-columns.ts). The first cell that is not blank and not a placeholder decides: a number is
 * used (and checked against the later columns of the field that hold a number); text that is not an amount, or a
 * percent, makes the amount INVALID SOURCE DATA and no later column is read in its place.
 */
function readMoney(
  row: Cell[], cols: Columns, labels: string[], fields: readonly [BaseField, BaseField, BaseField], what: string,
  prov: (m: string) => Provenance, invalid: InvalidTally,
): MoneyRead {
  const units: readonly MoneyUnit[] = ['crore', 'lakh', 'rupee'];
  const present3: Array<{ unit: MoneyUnit; col: number; header: string }> = [];
  for (let i = 0; i < 3; i++) {
    const col = cols[fields[i]!];
    if (col !== undefined) present3.push({ unit: units[i]!, col, header: labels[col] ?? '' });
  }
  const none = (value: Value<number>): MoneyRead => ({ value, from: null, fromUnit: null, passedOver: [], invalid: null, disagree: [] });
  if (present3.length === 0) return none(missing(STATUS.NOT_AVAILABLE, `the base file has no ${what} column`));
  const passedOver: MoneyRead['passedOver'] = [];
  for (let k = 0; k < present3.length; k++) {
    const { unit, col, header } = present3[k]!;
    const n = readNumber(row[col]);
    if (n.kind === 'number' && !n.percentText) {
      const cr = toCrore(n.v, unit);
      const disagree: MoneyRead['disagree'] = [];
      for (const later of present3.slice(k + 1)) {
        const m = readNumber(row[later.col]);
        if (m.kind !== 'number' || m.percentText) continue;
        const other = toCrore(m.v, later.unit);
        if (Math.abs(cr - other) > MONEY_COLUMN_RULE.crossCheckToleranceCr + 1e-9) disagree.push({ header: later.header, unit: later.unit, otherCr: other });
      }
      return { value: present(cr, 'cr', prov(`base-file "${header}"`)), from: header, fromUnit: unit, passedOver, invalid: null, disagree };
    }
    if (n.kind === 'number' || n.kind === 'invalid') {
      const text = n.kind === 'invalid' ? n.text : `${n.v}%`;
      bump(invalid, header);
      return {
        value: missing(STATUS.INVALID_SOURCE, `"${header}" holds "${text}", which is not an amount`, prov(`base-file "${header}"`)),
        from: null,
        fromUnit: null,
        passedOver: [],
        invalid: { header, unit, text, later: present3.slice(k + 1).map((p) => ({ header: p.header, unit: p.unit })) },
        disagree: [],
      };
    }
    passedOver.push({ header, text: n.kind === 'placeholder' ? n.text : null });
  }
  const placeholder = passedOver.find((p) => p.text !== null);
  if (placeholder) {
    return none(missing(STATUS.NOT_AVAILABLE, `"${placeholder.header}" says "${placeholder.text}"`, prov(`base-file "${placeholder.header}"`)));
  }
  return none(missing(STATUS.NOT_AVAILABLE, `the ${what} is blank`, prov('base-file')));
}

// ---------------------------------------------------------------------------------------------------------------
// XIRR units (OD-3)

type XirrPlan = {
  field: 'xirr' | 'bmXirr';
  header: string;
  /** How unformatted numbers are read; 'pending' while the analyst's answer is awaited. */
  plain: 'percent' | 'fraction' | 'pending' | 'none';
  answered: boolean;
  formatted: number;
  percentText: number;
  plainCount: number;
  plainMaxAbs: number;
};

function planXirr(
  rows: Cell[][], recordRows: number[], col: number | undefined, header: string | undefined,
  field: 'xirr' | 'bmXirr', answer: XirrUnitChoice | undefined,
): XirrPlan | null {
  if (col === undefined || header === undefined) return null;
  let formatted = 0;
  let percentText = 0;
  let plainCount = 0;
  let plainMaxAbs = 0;
  for (const r of recordRows) {
    const n = readNumber((rows[r] ?? [])[col]);
    if (n.kind !== 'number') continue;
    if (n.percentFormat) formatted++;
    else if (n.percentText) percentText++;
    else { plainCount++; plainMaxAbs = Math.max(plainMaxAbs, Math.abs(n.v)); }
  }
  let plain: XirrPlan['plain'] = 'none';
  let answered = false;
  if (plainCount > 0) {
    if (plainMaxAbs >= XIRR_FRACTION_LIMIT || plainMaxAbs === 0) plain = 'percent';
    else if (answer) { plain = answer; answered = true; }
    else plain = 'pending';
  }
  return { field, header, plain, answered, formatted, percentText, plainCount, plainMaxAbs };
}

function readXirr(
  row: Cell[], col: number | undefined, plan: XirrPlan | null, prov: (m: string) => Provenance,
  invalid: InvalidTally,
): Value<number> {
  if (col === undefined || plan === null) return missing(STATUS.NOT_AVAILABLE, 'the base file has no XIRR column');
  const h = plan.header;
  const n = readNumber(row[col]);
  if (n.kind === 'empty') return missing(STATUS.NOT_AVAILABLE, `"${h}" is blank`, prov(`base-file "${h}"`));
  if (n.kind === 'placeholder') return missing(STATUS.NOT_AVAILABLE, `"${h}" says "${n.text}"`, prov(`base-file "${h}"`));
  if (n.kind === 'invalid') {
    bump(invalid, h);
    return missing(STATUS.INVALID_SOURCE, `"${h}" holds "${n.text}", which is not a number`, prov(`base-file "${h}"`));
  }
  if (n.percentFormat) return present(fractionToPct(n.v), 'pct', prov(`base-file "${h}": percent-formatted cell`));
  if (n.percentText) return present(n.v, 'pct', prov(`base-file "${h}": text with a percent sign`));
  if (plan.plain === 'percent') return present(n.v, 'pct', prov(`base-file "${h}": percent number`));
  if (plan.plain === 'fraction') {
    return present(fractionToPct(n.v), 'pct', prov(`base-file "${h}": fraction, as the analyst chose`));
  }
  return missing(STATUS.INSUFFICIENT_EVIDENCE,
    `the unit of "${h}" is not confirmed: the analyst is asked whether it holds percent numbers or fractions`,
    prov(`base-file "${h}"`));
}

// ---------------------------------------------------------------------------------------------------------------
// Merging duplicate folios (E-02)

type Group = { key: string; members: RowRecord[] };

// moved to ingest/merge-folios.ts (W-239), the one rule the current dashboard's insight adapter imports too

// ---------------------------------------------------------------------------------------------------------------

const EMPTY_COUNTS = (): Record<SkipReason, number> =>
  ({ 'blank-row': 0, 'repeated-header': 0, 'total-row': 0, 'no-instrument-name': 0 });

// ---------------------------------------------------------------------------------------------------------------
// KI-147 notices: money in more than one column

const MONEY_WHAT: Record<MoneyField, { what: string; whats: string; article: string }> = {
  cmv: { what: 'market value', whats: 'market values', article: 'a' },
  invested: { what: 'invested value', whats: 'invested values', article: 'an' },
  fileGain: { what: 'gain or loss', whats: 'gains or losses', article: 'a' },
};
/** The file's own gain or loss feeds no figure (OD-18): its notices are logged, never footnoted (D-039). */
const FILE_GAIN_UNUSED = 'no figure uses the file\'s gain or loss';
const MONEY_FIELDS_IN_ORDER: readonly MoneyField[] = ['cmv', 'invested', 'fileGain'];

/** "row 7", "rows 2 and 5", "rows 2, 5 and 9", at most ten numbers. */
function rowsText(rows: number[]): string {
  const sorted = [...new Set(rows)].sort((a, b) => a - b);
  if (sorted.length === 1) return `row ${sorted[0]}`;
  const shown = sorted.slice(0, 10);
  const more = sorted.length - shown.length;
  if (more > 0) return `rows ${shown.join(', ')} and ${more} more`;
  return `rows ${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

type MoneyGroup = { field: MoneyField; holdingIds: HoldingId[]; rows: number[] };

function addTo<G extends MoneyGroup>(groups: Map<string, G>, key: string, make: () => G, id: HoldingId, row: number): G {
  let g = groups.get(key);
  if (!g) { g = make(); groups.set(key, g); }
  if (!g.holdingIds.includes(id)) g.holdingIds.push(id);
  g.rows.push(row);
  return g;
}

/**
 * The three KI-147 notices, grouped by field and columns, each scoped to the holdings and naming the rows:
 * base-file.money-invalid (Warning), base-file.money-column-used (Information) and base-file.money-disagree (Warning).
 * For the file's own gain or loss, which no figure uses (OD-18), the invalid and disagree notices are Information:
 * they are logged in the import report and the audit log and never become a note (D-039). Returns the findings by
 * holding, field and row, which the overview's notes count.
 */
function moneyNotices(records: RowRecord[], holdingOfRow: Map<number, HoldingId>, issues: Issues): MoneyFinding[] {
  const findings: MoneyFinding[] = [];
  const invalidG = new Map<string, MoneyGroup & { header: string; later: string[] }>();
  const usedG = new Map<string, MoneyGroup & { from: string; passed: Map<string, { blank: boolean; texts: string[] }> }>();
  const disagreeG = new Map<string, MoneyGroup & { from: string; other: string }>();
  for (const rec of records) {
    const id = holdingOfRow.get(rec.r);
    if (id === undefined) continue;
    for (const field of MONEY_FIELDS_IN_ORDER) {
      const m = rec.money[field];
      if (m.invalid) {
        const inv = m.invalid;
        findings.push({ holdingId: id, field, kind: 'invalid', column: { header: inv.header, unit: inv.unit }, others: inv.later.map((l) => ({ ...l })) });
        const g = addTo(invalidG, keyOf([field, inv.header]), () => ({ field, holdingIds: [], rows: [], header: inv.header, later: [] }), id, rec.at.row);
        for (const l of inv.later) if (!g.later.includes(l.header)) g.later.push(l.header);
      }
      if (m.disagree.length > 0 && m.from !== null && m.fromUnit !== null) {
        findings.push({ holdingId: id, field, kind: 'disagree', column: { header: m.from, unit: m.fromUnit },
          others: m.disagree.map((d) => ({ header: d.header, unit: d.unit })) });
      }
      if (m.from !== null && m.passedOver.length > 0) {
        const from = m.from;
        const g = addTo(usedG, keyOf([field, from, ...m.passedOver.flatMap((p) => [p.header, p.text])]),
          () => ({ field, holdingIds: [], rows: [], from, passed: new Map() }), id, rec.at.row);
        for (const p of m.passedOver) {
          let e = g.passed.get(p.header);
          if (!e) { e = { blank: false, texts: [] }; g.passed.set(p.header, e); }
          if (p.text === null) e.blank = true;
          else if (!e.texts.includes(p.text)) e.texts.push(p.text);
        }
      }
      for (const d of m.disagree) {
        const from = m.from!;
        addTo(disagreeG, keyOf([field, from, d.header]), () => ({ field, holdingIds: [], rows: [], from, other: d.header }), id, rec.at.row);
      }
    }
  }
  const scope = (g: MoneyGroup): ValidationScope => ({ kind: 'holdings', holdingIds: g.holdingIds });
  // The file's gain or loss: Information, logged only (OD-18); the market and invested values: a Warning, footnoted.
  const severityOf = (field: MoneyField) => (field === 'fileGain'
    ? { severity: 'Information' as const, extra: { resolution: 'auto-resolved' as const, status: 'resolved' as const }, tail: `; ${FILE_GAIN_UNUSED}` }
    : { severity: 'Warning' as const, extra: {}, tail: '' });
  for (const g of invalidG.values()) {
    const n = g.holdingIds.length;
    const { what, whats } = MONEY_WHAT[g.field];
    const excluded = g.field === 'cmv' ? ` and ${n === 1 ? 'it is' : 'they are'} excluded from every total` : '';
    const later = g.later.length ? `; ${quoteList(g.later)} ${g.later.length === 1 ? 'is' : 'are'} not used instead` : '';
    const sv = severityOf(g.field);
    issues.add('base-file.money-invalid', sv.severity, scope(g),
      `${plural(n, 'holding has', 'holdings have')} text that is not an amount in "${g.header}" (${rowsText(g.rows)}), so ${n === 1 ? `its ${what} is` : `their ${whats} are`} invalid source data${excluded}${later}${sv.tail}.`,
      { decision: 'KI-147', count: n, ...sv.extra });
  }
  for (const g of usedG.values()) {
    const n = g.holdingIds.length;
    const because = [...g.passed.entries()].map(([header, e]) => {
      const says = e.texts.length ? `says ${e.texts.map((t) => `"${t}"`).join(' or ')}` : '';
      return `"${header}" ${e.blank && says ? `is blank or ${says}` : e.blank ? 'is blank' : says}`;
    }).join(' and ');
    issues.add('base-file.money-column-used', 'Information', scope(g),
      `${plural(n, 'holding takes', 'holdings take')} ${n === 1 ? 'its' : 'their'} ${MONEY_WHAT[g.field].what} from "${g.from}" because ${because} (${rowsText(g.rows)}).`,
      { decision: 'KI-147', count: n, resolution: 'auto-resolved', status: 'resolved' });
  }
  for (const g of disagreeG.values()) {
    const n = g.holdingIds.length;
    const { what, article } = MONEY_WHAT[g.field];
    const sv = severityOf(g.field);
    issues.add('base-file.money-disagree', sv.severity, scope(g),
      `${plural(n, 'holding has', 'holdings have')} ${article} ${what} in "${g.from}" that differs from "${g.other}" by more than ${MONEY_COLUMN_RULE.crossCheckToleranceCr} Cr (${rowsText(g.rows)}); the amount in "${g.from}" is used${sv.tail}.`,
      { decision: 'KI-147', count: n, ...sv.extra });
  }
  return findings;
}

export function parseBaseFile(wb: Workbook, opts: BaseFileOptions): BaseFileImport {
  const now = opts.now ?? ((): string => new Date().toISOString());
  const sourceId = opts.sourceId;
  const issues = new Issues();
  const fileScope: ValidationScope = { kind: 'file', sourceId };
  const attempts: SheetAttempt[] = [];

  // 1. Pick the sheet (KI-074).
  let chosen: SheetScan | null = null;
  let fallback: SheetScan | null = null;
  for (const sheet of sheetOrder(wb.sheets)) {
    if (chosen) { attempts.push({ sheet: sheet.name, outcome: 'not-needed', headerRow: null }); continue; }
    const hi = findHeaderRow(sheet, isHeaderRow, HEADER_SCAN_ROWS);
    if (hi < 0) { attempts.push({ sheet: sheet.name, outcome: 'no-header', headerRow: null }); continue; }
    const scan = scanSheet(sheet, hi);
    if (scan.holdingRows.length > 0) {
      chosen = scan;
      attempts.push({ sheet: sheet.name, outcome: 'used', headerRow: hi + 1 });
    } else {
      attempts.push({ sheet: sheet.name, outcome: 'no-rows', headerRow: hi + 1 });
      fallback ??= scan;
    }
  }
  const scan = chosen ?? fallback;
  const empty = (): BaseFileImport => ({
    parserVersion: BASE_FILE_PARSER_VERSION, sourceId, sheet: null, sheets: attempts, columns: [], moneyUnit: null,
    holdings: [], clients: [], distributors: [], accounts: [], folios: [], ownership: [], skipped: [],
    questions: [], issues: issues.list, moneyFindings: [], audit: [],
    counts: { dataRows: 0, holdingRows: 0, holdings: 0, included: 0, excluded: 0, mergedRows: 0, skipped: EMPTY_COUNTS() },
  });
  if (!scan) {
    issues.add('base-file.no-header', 'Blocking', fileScope,
      `No sheet has a header row with a Client column and an Instrument column in its first ${HEADER_SCAN_ROWS} rows, so no holding could be read.`,
      { decision: 'KI-074' });
    const out = empty();
    out.audit.push(importAudit(now, sourceId, out));
    return out;
  }

  const { sheet, cols, headerLabels, headerTexts } = scan;
  const sheetName = sheet.name;
  const at = (r: number): RowRef => ({ sourceId, sheet: sheetName, row: r + 1 });
  const prov = (method: string): Provenance => ({ sources: [sourceId], method });
  const header = (f: BaseField): string | undefined => (cols[f] === undefined ? undefined : headerLabels[cols[f]!]);
  const columns: ColumnUse[] = (Object.keys(cols) as BaseField[])
    .map((field) => ({ field, header: headerLabels[cols[field]!] ?? '', column: cols[field]! }))
    .sort((a, b) => a.column - b.column);

  if (!chosen) {
    issues.add('base-file.no-holdings', 'Blocking', { kind: 'sheet', sourceId, sheet: sheetName },
      `The sheet "${sheetName}" has a header row but no holding rows.`, { decision: 'KI-074' });
  }
  if (sheetName !== PREFERRED_SHEET || scan.headerIndex !== 0) {
    issues.add('base-file.sheet-used', 'Information', { kind: 'sheet', sourceId, sheet: sheetName },
      `Holdings were read from the sheet "${sheetName}", with its header in row ${scan.headerIndex + 1}.`,
      { decision: 'KI-074', resolution: 'auto-resolved', status: 'resolved' });
  }
  const hasMvColumn = cols.cmvCr !== undefined || cols.mvLk !== undefined || cols.mvR !== undefined;
  if (!hasMvColumn) {
    issues.add('base-file.no-market-value-column', 'Blocking', { kind: 'sheet', sourceId, sheet: sheetName },
      'The sheet has no market value column (in Crore, Lakh or rupees), so no holding can be valued.',
      { decision: 'OD-8' });
  }
  const moneyUnit: MoneyUnit | null =
    (cols.invCr !== undefined || cols.cmvCr !== undefined || cols.glCr !== undefined) ? 'crore'
      : (cols.invLk !== undefined || cols.mvLk !== undefined || cols.glLk !== undefined) ? 'lakh'
        : (cols.invR !== undefined || cols.mvR !== undefined || cols.glR !== undefined) ? 'rupee' : null;

  // 2. XIRR units for the whole column (OD-3), from every holding row.
  const answers = opts.answers ?? {};
  const xPlan = planXirr(sheet.rows, scan.holdingRows, cols.xirr, header('xirr'), 'xirr', answers.xirr);
  const bPlan = planXirr(sheet.rows, scan.holdingRows, cols.bmxirr, header('bmxirr'), 'bmXirr', answers.bmXirr);
  const questions: XirrUnitQuestion[] = [];
  const audit: AuditEntry[] = [];
  for (const plan of [xPlan, bPlan]) {
    if (!plan) continue;
    const colScope: ValidationScope = { kind: 'column', sourceId, sheet: sheetName, column: plan.header };
    if (plan.plain === 'pending') {
      questions.push({
        id: `xirr-unit:${plan.field}`, kind: 'xirr-unit', field: plan.field, sheet: sheetName, column: plan.header,
        options: ['percent', 'fraction'],
        prompt: `The column "${plan.header}" has no percent formatting and every value in it is below ${XIRR_FRACTION_LIMIT} in size. Does it hold percent numbers (8.79 meaning 8.79%) or fractions (0.0879 meaning 8.79%)?`,
        evidence: { values: plan.plainCount, maxAbs: plan.plainMaxAbs }, decision: 'OD-3',
      });
      issues.add('base-file.xirr-unit-question', 'High', colScope,
        `The column "${plan.header}" could hold percent numbers or fractions. Choose how to read it; until then its values are not used.`,
        { decision: 'OD-3', resolution: 'analyst-decision', count: plan.plainCount });
    } else if (plan.answered) {
      issues.add('base-file.xirr-unit-answered', 'Information', colScope,
        `The column "${plan.header}" is read as ${plan.plain === 'fraction' ? 'fractions' : 'percent numbers'}, as the analyst chose.`,
        { decision: 'OD-3', resolution: 'analyst-decision', status: 'resolved', count: plan.plainCount });
      audit.push({
        id: `audit:${audit.length + 1}`, at: now(), kind: 'validation-decision', sourceId,
        summary: `The analyst set the unit of an XIRR column.`,
        detail: { column: plan.header, field: plan.field, unit: plan.plain, values: plan.plainCount },
      });
    }
    if (plan.formatted > 0) {
      issues.add('base-file.xirr-percent-format', 'Information', colScope,
        `${plural(plan.formatted, 'cell', 'cells')} of "${plan.header}" ${plan.formatted === 1 ? 'is' : 'are'} formatted as percentages and read as such.`,
        { decision: 'OD-3', resolution: 'auto-resolved', status: 'resolved', count: plan.formatted });
    }
  }

  // W-95: the latest readable Valuation Date of the holding rows, only to date an undated client statement. A cell that is
  // not a date is no date: no result, no count, nothing else read from it.
  let latestValuationDate: BaseFileImport['latestValuationDate'];
  if (cols.vdate !== undefined) {
    let latest: DayNumber | null = null;
    let rows = 0;
    for (const r of scan.holdingRows) {
      const d = readDate((sheet.rows[r] ?? [])[cols.vdate], wb.date1904);
      if (d.kind !== 'date') continue;
      rows++;
      if (latest === null || d.day > latest) latest = d.day;
    }
    if (latest !== null) latestValuationDate = { day: latest, header: header('vdate') ?? '', rows };
  }

  // 3. Read every holding row.
  const invalid: InvalidTally = new Map();
  const accountPans = { cells: 0 };
  const namePans = { cells: 0 };
  const records: RowRecord[] = scan.holdingRows.map((r) => {
    const row = sheet.rows[r] ?? [];
    const pdCol = cols.pdate;
    const pdHeader = header('pdate');
    let purchaseDate: Value<DayNumber>;
    if (pdCol === undefined || pdHeader === undefined) {
      purchaseDate = missing(STATUS.NOT_AVAILABLE, 'the base file has no Purchase Date column');
    } else {
      const d = readDate(row[pdCol], wb.date1904);
      if (d.kind === 'date') purchaseDate = present(d.day, 'date', prov(`base-file "${pdHeader}"`));
      else if (d.kind === 'invalid') {
        bump(invalid, pdHeader);
        purchaseDate = missing(STATUS.INVALID_SOURCE, `"${pdHeader}" holds "${d.text}", which is not a date`, prov(`base-file "${pdHeader}"`));
      } else {
        purchaseDate = missing(STATUS.NOT_AVAILABLE,
          d.kind === 'empty' ? `"${pdHeader}" is blank` : `"${pdHeader}" says "${d.text}"`, prov(`base-file "${pdHeader}"`));
      }
    }
    const money: Record<MoneyField, MoneyRead> = {
      invested: readMoney(row, cols, headerLabels, ['invCr', 'invLk', 'invR'], 'invested value', prov, invalid),
      cmv: readMoney(row, cols, headerLabels, ['cmvCr', 'mvLk', 'mvR'], 'market value', prov, invalid),
      fileGain: readMoney(row, cols, headerLabels, ['glCr', 'glLk', 'glR'], 'gain or loss', prov, invalid),
    };
    return {
      r,
      at: at(r),
      clientLabel: textOrNull(row, cols.client),
      name: cellText(row[cols.name!]),
      categoryLabel: textOrNull(row, cols.cat),
      assetLabel: textOrNull(row, cols.asset),
      folio: textOrNull(row, cols.folio),
      amcLabel: textOrNull(row, cols.amc),
      productLabel: textOrNull(row, cols.product),
      distributorLabel: textOrNull(row, cols.dist),
      liquidity: textOrNull(row, cols.liq),
      isin: isinOrNull(row, cols.isin),
      accountName: cutCellOf(row, cols.accountName, accountPans),
      purchaseDate,
      units: readPlainNumber(row, cols.units, header('units'), 'units', 'Units', prov, invalid),
      invested: money.invested.value,
      cmv: money.cmv.value,
      fileGain: money.fileGain.value,
      ...(cols.invR === undefined && cols.mvR === undefined ? {} : { rupees: { invested: rupeesOf(row, cols.invR), cmv: rupeesOf(row, cols.mvR) } }),
      holdingDays: readPlainNumber(row, cols.days, header('days'), 'days', 'holding days', prov, invalid),
      xirr: readXirr(row, cols.xirr, xPlan, prov, invalid),
      bmXirr: readXirr(row, cols.bmxirr, bPlan, prov, invalid),
      holder2: textOrNull(row, cols.holder2),
      holder3: textOrNull(row, cols.holder3),
      guardian: textOrNull(row, cols.guardian),
      modeText: textOrNull(row, cols.mode),
      money,
    };
  });

  // CR-0078: the name cells lose their PAN, and two PANs under one name stay two (name-people.ts).
  const cut = (t: string | null) => (t === null ? null : cutName(t, namePans));
  const cuts = records.map((r) => ({ client: cut(r.clientLabel), second: cut(r.holder2), third: cut(r.holder3), guardian: cut(r.guardian), name: cutName(r.name, namePans) }));
  const people = registerOf(cuts.flatMap((c) => [['Client', c.client], ['Client', c.second], ['Client', c.third], ['Client', c.guardian], ['Scheme', c.name]] as const));
  const named: Array<[Cut, string | null]> = [], numberedLabels = new Set<string>();
  records.forEach((r, i) => {
    const c = cuts[i]!;
    const client = (x: typeof c.client) => {
      if (x === null) return null;
      const label = cellLabel(people, people, 'Client', x);
      named.push([x, label]);
      if (label !== null && isNumbered(people, 'Client', x)) numberedLabels.add(label);
      return label;
    };
    r.clientLabel = client(c.client);
    r.holder2 = client(c.second);
    r.holder3 = client(c.third);
    r.guardian = client(c.guardian);
    // A holding row has a name; one that was nothing but an empty PAN tag keeps the mark of the removal.
    r.name = cellLabel(people, people, 'Scheme', c.name) ?? PAN_REPLACEMENT;
  });

  // CR-0056: the valuation date the rows imply, where the file states none
  const implied = latestValuationDate ? null : impliedDay(records);
  const fileDay = latestValuationDate?.day ?? (typeof implied === 'number' ? implied : null);
  const shortReturns = fileDay === null ? null : shortKind(records, fileDay);

  // 4. Clients, distributors, accounts, folios and ownership (architecture §6.8).
  const clientId = idFactory<'client'>('cl');
  const distId = idFactory<'distributor'>('ds');
  const accountId = idFactory<'account'>('ac');
  const folioId = idFactory<'folio'>('fo');
  const holdingId = idFactory<'holding'>('h');
  const clients = new Map<ClientId, Client>();
  const distributors = new Map<DistributorId, Distributor>();
  const accounts = new Map<AccountId, Account>();
  const folios = new Map<FolioId, Folio>();
  const ownership = new Map<FolioId, Ownership>();
  // Clients and distributors are keyed on the label as the file spells it, after the whitespace collapse of cellText
  // (the legacy ws()): the legacy keys its client and distributor matrices on that exact label (07_engine.js
  // allocBreakdown), so labels that differ only in letter case stay two, with a Warning below (D-039).
  const clientOf = (label: string | null): ClientId | null => {
    if (label === null) return null;
    const id = clientId(label);
    if (!clients.has(id)) clients.set(id, { id, label, displayLabel: null, ...(numberedLabels.has(label) ? { numbered: true } : {}) });
    return id;
  };
  const distOf = (label: string | null): DistributorId | null => {
    if (label === null) return null;
    const id = distId(label);
    if (!distributors.has(id)) distributors.set(id, { id, label });
    return id;
  };
  const holderColumns = cols.holder2 !== undefined || cols.holder3 !== undefined || cols.guardian !== undefined
    || cols.mode !== undefined;
  let holderConflicts = 0;
  const badModes: string[] = [];
  const rowIds = new Map<number, { clientId: ClientId | null; distributorId: DistributorId | null; accountId: AccountId; folioId: FolioId }>();
  for (const rec of records) {
    const cId = clientOf(rec.clientLabel);
    const dId = distOf(rec.distributorLabel);
    const aId = accountId(keyOf([cId, dId]));
    if (!accounts.has(aId)) accounts.set(aId, { id: aId, clientId: cId, distributorId: dId, plan: null });
    const fKey = rec.folio === null
      ? keyOf([aId, normaliseLabel(rec.amcLabel), `#row ${rec.at.row}`])
      : keyOf([aId, normaliseLabel(rec.amcLabel), rec.folio]);
    const fId = folioId(fKey);
    if (!folios.has(fId)) folios.set(fId, { id: fId, number: rec.folio, amcLabel: rec.amcLabel, accountId: aId });
    rowIds.set(rec.r, { clientId: cId, distributorId: dId, accountId: aId, folioId: fId });
    if (cId === null) continue;
    const oProv = prov('base-file');
    let o: Ownership;
    if (!holderColumns) o = defaultOwnership(fId, cId, oProv);
    else {
      const joint: Array<{ role: 'second' | 'third' | 'guardian'; clientId: ClientId }> = [];
      for (const [role, label] of [['second', rec.holder2], ['third', rec.holder3], ['guardian', rec.guardian]] as const) {
        const id = clientOf(label);
        if (id !== null) joint.push({ role, clientId: id });
      }
      let mode: Parameters<typeof ownershipFromColumns>[3] = { kind: 'blank' };
      if (rec.modeText !== null) {
        const m: HoldingMode | null = parseHoldingMode(rec.modeText);
        if (m) mode = { kind: 'read', value: m };
        else { mode = { kind: 'unrecognised', text: rec.modeText }; badModes.push(rec.modeText); }
      }
      o = ownershipFromColumns(fId, cId, joint, mode, oProv);
    }
    const prior = ownership.get(fId);
    if (!prior) ownership.set(fId, o);
    else if (JSON.stringify(prior.jointHolders) !== JSON.stringify(o.jointHolders)
      || JSON.stringify(prior.mode) !== JSON.stringify(o.mode)) holderConflicts++;
  }

  // 5. Holdings: OD-8 exclusion, then the legacy merge of duplicate folios among the included rows.
  const assetOf = (label: string | null): { assetClass: AssetClass | null; how: string } => readAssetLabel(label);
  const included: RowRecord[] = [];
  const excludedRecs: RowRecord[] = [];
  for (const rec of records) (rec.cmv.kind === 'value' ? included : excludedRecs).push(rec);
  const groups = new Map<string, Group>();
  const groupOrder: Group[] = [];
  for (const rec of included) {
    const product = rec.productLabel ?? DEFAULT_PRODUCT;
    const key = [rec.clientLabel ?? '', rec.name, product, rec.distributorLabel ?? ''].join('\u0000');
    let g = groups.get(key);
    if (!g) { g = { key, members: [] }; groups.set(key, g); groupOrder.push(g); }
    g.members.push(rec);
  }
  /** Merged holdings whose folios' holding days do not count to one date (D-041 point 2): their days are blank. */
  const daysBlank: HoldingId[] = [];
  const holdingFrom = (members: RowRecord[], id: HoldingId, inclusion: Holding['inclusion']): Holding => {
    const first = members[0]!;
    const ids = rowIds.get(first.r)!;
    const merged = members.length > 1;
    const mProv = prov('base-file');
    const dates = merged ? mergedDateAndDays(members, mProv) : { purchaseDate: first.purchaseDate, holdingDays: first.holdingDays, blank: false };
    if (dates.blank) daysBlank.push(id);
    const cmv = merged ? sumAll(members, (m) => m.cmv, 'cr', 'market value', 'E-02', mProv).value : first.cmv;
    const total = cmv.kind === 'value' ? cmv.v : 0;
    // KI-007 and KI-113: a total is summed only when every folio has it; a merge gap is recorded by name.
    const mergeGaps: MergeGap[] = [];
    const mergedTotal = (field: MergeGap, pick: (m: RowRecord) => Value<number>, unit: 'cr' | 'units', what: string,
      decision: string): Value<number> => {
      if (!merged) return pick(first);
      const s = sumAll(members, pick, unit, what, decision, mProv);
      if (s.gap) mergeGaps.push(field);
      return s.value;
    };
    const invested = mergedTotal('invested', (m) => m.invested, 'cr', 'invested value', 'KI-007');
    const fileGain = mergedTotal('fileGain', (m) => m.fileGain, 'cr', 'gain or loss', 'KI-113');
    const units = mergedTotal('units', (m) => m.units, 'units', 'units', 'KI-113');
    const asset = assetOf(first.assetLabel);
    const folioNumbers = members.map((m) => m.folio).filter((f): f is string => f !== null);
    const folioIds: FolioId[] = [];
    for (const m of members) { const f = rowIds.get(m.r)!.folioId; if (!folioIds.includes(f)) folioIds.push(f); }
    return {
      id,
      sourceId,
      rows: members.map((m) => m.at),
      instrumentName: first.name,
      instrument: null,
      clientLabel: first.clientLabel,
      clientId: ids.clientId,
      distributorLabel: first.distributorLabel,
      distributorId: ids.distributorId,
      accountId: ids.accountId,
      productLabel: first.productLabel,
      product: first.productLabel ?? DEFAULT_PRODUCT,
      productDefaulted: first.productLabel === null,
      categoryLabel: first.categoryLabel,
      assetLabel: first.assetLabel,
      assetClass: asset.assetClass,
      amcLabel: first.amcLabel,
      liquidity: first.liquidity,
      folios: folioNumbers,
      folioIds,
      purchaseDate: dates.purchaseDate,
      units,
      invested,
      cmv,
      fileGain,
      ...roundedRupees(members),
      ...(merged ? foldedReturns(members, mProv) : { xirr: first.xirr, bmXirr: first.bmXirr }),
      holdingDays: dates.holdingDays,
      mergeGaps,
      inclusion,
      ...isinOfMembers(members),
      ...accountNamesOfMembers(members),
    };
  };
  const built: Array<{ firstRow: number; h: Holding }> = [];
  /** S3-1: holdings whose merged rows carry different ISINs (no ISIN kept). */
  const isinConflicts: HoldingId[] = [];
  /** The holding each holding row went into (for the KI-147 notices: a merged holding carries its folios'). */
  const holdingOfRow = new Map<number, HoldingId>();
  for (const g of groupOrder) {
    const h = holdingFrom(g.members, holdingId(keyOf(['in', g.key])), { status: 'included' });
    if (isinsDisagree(g.members)) isinConflicts.push(h.id);
    for (const m of g.members) holdingOfRow.set(m.r, h.id);
    built.push({ firstRow: g.members[0]!.r, h });
  }
  for (const rec of excludedRecs) {
    const h = holdingFrom([rec], holdingId(keyOf(['ex', sheetName, String(rec.at.row)])),
      { status: 'excluded', reasons: ['no-market-value'] });
    holdingOfRow.set(rec.r, h.id);
    built.push({ firstRow: rec.r, h });
  }
  built.sort((a, b) => a.firstRow - b.firstRow);
  const holdings = built.map((b) => b.h);

  // 6. Notices.
  const excluded = holdings.filter((h) => h.inclusion.status === 'excluded');
  const includedHoldings = holdings.filter((h) => h.inclusion.status === 'included');
  if (excluded.length) {
    issues.add('base-file.no-market-value', 'Warning', { kind: 'holdings', holdingIds: excluded.map((h) => h.id) },
      `${plural(excluded.length, 'holding has', 'holdings have')} no market value and ${excluded.length === 1 ? 'is' : 'are'} excluded from every total: ${quoteList(excluded.map((h) => h.instrumentName))}.`,
      { decision: 'OD-8', count: excluded.length });
  }
  const blankAsset = holdings.filter((h) => h.assetLabel === null);
  if (blankAsset.length) {
    issues.add('base-file.blank-asset', 'Warning', { kind: 'holdings', holdingIds: blankAsset.map((h) => h.id) },
      `${plural(blankAsset.length, 'holding has', 'holdings have')} no Asset Name: the asset class is unknown, not Equity.`,
      { decision: 'OD-7', count: blankAsset.length });
  }
  const unknownAsset = holdings.filter((h) => h.assetLabel !== null && h.assetClass === null);
  if (unknownAsset.length) {
    const labels = [...new Set(unknownAsset.map((h) => h.assetLabel!))];
    issues.add('base-file.unrecognised-asset', 'Warning', { kind: 'holdings', holdingIds: unknownAsset.map((h) => h.id) },
      `${plural(unknownAsset.length, 'holding has', 'holdings have')} an Asset Name the reader does not recognise (${quoteList(labels)}): the asset class is unknown.`,
      { decision: 'OD-7', count: unknownAsset.length });
  }
  const synonyms = holdings.filter((h) => readAssetLabel(h.assetLabel).how === 'synonym');
  if (synonyms.length) {
    issues.add('base-file.asset-synonym', 'Information', { kind: 'holdings', holdingIds: synonyms.map((h) => h.id) },
      `${plural(synonyms.length, 'holding is', 'holdings are')} labelled "Fixed Income" or "Debt Funds" and read as Debt.`,
      { decision: 'OD-7', count: synonyms.length, resolution: 'auto-resolved', status: 'resolved' });
  }
  const defaulted = holdings.filter((h) => h.productDefaulted);
  if (defaulted.length) {
    issues.add('base-file.product-defaulted', 'Information', { kind: 'holdings', holdingIds: defaulted.map((h) => h.id) },
      `${plural(defaulted.length, 'holding has', 'holdings have')} no Product Name and ${defaulted.length === 1 ? 'is' : 'are'} read as ${DEFAULT_PRODUCT}, as in the legacy page.`,
      { count: defaulted.length, resolution: 'auto-resolved', status: 'resolved' });
  }
  // Labels that differ only in letter case are separate clients (or distributors), as in the legacy page; whether to
  // fold letter case is the owner's question (DATA_DICTIONARY section 8, beside BF-26). Only the labels that key a
  // holding's client or distributor count here: a label read only from the joint-holder columns changes no matrix
  // column and no count, and is reported below instead.
  const keyedClients = new Set<string>(holdings.map((h) => h.clientId).filter((x): x is ClientId => x !== null));
  const keyedDistributors = new Set<string>(holdings.map((h) => h.distributorId).filter((x): x is DistributorId => x !== null));
  const caseLevels = [
    { level: 'client', title: 'Client', labels: [...clients.values()].filter((c) => keyedClients.has(c.id)).map((c) => ({ id: c.id as string, label: c.label })), of: (h: Holding) => h.clientId as string | null },
    { level: 'distributor', title: 'Distributor', labels: [...distributors.values()].filter((d) => keyedDistributors.has(d.id)).map((d) => ({ id: d.id as string, label: d.label })), of: (h: Holding) => h.distributorId as string | null },
  ] as const;
  for (const c of caseLevels) {
    const byFolded = new Map<string, Array<{ id: string; label: string }>>();
    for (const e of c.labels) {
      const k = normaliseLabel(e.label);
      const g = byFolded.get(k);
      if (g) g.push(e); else byFolded.set(k, [e]);
    }
    const groups = [...byFolded.values()].filter((g) => g.length > 1);
    if (groups.length === 0) continue;
    const ids = new Set(groups.flat().map((e) => e.id));
    const holdingIds = holdings.filter((h) => { const x = c.of(h); return x !== null && ids.has(x); }).map((h) => h.id);
    const sets = groups.map((g) => g.map((e) => `"${e.label}"`).join(' and ')).join('; ');
    issues.add('base-file.entity-case-variant', 'Warning',
      holdingIds.length > 0 ? { kind: 'holdings', holdingIds } : { kind: 'sheet', sourceId, sheet: sheetName },
      `${c.title} labels that differ only in letter case are read as separate ${c.level}s, as in the legacy page: ${sets}.`,
      { decision: 'D-039', count: groups.length });
  }
  // A joint-holder label that differs from a client only in letter case is a person of its own, not linked to that
  // client in the ownership (D-039; the owner's letter-case question covers the holder columns too).
  const keyedByFolded = new Map<string, string[]>();
  for (const c of clients.values()) {
    if (!keyedClients.has(c.id)) continue;
    const k = normaliseLabel(c.label);
    const g = keyedByFolded.get(k);
    if (g) g.push(c.label); else keyedByFolded.set(k, [c.label]);
  }
  for (const c of clients.values()) {
    if (keyedClients.has(c.id)) continue;
    const like = keyedByFolded.get(normaliseLabel(c.label));
    if (!like) continue;
    const folioIds = new Set<string>([...ownership.values()]
      .filter((o) => o.jointHolders.kind === 'value' && o.jointHolders.v.some((j) => j.clientId === c.id)).map((o) => o.folioId));
    const holdingIds = holdings.filter((h) => h.folioIds.some((f) => folioIds.has(f))).map((h) => h.id);
    issues.add('base-file.holder-case-variant', 'Information',
      holdingIds.length > 0 ? { kind: 'holdings', holdingIds } : { kind: 'sheet', sourceId, sheet: sheetName },
      `The joint holder "${c.label}" is not linked to ${like.map((l) => `"${l}"`).join(' or ')}: the letter case differs.`,
      { decision: 'D-039', count: 1, resolution: 'auto-resolved', status: 'resolved' });
  }
  // A negative market value is read as written, as the legacy reads it, so every figure matches the live page; the
  // allocation leaves out the liquidity lines and pie slices whose market value is 0 or less, and the overview says
  // so (D-039).
  const negative = includedHoldings.filter((h) => h.cmv.kind === 'value' && h.cmv.v < 0);
  if (negative.length) {
    issues.add('base-file.negative-market-value', 'Warning', { kind: 'holdings', holdingIds: negative.map((h) => h.id) },
      `${plural(negative.length, 'holding has', 'holdings have')} a negative market value, read as written and counted in every total: ${quoteList(negative.map((h) => h.instrumentName))}.`,
      { decision: 'D-039', count: negative.length });
  }
  const blankClient = holdings.filter((h) => h.clientLabel === null);
  if (blankClient.length) {
    issues.add('base-file.blank-client', 'Warning', { kind: 'holdings', holdingIds: blankClient.map((h) => h.id) },
      `${plural(blankClient.length, 'holding has', 'holdings have')} no Client Name.`, { count: blankClient.length });
  }
  const totalLike = holdings.filter((h) => TOTAL_RE.test(h.instrumentName));
  if (totalLike.length) {
    issues.add('base-file.total-like-name', 'Warning', { kind: 'holdings', holdingIds: totalLike.map((h) => h.id) },
      `${plural(totalLike.length, 'holding is', 'holdings are')} named like a total row (${quoteList(totalLike.map((h) => h.instrumentName))}). Check that the file has no total rows among the holdings.`,
      { count: totalLike.length });
  }
  const mergedRows = included.length - groupOrder.length;
  if (mergedRows > 0) {
    const mergedHoldings = includedHoldings.filter((h) => h.rows.length > 1);
    issues.add('base-file.merged-folios', 'Information', { kind: 'holdings', holdingIds: mergedHoldings.map((h) => h.id) },
      `${plural(mergedHoldings.length, 'holding was', 'holdings were')} merged from ${included.length - groupOrder.length + mergedHoldings.length} rows with the same client, instrument, product and distributor.`,
      { decision: 'E-02', count: mergedHoldings.length, resolution: 'auto-resolved', status: 'resolved' });
    const partial = mergedHoldings.filter((h) => h.mergeGaps.length > 0);
    if (partial.length) {
      issues.add('base-file.merge-incomplete', 'Information', { kind: 'holdings', holdingIds: partial.map((h) => h.id) },
        `${plural(partial.length, 'merged holding has', 'merged holdings have')} a folio without an invested value, gain or units: that total is left blank rather than partial.`,
        { decision: 'KI-113', count: partial.length, resolution: 'auto-resolved', status: 'resolved' });
    }
  }
  if (isinConflicts.length) {
    issues.add('base-file.isin-disagree', 'Warning', { kind: 'holdings', holdingIds: [...isinConflicts] },
      `${plural(isinConflicts.length, 'merged holding has rows', 'merged holdings have rows')} with different ISINs: no ISIN is kept for ${isinConflicts.length === 1 ? 'it' : 'them'}, and the instrument name decides the match.`,
      { decision: 'S3-1', count: isinConflicts.length, resolution: 'auto-resolved', status: 'resolved' });
  }
  // The skipped rows' labels (section 7), read here so that a PAN removed from one is counted in the Account Name count
  // below (round 5 L-3, CHAT-012's round 4 low). A row is a holding row or a skipped row, never both (scanSheet), so no
  // cell is counted twice.
  const skipped: SkippedRow[] = scan.skipped.map((s) => {
    const first = (sheet.rows[s.r] ?? []).map((c) => cellText(c)).find((t) => t !== '') ?? null;
    // The label may be the row's Account Name cell (the first cell that is not blank): a PAN in it is removed here too.
    const scrub = first === null ? null : scrubText(first);
    if (scrub !== null && scrub.tags + scrub.tokens > 0) accountPans.cells++;
    const label = scrub === null ? null : scrub.text.replace(/\s+/g, ' ').trim().slice(0, 60);
    return { at: at(s.r), reason: s.reason, label: label === '' ? null : label, hasMoney: s.hasMoney };
  });
  if (namePans.cells > 0) {
    const n = namePans.cells;
    issues.add('base-file.name-pan-removed', 'Information', { kind: 'sheet', sourceId, sheet: sheetName },
      `${plural(n, 'client, holder or instrument name cell', 'client, holder or instrument name cells')} held a PAN or text shaped like one, which was removed from what was read.`,
      { count: n, resolution: 'auto-resolved', status: 'resolved' });
  }
  const shared = numbered(people, 'Client');
  if (shared > 0) {
    issues.add('base-file.shared-names', 'Information', { kind: 'sheet', sourceId, sheet: sheetName },
      `${shared} clients share a name and are told apart by a number.`, { count: shared, resolution: 'auto-resolved', status: 'resolved' });
  }
  const mixed = mixedNames(named);
  if (mixed > 0) {
    issues.add('base-file.mixed-names', 'Warning', { kind: 'sheet', sourceId, sheet: sheetName }, MIXED_NAMES(mixed), { count: mixed });
  }
  if (accountPans.cells > 0) {
    const n = accountPans.cells;
    issues.add('base-file.account-pan-removed', 'Information', { kind: 'sheet', sourceId, sheet: sheetName },
      `${plural(n, 'Account Name cell', 'Account Name cells')} held a PAN or text shaped like one, which was removed from what was read.`,
      { count: n, resolution: 'auto-resolved', status: 'resolved' });
  }
  // Merged folios in different accounts: the holding stays one line (the merge key has no account) and keeps every name.
  const manyAccounts = includedHoldings.filter((h) => (h.accountNames?.length ?? 0) > 1);
  if (manyAccounts.length) {
    issues.add('base-file.merged-accounts', 'Information', { kind: 'holdings', holdingIds: manyAccounts.map((h) => h.id) },
      `${plural(manyAccounts.length, 'merged holding has folios', 'merged holdings have folios')} under more than one Account Name: ${manyAccounts.length === 1 ? 'it stays one holding' : 'each stays one holding'}, with every account name kept.`,
      { decision: 'E-02', count: manyAccounts.length, resolution: 'auto-resolved', status: 'resolved' });
  }
  if (daysBlank.length) {
    // The live page's sentence (D-041 point 2): the merged holding days are blank, never one folio's figure.
    issues.add('base-file.merge-days-blank', 'Information', { kind: 'holdings', holdingIds: [...daysBlank] },
      `${plural(daysBlank.length, 'merged holding has folios', 'merged holdings have folios')} whose holding days do not count to one date: the holding days are left blank.`,
      { decision: 'D-041', count: daysBlank.length, resolution: 'auto-resolved', status: 'resolved' });
  }
  const moneyFindings = moneyNotices(records, holdingOfRow, issues);
  if (invalid.size) {
    const parts = [...invalid.entries()].map(([h, n]) => `"${h}" (${n})`);
    const n = [...invalid.values()].reduce((a, b) => a + b, 0);
    issues.add('base-file.invalid-cells', 'Warning', { kind: 'sheet', sourceId, sheet: sheetName },
      `${plural(n, 'cell', 'cells')} could not be read as a number or a date and ${n === 1 ? 'is' : 'are'} treated as invalid source data: ${parts.join(', ')}.`,
      { count: n });
  }
  if (holderConflicts) {
    issues.add('base-file.holders-conflict', 'Warning', { kind: 'sheet', sourceId, sheet: sheetName },
      `${plural(holderConflicts, 'row gives', 'rows give')} different holders for a folio already read; the first row's holders are kept.`,
      { count: holderConflicts });
  }
  if (badModes.length) {
    issues.add('base-file.mode-unrecognised', 'Warning', { kind: 'sheet', sourceId, sheet: sheetName },
      `${plural(badModes.length, 'row has', 'rows have')} a mode of holding the reader does not recognise (${quoteList([...new Set(badModes)])}).`,
      { count: badModes.length });
  }

  // 7. Skipped rows (never dropped silently); their labels are read above, before the Account Name count.
  const skipCounts = EMPTY_COUNTS();
  for (const s of skipped) skipCounts[s.reason]++;
  const skipText: Record<SkipReason, [string, string]> = {
    'blank-row': ['blank row was', 'blank rows were'],
    'repeated-header': ['repeated header row was', 'repeated header rows were'],
    'total-row': ['total row was', 'total rows were'],
    'no-instrument-name': ['row without an Instrument Name was', 'rows without an Instrument Name were'],
  };
  // Total rows named "Total" or "Grand Total" in the Instrument Name column (D-041 point 3): one Warning with the rows,
  // in the live page's words. They are skipped rows of reason total-row; the notice below counts the others.
  const namedTotals = scan.skipped.filter((s) => s.named).map((s) => s.r);
  if (namedTotals.length) {
    const n = namedTotals.length;
    issues.add('base-file.total-row-skipped', 'Warning', { kind: 'rows', sourceId, rows: namedTotals.map(at) },
      `${plural(n, 'row', 'rows')} named "Total" or "Grand Total" in the Instrument Name column ${n === 1
        ? 'was skipped as a total row, not read as a holding' : 'were skipped as total rows, not read as holdings'} (${rowsText(namedTotals.map((r) => r + 1))}).`,
      { decision: 'KI-142', count: n });
  }
  for (const reason of Object.keys(skipCounts) as SkipReason[]) {
    const rows = skipped.filter((s, i) => s.reason === reason && !scan.skipped[i]!.named);
    const n = rows.length;
    if (!n) continue;
    const withMoney = rows.filter((s) => s.hasMoney).length;
    const lost = reason === 'no-instrument-name' && withMoney > 0;
    issues.add(`base-file.skipped-${reason}`, lost ? 'Warning' : 'Information',
      { kind: 'rows', sourceId, rows: rows.map((s) => s.at) },
      `${plural(n, skipText[reason][0], skipText[reason][1])} skipped${!lost ? '' : n === 1
        ? '; it carries an amount, so check that no holding is missing its name'
        : `; ${withMoney} of them carry an amount, so check that no holding is missing its name`}.`,
      { decision: 'KI-074', count: n });
  }

  const counts: BaseFileCounts = {
    dataRows: Math.max(0, sheet.rows.length - scan.headerIndex - 1),
    holdingRows: records.length,
    holdings: holdings.length,
    included: includedHoldings.length,
    excluded: excluded.length,
    mergedRows,
    skipped: skipCounts,
  };
  const out: BaseFileImport = {
    parserVersion: BASE_FILE_PARSER_VERSION,
    sourceId,
    sheet: { name: sheetName, headerRow: scan.headerIndex + 1 },
    sheets: attempts,
    columns,
    moneyUnit,
    holdings,
    clients: [...clients.values()],
    distributors: [...distributors.values()],
    accounts: [...accounts.values()],
    folios: [...folios.values()],
    ownership: [...ownership.values()],
    skipped,
    questions,
    issues: issues.list,
    moneyFindings,
    audit,
    counts,
    ...(latestValuationDate ? { latestValuationDate } : {}),
    ...(implied !== null ? { impliedValuationDate: implied } : {}),
    ...(shortReturns !== null ? { shortReturns } : {}),
  };
  out.audit.unshift(importAudit(now, sourceId, out));
  out.audit.forEach((a, i) => { a.id = `audit:${i + 1}`; });
  keepRegister(out.clients, people);
  return out;
}

/** The import entry: counts and decisions only, never names, folios or amounts. */
function importAudit(now: () => string, sourceId: SourceFileId, imp: BaseFileImport): AuditEntry {
  const c = imp.counts;
  return {
    id: 'audit:1',
    at: now(),
    kind: 'import',
    sourceId,
    summary: imp.sheet
      ? `Base file read: ${c.holdings} holdings (${c.excluded} excluded), ${c.mergedRows} rows merged, ${c.skipped['blank-row'] + c.skipped['repeated-header'] + c.skipped['total-row'] + c.skipped['no-instrument-name']} rows skipped.`
      : 'Base file not read: no sheet has a header row.',
    detail: {
      parser: BASE_FILE_PARSER_VERSION,
      headerRow: imp.sheet ? imp.sheet.headerRow : null,
      sheetsTried: imp.sheets.length,
      holdingRows: c.holdingRows,
      holdings: c.holdings,
      included: c.included,
      excluded: c.excluded,
      mergedRows: c.mergedRows,
      skippedBlank: c.skipped['blank-row'],
      skippedRepeatedHeader: c.skipped['repeated-header'],
      skippedTotal: c.skipped['total-row'],
      skippedNoName: c.skipped['no-instrument-name'],
      questions: imp.questions.length,
      blocking: imp.issues.filter((i) => i.severity === 'Blocking').length,
    },
  };
}
