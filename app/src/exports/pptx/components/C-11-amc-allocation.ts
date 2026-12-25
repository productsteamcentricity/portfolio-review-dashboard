// C-11 amc-allocation (deck-design-system.md §4; parity rows E-55, DA-18; deck A slide 18): each fund house's share of the
// scope's mutual-fund book as section 2 shows it (views/amc.ts buildAmcVM on the engine's AmcConcentration), largest first,
// then the line "AMC not given", then the total; a bar per house, a line at the cap (`amc_cap_pct`, 20%) and the houses above
// the cap in red, with their words ("Above the cap") beside them so a breach is told by text, not by colour alone. The cap
// is tested on the family only (OD-1, the owner's ruling of 3 Dec 2026): a client's or an adviser's scope shows its shares
// with no cap line, no cap column and no red bar, and says so (the view-model's sentence). "Above the cap" is the view-model's
// verdict: strictly above, compared at four decimals of a percentage point (config/fund-house-cap.ts), so 20.00% is within it.
// Included when the scope's book has at least one house row. Every figure is the view-model's; the only arithmetic is the bar
// lengths (each share over the longest bar's scale, the larger of the largest share and the cap).
//
// Defaults awaiting the owner: the bars drawn as shapes in a table column (no native chart: the deck draws pies only); the
// column widths; the title.

import type { AmcRowVM, AmcVM } from '../../../views/overlap-vm.ts';
import { amcBookSentence, deckCapSentence } from '../../../views/amc.ts';
import { unitHeader, unitName } from '../../../views/format.ts';
import { displayText } from './C-21-holdings-sheet.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import type { Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { renderFlow, sentence, type FlowResult, type FlowRow, type FlowTable } from './C-15-analytics-equity.ts';

export const C11_ID = 'C-11';
/** The slide title (deck A's "AMC allocation"): a default awaiting the owner. */
export const C11_TITLE = 'AMC Allocation';

/**
 * Declarations read by the tests only (nothing drawn changes). Text boxes a slide (§8 item 7; decision D10, the Moderator's
 * decision under the owner's delegation of 10 Dec 2026, he can overturn it): the largest count in the AC-20 test decks
 * (title, footnote, preview marker, the table label). Layering (§8 item 5), by shape role (bars are numbered per row): the
 * cap line is drawn across the house bars by design; it lies over them, not inside them. With no cap line (a client's or
 * an adviser's scope) the declaration is unused.
 */
export const C11_LAYOUT = {
  textBoxBudget: 5, // W-187: and the insight's text box
  layering: [{ under: 'C-11 houses bar N', over: ['C-11 cap line'], contained: false }, { under: 'C-11 insight', over: ['C-11 insight bar', 'C-11 insight text'], contained: true }],
} as const;

/** Column widths in points: with the cap column (family) and without it. Defaults awaiting the owner. */
export const C11_COLUMNS = { tested: [140, 45, 58, 58, 72, 80], untested: [170, 50, 65, 65, 103] } as const;

/** Whether the slide exists: the scope's mutual-fund book has a house (or the "AMC not given" line). */
export function c11Included(vm: AmcVM | null | undefined): boolean {
  return !!vm && vm.rows.some((r) => r.kind === 'house' || r.kind === 'not-given');
}

export type C11Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null; /** W-187: views/insights.ts amcInsight */ insight?: string | null };

export function renderC11(pptx: PptxPresentation, source: AmcVM, opts: C11Options): FlowResult {
  if (!c11Included(source)) throw new Error('C-11: the scope has no mutual-fund book');
  const vm = xmlSafeCopy(source);
  const tested = vm.cap.tested && vm.cap.pct !== null && vm.cap.text !== null;
  const value = (r: AmcRowVM): number => (r.pct.shown.kind === 'value' ? r.pct.shown.v : 0);
  // Laying out the bars: the scale is the larger of the largest share and the cap, so the cap line sits inside the column.
  const scale = Math.max(...vm.rows.map(value), tested ? (vm.cap.pct as number) : 0);
  const barOf = (r: AmcRowVM): number | null => (scale > 0 && value(r) > 0 ? (value(r) / scale) * 100 : null);
  const row = (r: AmcRowVM, total: boolean): FlowRow => ({
    key: r.key, total,
    cells: [{ text: r.name }, { text: String(r.holdingCount) }, { figure: r.cr }, { figure: r.pct }, ...(tested ? [{ text: r.capText ?? '' }] : [])],
    bar: total ? null : barOf(r), barColour: r.capStatus === 'above' ? 'negative' : 'gold',
  });
  const u = unitHeader(vm.meta.unit);
  const table: FlowTable = {
    id: 'houses', label: 'Fund houses, shares of the mutual-fund book',
    heads: ['Fund house', 'Holdings', u, 'Share', ...(tested ? ['Cap'] : [])],
    colW: [...(tested ? C11_COLUMNS.tested : C11_COLUMNS.untested)],
    rows: [...vm.rows.map((r) => row(r, false)), ...(vm.total ? [row(vm.total, true)] : [])],
    bars: true,
    capLine: tested && scale > 0 ? { at: (vm.cap.pct as number) / scale, name: 'cap line' } : null,
  };
  return renderFlow(pptx, {
    id: C11_ID, title: C11_TITLE, tables: [table],
    lead: [
      sentence(opts.scopeLabel), ...(opts.asOnText ? [`Portfolio as on ${opts.asOnText}.`] : []), deckCapSentence(vm.capSentence),
      ...(tested ? [`The vertical line marks the ${vm.cap.text as string} cap; a red bar is a house above it.`] : []),
      `${amcBookSentence(vm)}.`,
      ...bookEdges(vm),
      tested ? `Each bar runs from 0 to the larger of the largest share and the ${vm.cap.text as string} cap.` : 'Each bar runs from 0 to the largest share.',
    ],
    general: [],
    notes: vm.notes,
    logo: opts.logo, measure: opts.measure, previewMarker: opts.previewMarker, insight: opts.insight ?? null,
  });
}

/**
 * W-62b follow-up 1: what the book leaves out, in the screen's words (amc-table.tsx) with the view-model's own figures: the
 * mutual-fund rows of negative value left out of the book and of every share, and the holdings outside the book. Protected
 * (they say what the shares are of); nothing when neither exists.
 */
export function bookEdges(vm: AmcVM): string[] {
  const u = unitName(vm.meta.unit);
  const out: string[] = [];
  if (vm.excluded.length > 0) {
    out.push(`Mutual-fund rows of negative value, left out of the book and of every share: ${vm.excluded.map((x) => `${x.label} ${displayText(x.cmv.display)} ${u} (${x.reason})`).join('; ')}.`);
  }
  if (vm.outsideBook.holdingCount > 0) {
    out.push(`Outside the mutual-fund book, in no share and outside the cap: ${vm.outsideBook.holdingCount === 1 ? '1 holding' : `${vm.outsideBook.holdingCount} holdings`}, ${displayText(vm.outsideBook.cmv.display)} ${u}.`);
  }
  return out;
}

export function c11Renderer(vm: AmcVM, scopeLabel: string, asOnText: string | null, measure: Measure, insight: string | null = null): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C11_ID) throw new Error(`the C-11 renderer cannot draw ${slide.id}`);
    const r = renderC11(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, insight });
    return { pages: r.pages, charts: r.charts };
  };
}
