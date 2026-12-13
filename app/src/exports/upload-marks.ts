// W-74: the upload marks of the exports. Section 4 marks every holding whose look-through record is the analyst's uploaded
// client statement (the engine's provider 'soa-upload'): "uploaded statement, date not stated" where its date is shown (W-81:
// or "uploaded statement, <the date the analyst typed>"; W-95: or the base file's latest Valuation Date or the review's as-on
// date, each with its suffix), and one sentence on why (views/lookthrough.ts LT_UPLOAD_MARK,
// LT_UPLOAD_CELL_NO_DATE, uploadDatesText, uploadMarkOf). The
// workbook sheets and the slides that print a look-through figure carry the same words; this module only gathers which
// holdings or funds are marked and words the one line that names them. No sentence of section 4 is copied here.
//
// With no record from an uploaded statement every function returns nothing, so no sheet or slide changes.

import type { HoldingId } from '../model/ids.ts';
import type { LookthroughProvider, OverlapResult, ScopeLookthrough } from '../model/lookthrough.ts';
import type { DayNumber, Value } from '../model/value.ts';
import { LT_UPLOAD_DATES_TEXT_DECK_OF, LT_UPLOAD_MARK, uploadDatesText, uploadMarkOf } from '../views/lookthrough.ts';
import { formatIndian } from '../views/format.ts';
import { cutName } from '../ingest/soa-lookthrough.ts';
import type { Detail } from './pptx/components/C-15-analytics-equity.ts';

/** One marked holding (or fund): the holdings it stands for (a fund: each holding of it), its name as the review shows it
 * and section 4's mark. A line counts its items: holdings, or funds on the overlap sheet and matrix (W-74b). */
export type UploadItem = { ids: readonly string[]; label: string; mark: string; /** Printed before the cut name (C-17: "3. "). */ prefix?: string };

/** The marked items of a list of records (contributors or funds): those whose provider is the uploaded statement. */
export function uploadItems<T extends { provider: LookthroughProvider; asOn: Value<DayNumber> }>(xs: readonly T[], idOf: (x: T) => string, labelOf: (x: T) => string): UploadItem[] {
  const out: UploadItem[] = [];
  for (const x of xs) {
    const mark = uploadMarkOf(x.provider, x.asOn);
    if (mark !== undefined) out.push({ ids: [idOf(x)], label: labelOf(x), mark });
  }
  return out;
}

/** The marked funds of an overlap result, keyed by the engine's fund index. */
export function overlapUploadItems(o: Pick<OverlapResult, 'funds'>): Map<number, UploadItem> {
  return new Map(o.funds.flatMap((f) => {
    const mark = uploadMarkOf(f.provider, f.asOn);
    return mark === undefined ? [] : [[f.index, { ids: [...f.holdingIds], label: f.label, mark }] as const];
  }));
}

/** The marked contributors of a look-through block (the engine's records), labelled as the review names the holding. */
export function contributorItems(cs: ReadonlyArray<{ holdingId: HoldingId; provider: LookthroughProvider; asOn: Value<DayNumber> }>, label: (id: string) => string): UploadItem[] {
  return uploadItems(cs, (c) => c.holdingId, (c) => label(c.holdingId));
}

/** The name of the workbook's Note row that carries the line and the dates sentence. DEFAULT AWAITING THE OWNER (W-74). */
export const UPLOAD_NOTE_ROW = 'Uploaded statement';

/** W-74b: the longest name a mark line prints, in code points (as the upload slot cuts a scheme name: ingest cutName). */
export const UPLOAD_NAME_MAX = 120;
/** W-74b: the words that send the reader to the speaker notes of the same slide (as the deck says for a dash's reasons). */
export const NAMED_IN_NOTES = 'named in the notes under this slide';

type Lead = {
  /** The opening of the line before the names, for one item and for more. */
  one: string; many: string;
  /** The count sentence (the line when the names do not fit): n items, their mark. */
  count: (n: number, mark: string) => string;
  /** What two items of one name are ("holdings", "funds"). */
  unit: string;
};
const countOf = (noun: [string, string], where: string) => (n: number, mark: string): string =>
  `${n} ${n === 1 ? noun[0] : noun[1]} ${where} ${n === 1 ? 'is' : 'are'} read from an uploaded statement (${mark}); ${n === 1 ? 'it is' : 'they are'} ${NAMED_IN_NOTES}.`;
const lead = (one: string, many: string, noun: [string, string], where: string): Lead => ({ one, many, count: countOf(noun, where), unit: noun[1] });

/**
 * The words that open the line naming the marked items, by where it is printed and by one or more items; the count sentence
 * used when the names do not fit a slide. DEFAULT AWAITING THE OWNER (W-74, W-74b): the documents give section 4's mark and
 * its sentence, not the words of this line nor its place (the sheet's Note row under its basis notes; the slide's protected
 * notes, the names past five and, when the line does not fit, all names in the speaker notes of the same slide).
 */
export const UPLOAD_LEADS = {
  sheet: lead('A holding in the figures of this sheet is read from an uploaded statement', 'Holdings in the figures of this sheet are read from an uploaded statement', ['holding', 'holdings'], 'in the figures of this sheet'),
  slide: lead('A holding in the figures of this slide is read from an uploaded statement', 'Holdings in the figures of this slide are read from an uploaded statement', ['holding', 'holdings'], 'in the figures of this slide'),
  overlapSheet: lead('A fund of this sheet is read from an uploaded statement', 'Funds of this sheet are read from an uploaded statement', ['fund', 'funds'], 'of this sheet'),
  overlapSlide: lead('A fund of this matrix is read from an uploaded statement', 'Funds of this matrix are read from an uploaded statement', ['fund', 'funds'], 'of this matrix'),
  snapshot: lead('A holding in the look-through facts of this slide is read from an uploaded statement', 'Holdings in the look-through facts of this slide are read from an uploaded statement', ['holding', 'holdings'], 'in the look-through facts of this slide'),
  /* W-74b (FIX 3): C-13 and C-14, only when an observation printed on the slide comes from a rule that reads the look-through.
   * W-115d1b (the Moderator's decision D155 under the owner's delegation of 10 Dec 2026; he can overturn it): "Findings", one
   * voice on the client slides (D151 (3)); this lead is printed on the deck only */
  observations: {
    one: 'Findings on this slide that use the look-through rest, for this holding, on an uploaded statement',
    many: 'Findings on this slide that use the look-through rest, for these holdings, on an uploaded statement',
    count: (n: number, mark: string) => `Findings on this slide that use the look-through rest, for ${n} ${n === 1 ? 'holding' : 'holdings'}, on an uploaded statement (${mark}); ${n === 1 ? 'it is' : 'they are'} ${NAMED_IN_NOTES}.`,
    unit: 'holdings',
  } satisfies Lead,
} as const;
/** The openings only, as W-74 named them (tests and callers that print the line). */
export const UPLOAD_LINE_LEAD = Object.fromEntries(Object.entries(UPLOAD_LEADS).map(([k, v]) => [k, [v.one, v.many] as const])) as Record<keyof typeof UPLOAD_LEADS, readonly [string, string]>;
export type UploadWhere = keyof typeof UPLOAD_LEADS;

/** A name cut to UPLOAD_NAME_MAX code points, its length stated (a surrogate pair is never split). */
export const cutUploadName = (s: string): string => cutName(s, UPLOAD_NAME_MAX);

/** The names of the items, each once with its mark: two items of one name and mark print the name once with their count. */
function namedOf(where: UploadWhere, items: readonly UploadItem[]): string[] {
  const groups = new Map<string, { label: string; mark: string; n: number; prefix: string }>();
  for (const x of items) {
    const k = JSON.stringify([x.prefix ?? '', x.label, x.mark]);
    const g = groups.get(k);
    if (g) g.n += 1; else groups.set(k, { label: x.label, mark: x.mark, n: 1, prefix: x.prefix ?? '' });
  }
  return [...groups.values()].map((g) => `${g.prefix}${cutUploadName(g.label)} (${g.n > 1 ? `${g.n} ${UPLOAD_LEADS[where].unit}, ` : ''}${g.mark})`);
}
const joinAll = (xs: readonly string[]): string => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * The one line of a SHEET that names the marked items (holdings, or funds for the overlap: the lead counts the items), each
 * with section 4's mark, at most five then "and K more": every one of the K carries the mark on its own row of the sheet.
 * Null when none is marked.
 */
export function uploadLine(where: UploadWhere, items: readonly UploadItem[]): string | null {
  if (items.length === 0) return null;
  const named = namedOf(where, items);
  const L = UPLOAD_LEADS[where];
  const list = named.length <= 5 ? joinAll(named) : `${named.slice(0, 5).join(', ')} and ${formatIndian(named.length - 5, 0)} more`;
  return `${items.length === 1 ? L.one : L.many}: ${list}.`;
}

/** W-81: section 4's dates sentence for the items' marks: "date not stated", the date the analyst typed, or both (W-95: or the
 * base file's latest Valuation Date or the review's as-on date; one helper,
 * views/lookthrough.ts uploadDatesText, so a sheet or slide says what section 4 says). Called with at least one item. */
const datesOf = (where: UploadWhere, items: readonly UploadItem[]): string => {
  const s = uploadDatesText(items.map((x) => x.mark))!;
  // W-115d1a (the Moderator's decisions D148 (6) and D151 under the owner's delegation of 10 Dec 2026; he can overturn them;
  // ticket item A6): a slide prints the deck form (no pointer to the screen's section), chosen by where the line prints; the
  // sheets keep section 4's sentence
  return DECK_WHERE.has(where) ? LT_UPLOAD_DATES_TEXT_DECK_OF.get(s) ?? s : s;
};
/** W-115d1a: the places of a slide (the sheet and overlapSheet lines keep section 4's sentence). */
export const DECK_WHERE: ReadonlySet<UploadWhere> = new Set<UploadWhere>(['slide', 'overlapSlide', 'snapshot', 'observations']);

/** The line and section 4's sentence on the dates, in that order; empty when none is marked (a sheet). */
export function uploadNotes(where: UploadWhere, items: readonly UploadItem[]): string[] {
  const line = uploadLine(where, items);
  return line === null ? [] : [line, datesOf(where, items)];
}

/** C-17: the matrix numbers, compact ("fund 3", "funds 1, 3 and 5 to 9"). */
export function fundNumbers(ns: readonly number[]): string {
  const xs = [...new Set(ns)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < xs.length;) {
    let j = i;
    while (j + 1 < xs.length && xs[j + 1] === xs[j]! + 1) j++;
    parts.push(j - i >= 2 ? `${xs[i]} to ${xs[j]}` : j === i ? `${xs[i]}` : `${xs[i]}, ${xs[j]}`);
    i = j + 1;
  }
  return `${xs.length === 1 ? 'fund' : 'funds'} ${parts.join(', ')}`;
}

/**
 * W-74b: the line of a SLIDE, for placeNotes (C-15 Detail): `full`, the first five names and, past five, "and K more, named in
 * the notes under this slide"; `pointer`, the count sentence, used when `full` does not fit; both end with section 4's dates
 * sentence and stay on the slide (protected). `notes`, every name, written in the speaker notes of the slide whenever the pointer
 * is used or K > 0 (`notesAlways`). C-17 passes the matrix numbers of all marked funds, printed in both lines. Null: none marked.
 */
export type UploadDetail = Detail & {
  /** The count sentence without the dates sentence (the last form kept on a slide). */ short: string;
  /** W-81: section 4's dates sentence for these items' marks (uploadDatesText), for the notes form of uploadLevels. */ dates: string;
};
export function uploadDetail(where: UploadWhere, items: readonly UploadItem[], numbers?: readonly number[]): UploadDetail | null {
  if (items.length === 0) return null;
  const L = UPLOAD_LEADS[where];
  const named = namedOf(where, items);
  const k = named.length - 5;
  const opening = `${items.length === 1 ? L.one : L.many}${numbers ? ` (${fundNumbers(numbers)})` : ''}`;
  const list = k > 0 ? `${named.slice(0, 5).join(', ')} and ${formatIndian(k, 0)} more, ${NAMED_IN_NOTES}` : joinAll(named);
  const marks = [...new Set(items.map((x) => x.mark))];
  const count = L.count(items.length, marks.length === 1 ? marks[0]! : LT_UPLOAD_MARK);
  const pointer = numbers ? count.replace(/ (is|are) read from/, ` (${fundNumbers(numbers)}) $1 read from`) : count;
  const dates = datesOf(where, items);
  return {
    full: `${opening}: ${list}. ${dates}`,
    pointer: `${pointer} ${dates}`,
    notes: `${items.length === 1 ? L.one : L.many}: ${joinAll(named)}.`,
    notesAlways: k > 0,
    short: pointer,
    dates,
  };
}

/** A form of the slide line for placeNotes: its details, the most room their full form may take, and sentences for the notes. */
export type UploadLevel = { details: Detail[]; maxBoxH: number | null; extraNotes: string[] };
/**
 * W-74b, W-74c: the forms of the line, tried in order:
 *   0 the renderer's own rule (five names, or the count when the names do not fit its box: maxBoxH null);
 *   1 the count sentence and the dates sentence (the pointer);
 *   2 the count sentence alone, with the names and the dates sentence in the notes under the slide (DEFAULT AWAITING THE OWNER).
 * The count sentence is REQUIRED content of a slide that prints a marked figure: there is no form without it (W-74c; the
 * "notes only" form of W-74b is deleted). Its room is reserved in the notes box before the slide's other content is laid out;
 * when even form 2 leaves no layout, the slide's EXISTING over-full rule decides (it pages, gives way or refuses with its own
 * message, as it does for any content that does not fit).
 * W-74c narrows "a mark never makes a deck fail": a mark may not make a deck fail for names up to the cut length the reader
 * and the page enforce for ordinary content (UPLOAD_NAME_MAX here); for a name so long that the slide's own content is already
 * at its limit (a fund or company name of over 1,000 characters also printed elsewhere on the slide), the slide's existing
 * over-full rule decides.
 */
export function uploadLevels(details: readonly UploadDetail[]): UploadLevel[] {
  if (details.length === 0) return [{ details: [], maxBoxH: null, extraNotes: [] }];
  return [
    { details: [...details], maxBoxH: null, extraNotes: [] },
    { details: [...details], maxBoxH: Number.NEGATIVE_INFINITY, extraNotes: [] },
    { details: details.map((d) => ({ full: d.short, pointer: d.short, notes: d.notes ?? d.full, notesAlways: true })), maxBoxH: Number.POSITIVE_INFINITY, extraNotes: [...new Set(details.map((d) => d.dates))] },
  ];
}

/** The slide line as a list for a renderer's page details: empty when none is marked. */
export function uploadPageDetails(where: UploadWhere, items: readonly UploadItem[], numbers?: readonly number[]): UploadDetail[] {
  const d = uploadDetail(where, items, numbers);
  return d === null ? [] : [d];
}

/**
 * W-74b (FIX 3): whether a rule reads the look-through, from its DECLARED input paths (framework.ts RuleDefinition.inputs): a
 * path under "lookthrough.", "overlap." or "index." is filled from the scope's look-through (observations/adapter.ts, its list
 * of paths). Never from a card's text.
 */
export const LOOKTHROUGH_INPUT_PREFIXES = ['lookthrough.', 'overlap.', 'index.'] as const;
export function readsLookthrough(rule: { inputs: Readonly<Record<string, { path: string }>> }): boolean {
  return Object.values(rule.inputs).some((i) => LOOKTHROUGH_INPUT_PREFIXES.some((p) => i.path.startsWith(p)));
}

/** W-74b: the marked holdings of a scope, one item a holding: its equity and debt records and the holdings of its overlap funds. */
export function scopeUploadItems(scope: Pick<ScopeLookthrough, 'equity' | 'debt' | 'overlap'>, label: (id: string) => string): UploadItem[] {
  const byId = new Map<string, UploadItem>();
  for (const x of [...contributorItems(scope.equity.contributors, label), ...contributorItems(scope.debt.contributors, label)]) if (!byId.has(x.ids[0]!)) byId.set(x.ids[0]!, x);
  for (const f of overlapUploadItems(scope.overlap).values()) for (const id of f.ids) if (!byId.has(id)) byId.set(id, { ids: [id], label: label(id), mark: f.mark });
  return [...byId.values()];
}

/**
 * W-74b (FIX 3): C-13 and C-14. DEFAULT AWAITING THE OWNER (W-74 owner question 4): a slide carries the line when the scope has
 * a holding read from an uploaded statement AND an observation (or pointer) printed on that slide comes from a rule whose
 * declared inputs read the look-through (readsLookthrough). No line otherwise.
 */
export type ObservationUpload = { items: readonly UploadItem[]; readsLookthrough: (ruleId: string) => boolean };
export function observationUploadDetails(u: ObservationUpload | undefined, printedRuleIds: readonly string[]): UploadDetail[] {
  if (!u || u.items.length === 0 || !printedRuleIds.some((id) => u.readsLookthrough(id))) return [];
  return uploadPageDetails('observations', u.items);
}

/** W-74b: funds as holdings (each holding of a fund one item, under the fund's name), for a line that counts holdings. */
export function fundHoldings(f: UploadItem): UploadItem[] {
  return f.ids.map((id) => ({ ids: [id], label: f.label, mark: f.mark }));
}

/** Items once a holding (the first kept). */
export function byHolding(items: readonly UploadItem[]): UploadItem[] {
  const seen = new Set<string>();
  return items.filter((x) => { const k = x.ids.join('|'); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** The marked contributors of a section 4 view-model (equityVM, debtVM): the view's own label and mark. */
export function vmUploadItems(contributors: ReadonlyArray<{ holdingId: string; label: string; uploadMark?: string }>): UploadItem[] {
  return contributors.flatMap((c) => (c.uploadMark === undefined ? [] : [{ ids: [c.holdingId], label: c.label, mark: c.uploadMark }]));
}
