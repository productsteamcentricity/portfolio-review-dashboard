// CR-0069 (W-297; U-71): the capital gains report's slot of section 1: its words and state, and what the read found in
// plain words: the sales, the investors, the financial years covered, what was left out and why, whether the rows agree with
// the report's own totals, and the question about repeated rows of a sale (design docs/new-build/capital-gains-upload.md §6,
// §7, §12). The slot follows the transactions file's (views/returns.ts irrSlotView): one set of stages, chips and reasons.
// The reader (ingest/capital-gains.ts) says "statement"; the screen says "report", the word on the slot. Pure: no browser
// global; nothing here computes a figure (the reader's sums and engine/tax/sales-check.ts's sales are presented).

import type { UploadStage } from '../model/source.ts';
import type { Severity } from '../model/validation.ts';
import type { DayNumber } from '../model/value.ts';
import type { LoadedCgFile } from '../ingest/load-cg.ts';
import type { CgImport, CgRepeatAnswer, CgRepeatEvent } from '../ingest/capital-gains.ts';
import type { RepeatEvidence } from '../engine/tax/repeat-evidence.ts';
import { reportSales, reportYears } from '../engine/tax/sales-check.ts';
import { formatDay } from '../engine/dates.ts';
import { formatIndian, plainText, plural } from './format.ts';

export const CG_SLOT_TITLE = 'Capital gains report (optional)';
export const CG_SLOT_HELP = 'For the tax of the year, and to check the year\u2019s sales against the transactions file. Read in this browser only; a PAN in it is removed as it is read and never kept. Picking another base file clears it.';
export const CG_WAITING = 'Accept a base file first: the report is read against its investors.';

/** The reader's words as the screen says them: the "capital-gains statement" is the capital gains report. */
export function reportWords(message: string): string {
  return plainText(message).replace(/\bcapital-gains statement\b/g, 'capital gains report').replace(/\bCapital-gains statement\b/g, 'Capital gains report')
    .replace(/\bstatement\b/g, 'report').replace(/\bStatement\b/g, 'Report');
}

const lowerFirst = (s: string): string => (/^[A-Z][a-z ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const withStop = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);
/** "a", "a and b", "a, b and c". */
export const listText = (items: readonly string[]): string => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

// ---------------------------------------------------------------------------------------------------------------
// The slot

/** What the slot reads of the store's state (ui/cg-state.ts CgState). */
export type CgSlotInput = { stage: UploadStage | null; loaded: LoadedCgFile | null; error: { kind: string; message: string } | null };

export type CgSlotVM = {
  disabled: boolean;
  disabledReason: string | null;
  tone: 'ok' | 'warn' | 'crit' | 'idle';
  chip: string;
  /** Why a file the reader read cannot be accepted; null when it can. */
  refusal: string | null;
  canAccept: boolean;
  acceptReason: string;
  stage: UploadStage | null;
};

/** A Blocking result of the reader (no header, a column twice, no sale), as a refusal; null when there is none. */
export function cgRefusal(loaded: LoadedCgFile): string | null {
  const b = loaded.cg.issues.find((i) => i.severity === 'Blocking' && i.status === 'open');
  return b ? `Refused: ${withStop(lowerFirst(reportWords(b.message)))}` : null;
}

/** True when the report on screen may be accepted: a base file accepted, the file read, not refused, not yet accepted. */
export function canAcceptCg(u: CgSlotInput, baseAccepted: boolean): boolean {
  return baseAccepted && u.loaded !== null && u.error === null && u.stage !== 'review' && cgRefusal(u.loaded) === null;
}

/** The words and state of the slot. */
export function cgSlotView(u: CgSlotInput, baseAccepted: boolean): CgSlotVM {
  const refusal = u.loaded !== null && u.error === null ? cgRefusal(u.loaded) : null;
  const accepted = u.stage === 'review' && u.loaded !== null && u.error === null;
  let tone: CgSlotVM['tone'] = 'idle';
  let chip = 'No file';
  let acceptReason = 'Choose a capital gains report first.';
  if (!baseAccepted) {
    chip = 'Waiting for the base file';
    acceptReason = CG_WAITING;
  } else if (u.error && u.error.kind === 'review-failed') {
    tone = 'crit'; chip = 'Not read';
    acceptReason = 'The file could not be read: choose another capital gains report.';
  } else if (u.error || refusal !== null) {
    tone = 'crit'; chip = 'Refused';
    acceptReason = 'The file was refused: choose another capital gains report.';
  } else if (accepted) {
    tone = 'ok'; chip = 'Accepted';
    acceptReason = 'Accepted: section 7 shows the year\u2019s realised gains and the check of its sales.';
  } else if (u.loaded) {
    tone = 'warn'; chip = 'Read, waiting for Accept';
    acceptReason = 'Check what was read, then accept the report to use it in section 7.';
  }
  let stage: UploadStage | null = u.stage;
  if (u.stage === 'validate') stage = u.error !== null || refusal !== null ? 'validate' : 'preview';
  return { disabled: !baseAccepted, disabledReason: baseAccepted ? null : CG_WAITING, tone, chip, refusal, canAccept: canAcceptCg(u, baseAccepted), acceptReason, stage };
}

// ---------------------------------------------------------------------------------------------------------------
// What the read found

/** The question about the repeated rows of one sale, with the units evidence and the analyst's answer. */
export type CgQuestionVM = {
  eventId: string;
  /** "Sample Large Cap Fund, Client A, sold on 12 Aug 2026". */
  title: string;
  text: string;
  /** The units evidence (engine/tax/repeat-evidence.ts): what the other two files show; a suggestion is never an answer. */
  evidence: string | null;
  answer: CgRepeatAnswer | null;
};

export type CgImportVM = {
  /** "Read: 64 sales in 112 rows, for 2 investors, in FY 2025-26 and Tax year 2026-27." */
  lead: string;
  investors: string[];
  years: string[];
  leftOut: string[];
  /** Whether the rows agree with the report's own totals row. */
  totals: { text: string; tone: 'ok' | 'warn' | 'none' };
  /** One line about sales after the review's date; null when there is none. */
  later: string | null;
  questions: CgQuestionVM[];
  /** The number of questions not answered. */
  open: number;
  /** The reader's other High and Warning results. */
  issues: Array<{ id: string; severity: Severity; message: string }>;
};

/** Said in their own lines above the notes, so the notes do not say them again. */
const SAID = new Set(['capital-gains.repeats-question', 'capital-gains.totals-mismatch', 'capital-gains.row-without-sale-date']);
/** So is an investor who is not of the review, in the investor's own line; a report with none of the review's investors, and a
 * name that fits two of them, are still notes. */
const saidOfInvestors = (i: { ruleId: string; severity: Severity; message: string }): boolean => i.ruleId === 'capital-gains.clients-unmatched' && i.severity === 'Warning' && !i.message.includes('letter case');

const rowsText = (rows: readonly number[]): string => (rows.length === 1 ? `row ${rows[0]}` : `rows ${listText(rows.map(String))}`);

function leftOutOf(cg: CgImport): string[] {
  const out: string[] = [];
  const noDate = cg.excludedRows.filter((e) => e.reason === 'no-sale-date').map((e) => e.at.row);
  const sub = cg.excludedRows.filter((e) => e.reason === 'subtotal').map((e) => e.at.row);
  if (noDate.length) out.push(`${plural(noDate.length, 'row holds', 'rows hold')} amounts but no sale date (${rowsText(noDate)}): not a sale that can be placed in a year.`);
  if (sub.length) out.push(`${plural(sub.length, 'row is a subtotal', 'rows are subtotals')} (${rowsText(sub)}).`);
  const n = (r: string): number => cg.skippedRows.filter((s) => s.reason === r).length;
  const small = [
    n('blank-row') ? plural(n('blank-row'), 'blank row', 'blank rows') : '',
    n('repeated-header') ? plural(n('repeated-header'), 'repeated header row', 'repeated header rows') : '',
    n('no-amounts') ? plural(n('no-amounts'), 'row without an amount', 'rows without an amount') : '',
    cg.footerRows ? 'the text below the last sale' : '',
  ].filter((x) => x !== '');
  if (small.length) out.push(upperFirst(`${listText(small)}.`));
  const once = cg.events.filter((e) => e.answer === 'once').reduce((a, e) => a + e.extraLots.length, 0);
  if (once) out.push(`${plural(once, 'repeated row', 'repeated rows')}, as you count ${once === 1 ? 'it' : 'them'} once.`);
  if (cg.ignoredColumns.length) out.push(`${plural(cg.ignoredColumns.length, 'column', 'columns')} the app does not read: ${listText(cg.ignoredColumns.map((c) => `"${plainText(c)}"`))}.`);
  if (cg.pan.tags + cg.pan.tokens + cg.pan.footerTokens > 0) out.push('The PAN of each investor: removed as the file was read, and not kept.');
  return out;
}

function totalsOf(cg: CgImport): CgImportVM['totals'] {
  if (cg.totalsRow === null) return { text: 'The report has no totals row, so its rows cannot be checked against its own total.', tone: 'none' };
  /** The totals by the report's own headings, without the currency mark. */
  const head = (x: CgImport['reconciliation'][number]): string => `"${plainText(x.header).replace(/\s*\((?:\u20b9|Rs\.?|INR)\)\s*$/i, '')}"`;
  /** A column of nothing but zeros is no check: it is named only when every column is one. */
  const names = (xs: CgImport['reconciliation']): string => { const told = xs.filter((x) => x.lotSum !== 0 || (x.total ?? 0) !== 0); return listText((told.length ? told : xs).map(head)); };
  const bad = cg.reconciliation.filter((x) => x.outcome === 'mismatch');
  const ok = cg.reconciliation.filter((x) => x.outcome === 'reconciled');
  if (bad.length === 0) {
    return ok.length === 0
      ? { text: `The totals row of the report (row ${cg.totalsRow}) holds no total to check the rows against.`, tone: 'none' }
      : { text: `The rows agree with the report\u2019s own totals (row ${cg.totalsRow}) in ${names(ok)}.`, tone: 'ok' };
  }
  const each = bad.map((x) => `${head(x)}: the rows add up to Rs ${formatIndian(x.lotSum, 2)}, the report\u2019s total is Rs ${formatIndian(x.total ?? 0, 2)}, a difference of Rs ${formatIndian(Math.abs(x.lotSum - (x.total ?? 0)), 2)}`);
  return { text: `The rows do not add up to the report\u2019s own totals (row ${cg.totalsRow}). ${each.join('; ')}.${ok.length ? ` They agree in ${names(ok)}.` : ''}`, tone: 'warn' };
}

/** That the rows do not add up to the report's own totals, for section 7 and the workbook, where its figures are used; null
 * where they do, and where the report states no total. */
export function totalsWarning(cg: CgImport): string | null {
  const t = totalsOf(cg);
  return t.tone === 'warn' ? `${t.text} The figures here are those of the rows.` : null;
}

function questionOf(cg: CgImport, e: CgRepeatEvent, evidence: ReadonlyMap<string, RepeatEvidence>, who: (id: CgImport['lots'][number]['clientId']) => string): CgQuestionVM {
  const first = cg.lots[e.lots[0]!]!;
  const repeats = `${plural(e.extraLots.length, 'row repeats an earlier row exactly', 'rows repeat an earlier row exactly')}`;
  return {
    eventId: e.id,
    title: `${plainText(first.schemeLabel)}, ${who(first.clientId)}, sold on ${formatDay(first.saleDate)}`,
    text: `The report writes this sale in ${plural(e.lots.length, 'row', 'rows')}; ${repeats}${e.wholly ? ' (the whole sale is written more than once)' : ''}. Count every row as stated, or each repeated row once?`,
    evidence: evidence.has(e.id) ? reportWords(evidence.get(e.id)!.text) : null,
    answer: e.answer,
  };
}

export type CgImportContext = {
  /** The day the review's tax runs to (views/tax-vm.ts taxAsOnOf); null without one. */
  asOnDay: DayNumber | null;
  /** The units evidence of the repeated sales (engine/tax/repeat-evidence.ts), when both other files are read. */
  evidence?: readonly RepeatEvidence[];
};

/** What the read found, in plain words. */
export function buildCgImportVM(loaded: LoadedCgFile, ctx: CgImportContext): CgImportVM {
  const cg = loaded.cg;
  const sales = reportSales(cg);
  const years = reportYears(sales);
  const nameOf = new Map(cg.persons.map((p) => [p.clientId, plainText(p.label)]));
  const who = (id: CgImport['lots'][number]['clientId']): string => (id === null ? 'an investor the report does not name' : nameOf.get(id) ?? 'an investor');
  const by = cg.persons.map((p) => ({ p, n: sales.filter((s) => s.clientId === p.clientId).length })).sort((a, b) => Number(b.p.inReview) - Number(a.p.inReview) || b.n - a.n);
  const nobody = sales.filter((s) => s.clientId === null).length;
  const outside = by.filter((x) => !x.p.inReview).length;
  const later = ctx.asOnDay === null ? 0 : sales.filter((s) => s.day > ctx.asOnDay!).length;
  const evidence = new Map((ctx.evidence ?? []).map((e) => [e.eventId, e]));
  return {
    lead: sales.length === 0 ? 'No sale was read.'
      : `Read: ${plural(sales.length, 'sale', 'sales')} in ${plural(cg.lots.length, 'row', 'rows')}, for ${plural(by.length + (nobody ? 1 : 0), 'investor', 'investors')}, in ${listText([...years].reverse().map((y) => y.label))}.`,
    investors: [
      ...by.map((x) => `${plainText(x.p.label)}: ${plural(x.n, 'sale', 'sales')}${x.p.inReview ? '' : '; not an investor of this review, shown apart and never added to the family'}.`),
      ...(nobody ? [`${plural(nobody, 'sale names', 'sales name')} no investor.`] : []),
      ...(outside ? ['If an investor here is one of the review under another spelling, give the investor that name under Review inputs and load the report again.'] : []),
    ],
    years: years.map((y) => `${y.label}: ${plural(y.sales, 'sale', 'sales')}.`),
    leftOut: leftOutOf(cg),
    totals: totalsOf(cg),
    later: later === 0 ? null : `${plural(later, 'sale is', 'sales are')} dated after ${formatDay(ctx.asOnDay!)}, the date of this review, and ${later === 1 ? 'is' : 'are'} left out of every figure.`,
    questions: cg.events.map((e) => questionOf(cg, e, evidence, who)),
    open: cg.questions.length,
    issues: (['High', 'Warning'] as const).flatMap((sev) => cg.issues.filter((i) => i.severity === sev && !SAID.has(i.ruleId) && !saidOfInvestors(i))
      .map((i) => ({ id: i.id, severity: i.severity, message: reportWords(i.message) }))),
  };
}
