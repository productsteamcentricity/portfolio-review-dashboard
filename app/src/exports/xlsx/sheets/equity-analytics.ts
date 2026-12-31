// Equity Analytics (architecture §14 sheet 7; parity row E-81, KI-085; plan M4c, A32): the equity look-through of the
// FAMILY scope as one table. Written only when the workbook input carries the look-through (WorkbookInput.lookthrough).
//
// Every number is the engine's field (model/lookthrough.ts EquityLookthrough), passed as it is: no sum, share, rounding,
// re-basing or unit change is made here (money is Crore, whatever the display unit of the overview sheets). Each series
// is written with ALL its engine lines (`lines`, the full detail), never the screen's folded `shown` list, in the engine's
// order; no total row, since a series carries no total of its own (the block's exposure is its own row). A missing figure
// is a blank cell, its status in Status and its reason in Note. Where the screen has a sentence for the same fact (a default
// mark, a note beside a figure), the sentence is the screen's: imported from views/lookthrough.ts, or read from the
// view-model of the same scope (equityVM) for the notes it builds beside a figure.
//
// Scope: W-118b2 (D19, D24: the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn them): the
// scope picked on the page (its I-45 key, scopeOf); the family scope by default, with its sheet unchanged.
//
// Columns: Block | Name | Kind | Crore | Share (%) | Share Of | Value | Unit | As On | Status | Note. "Share Of" names the
// basis of the row's share (one basis per row); "Value" holds a figure that is no Crore and no share (a count, a ratio, a
// yield, years), and "Unit" says which.

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import type { DayNumber, Value } from '../../../model/value.ts';
import type { LookthroughExclusion, LookthroughProvider, LookthroughSeries, ReviewLookthrough, ScopeLookthrough } from '../../../model/lookthrough.ts';
import type { Figure, Note } from '../../../views/lookthrough-vm.ts';
import { numCell, strCell, statusOf } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import { STATUS } from '../../../model/status.ts';
import { dayToExcelSerial } from '../../../engine/dates.ts';
import { contributorItems, UPLOAD_NOTE_ROW, uploadNotes, type UploadItem } from '../../upload-marks.ts';
import { R_C15_NONE, R_LT_SCOPE } from '../../../views/deck-picker-vm.ts';
import { equityVM, LT_ARBITRAGE, LT_DATED_PROVIDERS, LT_NOT_RANKED_RULED, LT_NOT_RANKED_RULED_MORE, LT_NOTES, LT_POSITIONS_LABEL, topThreeLabel } from '../../../views/lookthrough.ts';
import { noteWords } from '../../../views/note-mark.ts';

/** The store's look-through state (ui/store.ts LookthroughState): the engine's result, or null with the error when it failed;
 * W-55b (V-53 F2): with the MF Monitor's own date, as the screen reads it (s4-analytics mfMonitorAsOn), for the yield and the
 * duration; absent: the Debt Analytics sheet says the date is not passed to the workbook. */
export type LookthroughExport = { result: ReviewLookthrough | null; error: string | null; mfAsOn?: Value<DayNumber> };

/** W-55b (V-53 F1): the scope a sheet shows, printed at the family scope only (see SCOPE_NOTE_PICKED for any other). W-126, D47 (a)
 * (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the old second sentence ("Showing the
 * family only is a default, not yet confirmed by the owner.") became untrue when the workbook began to follow the scope (D19). */
export const SCOPE_NOTE = 'This sheet shows the family scope (every client together), the scope picked on screen when the workbook was made.';

/** W-118b2, D36 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the note of a sheet
 * made at a client or adviser scope (D19: the workbook follows the scope picked on the page). */
export const SCOPE_NOTE_PICKED = 'This sheet shows the scope picked on screen when the workbook was made.';

/** W-126 fix 1, D51 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): what an adviser's
 * scope holds, printed at an adviser scope only, once on the Read Me (under the Scope row) and once on the scoped Portfolio Overview
 * (under its scope note). The screen prints no sentence saying this (searched: scope picker, overview, look-through). */
export const ADVISER_SCOPE_NOTE = 'This scope holds the holdings that name this adviser as distributor in the base file; a holding that '
  + "names no distributor is in no adviser's scope.";

/** The scope note of a sheet: SCOPE_NOTE at the family scope, SCOPE_NOTE_PICKED at any other. */
export function scopeNoteOf(scope: ScopeLookthrough | string): string {
  const family = typeof scope === 'string' ? scope === FAMILY_SCOPE_KEY : scope.basis.scope.kind === 'family';
  return family ? SCOPE_NOTE : SCOPE_NOTE_PICKED;
}

/** The I-45 key of the family scope (the store's default `scopeKey`). */
export const FAMILY_SCOPE_KEY = 'family';

/** W-118b2 (ticket check 10, W-118b2 amendment 10): at a client or adviser scope with nothing of the sheet's kind (the deck's own
 * test for slides C-15 and C-16: no positive exposure or no line to show), one Note row under the scope row with the deck's reason
 * (R_C15_NONE, R_C16_NONE); the rows below stay as the engine gives them (a missing figure blank with its status). None at the
 * family (its sheet as before). */
export function noneLine(scope: ScopeLookthrough, reason: string, exposure: Value<number>, shown: number): LtLine[] {
  if (scope.basis.scope.kind === 'family') return [];
  const positive = exposure.kind === 'value' && exposure.v > 0;
  return positive && shown > 0 ? [] : [{ block: 'Scope', name: scope.basis.label, kind: 'Note', notes: [sentence(reason)] }];
}

/** The Note row at the top of each look-through sheet: the scope's own name (ScopeBasis.label, "Family") and its scope note. */
export function scopeLine(scope: ScopeLookthrough): LtLine {
  return { block: 'Scope', name: scope.basis.label, kind: 'Note', notes: [scopeNoteOf(scope)] };
}

/** W-55b (V-53 F3): the engine's observation figures this sheet leaves out (the screen does not show them). */
export const LEFT_OUT_NOTE = 'The two largest sectors together (a figure of the observations, not shown on the screen) are not in this sheet.';

/** CR-0058: why a line of the companies is none of the largest (engine/lookthrough/figures.ts notRankedWhy). */
export const NOT_A_COMPANY = 'A line that names no company, or of 0 or below, is not counted among the largest.';

export const LT_SHEET_HEADERS = {
  block: 'Block', name: 'Name', kind: 'Kind', cr: 'Crore', pct: 'Share (%)', shareOf: 'Share Of', value: 'Value', unit: 'Unit',
  asOn: 'As On', status: 'Status', note: 'Note',
} as const;
type Col = keyof typeof LT_SHEET_HEADERS;
const COLS: readonly Col[] = ['block', 'name', 'kind', 'cr', 'pct', 'shareOf', 'value', 'unit', 'asOn', 'status', 'note'];

const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const NUM: StyleSpec = { fmt: 'money', align: 'right' };
const DATE: StyleSpec = { fmt: 'date', align: 'right' };
const GENERAL: StyleSpec = { fmt: 'general', align: 'right' };

/** One row of an analytics sheet: every number a Value of the engine (or a plain engine number), never computed here. */
export type LtLine = {
  block: string;
  name: string;
  kind?: string;
  cr?: Value<number>;
  pct?: Value<number>;
  shareOf?: string;
  value?: Value<number> | number;
  unit?: string;
  asOn?: Value<DayNumber>;
  /** Statuses beyond those of the row's own values (a share of a part looked through: PARTIAL COVERAGE). */
  status?: readonly string[];
  notes?: readonly string[];
};

const cap = (s: string): string => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const sentence = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);

function lineCells(l: LtLine): CellSpec[] {
  const vals: Array<Value<number>> = [l.cr, l.pct, typeof l.value === 'number' ? undefined : l.value].filter((x): x is Value<number> => x !== undefined);
  const statuses: string[] = [];
  const notes: string[] = [];
  for (const x of vals) {
    const s = statusOf(x);
    if (s !== null && !statuses.includes(s)) statuses.push(s);
    if (x.kind === 'missing') {
      const why = sentence(cap(x.reason));
      if (!notes.includes(why)) notes.push(why);
    }
  }
  for (const s of l.status ?? []) if (!statuses.includes(s)) statuses.push(s);
  for (const n of (l.notes ?? []).map(noteWords)) if (n !== '' && !notes.includes(n)) notes.push(n);
  const v = (x: Value<number> | undefined, style: StyleSpec): CellSpec => (x && x.kind === 'value' ? numCell(x.v, style) : null);
  const row: Partial<Record<Col, CellSpec>> = {
    block: strCell(l.block), name: strCell(l.name), kind: l.kind ? strCell(l.kind) : null,
    cr: v(l.cr, NUM), pct: v(l.pct, PCT), shareOf: l.shareOf ? strCell(l.shareOf) : null,
    value: typeof l.value === 'number' ? numCell(l.value, GENERAL) : v(l.value, GENERAL), unit: l.unit ? strCell(l.unit) : null,
    asOn: l.asOn && l.asOn.kind === 'value' ? numCell(dayToExcelSerial(l.asOn.v), DATE) : null,
    status: statuses.length ? strCell(statuses.join('; ')) : null,
    note: notes.length ? strCell(notes.join(' ')) : null,
  };
  return COLS.map((c) => row[c] ?? null);
}

/** An analytics sheet of LtLine rows. */
export function ltSheet(name: string, lines: readonly LtLine[]): SheetSpec {
  return {
    name,
    columns: [
      { header: LT_SHEET_HEADERS.block, key: 'block', width: 20 },
      { header: LT_SHEET_HEADERS.name, key: 'name', width: 46 },
      { header: LT_SHEET_HEADERS.kind, key: 'kind', width: 13 },
      { header: LT_SHEET_HEADERS.cr, key: 'cr', width: 12, style: NUM },
      { header: LT_SHEET_HEADERS.pct, key: 'pct', width: 10, style: PCT },
      { header: LT_SHEET_HEADERS.shareOf, key: 'shareOf', width: 34 },
      { header: LT_SHEET_HEADERS.value, key: 'value', width: 12, style: GENERAL },
      { header: LT_SHEET_HEADERS.unit, key: 'unit', width: 16 },
      { header: LT_SHEET_HEADERS.asOn, key: 'asOn', width: 12, style: DATE },
      { header: LT_SHEET_HEADERS.status, key: 'status', width: 30 },
      { header: LT_SHEET_HEADERS.note, key: 'note', width: 70 },
    ],
    rows: lines.map(lineCells),
    freeze: { rows: 1, cols: 0 },
    filter: true,
    conditional: [{ kind: 'negative-red', columns: ['cr', 'pct'] }],
  };
}

/** The family scope, or the one Note row that says why there is none (never an empty sheet, never zeros). */
export function familyScopeOf(lt: LookthroughExport, what: string): { scope: ScopeLookthrough } | { note: LtLine } {
  const scope = lt.result?.scopes.find((s) => s.basis.scope.kind === 'family') ?? null;
  if (scope) return { scope };
  const why = lt.error !== null ? `The look-through could not be computed: ${lt.error}`
    : lt.result === null ? 'This page carries no look-through data, so there is no look-through to write'
      : 'The look-through has no family scope';
  return { note: { block: what, name: `${what}: not computed`, kind: 'Note', status: [STATUS.NOT_AVAILABLE], notes: [sentence(why)] } };
}

/**
 * W-118b2 (D19; ticket check 10, W-118b2 amendment 1): the scope a sheet shows, by its I-45 key, or the one Note row that says
 * why there is none. The family key is familyScopeOf (its words and bytes unchanged). Any other key is looked up by its own
 * key and NEVER falls back to another scope (the family, scopes[0]): a key the look-through lacks gives the deck's words for it
 * (R_LT_SCOPE, deck-picker-vm.ts).
 */
export function scopeOf(lt: LookthroughExport, key: string, what: string): { scope: ScopeLookthrough } | { note: LtLine } {
  if (key === FAMILY_SCOPE_KEY) return familyScopeOf(lt, what);
  const scope = lt.result?.scopes.find((s) => s.basis.key === key) ?? null;
  if (scope) return { scope };
  const why = lt.error !== null ? `The look-through could not be computed: ${lt.error}`
    : lt.result === null ? 'This page carries no look-through data, so there is no look-through to write'
      : R_LT_SCOPE;
  return { note: { block: what, name: `${what}: not computed`, kind: 'Note', status: [STATUS.NOT_AVAILABLE], notes: [sentence(why)] } };
}

/** The screen's notes beside a figure of the view-model (its own sentences), without the status marks, which the Status
 * column carries. */
export function vmNotes(f: Figure | undefined, notes: readonly Note[]): string[] {
  if (!f) return [];
  return f.notes.filter((id) => !id.startsWith('status-')).map((id) => notes.find((n) => n.id === id)?.text ?? '').filter((t) => t !== '');
}

/** Each line of a series, all of them (the full detail), in the engine's order. */
export function seriesLines(block: string, s: LookthroughSeries, shareOf: string, extra: (key: string) => { status?: string[]; notes?: string[] } = () => ({})): LtLine[] {
  return s.lines.map((l) => {
    const x = extra(l.key);
    const neg = l.kind === 'not-itemised' && l.pct.kind === 'value' && l.pct.v < 0 ? [LT_NOTES.negativeRest] : [];
    return { block, name: l.label, kind: l.kind, cr: l.cr, pct: l.pct, shareOf, ...(x.status ? { status: x.status } : {}), notes: [...neg, ...(x.notes ?? [])] };
  });
}

/** Each excluded holding as a Note row: its reason code and the engine's reason. */
export function exclusionLines(xs: readonly LookthroughExclusion[], label: (id: string) => string): LtLine[] {
  return xs.map((x) => ({ block: 'Excluded holding', name: label(x.holdingId), kind: 'Note', cr: x.cmv, notes: [`${x.code}: ${sentence(x.reason)}`] }));
}

/** The coverage block: what is looked through, of what, and the share (a ratio of the engine, 0 to 1). */
export function coverageLines(c: ScopeLookthrough['equity']['coverage'], extra: readonly string[] = []): LtLine[] {
  const by = [...(c.by === 'holdings' ? ['The share is by number of holdings, not by market value: a holding that belongs to the sleeve has a negative value.'] : []), ...extra];
  return [
    { block: 'Coverage', name: 'Market value looked through', cr: c.coveredCr },
    { block: 'Coverage', name: 'Market value that belongs to the look-through', cr: c.eligibleCr },
    { block: 'Coverage', name: 'Coverage share', value: c.share, unit: 'ratio (0 to 1)', notes: by },
    { block: 'Coverage', name: 'Holdings looked through', value: c.included, unit: 'count' },
    { block: 'Coverage', name: 'Holdings left out', value: c.excluded, unit: 'count' },
  ];
}

/** W-74: the Note row under the sheet's basis notes that names the holdings read from an uploaded statement and says section
 * 4's sentence on their dates; none when no holding of the sheet is (the sheet is then as before). */
export function uploadNoteLines(block: string, where: 'sheet' | 'overlapSheet', items: readonly UploadItem[]): LtLine[] {
  const notes = uploadNotes(where, items);
  return notes.length === 0 ? [] : [{ block, name: UPLOAD_NOTE_ROW, kind: 'Note', notes }];
}

/** W-74: each holding included, its mark (section 4's words) in its Note where the record is the uploaded statement. The Note
 * column, not the As On column (a date column), is a DEFAULT AWAITING THE OWNER. */
export function contributorLines(cs: ScopeLookthrough['equity']['contributors'], label: (id: string) => string, shareOf: string): LtLine[] {
  const marks = new Map(contributorItems(cs, label).map((m) => [m.ids[0], m.mark]));
  return cs.map((c): LtLine => {
    const mark = marks.get(c.holdingId);
    return { block: 'Holding included', name: label(c.holdingId), cr: c.cr, pct: c.pct, shareOf, asOn: c.asOn, ...(mark !== undefined ? { notes: [mark] } : {}) };
  });
}

/**
 * W-106 (KI-425; AC-03 "with its as-on date"): the one date of the scope's equity look-through, when EVERY contributor has a
 * date and they are all the same day (the day the Exposure row's note and each "Holding included" row's As On state); else
 * undefined, and the As On cell stays blank (the dates are in the Exposure note). Never a date chosen among several. The rule
 * is the Moderator's default (ticket check 8, W-106 amendment 5).
 * W-114 (W-106 reviews, financial F1 and code F1): a contributor counts as dated only when its provider is one the Exposure
 * note dates (LT_DATED_PROVIDERS, the set the note's heading itself filters by): a date of any other provider (the hybrid
 * analytics, say) leaves the cell blank, as the note beside it says that data records no date.
 */
export function commonAsOn(cs: ScopeLookthrough['equity']['contributors']): Value<DayNumber> | undefined {
  const first = cs[0]?.asOn;
  if (first === undefined || first.kind !== 'value') return undefined;
  return cs.every((c) => LT_DATED_PROVIDERS.has(c.provider) && c.asOn.kind === 'value' && c.asOn.v === first.v) ? first : undefined;
}

/** W-114, D38 (the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it)): the Exposure note
 * says what the As On column dates. Printed only where it is true: see asOnNoteApplies. */
export const LT_AS_ON_NOTE = '"As On" is the date of the look-through data, not of the market values.';

/** The one provider of LT_DATED_PROVIDERS whose date is the look-through data's own data date (the equity analytics); the
 * other (the uploaded statement) carries a date that stands in for the statement (typed, the base file's Valuation Date or the
 * review's as-on date). */
const DATA_DATE_PROVIDER: LookthroughProvider = 'equity-vendor';
if (!LT_DATED_PROVIDERS.has(DATA_DATE_PROVIDER)) throw new Error('equity-analytics: the data-date provider is not a dated provider');

/**
 * W-114 fix 1, D38 CORRECTED (the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it); the
 * financial review's F3): LT_AS_ON_NOTE is printed only when the Market cap and Sector rows carry a date (commonAsOn) AND every
 * contributor is read from the equity analytics, so the date is the look-through data's own. A contributor read from an
 * uploaded statement (its date stands in for the statement), any undated contributor, differing dates or no contributor: not
 * printed. Decided from each contributor's provider, never from the note's text.
 */
export function asOnNoteApplies(cs: ScopeLookthrough['equity']['contributors']): boolean {
  return commonAsOn(cs) !== undefined && cs.every((c) => c.provider === DATA_DATE_PROVIDER);
}

export function equityAnalyticsSheet(lt: LookthroughExport, label: (id: string) => string, scopeKey: string = FAMILY_SCOPE_KEY): SheetSpec {
  const got = scopeOf(lt, scopeKey, 'Equity look-through'); // W-118b2: the scope picked on the page
  if ('note' in got) return ltSheet(SHEETS.equityAnalytics, [got.note]);
  const scope = got.scope;
  const e = scope.equity;
  const vm = equityVM(scope, { unit: 'crore', holdingLabel: label });
  const effVM = (id: string): Figure[] => {
    const r = vm.effective.find((x) => x.key === `lt.equity.effective.${id}`);
    return r ? [r.cr, r.pct] : [];
  };
  const effNotes = (id: string): string[] => [...new Set(effVM(id).flatMap((f) => vmNotes(f, vm.notes)))];
  const scopeCmv = 'the scope\'s market value';
  /* a share of the part looked through carries the partial mark below whole coverage (which the screen marks) */
  const partial = e.coverage.share.kind === 'value' && e.coverage.share.v < 1 ? [STATUS.PARTIAL] : [];
  const mix = (): { status: string[]; notes: string[] } => ({ status: partial, notes: [] });
  const floored = scope.allocation.arbitrageFloor.holdingIds.length > 0;
  const asOn = commonAsOn(e.contributors);
  const noteText = (id: string): string => vm.notes.find((n) => n.id === id)?.text ?? '';
  /* CR-0076: the exposure is the gross equity and this cash; the words of the shares (vm.mix, the basis note) say the same */
  const cash = vm.arbitrage?.note ? scope.allocation.arbitrageCash : undefined;
  const dated = (ls: LtLine[]): LtLine[] => (asOn === undefined ? ls : ls.map((l) => ({ ...l, asOn })));

  const lines: LtLine[] = [
    { block: 'Exposure', name: 'Equity exposure', cr: e.exposure, notes: [sentence(vm.asOn), ...(asOnNoteApplies(e.contributors) ? [LT_AS_ON_NOTE] : []), noteText(vm.basisNote)] },
    ...uploadNoteLines('Exposure', 'sheet', contributorItems(e.contributors, label)), // W-74
    { block: 'Exposure', name: 'Effective equity, gross', cr: e.effective.gross.cr, pct: e.effective.gross.pctOfCmv, shareOf: scopeCmv, notes: effNotes('gross') },
    { block: 'Exposure', name: 'Hedged', cr: e.effective.hedged.cr, pct: e.effective.hedged.pctOfCmv, shareOf: scopeCmv, notes: effNotes('hedged') },
    { block: 'Exposure', name: 'Effective equity, net', cr: e.effective.net.cr, pct: e.effective.net.pctOfCmv, shareOf: scopeCmv, notes: effNotes('net') },
    ...(floored ? [{ block: 'Exposure', name: 'Effective equity, net before the floor of arbitrage schemes', cr: e.effective.netUnfloored.cr, pct: e.effective.netUnfloored.pctOfCmv, shareOf: scopeCmv, notes: effNotes('netUnfloored') }] : []),
    ...(cash ? [{ block: 'Exposure', name: LT_ARBITRAGE.cashRow, cr: cash.cr, pct: cash.pctOfCmv, shareOf: scopeCmv, notes: [vm.arbitrage!.note!] }] : []),
    ...(vm.arbitrage?.asHeld ? [{ block: 'Exposure', name: 'Arbitrage funds counted as held', kind: 'Note', notes: [vm.arbitrage.asHeld] }] : []),
    ...dated(seriesLines('Market cap', e.marketCap, vm.mix.shareOf, mix)), // W-106 (KI-425)
    ...dated(seriesLines('Sector', e.sectors, vm.mix.shareOf, mix)),
    {
      block: 'Top sectors', name: topThreeLabel(e.sectorTop3.n, e.sectorTop3.notRanked.length, e.sectorTop3.keys.map((k) => e.sectors.lines.find((l) => l.key === k)?.label ?? k)),
      pct: e.sectorTop3.pct, shareOf: vm.mix.shareOf,
      notes: [...new Set(e.sectorTop3.notRanked.map((x) => (x.why === 'catch-all' ? LT_NOT_RANKED_RULED : LT_NOT_RANKED_RULED_MORE[x.why])))],
    },
    ...seriesLines('Company', e.companies, vm.mix.shareOf, (key) => ({ ...mix(), notes: e.companyMarketCap[key] !== undefined ? [`Market cap: ${e.companyMarketCap[key]!}.`] : [] })),
    // CR-0058: the ten largest companies together (the engine's top10); of fewer lines, the name says how many
    {
      block: 'Top companies', name: e.top10.n === 0 ? 'Top companies (no company line is ranked)' : e.top10.n === 1 ? 'The one company line' : `The ${e.top10.n} largest companies together`,
      pct: e.top10.pct, shareOf: vm.mix.shareOf, notes: e.top10.notRanked.length > 0 ? [NOT_A_COMPANY] : [],
    },
    { block: 'Count', name: LT_POSITIONS_LABEL, value: e.positions.total, unit: 'count', notes: [noteText('lt-positions')] },
    { block: 'Count', name: 'Different companies', value: e.positions.unique, unit: 'count' },
    { block: 'Count', name: 'Different companies told apart by name only (no ISIN in the reference data)', value: e.positions.byName, unit: 'count' },
    /* W-55b (V-53 F3): the observation figures the screen does not show are said to be left out */
    { block: 'Top sectors', name: 'Not in this sheet', kind: 'Note', notes: [LEFT_OUT_NOTE] },
    /* W-55b (V-53 F4): the screen's sentence beside the mix tables (whole or partial coverage) */
    ...coverageLines(e.coverage, [vm.mix.text]),
    ...contributorLines(e.contributors, label, vm.contributorsShareOf), // W-74: the mark of an uploaded statement in Note
    ...exclusionLines(e.exclusions, label),
  ];
  return ltSheet(SHEETS.equityAnalytics, [scopeLine(scope), ...noneLine(scope, R_C15_NONE, e.exposure, e.marketCap.shown.length + e.sectors.shown.length + e.companies.shown.length), ...lines]);
}
