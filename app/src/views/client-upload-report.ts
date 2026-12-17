// The two client look-through slots of section 1 (plan M2.3, piece A15; uploads U-11 PMS/AIF statement, U-12 direct bonds;
// parity rows E-09, E-10; KI-367, KI-001): the words of each slot from what the reader returned (ingest/soa-lookthrough.ts,
// ingest/bonds.ts) and what the engine did with it (engine/lookthrough/client-uploads.ts withClientUploads, and each holding's
// look-through: a scheme is used only by a holding that draws a weight from it, W-73).
// Selection and labelling only: no look-through arithmetic here (every figure on section 4 is the engine's). Every list the
// reader returns is shown, as plain text the component prints as text nodes (escaped). The reader's record keys (`sourceKey`,
// a name that may carry the " (*)" mark) are never printed: a scheme is named as the statement names it.
// Sentences never contain an en or em dash (D-029).

import type { Holding } from '../model/holding.ts';
import type { HoldingLookthrough, ReviewLookthrough } from '../model/lookthrough.ts';
import type { ClientUploadError } from '../ingest/client-workbook.ts';
import { CLIENT_LIMITS } from '../ingest/client-workbook.ts';
import type { LoadedSoa, SoaSkipReason } from '../ingest/soa-lookthrough.ts';
import { SOA_SKIP_TEXT, cutName } from '../ingest/soa-lookthrough.ts';
import type { BondSkipReason, LoadedBonds } from '../ingest/bonds.ts';
import { BOND_SKIP_TEXT } from '../ingest/bonds.ts';
import type { AddedUpload, ClientUploadsMerge } from '../engine/lookthrough/client-uploads.ts';
import { nameKey } from '../engine/match/normalize.ts';
import { LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_MARK, LT_UPLOAD_SUFFIX_AS_ON, LT_UPLOAD_SUFFIX_VALUATION } from './lookthrough.ts'; // W-63c N1: section 4's own cell text
import { UPLOAD_DATE_MISSING_TEXT, UPLOADED_TWICE_TEXT, type UploadDate } from '../engine/lookthrough/client-uploads.ts';
import { dayToIso, formatDay, parseDayText, ymdToDay } from '../engine/dates.ts';
import { formatIndian, plainText, plural } from './format.ts';

export type ClientUploadKind = 'soa' | 'bonds';
/** What the engine did with the uploads (withClientUploads without its sources), and (W-63b F2) the uploaded schemes whose
 * name, once normalised, is an embedded scheme's (sameNameAsEmbedded). */
export type ClientUploadsMeta = Omit<ClientUploadsMerge, 'sources'> & { sameName?: string[] };

/** W-63b F2: the uploaded schemes whose name, once normalised as the look-through matches names (nameKey: letter case, spacing,
 * punctuation and words such as plan or growth set aside), is the name of an embedded equity record. Exact equals included. */
export function sameNameAsEmbedded(added: readonly AddedUpload[], embedded: { EQUITY_ANALYTICS?: Readonly<Record<string, unknown>> | null }): string[] {
  const keys = new Set(Object.keys(embedded.EQUITY_ANALYTICS ?? {}).map((k) => nameKey(k)).filter((k) => k !== ''));
  return added.filter((a) => keys.has(nameKey(a.scheme))).map((a) => a.scheme);
}
/** One client upload: read (`loaded`), or refused with the reason (`error`); nothing of a refused file is kept. */
export type ClientUploadSlot<T> = {
  fileName: string; size: number; loaded: T | null; error: ClientUploadError | null;
  /** W-63b F3: this refused file took the place of one that was read and in use. */
  replacedAccepted?: boolean;
};

export const CLIENT_SLOT_TITLE: Readonly<Record<ClientUploadKind, string>> = {
  soa: 'PMS/AIF statement (look-through)',
  bonds: 'Direct bonds',
};

/** Which input each slot is, and which it is NOT (U-11: "split client look-through from PMS/AIF performance"). */
export const CLIENT_SLOT_HELP: Readonly<Record<ClientUploadKind, string>> = {
  soa: 'The client\'s statement of the holdings inside each PMS or AIF scheme (Product Category, Scheme Name, Company Name, Corrected Name, Holding(%), Sector, ISIN, SEBI Mcap), or the vendor\'s stock-level holdings sheet (Scheme Name, Company Name, In/Out, Holding(%), Sector, Asset, Rating, Rate Basket, Issuer Name, SEBI MCAP Type), for the look-through of section 4. It is NOT the PMS/AIF performance file (the schemes\' returns), which goes in the PMS/AIF performance slot of the fund monitor files. A large file can take a while to check; the page waits until it is done.',
  bonds: 'The bonds and NCDs the client holds directly (the simple sheet Instrument Name, % Allocation, Rating, Issuer), or a vendor Debt Analytics sheet, whose schemes stand in for the embedded debt look-through of the funds of the same name. It is NOT the PMS/AIF performance file, which goes in the PMS/AIF performance slot of the fund monitor files. A large file can take a while to check; the page waits until it is done.',
};

/** W-188 (D215): the rule of the bonds file, said once under its instruments. */
export const BONDS_RULE_TEXT = 'An instrument is used by a bond, NCD or debenture held directly whose name is the same once letter case, punctuation and words such as plan or growth are set aside, and whose numbers (coupon, year) are the same; its rating and issuer shares go to section 4\'s debt look-through, with the whole value in debt. Yield and duration are not in the file, so their averages do not change. The file feeds bonds held directly only, never a fund.';
/** W-190 (D221 item 5): the rule of a vendor Debt Analytics file in the bonds slot, said once under its schemes. */
export const DEBT_FILE_RULE_TEXT = 'The file is a vendor Debt Analytics sheet, so it holds funds\' portfolios, not bonds held directly: each scheme stands in for the embedded debt look-through of the mutual fund of the same name once letter case, punctuation and words such as plan or growth are set aside, in every figure of section 4 and in the exports; a scheme of no embedded name is added under its own name, and a holding uses it only by that exact name. Plan words (Regular, Direct) are set aside, so one scheme serves the Regular and the Direct holdings of a fund; a fund the page knows as hybrid is not taken from this file. Its rating, sector and issuer shares are read as the monthly data reads them. The funds\' yield and duration come from the MF Monitor, not from this file, so they do not change. The file states no date.';
/** W-188: an instrument no holding uses. */
export const BOND_NOT_HELD_TEXT = 'not used: no bond held directly, with a market value above 0, has this name in this review.';
/** W-188: two instruments of one normalised name (engine/lookthrough/client-uploads.ts BONDS_TWICE_TEXT). */
export const BOND_TWICE_LINE = 'not used: another instrument of the file has the same name once normalised, so neither is used.';
/** W-188: an instrument whose rows do not add to 100 (the reader's rule, as the live page's: each row a share of the total). */
export const bondTotalLine = (total: number): string => `Its rows add to ${formatIndian(total, 2)}%, so each row is read as a share of that total.`;
/** The uploaded statement's date when there is none: the statements state none, the analyst typed none, the base file gives no
 * Valuation Date and the review has no as-on date (W-95: only then does "date not stated" stay; the owner's rulings of 8 and
 * 10 Dec 2026). W-81: the box of this slot is where the analyst types it (the owner's ruling of 7 Dec 2026). */
export const SOA_DATE_TEXT = `Date: ${UPLOAD_DATE_MISSING_TEXT}, so the uploaded schemes have no data date: none is typed in the box of this slot, the base file gives no Valuation Date and the review has no as-on date. Section 4 marks a holding that uses one "${LT_UPLOAD_CELL_NO_DATE}" where its date is shown.`;
/** W-81: the date line when the analyst typed one. Wording a default awaiting the owner. */
export const soaDateTypedText = (day: number): string =>
  `Date: ${formatDay(day)}, typed by the analyst for this statement (the file states none). Section 4 marks a holding that uses one "${LT_UPLOAD_MARK}, ${formatDay(day)}" where its date is shown.`;
/** W-95: the date line when none is typed and the base file gives a Valuation Date (the owner's rulings of 8 and 10 Dec 2026,
 * "Latest Valuation Date (Recommended)"). Wording a default. */
export const soaDateValuationText = (day: number): string =>
  `Date: ${formatDay(day)}, the latest Valuation Date in the base file (none typed; the file states none). Section 4 marks a holding that uses one "${LT_UPLOAD_MARK}, ${formatDay(day)}${LT_UPLOAD_SUFFIX_VALUATION}" where its date is shown.`;
/** W-95: the date line when none is typed and the base file gives no Valuation Date: the review's as-on date. Wording a
 * default. */
export const soaDateAsOnText = (day: number): string =>
  `Date: ${formatDay(day)}, the review's as-on date (none typed; the file states none; the base file gives no Valuation Date). Section 4 marks a holding that uses one "${LT_UPLOAD_MARK}, ${formatDay(day)}${LT_UPLOAD_SUFFIX_AS_ON}" where its date is shown.`;
/** W-81: the date box of the statement slot. Words a default awaiting the owner. W-95: the sentence on an empty box says what an
 * empty box takes now (SOA_DATE_BOX_EMPTY, by the date the review would give it). */
export const SOA_DATE_BOX_LABEL = 'Date of the client statement';
const SOA_DATE_BOX_HELP_HEAD = 'One date for the whole file: every scheme read from it is printed with this date. The date the analyst types is printed beside the figures read from the statement, where a holding uses it, on screen, in the workbook and in the decks.';
const SOA_DATE_BOX_HELP_TAIL = 'A new file in this slot, a refused one or Remove clears it.';
/** W-95: what an empty box takes, by the date the review gives it (the owner's rulings of 8 and 10 Dec 2026). Wording a default. */
export const SOA_DATE_BOX_EMPTY = {
  valuation: 'Empty uses the latest Valuation Date in the base file.',
  'as-on': 'Empty uses the review\'s as-on date, as the base file gives no Valuation Date.',
  none: 'Empty keeps "date not stated".',
} as const;
export const soaDateBoxHelp = (fallback: UploadDate['from'] | null): string =>
  `${SOA_DATE_BOX_HELP_HEAD} ${SOA_DATE_BOX_EMPTY[fallback === 'valuation' || fallback === 'as-on' ? fallback : 'none']} ${SOA_DATE_BOX_HELP_TAIL}`;
/** The help with no date to fall back on (W-81's words, the empty-box sentence of W-95). */
export const SOA_DATE_BOX_HELP = soaDateBoxHelp(null);
export const SOA_DATE_BOX_NO_FILE = 'Read a statement in this slot first: the date belongs to the statement read.';
/** W-81b: the box's hint for a text it cannot read (a year of five digits, "abc", an impossible date). Wording a default awaiting
 * the owner. */
export const SOA_DATE_NOT_A_DATE = 'Not a date: no date is kept, so the box counts as empty. Type a day, a month and a year of four digits.';
/** W-81b: the earliest day the box takes, 1 Jan 1900: an earlier day has no date serial of 1 or more in the workbook
 * (engine/dates.ts dayToExcelSerial). THE LOWER LIMIT IS A DEFAULT AWAITING THE OWNER. */
export const SOA_DATE_MIN_DAY = ymdToDay(1900, 1, 1)!;
export const SOA_DATE_TOO_EARLY = 'Refused: a date before 1 Jan 1900 cannot be written as a date in the workbook, so no date is kept and the box counts as empty.';
/** W-81: the text of the date box as a day: empty is none (no hint). W-81b: a text parseDayText cannot read (an impossible date,
 * a year outside 1000 to 9999, "abc") is no date with SOA_DATE_NOT_A_DATE; a day before SOA_DATE_MIN_DAY is no date with
 * SOA_DATE_TOO_EARLY; the box then counts as empty (W-95: an empty box takes the base file's latest Valuation Date, else the
 * review's as-on date, else none; the box itself never holds another date). The reading is the as-on date box's
 * (as-on-input.tsx). A date after the
 * review's as-on date is taken as typed with no comment: the owner's ruling of 7 Dec 2026, "Accept silently". */
export function readSoaDate(text: string): { day: number | null; refused: string | null } {
  if (text === '') return { day: null, refused: null };
  const day = parseDayText(text);
  if (day === null) return { day: null, refused: SOA_DATE_NOT_A_DATE };
  if (day < SOA_DATE_MIN_DAY) return { day: null, refused: SOA_DATE_TOO_EARLY };
  return { day, refused: null };
}
/** W-81: the day of the box's text, or null (readSoaDate without its reason). */
export function soaDateFromText(text: string): number | null {
  return readSoaDate(text).day;
}
export const SAME_NAME_TEXT = 'An embedded scheme has the same name once letter case, spacing, punctuation and words such as plan or growth are set aside: the look-through takes the two as one name and offers the uploaded statement first, so this holding uses the upload, not the embedded record.';
export const TWICE_EXPLAINED = 'The look-through finds a holding\'s scheme by its name once normalised (case, punctuation and words such as plan, option or growth dropped), so two uploaded schemes of one normalised name cannot be told apart: neither is used, and they are reported, never joined. This is wider than the spellings list above, which compares case, spacing and punctuation only.';
export const KEPT_NOTHING = 'Nothing of the file is kept.';
export const REPLACED_TEXT = 'The file accepted before in this slot is no longer used either.';
export const NO_USABLE_ROW_TEXT = 'A row is not usable when its Holding(%) is blank, not a number, zero or negative.';
export const CLASS_RULE_TEXT = 'An uploaded scheme is used only by a holding of the same class (PMS or AIF) whose name matches it.';
export const EMPTY_REFUSAL: ClientUploadError = Object.freeze({ refused: true, reason: 'unreadable', message: 'the file is empty' });
const HEDGE_NOTE = ' (a negative row, such as a hedge, is left out, so its scheme is read gross)';
/** W-73b: the note for a scheme the reader lists in smallBesideLarge (its typed total X). Default wording awaiting the owner. */
export const smallBesideLargeLine = (scheme: string, total: number): string =>
  `${scheme}: the rows add to ${formatIndian(total, 2)}%; if the values under 1 were typed as fractions they would add to about 100%. They were read as percentages as typed: check the Holding(%) column.`;
/** W-73: the reason given for an uploaded scheme a holding matched but took no weight from. */
export const MATCHED_NO_WEIGHT_TEXT = 'but its record gives that holding no equity or debt weight, so the holding takes nothing from it.';

/** The chip's tone (the values of ui/components/group.tsx ChipTone). */
export type ChipTone = 'ok' | 'warn' | 'crit' | 'idle';

export type ClientNoteList = { id: string; heading: string; lines: string[] };

export type ClientSlotVM = {
  kind: ClientUploadKind;
  title: string;
  help: string;
  chip: string;
  tone: ChipTone;
  cls: string;
  /** No accepted review: the slot cannot be used (the uploads belong to one family's review). */
  disabledReason: string | null;
  /** "<chip>. <file>, <size>." of the file picked (the outcome first, announced: C1), or null. */
  status: string | null;
  refusal: { sentence: string; details: string[]; kept: string } | null;
  /** The reader's report and what the engine did with it, list by list. */
  notes: ClientNoteList[];
  canRemove: boolean;
  /** W-81: the statement slot's date box (kind 'soa' only): its value as YYYY-MM-DD ('' when none), and why it cannot be used
   * (null when it can: a statement is read in the slot). */
  dateBox?: { label: string; help: string; value: string; disabledReason: string | null;
    /** W-81b: the box's hint for the last text it refused (readSoaDate), while no date is kept; null otherwise. */
    refused: string | null };
};

/** A file over the readers' size limit, refused before it is read into memory: the reader's own sentence. */
export function tooLargeRefusal(size: number): ClientUploadError {
  return { refused: true, reason: 'too-large', message: `the file is ${size} bytes, above the limit of ${CLIENT_LIMITS.maxBytes}` };
}
export function isTooLarge(size: number): boolean {
  return size > CLIENT_LIMITS.maxBytes;
}
export const UNREADABLE_REFUSAL: ClientUploadError = Object.freeze({ refused: true, reason: 'unreadable', message: 'the browser could not read the file' });

function sizeOf(n: number): string {
  return n < 1024 ? `${n} bytes` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
/** W-63b C3, W-63c: the code points taken out of any shown file or reader string: C0 controls other than the whitespace ones
 * (those collapse to one space), DEL and C1, the Arabic letter mark, the zero-width characters and direction marks, the bidi
 * embeddings, overrides and isolates, the word joiner and the byte order mark. Written as numbers, never as typed characters. */
const STRIP: ReadonlyArray<readonly [number, number]> = [
  [0x00, 0x08], [0x0e, 0x1f], [0x7f, 0x9f], [0x061c, 0x061c], [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x2060], [0x2066, 0x2069], [0xfeff, 0xfeff],
];
function stripped(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (!STRIP.some(([a, b]) => c >= a && c <= b)) out += ch;
  }
  return out;
}
/** The text made safe to show: those code points taken out, then whitespace collapsed (format.ts plainText). */
function safe(s: string): string {
  return plainText(stripped(String(s)));
}
/** A file name longer than FILE_NAME_MAX characters is cut, with its length said. */
const FILE_NAME_MAX = 120;
function fileName(s: string): string {
  return cutName(safe(s), FILE_NAME_MAX);
}
/** W-73b: a scheme name in a sentence, made safe and cut as a file name is (120 code points; a surrogate pair is never split). */
const sch = (s: string): string => cutName(safe(s), FILE_NAME_MAX);
const qs = (s: string): string => `"${sch(s)}"`;
const q = (s: string): string => `"${safe(s)}"`;
const sentence = (s: string): string => { const t = safe(s); return /[.?!]$/.test(t) ? t : `${t}.`; };

export type ClientSlotContext = {
  baseAccepted: boolean;
  merge: ClientUploadsMeta | null;
  lookthrough: ReviewLookthrough | null;
  lookthroughError: string | null;
  /** W-63b C3: the merge of the uploads threw (the store keeps its message); absent or null otherwise. */
  mergeError?: string | null;
  /** W-63c: the store's notice for this slot (a pick dropped because the review changed meanwhile); shown with the status. */
  notice?: string | null;
  holdings: readonly Pick<Holding, 'id' | 'instrumentName'>[];
  /** W-81: the day the analyst typed for the statement (store ClientUploadsState.soaDate); absent or null: none. */
  soaDate?: number | null;
  /** W-95: the date an empty box takes (store statementDateFallbackOf: the base file's latest Valuation Date, else the review's
   * as-on date); absent or null: none. */
  soaDateFallback?: UploadDate | null;
  /** W-81b: the box's reason for the last text it refused (store ClientUploadsState.soaDateRefused); absent or null: none. */
  soaDateRefused?: string | null;
};

export function clientUploadSlotView(kind: ClientUploadKind, slot: ClientUploadSlot<LoadedSoa | LoadedBonds> | null, ctx: ClientSlotContext): ClientSlotVM {
  const vm0 = slotView(kind, slot, ctx);
  const vm = kind === 'soa' ? { ...vm0, dateBox: dateBoxOf(vm0, slot, ctx) } : vm0;
  if (!ctx.notice) return vm;
  const notice = safe(ctx.notice);
  return { ...vm, status: vm.status ? `${notice} ${vm.status}` : notice };
}

/** W-78: where section 4's line about a refused statement sends the reader. Wording a default awaiting the owner. */
export const REFUSED_UPLOAD_WHERE = `(the reasons are in the slot "${CLIENT_SLOT_TITLE.soa}" in section 1)`;
/** W-78: section 4's line when the whole statement was refused (nothing of it kept). Wording a default awaiting the owner. */
export const REFUSED_UPLOAD_WHOLE_TEXT = `The ${LT_UPLOAD_MARK} was refused: nothing of it is used ${REFUSED_UPLOAD_WHERE}.`;
/** W-78 (KI-383): section 4's one line, from the statement slot's own report: the whole file refused (the slot's "Refused", with
 * or without replacedAccepted: nothing of the earlier file is used either), or some of its schemes refused (the slot's counts:
 * `r.unreadable.length` refused of `r.schemesRead + r.unreadable.length` found). No slot, or a statement read with no scheme
 * refused: null (no line). W-94: it names each refused scheme as the slot does (the owner's ruling of 8 Dec 2026, "Name the
 * schemes (Recommended)"); no holding. The names (qs: cleaned, cut at 120 code points, quoted) follow the slot's order, at most
 * REFUSED_NAMES_SHOWN then "and K more" (the cap as item 38, KI-382; a default for this line); a whole-file refusal names none.
 * "None of its rows in the statement is used" is the owner's ruling of 10 Dec 2026, "Say rows (Recommended)"; the plural is a default.
 * Wording a default awaiting the owner; on screen only. */
const REFUSED_NAMES_SHOWN = 5;
export function refusedUploadLine(slot: ClientUploadSlot<LoadedSoa> | null): string | null {
  if (!slot) return null;
  if (slot.error || !slot.loaded) return REFUSED_UPLOAD_WHOLE_TEXT;
  const r = slot.loaded.report;
  const n = r.unreadable.length;
  if (n === 0) return null;
  const found = r.schemesRead + n;
  const shown = r.unreadable.slice(0, REFUSED_NAMES_SHOWN).map((u) => qs(u.scheme));
  const names = n > REFUSED_NAMES_SHOWN ? `${shown.join(', ')} and ${n - REFUSED_NAMES_SHOWN} more` : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}` : shown[0];
  return `${n} of ${plural(found, 'scheme', 'schemes')} found in the ${LT_UPLOAD_MARK} ${n === 1 ? 'was' : 'were'} refused: ${names}. None of ${n === 1 ? 'its' : 'their'} rows in the statement is used ${REFUSED_UPLOAD_WHERE}.`;
}

/** W-81: the date box: usable only while a statement is read in the slot (before a base file: the slot's own reason). */
function dateBoxOf(vm: ClientSlotVM, slot: ClientUploadSlot<LoadedSoa | LoadedBonds> | null, ctx: ClientSlotContext): NonNullable<ClientSlotVM['dateBox']> {
  const day = slot?.loaded ? (ctx.soaDate ?? null) : null;
  const disabledReason = vm.disabledReason ?? (slot?.loaded ? null : SOA_DATE_BOX_NO_FILE);
  const refused = slot?.loaded && day === null ? (ctx.soaDateRefused ?? null) : null;
  return { label: SOA_DATE_BOX_LABEL, help: soaDateBoxHelp(ctx.soaDateFallback?.from ?? null), value: day === null ? '' : dayToIso(day), disabledReason, refused };
}

function slotView(kind: ClientUploadKind, slot: ClientUploadSlot<LoadedSoa | LoadedBonds> | null, ctx: ClientSlotContext): ClientSlotVM {
  const title = CLIENT_SLOT_TITLE[kind];
  const base = { kind, title, help: CLIENT_SLOT_HELP[kind], refusal: null, notes: [] as ClientNoteList[] };
  if (!ctx.baseAccepted) {
    return { ...base, chip: 'Base file first', tone: 'idle', cls: 'upload-slot', status: null, canRemove: false,
      disabledReason: 'Accept a base file first: this upload belongs to one family\'s review, and a new base file, Remove or a failed review clears it.' };
  }
  if (!slot) return { ...base, chip: 'No file', tone: 'idle', cls: 'upload-slot', status: null, canRemove: false, disabledReason: null };
  const file = `${fileName(slot.fileName)}, ${sizeOf(slot.size)}.`;
  if (slot.error || !slot.loaded) {
    const status = `Refused. ${file}`;
    const e = slot.error ?? UNREADABLE_REFUSAL;
    return { ...base, chip: 'Refused', tone: 'crit', cls: 'upload-slot is-error', status, canRemove: true, disabledReason: null,
      refusal: {
        sentence: `Refused: ${sentence(e.message)}`,
        details: [...(e.detail ?? []).map(safe), ...((e.detail ?? []).some((d) => d.includes(': no row with a usable holding')) ? [NO_USABLE_ROW_TEXT] : [])],
        kept: slot.replacedAccepted ? `${KEPT_NOTHING} ${REPLACED_TEXT}` : KEPT_NOTHING,
      } };
  }
  if (kind === 'soa') {
    const notes = soaNotes(slot.loaded as LoadedSoa, ctx);
    // B3 (Gate B): "In use" only when a holding uses an uploaded scheme; "see the notes" when others are not used, not read,
    // or not adding to 100
    // W-73: "used" means a holding of the review on screen draws weight from an uploaded scheme (drawsFrom), never a mere match
    const used = usedSchemes(ctx).size > 0;
    const warn = notes.some((n) => ['unreadable', 'not-100', 'twice', 'not-added', 'unused', 'small'].includes(n.id));
    const chip = !used ? 'Read, not used by any holding' : warn ? 'In use, see the notes' : 'In use';
    const status = `${chip}. ${file}`; // C1 (Gate B): the outcome is announced with the status
    return { ...base, chip, tone: used && !warn ? 'ok' : 'warn', cls: 'upload-slot is-loaded', status, notes, canRemove: true, disabledReason: null };
  }
  // W-188 (D215): "In use" when a holding draws its debt look-through from an instrument of the file
  const bonds = slot.loaded as LoadedBonds;
  const users = bondUsers(ctx);
  const used = Object.keys(bonds.records).some((k) => (users.get(k) ?? []).length > 0);
  const notAll = Object.keys(bonds.records).some((k) => (users.get(k) ?? []).length === 0);
  const chip = !used ? 'Read, not used by any holding' : notAll ? 'In use, see the notes' : 'In use';
  return { ...base, chip, tone: used && !notAll ? 'ok' : 'warn', cls: 'upload-slot is-loaded', status: `${chip}. ${file}`, notes: bondsNotes(bonds, ctx, users), canRemove: true, disabledReason: null };
}

/** `scope` (W-73b): where the counts were taken, when not every row of the file ("in the schemes not refused"); `unscoped`
 * reasons are counted over the whole sheet (a row without a scheme name belongs to no scheme). */
function skippedLines<K extends string>(skipped: Record<K, number> | null, text: Readonly<Record<K, string>>, extra: Partial<Record<K, string>> = {}, scope = '', unscoped: readonly K[] = []): string[] {
  if (!skipped) return [];
  const out = (Object.keys(text) as K[]).filter((k) => (skipped[k] ?? 0) > 0).map((k) => `${plural(skipped[k], 'row', 'rows')} skipped${unscoped.includes(k) ? '' : scope}: ${text[k]}${extra[k] ?? ''}.`);
  return out.length ? out : [`No row skipped${scope}.`];
}

function soaNotes(s: LoadedSoa, ctx: ClientSlotContext): ClientNoteList[] {
  const r = s.report;
  const notes: ClientNoteList[] = [];
  // W-73 item 3, W-73b: the counts add up: schemes found = used + read but not used + refused; the rows are those read into
  // the schemes not refused (used or not), and a refused scheme's skipped rows are not in the skipped lines (they say so)
  const usedKeys = usedSchemes(ctx);
  const usedCount = Object.keys(s.records).filter((k) => (ctx.merge?.added ?? []).some((a) => a.scheme === k && usedKeys.has(a.key))).length;
  notes.push({ id: 'counts', heading: 'Read', lines: [
    `${plural(r.schemesRead + r.unreadable.length, 'scheme', 'schemes')} found on the sheet ${q(s.sheet)}: ${usedCount} used by a holding of this review, ${r.schemesRead - usedCount} read but not used, ${r.unreadable.length} refused. ${plural(r.rowsRead, 'row', 'rows')} read into the schemes not refused.`,
    ...skippedLines<SoaSkipReason>(r.rowsSkipped, SOA_SKIP_TEXT, { 'holding-zero-or-negative': HEDGE_NOTE }, r.unreadable.length ? ' in the schemes not refused' : '', ['no-scheme-name']),
  ] });
  const scaleText = { percent: 'percent as typed', fraction: 'fractions, each times 100', mixed: 'mixed: the percent-formatted cells as fractions, the plain cells as percent as typed' } as const;
  notes.push({ id: 'scale', heading: 'How Holding(%) was read', lines: Object.keys(r.scale).map((k) => `${sch(k)}: ${scaleText[r.scale[k]!]}.`) });
  // W-190 (D221 item 4): the vendor's holdings layout, and how its Holding(%) was read (the live page's rule)
  if (r.vendor) {
    notes.push({ id: 'vendor', heading: 'The vendor holdings layout', lines: [
      `The sheet is the vendor's holdings layout, not the client statement: only its Equity rows are read, and each scheme takes its class (PMS or AIF) by its name from the embedded PMS and AIF tables and the embedded PMS and AIF look-through.`,
      r.vendor.fractions ? 'The largest Holding(%) in the file is at most 1.5, so every Holding(%) was read as a fraction, times 100.' : 'Holding(%) was read as percent as typed (the largest is above 1.5).',
    ] });
  }
  if (r.readAsFractions.length) {
    notes.push({ id: 'fractions', heading: 'Read as fractions because the rows add to about 100% ("about" is within half a point)', lines: r.readAsFractions.map(sch) });
  }
  // B1, B2 (Gate B): every scheme whose rows do not add to 100 says what section 4 shows of it (the reader's share-of-total rule)
  const off = Object.keys(s.records).filter((k) => s.records[k]!.weight !== 100);
  if (off.length) notes.push({ id: 'not-100', heading: 'Rows not adding to 100%', lines: off.map((k) => notHundredLine(k, s.records[k]!, r.overHundred.some((o) => o.scheme === k), r.scale[k] ?? 'percent', r.readAsFractions.includes(k))) });
  // W-73 item 4: the reader's count of negative rows per scheme (no arithmetic here)
  const neg = Object.entries(r.negativeRows ?? {}).filter(([, n]) => n > 0);
  if (neg.length) notes.push({ id: 'negative', heading: 'Negative rows left out', lines: neg.map(([k, n]) => `${sch(k)}: ${n === 1 ? '1 row with a negative Holding(%) was left out' : `${n} rows with a negative Holding(%) were left out`}.`) });
  // W-73b: the reader's rule (ingest/soa-lookthrough.ts near100, one default awaiting the owner); wording a default awaiting the owner
  if ((r.smallBesideLarge ?? []).length) notes.push({ id: 'small', heading: 'Values under 1 that may be fractions', lines: r.smallBesideLarge.map((x) => smallBesideLargeLine(sch(x.scheme), x.total)) });
  if (r.unreadable.length) {
    notes.push({ id: 'unreadable', heading: 'Schemes refused (nothing of them is used)', lines: r.unreadable.map((u) => `${sch(u.scheme)}: ${sentence(u.reason)}`) });
  }
  if (r.nearNames.length) {
    notes.push({ id: 'near-names', heading: 'Spellings that may be one scheme (reported, never joined)', lines: r.nearNames.map((g) => g.map(qs).join(', ')) });
  }
  const m = ctx.merge;
  const twice = m ? m.notAdded.filter((n) => n.from === 'statement' && n.reason === UPLOADED_TWICE_TEXT) : [];
  if (twice.length) notes.push({ id: 'twice', heading: 'Uploaded twice (neither is used)', lines: [twice.map((t) => qs(t.scheme)).join(', '), TWICE_EXPLAINED] });
  const other = m ? m.notAdded.filter((n) => n.from === 'statement' && n.reason !== UPLOADED_TWICE_TEXT) : [];
  if (other.length) notes.push({ id: 'not-added', heading: 'Read but not used', lines: other.map((n) => `${sch(n.scheme)}: ${sentence(n.reason)}`) });
  notes.push(useNote(m, ctx));
  // W-73 item 3: every added scheme no holding draws weight from, with the true reason: matched without a weight, or not matched
  if (m && ctx.lookthrough) {
    const names = new Map(ctx.holdings.map((h) => [h.id as string, safe(h.instrumentName)]));
    const lines: string[] = [];
    let unmatched = false;
    for (const a of m.added) {
      if (usedKeys.has(a.key)) continue;
      const matched = matchersOf(ctx.lookthrough, a.key);
      if (matched.length === 0) { unmatched = true; lines.push(sch(a.scheme)); continue; }
      const who = matched.map((h) => names.get(h.holdingId) ?? 'a holding');
      lines.push(`${sch(a.scheme)}: matched by the ${who.length === 1 ? 'holding' : 'holdings'} ${who.join(', ')}, ${MATCHED_NO_WEIGHT_TEXT}`);
    }
    if (lines.length) notes.push({ id: 'unused', heading: 'Not used by any holding', lines: unmatched ? [...lines, CLASS_RULE_TEXT] : lines });
  }
  // W-81: the date the analyst typed; W-95: else the base file's latest Valuation Date, else the review's as-on date, else the
  // statement's own "date not stated"
  const day = ctx.soaDate ?? null;
  const fb = ctx.soaDateFallback ?? null;
  notes.push({ id: 'date', heading: 'Date', lines: [day !== null ? soaDateTypedText(day) : fb === null ? SOA_DATE_TEXT
    : fb.from === 'valuation' ? soaDateValuationText(fb.day) : fb.from === 'as-on' ? soaDateAsOnText(fb.day) : soaDateTypedText(fb.day)] });
  return notes;
}

/** B1, B2: a scheme whose rows add to T (the reader's record weight, as typed): its market-cap mix on section 4 is shares of T
 * (the reader's share(mcap, total)), its sector mix shares of the rows other than cash, its company lines as typed. The worked
 * figure is the scheme's largest company line, typed and as a share of T: an illustration of the reader's rule, not a figure
 * of section 4. Default awaiting the owner (shares of the typed total / keep as typed with the gap "not stated" / refuse). */
function notHundredLine(scheme: string, rec: LoadedSoa['records'][string], over: boolean, scale: 'percent' | 'fraction' | 'mixed', plainFractions: boolean): string {
  const w = rec.weight;
  // W-63c F1: a total that is not finite, or too large for toFixed to print plainly (1e21 and above), is never printed
  if (!Number.isFinite(w) || !(w > 0) || w >= 1e21) {
    const why = Number.isFinite(w) && w > 0 ? 'it is too large to print as a percentage' : 'it is not a finite number';
    return `${sch(scheme)}: the rows' total could not be stated: ${why}, so no worked figure is given; check the Holding(%) column.`;
  }
  const top = rec.stocks[0];
  const worked = top ? ` (${rowRead(top[1], scale, plainFractions)}reads ${formatIndian((top[1] / w) * 100, 2)})` : '';
  return `${sch(scheme)}: the rows add to ${formatIndian(w, 2)}%${over ? ', more than 100%' : ''}. On section 4 its market-cap mix is shares of that total${worked}, its sector mix is shares of its rows other than cash, and its company lines are as typed.`;
}

/** W-63c G1: what was typed in a row and how the reader read it, from the reader's flags for its scheme: percent as typed; plain
 * values read as fractions (readAsFractions); percent-formatted cells (a fraction stored, scale 'fraction' without the flag); in a
 * mixed scheme the row's own kind is not in the record, so no typed value is named. `v` is the row as read (percent). */
function rowRead(v: number, scale: 'percent' | 'fraction' | 'mixed', plainFractions: boolean): string {
  const typed = String(Number((v / 100).toFixed(6)));
  if (scale === 'percent') return `a row typed ${formatIndian(v, 2)} `;
  if (scale === 'mixed') return `a row read as ${formatIndian(v, 2)}%, `;
  return plainFractions ? `a row typed ${typed}, read as ${formatIndian(v, 2)}%, ` : `a row of ${typed} in a percent-formatted cell, read as ${formatIndian(v, 2)}%, `;
}

/** W-73: a holding draws weight from its record when the engine gave it an equity or debt weight above 0. */
function drawsWeight(h: HoldingLookthrough): boolean {
  const pos = (x: { weightPct: number } | null | undefined): boolean => x != null && Number.isFinite(x.weightPct) && x.weightPct > 0;
  return pos(h.equity) || pos(h.debt);
}
/** The holdings the engine gave an uploaded scheme's record (provider "soa-upload", by the key the engine gave it). */
function matchersOf(lt: ReviewLookthrough, key: string): HoldingLookthrough[] {
  return lt.holdings.filter((h) => h.provider === 'soa-upload' && h.sourceKey === key);
}
/** W-73 item 3: the keys of the uploaded schemes at least one holding of the review on screen draws weight from. */
function usedSchemes(ctx: ClientSlotContext): Set<string> {
  const m = ctx.merge, lt = ctx.lookthrough;
  if (!m || !lt) return new Set();
  return new Set(m.added.filter((a) => matchersOf(lt, a.key).some(drawsWeight)).map((a) => a.key));
}

/** Which holding uses which uploaded scheme (provider "soa-upload", by the key the engine gave it, with a weight above 0). */
function useNote(m: ClientUploadsMeta | null, ctx: ClientSlotContext): ClientNoteList {
  const heading = 'Used in the look-through';
  if (!m && ctx.mergeError) return { id: 'use', heading, lines: [`The upload could not be used: the look-through could not take it (${safe(ctx.mergeError)}).`] };
  if (!m) return { id: 'use', heading, lines: ['The page carries no look-through data, so the statement is not used.'] };
  if (!ctx.lookthrough) return { id: 'use', heading, lines: [ctx.lookthroughError ? `The look-through could not be computed (${safe(ctx.lookthroughError)}), so no holding uses the statement.` : 'The look-through is not computed, so no holding uses the statement.'] };
  const names = new Map(ctx.holdings.map((h) => [h.id as string, safe(h.instrumentName)]));
  const lines: string[] = [];
  for (const a of m.added) {
    const users = matchersOf(ctx.lookthrough, a.key).filter(drawsWeight).map((h) => names.get(h.holdingId) ?? 'a holding');
    if (users.length === 0) continue;
    lines.push(`${sch(a.scheme)} (${a.pcls}): used by ${users.join(', ')} (the look-through's source for it: the uploaded statement).${a.key !== a.scheme || (m.sameName ?? []).includes(a.scheme) ? ` ${SAME_NAME_TEXT}` : ''}`);
  }
  if (lines.length === 0) lines.push(m.added.length ? 'No holding of this review uses an uploaded scheme.' : 'No scheme of the statement could be added to the look-through.');
  return { id: 'use', heading, lines };
}

/** W-188: the holdings that draw their debt look-through from each instrument of the bonds file (provider "bonds-upload", by
 * its key, the instrument's name), by name as the review shows them. */
function bondUsers(ctx: ClientSlotContext): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!ctx.lookthrough) return out;
  const names = new Map(ctx.holdings.map((h) => [h.id as string, safe(h.instrumentName)]));
  for (const h of ctx.lookthrough.holdings) {
    if (h.provider !== 'bonds-upload' || h.sourceKey === null || !drawsWeight(h)) continue;
    const list = out.get(h.sourceKey) ?? [];
    list.push(names.get(h.holdingId) ?? 'a holding');
    out.set(h.sourceKey, list);
  }
  return out;
}

/** W-190 (D221 item 5): scheme by scheme, in the file's order: which embedded fund it stands in for, or added, or not used and
 * why; with the holdings that use it; then the rule. */
function debtUseLines(b: LoadedBonds, m: ClientUploadsMeta, users: ReadonlyMap<string, readonly string[]>): string[] {
  const notUsed = new Map(m.notAdded.filter((n) => n.from === 'bonds').map((n) => [n.scheme, n.reason]));
  const replaced = new Map<string, string[]>();
  for (const x of m.debtReplaced ?? []) replaced.set(x.scheme, [...(replaced.get(x.scheme) ?? []), x.key]);
  const added = new Set(m.debtAdded ?? []);
  const lines = Object.keys(b.records).map((k) => {
    const why = notUsed.get(k);
    if (why !== undefined) return `${sch(k)}: ${sentence(why)}`;
    const keys = replaced.get(k) ?? (added.has(k) ? [k] : []);
    if (keys.length === 0) return `${sch(k)}: not used.`;
    const how = replaced.has(k)
      ? (keys.length === 1 && keys[0] === k ? 'stands in for the embedded record of the same name' : `stands in for the embedded ${keys.length > 1 ? 'records' : 'record'} of ${keys.map(sch).join(' and ')}`)
      : 'added under its own name, as no embedded fund has this name';
    const who = [...new Set(keys.flatMap((key) => users.get(key) ?? []))];
    return `${sch(k)}: ${how}; ${who.length ? `used by ${who.join(', ')}.` : 'no holding of this review uses it.'}`;
  });
  // D226 F4: a fund the file gives in more than one row
  for (const c of m.debtChoices ?? []) {
    lines.push(`${c.rows.map(sch).join(' and ')} are one fund once the plan words are set aside${c.differ ? ', with different figures: the row of the same plan serves each holding, else the first row' : ', with the same figures'}.`);
  }
  return [...lines, DEBT_FILE_RULE_TEXT];
}

function bondsNotes(b: LoadedBonds, ctx: ClientSlotContext, users: ReadonlyMap<string, readonly string[]>): ClientNoteList[] {
  const r = b.report;
  const read = r.layout === 'simple'
    ? `${plural(r.recordsRead, 'instrument', 'instruments')} read, ${plural(r.rowsRead ?? 0, 'row', 'rows')} used, from the sheet ${q(b.sheet)} (the simple bonds layout).`
    : `${plural(r.recordsRead, 'scheme', 'schemes')} read from the sheet ${q(b.sheet)} (the vendor Debt Analytics layout; that reader does not count rows).`;
  const lines = [read, ...skippedLines<BondSkipReason>(r.rowsSkipped, BOND_SKIP_TEXT)];
  if (r.blankAllocationRead100 > 0) lines.push(`${plural(r.blankAllocationRead100, 'instrument', 'instruments')} with a single row and a blank % Allocation read as 100.`);
  const notes: ClientNoteList[] = [{ id: 'counts', heading: 'Read', lines }];
  if (r.nearNames.length) notes.push({ id: 'near-names', heading: 'Spellings that may be one instrument (reported, never joined)', lines: r.nearNames.map((g) => g.map(q).join(', ')) });
  notes.push({ id: 'use', heading: 'Used in the look-through', lines: bondUseLines(b, ctx, users) });
  return notes;
}

/** W-188 (D215): instrument by instrument, in the file's order: used by which holding, or not used and why; then the rule. */
function bondUseLines(b: LoadedBonds, ctx: ClientSlotContext, users: ReadonlyMap<string, readonly string[]>): string[] {
  const m = ctx.merge;
  if (!m && ctx.mergeError) return [`The upload could not be used: the look-through could not take it (${safe(ctx.mergeError)}).`];
  if (!m) return ['The page carries no look-through data, so the file is not used.'];
  if (!ctx.lookthrough) return [ctx.lookthroughError ? `The look-through could not be computed (${safe(ctx.lookthroughError)}), so no holding uses the file.` : 'The look-through is not computed, so no holding uses the file.'];
  if (b.report.layout === 'vendor') return debtUseLines(b, m, users);
  const twice = new Set(m.notAdded.filter((n) => n.from === 'bonds').map((n) => n.scheme));
  const lines = Object.keys(b.records).map((k) => {
    const who = users.get(k) ?? [];
    const w = b.records[k]!.weight ?? Number.NaN;
    const total = b.report.layout === 'simple' && Number.isFinite(w) && w > 0 && w < 1e21 && Math.abs(w - 100) > 1e-9 && Math.abs(w - 1) > 1e-9 ? ` ${bondTotalLine(w)}` : '';
    if (twice.has(k)) return `${sch(k)}: ${BOND_TWICE_LINE}`;
    if (who.length === 0) return `${sch(k)}: ${BOND_NOT_HELD_TEXT}`;
    return `${sch(k)}: used by ${who.join(', ')}.${total}`;
  });
  return [...lines, BONDS_RULE_TEXT];
}
