// CR-0055: Cost Efficiency (C-47), one page on every book: the line that says what the portfolio costs, the tiles, the largest fees as
// one native chart beside the short table of the same lines with their total, and what they mean. The full list of the holdings is the
// workbook's Cost Efficiency sheet. Every text and figure is the view-model's (commentary/cost-efficiency.ts); nothing is computed here.

import type { CostRow, CostSlideVM } from '../../../commentary/cost-efficiency.ts';
import type { PptxPresentation, PptxTextRun } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, type Logo } from '../chrome.ts';
import { addFittedTable, fittedCell, headText, pageHeights } from '../client-table.ts';
import { cutToWidth, deckFootnote, uploadSentence } from '../deck-notes.ts';
import { deckSetAsideSentences } from '../deck-reasons.ts';
import { CONTENT_AREA, FIT, fitChart, fitTable, fitText, sizesDown } from '../fit.ts';
import type { ContentRenderer } from '../frame-build.ts';
import type { Measure } from '../measure.ts';
import { addChartPanel, addHeading, addKpiStrip, addNativeChart, HEADING_H, KPI_STRIP_LAYOUT, PANEL_TITLE_H } from '../native-objects.ts';
import type { PostprocessSpec } from '../postprocess.ts';
import type { UploadItem } from '../../upload-marks.ts';
import { inchBox, type Box } from '../units.ts';
import { observationLead } from './C-13-observations-narrative.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C47_ID = 'C-47';
const A = CONTENT_AREA;
export const C47_LAYOUT = {
  gap: 8,
  /** The chart's share of the width; the table has the rest. */ chart: 0.5,
  /** The least height of the chart and the table: the words under them take what is left. */ middle: 190,
  rowMax: 40, shares: [3.1, 1.1, 1.3, 1.1],
  /** A name longer than this, points at the least type, is cut: more than two lines of its column. */ nameMax: 330,
} as const;
export const C47_NAMES = { lead: `${C47_ID} lead`, strip: C47_ID, panel: `${C47_ID} panel`, chart: `${C47_ID} chart`, heading: `${C47_ID} cost.lines label`, table: `${C47_ID} cost.lines table`, text: `${C47_ID} text` } as const;

/** What the adviser is told after the download (never the slide) of his own words that had no room. */
export const OWN_WORDS_IN_NOTES = (n: number): string => (n === 1 ? 'One text you wrote for the Cost Efficiency slide did not fit it: it is whole in the speaker notes of that slide.' : `${n} texts you wrote for the Cost Efficiency slide did not fit it: they are whole in the speaker notes of that slide.`);

export type C47Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null; upload?: readonly UploadItem[] };
export type C47Result = { pages: 1; charts: PostprocessSpec['charts'][number][]; footnote: string; /** The analyst's own texts that are in the speaker notes. */ ownInNotes: number };

export function renderC47(pptx: PptxPresentation, source: CostSlideVM, opts: C47Options): C47Result {
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const L = C47_LAYOUT;
  const footnote = deckFootnote([...observationLead(opts.scopeLabel, opts.asOnText), ...vm.notes, ...deckSetAsideSentences(vm.setAside), uploadSentence(opts.upload ?? [], ['holding', 'holdings'])], measure).text;
  const slide = chromeSlide(pptx, { title: vm.title, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote });

  const leadSize = sizesDown(FIT.text.max, FIT.text.min).find((z) => measure.lines(vm.lead, z, true, A.w - FIT.slack) === 1) ?? FIT.text.min;
  const leadH = vm.lead === '' ? 0 : measure.lines(vm.lead, leadSize, true, A.w - FIT.slack) * leadSize * FIT.leading + 2;
  let y = A.y;
  if (leadH > 0) {
    slide.addText(vm.lead, { ...inchBox({ ...A, h: leadH }), fontFace: FONT, fontSize: leadSize, bold: true, color: colour('ink'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: C47_NAMES.lead });
    y += leadH + L.gap;
  }
  addKpiStrip(slide, { ...A, y, h: KPI_STRIP_LAYOUT.h }, vm.tiles, C47_NAMES.strip, true);
  y += KPI_STRIP_LAYOUT.h + L.gap;

  // What it means, at the foot: as much room as the words need, the chart and the table never under their least height. Where the least size
  // has no room for all, the analyst's own words come first, then the engine's lines in their order while they fit (every one is in the
  // workbook); an own text with no room is whole in the notes.
  const room = A.y + A.h - y - L.middle - L.gap;
  const fitted = (ps: ReadonlyArray<{ text: string }>) => fitText(ps.map((p) => p.text), { ...A, w: A.w - FIT.slack, h: room }, measure);
  let kept = vm.meaning;
  if (!fitted(kept).fits) {
    kept = [];
    for (const edited of [true, false]) for (const m of vm.meaning.filter((l) => l.edited === edited)) {
      const more = vm.meaning.filter((l) => l === m || kept.includes(l));
      if (!fitted(more).fits) break;
      kept = more;
    }
  }
  const text = fitted(kept);
  const paragraphs = kept.map((k) => k.text), own = vm.meaning.filter((m) => m.edited && !kept.includes(m)).map((m) => m.text);
  if (own.length > 0) slide.addNotes(own.join('\n'));
  const gap = Math.min(text.gap, text.size * 0.5);
  const textH = paragraphs.length === 0 ? 0 : Math.min(room, paragraphs.reduce((t, p) => t + measure.lines(p, text.size, false, A.w - FIT.slack) * text.size * FIT.leading, 0) + gap * (paragraphs.length - 1) + 2);
  const middle = A.y + A.h - y - (textH > 0 ? textH + L.gap : 0);

  const left: Box = { x: A.x, y, w: (A.w - L.gap) * L.chart, h: middle };
  const right: Box = { x: left.x + left.w + L.gap, y: y + HEADING_H, w: A.w - L.gap - left.w, h: middle - HEADING_H };
  addChartPanel(slide, left, 'outlined', C47_NAMES.panel, vm.chart.title);
  const inner: Box = { x: left.x + 6, y: left.y + PANEL_TITLE_H, w: left.w - 12, h: left.h - PANEL_TITLE_H - 5 };
  const nameRoom = inner.w * 0.4;
  const categories = vm.chart.bars.map((b) => { const tail = `, ${b.ratio}`; return `${cutToWidth(b.name, nameRoom - measure.width(tail, FIT.chart.min, false), FIT.chart.min, false, measure)}${tail}`; });
  const { labelSize } = fitChart({ direction: 'bar', categories, dataLabels: vm.chart.bars.map((b) => b.value.toFixed(2)) }, inner, measure);
  const chart = addNativeChart(slide, {
    kind: 'bar', objectName: C47_NAMES.chart, altText: `${vm.chart.title}, ${vm.chart.bars.length} bars`, box: inner, categories, series: [{ name: vm.chart.series, values: vm.chart.bars.map((b) => b.value) }],
    alerts: vm.chart.bars.flatMap((b, i) => (b.value < 0 ? [i] : [])), labelSize, headRoom: true, labelFormat: '#,##0.00',
  });

  addHeading(slide, { ...right, y, h: HEADING_H }, vm.table.title, C47_NAMES.heading);
  const head = vm.table.head.map(headText);
  const textsOf = (r: CostRow): string[] => [cutToWidth(r.name, L.nameMax, FIT.table.denseMin, false, measure), r.value, r.ratio, r.fee];
  const table = fitTable<CostRow>({
    joined: true, dense: true, onePage: true, box: right, header: head, rows: vm.table.rows, wrap: [0], shares: L.shares, rowMax: L.rowMax, measure,
    cells: (r) => ({ texts: textsOf(r), bold: r.kind === 'total' }), kinds: { isTotal: () => false, isGroupHeader: () => false, groupDepth: () => 0 },
  });
  if (table.pages.length !== 1) throw new Error(`${C47_ID}: ${vm.table.rows.length} lines do not fit beside the chart`);
  const page = table.pages[0]!;
  addFittedTable(slide, table, { x: right.x, y: right.y, name: C47_NAMES.table }, [
    head.map((h) => fittedCell(table, 'header', h)),
    ...page.rows.map((r) => textsOf(r).map((t, c) => fittedCell(table, r.kind === 'total' ? 'grandTotal' : 'body', t, { name: c === 0, negative: c > 0 && t.startsWith('-') }))),
  ], pageHeights(page));

  if (textH > 0) {
    const runs: PptxTextRun[] = paragraphs.map((t, i) => ({ text: t, options: { breakLine: i < paragraphs.length - 1, ...(i > 0 ? { paraSpaceBefore: gap } : {}) } }));
    slide.addText(runs, { ...inchBox({ ...A, y: A.y + A.h - textH, h: textH }), fontFace: FONT, fontSize: text.size, color: colour('textBody'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: C47_NAMES.text });
  }
  return { pages: 1, charts: ['kind' in chart && chart.kind === 'repair' ? { ...chart, oneLine: true } : chart], footnote, ownInNotes: own.length };
}

export function c47Renderer(vm: CostSlideVM, scopeLabel: string, asOnText: string | null, measure: Measure, upload?: readonly UploadItem[], tell?: (notice: string) => void): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C47_ID) throw new Error(`the C-47 renderer cannot draw ${slide.id}`);
    const r = renderC47(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, ...(upload ? { upload } : {}) });
    if (r.ownInNotes > 0) tell?.(OWN_WORDS_IN_NOTES(r.ownInNotes));
    return { pages: r.pages, charts: r.charts };
  };
}
