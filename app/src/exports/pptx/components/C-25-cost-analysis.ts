// C-25 Portfolio cost analysis (Annexure; parity row E-60; U-27): the live page's "Portfolio Cost PPT slide" (08_exporters.js)
// drawn from section 9's view-model (views/cost-vm.ts `slide`), native and editable: the KPI strip on the first page (CR-0039: one
// native table; the table sized to the page), the table of the priced schemes by group with each group's subtotal, and the
// grand total on every page, as the holdings sheet has it. Every
// text is the view-model's; nothing here computes a figure. The plan, the distributor and the analyst's ratios are the ones
// set in section 9.

import type { CostSlideRow, CostVM } from '../../../views/cost-vm.ts';
import { COST_SLIDE_COLS } from '../../../views/cost-vm.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, type Logo, type SizeDeclaration } from '../chrome.ts';
import { wholeBps } from '../deck-format.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { plainText } from '../../../views/format.ts';
import { addFittedTable, clientFootnote, deckText, fittedCell, headText, pageHeights, stripTop, underStrip } from '../client-table.ts';
import { CONTENT_AREA, fitTable } from '../fit.ts';
import { addKpiStrip, KPI_STRIP_LAYOUT } from '../native-objects.ts';
import type { TableRowKind } from '../table-style.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';

export const C25_ID = 'C-25';
const n = (s: string): string => `${C25_ID} ${s}`;
export const C25_NAMES = { table: n('table'), kpis: n('kpis') } as const;

export const C25_LAYOUT = {
  /** Instrument, market value, weight, expense ratio, contribution. */
  shares: [5, 1.2, 1.2, 1.4, 1.5],
  /** Title, footnote, preview marker. */
  textBoxBudget: 3,
} as const;
export const C25_SIZES = { dense: true, roles: {} } as const satisfies SizeDeclaration;

export type C25Figure = { page: number; row: number; cell: string; text: string };
export type C25Result = { pages: number; overflowNotes: string[]; figures: C25Figure[]; footnotes: string[]; charts: [] };

const KIND = { group: 'assetClass', scheme: 'body', subtotal: 'product', total: 'grandTotal' } as const satisfies Record<CostSlideRow['kind'], TableRowKind>;
/** CR-0043: the weighted cost prints in whole basis points, as on the IPS slide; the parts keep their two decimals. */
const textsOf = (r: CostSlideRow): string[] => (r.kind === 'group' ? [r.label, '', '', '', ''] : r.cells.map((t, i) => deckText(i === 0 ? plainText(t) : i === 4 && r.kind === 'total' ? wholeBps(t) : t)));

/** CR-0043: the view-model's two sentences on a fee that is assumed and on one that is not known, in words that agree: a PMS or an AIF the
 * data does not know has no ratio on the slide, so the assumed fee is said of the known ones. */
export const costNote = (t: string): string => t.replace(/PMS default = (\S+) bps, AIF default = (\S+) bps\./, (_all, pms: string, aif: string) => `A PMS in the reference data is taken at ${pms} bps, an AIF at ${aif} bps.`)
  .replace(/^(One scheme has|\d+ schemes have) no expense ratio for the plan held: NA, left out of the cost\.$/, (_all, n: string) => `${n} no expense ratio in the data: NA, left out of the cost.`);

export function renderC25(pptx: PptxPresentation, source: CostVM, opts: { logo: Logo | null; measure: Measure; previewMarker: string | null }): C25Result {
  const vm = xmlSafeCopy(source).slide;
  const { measure } = opts;
  const header = COST_SLIDE_COLS.map(headText);
  const table = fitTable<CostSlideRow>({
    joined: true, box: CONTENT_AREA, header, rows: vm.rows, wrap: [0], shares: C25_LAYOUT.shares, dense: true, measure,
    cells: (r) => ({ texts: textsOf(r), bold: r.kind !== 'scheme' }),
    // a continuation page repeats its group's row, as the performance sheet does
    kinds: { isTotal: (r) => r.kind === 'total', isGroupHeader: (r) => r.kind === 'group', groupDepth: () => 0 }, reserve: underStrip(vm.rows),
  });
  const footnote = clientFootnote(vm.notes.map(costNote), measure).text;
  // the expense ratio is the weighted cost again, in % (the owner's brief, row 51): one of the two is enough
  const kpis = vm.kpis.filter((k) => k.id !== 'pct').map((k) => ({ ...k, text: k.id === 'bps' ? wholeBps(k.text) : k.text.replace(/^Rs /, () => '\u20b9') }));
  const figures: C25Figure[] = kpis.map((k) => ({ page: 1, row: -1, cell: `kpi:${k.id}`, text: k.text }));
  table.pages.forEach((page, p) => {
    const first = p === 0;
    const slide = chromeSlide(pptx, { title: vm.title, page: p + 1, pages: table.pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote });
    if (first) addKpiStrip(slide, { ...CONTENT_AREA, h: KPI_STRIP_LAYOUT.h }, kpis.map((k) => ({ value: k.text, label: k.label })), C25_NAMES.kpis, true);
    addFittedTable(slide, table, { x: CONTENT_AREA.x, y: stripTop(first), name: C25_NAMES.table }, [
      header.map((h) => fittedCell(table, 'header', h)),
      ...page.rows.map((r) => textsOf(r).map((t, c) => fittedCell(table, KIND[r.kind], t, { name: c === 0 }))),
    ], pageHeights(page));
    page.rows.forEach((r, i) => textsOf(r).forEach((text, ci) => figures.push({ page: p + 1, row: vm.rows.indexOf(r), cell: `table:${i + 1}:${ci + 1}`, text })));
  });
  return { pages: table.pages.length, overflowNotes: [], figures, footnotes: table.pages.map(() => footnote), charts: [] };
}

export function c25Renderer(vm: CostVM, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C25_ID) throw new Error(`the C-25 renderer cannot draw ${slide.id}`);
    const r = renderC25(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
