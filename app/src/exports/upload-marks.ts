// W-74: the upload marks of the exports. Section 4 marks every holding whose look-through record is the analyst's uploaded
// client statement (the engine's provider 'soa-upload'): "uploaded statement, date not stated" where its date is shown, and
// one sentence on why (views/lookthrough.ts LT_UPLOAD_MARK, LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_DATES_TEXT, uploadMarkOf). The
// workbook sheets and the slides that print a look-through figure carry the same words; this module only gathers which
// holdings or funds are marked and words the one line that names them. No sentence of section 4 is copied here.
//
// With no record from an uploaded statement every function returns nothing, so no sheet or slide changes.

import type { HoldingId } from '../model/ids.ts';
import type { LookthroughProvider, OverlapResult } from '../model/lookthrough.ts';
import type { DayNumber, Value } from '../model/value.ts';
import { LT_UPLOAD_DATES_TEXT, uploadMarkOf } from '../views/lookthrough.ts';
import { fiveThenMore } from '../views/performance.ts';

/** One marked holding (or fund): the holdings it stands for (a fund: each holding of it), its name as the review shows it
 * and section 4's mark. */
export type UploadItem = { ids: readonly string[]; label: string; mark: string };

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

/**
 * The words that open the line naming the marked items, by where it is printed and by one or more items.
 * DEFAULT AWAITING THE OWNER (W-74): the documents give section 4's mark and its sentence, not the words of this line nor its
 * place (the sheet's Note row under its basis notes; the slide's protected notes).
 */
export const UPLOAD_LINE_LEAD = {
  sheet: ['A holding in the figures of this sheet is read from an uploaded statement', 'Holdings in the figures of this sheet are read from an uploaded statement'],
  slide: ['A holding in the figures of this slide is read from an uploaded statement', 'Holdings in the figures of this slide are read from an uploaded statement'],
  overlapSheet: ['A fund of this sheet is read from an uploaded statement', 'Funds of this sheet are read from an uploaded statement'],
  overlapSlide: ['A fund of this matrix is read from an uploaded statement', 'Funds of this matrix are read from an uploaded statement'],
  snapshot: ['A holding in the look-through facts of this slide is read from an uploaded statement', 'Holdings in the look-through facts of this slide are read from an uploaded statement'],
} as const;

/**
 * The one line that names the marked items, each with section 4's mark ("Alpha (uploaded statement, date not stated)"), at
 * most five then "and K more" (views/performance.ts fiveThenMore, as the page's other lists); null when none is marked.
 */
export function uploadLine(where: keyof typeof UPLOAD_LINE_LEAD, items: readonly UploadItem[]): string | null {
  /* one or more by the holdings named (two holdings of one scheme are two holdings under one name) */
  const ids = new Set(items.flatMap((x) => x.ids));
  if (ids.size === 0) return null;
  const named = [...new Set(items.map((x) => `${x.label} (${x.mark})`))];
  const [one, many] = UPLOAD_LINE_LEAD[where];
  return `${ids.size === 1 ? one : many}: ${fiveThenMore(named)}.`;
}

/** The line and section 4's sentence on the dates, in that order; empty when none is marked. */
export function uploadNotes(where: keyof typeof UPLOAD_LINE_LEAD, items: readonly UploadItem[]): string[] {
  const line = uploadLine(where, items);
  return line === null ? [] : [line, LT_UPLOAD_DATES_TEXT];
}

/** The marked contributors of a section 4 view-model (equityVM, debtVM): the view's own label and mark. */
export function vmUploadItems(contributors: ReadonlyArray<{ holdingId: string; label: string; uploadMark?: string }>): UploadItem[] {
  return contributors.flatMap((c) => (c.uploadMark === undefined ? [] : [{ ids: [c.holdingId], label: c.label, mark: c.uploadMark }]));
}
