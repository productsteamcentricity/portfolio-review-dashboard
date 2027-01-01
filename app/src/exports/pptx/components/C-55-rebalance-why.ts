// CR-0052: Rebalance and Why: Pre and Post Portfolio Analysis (C-55): the composition of the portfolio before and after the plan, one line
// per asset class and per category of equity, and up to four paragraphs on the kind of change, the duplication removed, the weak category
// addressed and what stays. The figures are those of C-54:pre and C-54:post (views/weighted-analytics.ts); a change between two shares
// is written as the deck writes one (deck-format.ts deckDifference). One native table, one text box.

import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import type { DisplayUnit } from '../../../model/review.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { chromeSlide, type Logo } from '../chrome.ts';
import { addFittedTable, fittedCell, pageHeights } from '../client-table.ts';
import { DECK_EMPTY, deckAmount, deckDifference, deckUnitName } from '../deck-format.ts';
import { CONTENT_AREA, fitTable } from '../fit.ts';
import { deckFootnote, type FootSentence } from '../deck-notes.ts';
import { xmlSafe } from '../postprocess.ts';
import type { TableRowKind } from '../table-style.ts';
import { formatIndian, displayRounded } from '../../../views/format.ts';
import type { CompositionRow, Paragraph } from '../../../commentary/rebalancing-analytics.ts';
import { BREAKS_ID } from '../../../views/plan-breaks.ts'; // CR-0071
import { C54_LAYOUT, FUNDS_NOT_KNOWN, drawParagraphs, goldHeading, textNeed } from './C-54-weighted-analytics.ts';

export const C55_ID = 'C-55';
export const C55_TITLE = 'Rebalance and Why: Pre and Post Portfolio Analysis';
export const C55_HEADS = { table: 'PORTFOLIO COMPOSITION: BEFORE AND AFTER REBALANCING', text: 'REBALANCE AND WHY' } as const;

export type C55Line = { key: string; kind: TableRowKind; cells: string[] };
export const c55Heads = (unit: DisplayUnit): string[] => {
  const u = deckUnitName(unit).replace(' ', () => '\u00a0');
  return ['Category', 'Funds before', `${u} before`, '% before', 'Funds after', `${u} after`, '% after', `Change ${u}`, 'Change in share'];
};
const KIND = { asset: 'sleeve', category: 'body', total: 'grandTotal' } as const satisfies Record<CompositionRow['level'], TableRowKind>;
/** The change of a figure as the slide prints its two sides, so that a line always adds up. */
export function c55Lines(rows: readonly CompositionRow[], unit: DisplayUnit): C55Line[] {
  const none = DECK_EMPTY.none;
  return rows.map((r) => {
    const side = (x: CompositionRow['before']): string[] => (x === null ? [none, none, none] : [x.funds === null ? DECK_EMPTY.unknown : x.funds === 0 ? none : String(x.funds), deckAmount(x.cr, unit), formatIndian(x.pct)]);
    const [a, b] = [r.before, r.after];
    const cr = Number(deckAmount(b?.cr ?? 0, unit).replace(/,/g, () => '')) - Number(deckAmount(a?.cr ?? 0, unit).replace(/,/g, () => ''));
    const pct = displayRounded(b?.pct ?? 0) - displayRounded(a?.pct ?? 0);
    const plus = (t: string, v: number): string => (v > 0 && !/^[0.]+$/.test(t) ? `+${t}` : t);
    return { key: r.key, kind: KIND[r.level], cells: [r.label, ...side(a), ...side(b), plus(formatIndian(displayRounded(cr)), cr), deckDifference(displayRounded(pct), { signed: true })].map(xmlSafe) };
  });
}

export type C55Input = { rows: readonly CompositionRow[]; paragraphs: readonly Paragraph[]; unit: DisplayUnit; asOnText: string | null; extra?: readonly FootSentence[] };
export type C55Result = { pages: number; footnote: string; size: number; charts: [] };
export function renderC55(pptx: PptxPresentation, inp: C55Input, opts: { logo: Logo | null; previewMarker: string | null; measure: Measure }): C55Result {
  const { measure } = opts;
  const L = C54_LAYOUT;
  const header = c55Heads(inp.unit).map(xmlSafe), rows = c55Lines(inp.rows, inp.unit);
  const head = L.heading + 3, w = CONTENT_AREA.w;
  const foot = deckFootnote([
    inp.asOnText ? `Portfolio as on ${inp.asOnText}; the plan applied at the same values.` : null, 'Funds: mutual fund schemes, each once; "-": none held.', rows.some((r) => r.cells[4] === DECK_EMPTY.unknown) ? FUNDS_NOT_KNOWN : null, 'Change in share: share of the total portfolio after less before; bps: hundredths of 1%.', ...(inp.extra ?? []),
  ], measure);
  const last = rows[rows.length - 1]!;
  const fit = (ps: readonly Paragraph[], size: number) => { const need = textNeed(ps, w, size, measure) + L.heading + 4 + L.gap; return fitTable<C55Line>({
    box: { x: CONTENT_AREA.x, y: 0, w, h: CONTENT_AREA.h - L.under - head }, header, rows, cells: (r) => ({ texts: r.cells, bold: r.kind !== 'body' }), wrap: [0], shares: [2.6, 1, 1.2, 1, 1, 1.2, 1, 1.2, 1.3], dense: true, onePage: true, rowMax: 30,
    kinds: { isTotal: (r) => r.kind === 'grandTotal', isGroupHeader: (r) => r.kind === 'sleeve', totalOnce: true }, measure, reserve: (own) => (own.includes(last) ? need : 0),
  }); };
  // CR-0071: the sentence on what the plan breaks takes no slide more: where it would, the paragraphs are set in the next type down
  const least = inp.paragraphs.some((p) => p.id === BREAKS_ID) ? fit(inp.paragraphs.filter((p) => p.id !== BREAKS_ID), 12).pages.length : Infinity;
  let t = fit(inp.paragraphs, 12);
  for (const size of L.textSizes.filter((z) => z < 12)) { if (t.pages.length <= least) break; t = fit(inp.paragraphs, size); }
  t.pages.forEach((page, p) => {
    const s = chromeSlide(pptx, { title: C55_TITLE, page: p + 1, pages: t.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    goldHeading(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w, h: L.heading }, C55_HEADS.table, `${C55_ID} table heading`);
    addFittedTable(s, t, { x: CONTENT_AREA.x, y: CONTENT_AREA.y + head, name: `${C55_ID} table` }, [
      header.map((h): PptxTableCell => fittedCell(t, 'header', h)),
      ...page.rows.map((r) => r.cells.map((c, i): PptxTableCell => fittedCell(t, r.kind, c, { name: i === 0, negative: i > 6 && /^-\d/.test(c) }))),
    ], pageHeights(page));
    if (p < t.pages.length - 1) return;
    const y = CONTENT_AREA.y + head + pageHeights(page).reduce((a, h) => a + h, 0) + L.gap;
    drawParagraphs(s, inp.paragraphs, { x: CONTENT_AREA.x, y, w, h: CONTENT_AREA.y + CONTENT_AREA.h - L.under - y }, C55_HEADS.text, C55_ID, 14, measure);
  });
  return { pages: t.pages.length, footnote: foot.text, size: t.size, charts: [] };
}

export function c55Renderer(inp: C55Input, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C55_ID) throw new Error(`the C-55 renderer cannot draw ${slide.id}`);
    const r = renderC55(pptx, inp, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
