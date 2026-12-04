// C-24 fund-irr, contributors and laggards (deck-design-system.md §4, §2.3, §6 section 6; parity row E-61; Q-77,
// Q-48; KI-090): for one scope of the returns view-model (views/returns.ts: the family, a client or a distributor), the
// contributors beside the laggards, each line's allocation, XIRR and contribution in percentage points as the screen's
// section 4 shows them (allocation x XIRR, an approximation, not an attribution: the method is in the footnote). A list
// with no line shows its sentence. Included only when IRR data is present (the 'data' rule): without a returns
// view-model there is no slide. Every figure is a Figure of the view-model; nothing here computes a value. The Annexure
// tree page (C-24:tree, Q-48) is not built: the renderer refuses it. Not wired to a screen: A31 wires the deck.

import type { Figure } from '../../../views/overview-vm.ts';
import type { ReturnsContributionRow, ReturnsList, ReturnsListId, ReturnsScopeVM, ReturnsVM } from '../../../views/returns-vm.ts';
import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import { addChrome, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import { paginateTable, type Page } from '../paginate.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import {
  addOverflow, C21_LAYOUT, displayText, fitFootnote, headerCell, markedRuns, measuredRowHeight, statusSentences, tableBorders, xmlSafeCopy,
} from './C-21-holdings-sheet.ts';

export const C24_ID = 'C-24';
export const C24_TITLE = 'Contributors and Laggards';

/** The lists the slide shows (§4: "Top contributors and laggards"). The screen also lists drags; whether the slide should is an owner question. */
export const C24_LISTS: readonly ReturnsListId[] = ['contributors', 'laggards'];

/** The column heads of section 4's contributions table (ui/components/contributions-table.tsx). */
export const C24_HEADERS = ['Instrument', 'Allocation', 'XIRR', 'Contribution'] as const;

const n = (s: string): string => `${C24_ID} ${s}`;
export const C24_NAMES = {
  sectionLabel: (id: ReturnsListId): string => n(`${id} label`),
  table: (id: ReturnsListId): string => n(`${id} table`),
  empty: (id: ReturnsListId): string => n(`${id} empty`),
} as const;

const FIELDS = ['allocation', 'xirr', 'contribution'] as const;

export const C24_LAYOUT = {
  /** The two columns of the analytics grid (§1: 13 to 466 and 486 to 947). Column widths: default awaiting the owner. */
  panels: {
    contributors: { x: 13, colW: [233, 70, 70, 80] },
    laggards: { x: 486, colW: [241, 70, 70, 80] },
  } as Record<ReturnsListId, { x: number; colW: number[] }>,
  sectionLabel: { y: 76, textW: 430 },
  table: { y: 101.5, bottom: 495 },
  emptyH: 30,
  /** Text boxes per slide (§8 item 7): title, footnote, preview marker, two section labels, an empty list's sentence each. */
  textBoxBudget: 7,
} as const;

export type C24Figure = { key: string; page: number; cell: string; list: ReturnsListId; text: string };
export type C24Result = { pages: number; overflowNotes: string[]; figures: C24Figure[]; charts: [] };

/** Whether the slide exists: IRR data present, a returns view-model with at least one scope. */
export function c24Included(vm: ReturnsVM | null | undefined): boolean {
  return !!vm && vm.scopes.length > 0;
}

function rowCells(r: ReturnsContributionRow): PptxTableCell[] {
  const base = { color: colour('textBody'), fill: { color: colour('white') }, valign: 'middle' as const, border: tableBorders() };
  const m = C21_LAYOUT.table.margin;
  return [
    { text: r.label, options: { ...base, align: 'left', margin: [m[0] as number, m[1] as number, m[2] as number, m[3] as number] } },
    ...FIELDS.map((f): PptxTableCell => {
      const d = r[f].display;
      // §2.3, KI-090: a negative figure red (no black row here).
      return { text: markedRuns(d.text, d.marker ? [d.marker] : []), options: { ...base, color: d.negative ? colour('negative') : colour('textBody'), align: 'center' } };
    }),
  ];
}

export type C24Options = { logo: Logo | null; measure: Measure; previewMarker: string | null };

export function renderC24(pptx: PptxPresentation, source: ReturnsScopeVM, opts: C24Options): C24Result {
  const scope = xmlSafeCopy(source);
  const { measure } = opts;
  const lists = C24_LISTS.map((id) => scope.lists.find((l) => l.id === id)).filter((l): l is ReturnsList => l !== undefined);
  const margin = C21_LAYOUT.table.margin[3] as number;
  const room = { top: C24_LAYOUT.table.y, bottom: C24_LAYOUT.table.bottom };
  const laid = lists.map((list) => {
    const colW = C24_LAYOUT.panels[list.id].colW;
    const headerH = measuredRowHeight([...C24_HEADERS], colW, colW.map(() => margin), true, measure);
    const heights = list.rows.map((r) => measuredRowHeight([r.label, ...FIELDS.map((f) => displayText(r[f].display))], colW, colW.map(() => margin), false, measure));
    const pages: Page<ReturnsContributionRow>[] = list.rows.length === 0 ? [{ rows: [], continued: false }]
      : paginateTable(list.rows, heights, room, room, headerH, { isTotal: () => false, isGroupHeader: () => false });
    return { list, colW, headerH, heights: new Map(list.rows.map((r, i) => [r, heights[i] as number])), pages };
  });
  const pages = Math.max(1, ...laid.map((l) => l.pages.length));
  const figures: C24Figure[] = [];
  const overflowNotes: string[] = [];
  const general = scope.notes.filter((x) => !x.id.startsWith('missing-'));

  for (let p = 0; p < pages; p++) {
    const page = p + 1;
    const shown: Figure[] = laid.flatMap((l) => (l.pages[p]?.rows ?? []).flatMap((r) => FIELDS.map((f) => r[f])));
    const ids = new Set(shown.flatMap((f) => f.notes));
    // The scope, the method and coverage (as section 4 words them), the scope's notes, the notes its figures refer to.
    const foot = fitFootnote([
      `${scope.pickerLabel}.`, `Contribution in percentage points: ${scope.method}.`, scope.coverageText,
      ...general.map((x) => x.text), ...scope.notes.filter((x) => ids.has(x.id)).map((x) => x.text),
      // a figure whose own note names its status needs no other sentence
      ...statusSentences(shown.filter((f) => f.notes.length === 0).map((f) => f.display)),
    ], measure);
    const slide = pptx.addSlide();
    addChrome(slide, { title: C24_TITLE, page, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    for (const l of laid) {
      const tp = l.pages[p];
      if (!tp) continue;
      const x = C24_LAYOUT.panels[l.list.id].x;
      sectionLabel(slide, x, C24_LAYOUT.sectionLabel.y, C24_LAYOUT.sectionLabel.textW, {
        text: tp.continued ? `${l.list.title} (continued)` : l.list.title, name: C24_NAMES.sectionLabel(l.list.id),
      });
      const w = l.colW.reduce((a, b) => a + b, 0);
      if (tp.rows.length === 0) {
        slide.addText(l.list.emptyText, {
          ...inchBox({ x, y: C24_LAYOUT.table.y, w, h: C24_LAYOUT.emptyH }), fontFace: FONT, fontSize: typeSize('body'),
          color: colour('textBody'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: C24_NAMES.empty(l.list.id),
        });
        continue;
      }
      const rowH = [l.headerH, ...tp.rows.map((r) => l.heights.get(r) as number)];
      slide.addTable([C24_HEADERS.map(headerCell), ...tp.rows.map(rowCells)], {
        ...inchBox({ x, y: C24_LAYOUT.table.y, w, h: rowH.reduce((a, b) => a + b, 0) }),
        colW: l.colW.map((c) => c / 72), rowH: rowH.map((h) => h / 72), fontFace: FONT, fontSize: typeSize('table'),
        margin: C21_LAYOUT.table.margin, autoPage: false, objectName: C24_NAMES.table(l.list.id),
      });
      tp.rows.forEach((r, i) => {
        FIELDS.forEach((f, c) => figures.push({ key: r[f].key, page, cell: `${l.list.id}:${i + 1}:${c + 1}`, list: l.list.id, text: displayText(r[f].display) }));
      });
    }
  }
  return { pages, overflowNotes, figures, charts: [] };
}

/** C-24 for one scope (by its key) as a content renderer of the frame builder; the tree page is refused. */
export function c24Renderer(vm: ReturnsVM, scopeKey: string, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C24_ID) throw new Error(`the C-24 renderer cannot draw ${slide.id}: the Fund IRR tree page is not built`);
    const scope = vm.scopes.find((s) => s.key === scopeKey);
    if (!scope) throw new Error(`the returns view-model has no scope ${scopeKey}`);
    const r = renderC24(pptx, scope, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
    return { pages: r.pages, charts: r.charts };
  };
}
