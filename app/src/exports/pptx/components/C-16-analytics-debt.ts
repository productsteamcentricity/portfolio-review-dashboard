// C-16 analytics-debt (deck-design-system.md §4, §2.3, §2.4 "Sub-2% rule" and "One dimension, one basis", §5; parity rows
// E-58, DA-16, BR-6.3; AC-07, AC-08; deck A slide 16): the debt look-through of ONE scope as section 4 shows it
// (views/lookthrough.ts debtVM): the debt exposure, the yield to maturity and the modified duration with their basis and
// coverage; the three credit buckets with the lines beside them (never inside them) and the line in default; the three buckets
// alone as shares of the credit exposure; the ratings as the source gives them; the issuers. Lines under 2% are folded into
// "Others" by the engine (the view-model's folded row): the slide prints that row with its note and the components it took
// (AC-07), and no note when nothing is folded (AC-08). A figure the view-model gives as missing prints the dash and the
// footnote names its status, never 0. Included only when the scope has a debt look-through. Every figure is the view-model's;
// the only arithmetic is the length of a share bar from the row's `bar`.
//
// Issuer shares are the view-model's (each issuer over the whole debt looked through): the top-30 rescaling of KI-039 is not
// applied. Defaults awaiting the owner: the three-bucket chart is a bar column in the table (the deck's chart support draws pies
// only; a native doughnut is a follow-up); the tables chosen (rating groups and debt sectors, on screen, are not on the slide);
// the column widths; the title.

import type { DebtVM, LtTable } from '../../../views/lookthrough-vm.ts';
import { LT_DECK } from '../../../views/lookthrough.ts';
import { unitHeader, unitName } from '../../../views/format.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import type { Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { displayText, xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { uploadPageDetails, vmUploadItems } from '../../upload-marks.ts';
import { BAR_SCALE_0_100, foldNoteText, type Detail, ltRows, renderFlow, sentence, type FlowResult, type FlowTable, type PostVariant } from './C-15-analytics-equity.ts';

export const C16_ID = 'C-16';
/** The slide title (deck A's "Debt analytics"): a default awaiting the owner. */
export const C16_TITLE = 'Debt Analytics';

/** Column widths in points: defaults awaiting the owner. */
export const C16_COLUMNS = { key: [353, 100], share: [173, 70, 70, 140] } as const;

/**
 * Text boxes a slide (§8 item 7; decision D10, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can
 * overturn it): the largest counts in the AC-20 test decks. First slide: title, footnote, preview marker, notes and the six
 * table labels; a continued slide: 6. Read by the tests only.
 */
export const C16_LAYOUT = { textBoxBudget: { first: 10, continued: 6 } } as const;

/** Whether the slide exists: debt looked through above 0 with a rating or issuer line (deck-picker-vm.ts tests the same facts
 * on the engine's result). */
export function c16Included(vm: DebtVM | null | undefined): boolean {
  return !!vm && vm.exposure.value.kind === 'value' && vm.exposure.value.v > 0 && (vm.ratings.rows.length > 0 || vm.issuers.rows.length > 0);
}

export type C16Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; post?: PostVariant };

/**
 * The note of a fold (protected: its count and total), then the components it took, each with its share (AC-07: the full
 * detail). W-62c: the list is a name list (placeNotes): in full on the slide when it fits, else behind foldPointer.
 */
export function foldSentences(t: LtTable): string[] {
  if (t.foldNote === null) return [];
  const note = foldNoteText(t.foldNote);
  if (t.foldedRows.length === 0) return [note];
  return [note, `Folded: ${t.foldedRows.map((r) => `${r.label} ${displayText(r.pct.display)}`).join('; ')}.`];
}

/** W-62c: the line that stands for a long list of folded names: their count; the total is in the fold note beside it. */
export function foldPointer(t: LtTable): string {
  const n = t.foldedRows.length;
  const noun = t.dimension === 'issuer' ? ['issuer', 'issuers'] : t.dimension === 'credit-rating' ? ['rating', 'ratings'] : ['line', 'lines'];
  const folded = t.rows.find((r) => r.kind === 'folded')?.label ?? 'Others';
  return `The names of the ${n === 1 ? `1 ${noun[0]}` : `${n} ${noun[1]}`} in "${folded}" are in the notes under this slide.`;
}

export function renderC16(pptx: PptxPresentation, source: DebtVM, opts: C16Options): FlowResult {
  if (!c16Included(source)) throw new Error('C-16: the scope has no debt look-through');
  const vm = xmlSafeCopy(source);
  const u = unitHeader(vm.unit);
  const share = (id: string, label: string, head: string, t: LtTable): FlowTable => ({ id, label, heads: [head, u, 'Share'], colW: [...C16_COLUMNS.share], rows: ltRows(t, true), bars: true });
  const key: FlowTable = {
    id: 'key', label: 'Debt exposure, yield and duration', heads: ['Line', 'Figure'], colW: [...C16_COLUMNS.key],
    rows: [
      { key: 'exposure', cells: [{ text: `Debt exposure (${unitName(vm.unit)})` }, { figure: vm.exposure }] },
      { key: 'ytm', cells: [{ text: 'Yield to maturity' }, { figure: vm.ytm.figure }] },
      { key: 'duration', cells: [{ text: 'Modified duration (years)' }, { figure: vm.modifiedDuration.figure }] },
    ],
  };
  const inDefault: FlowTable = {
    id: 'inDefault', label: 'In default', heads: ['Line', u, 'Share'], colW: [263, 95, 95],
    rows: [{ key: vm.inDefault.key, cells: [{ text: vm.inDefault.label }, { figure: vm.inDefault.cr }, { figure: vm.inDefault.pct }] }],
  };
  const credit: FlowTable = {
    id: 'bucketsOfCredit', label: 'The three buckets alone, shares of the credit exposure', heads: ['Bucket', u, 'Share'], colW: [...C16_COLUMNS.share],
    rows: vm.bucketsOfCredit.map((r) => ({ key: r.key, cells: [{ text: r.label }, { figure: r.cr }, { figure: r.pct }], bar: r.bar })), bars: true,
  };
  const rowNotes = new Map<string, string>();
  const rowDetails = new Map<string, Detail>();
  for (const t of [vm.ratings, vm.issuers]) {
    const f = t.rows.find((r) => r.kind === 'folded');
    const [note, list] = foldSentences(t);
    if (f && note) rowNotes.set(f.key, note);
    if (f && list) rowDetails.set(f.key, { full: list, pointer: foldPointer(t) });
  }
  return renderFlow(pptx, {
    id: C16_ID, title: opts.post?.title ?? C16_TITLE,
    tables: [
      key,
      share('buckets', 'Three credit buckets and the lines beside them, shares of the debt looked through', 'Line', vm.buckets),
      inDefault,
      credit,
      share('ratings', 'Ratings as the source gives them, shares of the debt looked through', 'Rating', vm.ratings),
      share('issuers', 'Issuers, shares of the debt looked through', 'Issuer', vm.issuers),
    ],
    lead: [
      ...(opts.post?.lead ?? []), sentence(opts.scopeLabel), sentence(vm.asOn), sentence(`Coverage: ${vm.coverage.text}`), ...(vm.coverage.outside ? [vm.coverage.outside] : []),
      `Yield: ${vm.ytm.basis}`, // W-115b: the yield's meaning in its deck form, without the working mark (TC-11 R15; D122 (10))
      `Duration: ${vm.modifiedDuration.basis}`, LT_DECK.ytmMeaning, BAR_SCALE_0_100,
    ],
    general: [],
    notes: vm.notes, rowNotes, rowDetails,
    pageDetails: uploadPageDetails('slide', vmUploadItems(vm.contributors)), // W-74, W-74b: on every page (C-15)
    logo: opts.logo, measure: opts.measure, previewMarker: opts.previewMarker,
  });
}

/** C-16 for one scope's view-model, as a content renderer of the frame builder; the post-rebalancing variant is refused. */
export function c16Renderer(vm: DebtVM, scopeLabel: string, measure: Measure, post?: PostVariant): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== (post ? 'C-16:post' : 'C-16:current')) throw new Error(`the C-16 renderer cannot draw ${slide.id}`);
    const r = renderC16(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, ...(post ? { post } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
