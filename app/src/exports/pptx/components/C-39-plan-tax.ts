// CR-0063 (D457): Cost and Tax Impact (C-39), straight after Portfolio Actions: what the sales of the plan realise and the tax
// on it, one line an investor and the total, and under it how the estimate is made and what it leaves out. Every amount is the
// view-model's (views/plan-tax-vm.ts, the engine's figures); this file prints them in ₹ Lakh, the unit named once in the
// table's heading, and computes none. The rows add up as printed (the rule of CR-0055): see planTaxPrinted (views/plan-tax-detail.ts).
// One native table and one text box, sized to the page with the deck's own helpers (fit.ts, client-table.ts), as C-55.
// No paragraph of the text is ever left off: it stands under the table while every paragraph has room there, the type going down to
// the least of a dense table before a slide is added; where it has no room even then, the table keeps its page whole and the text
// follows on a slide of its own. CR-0082 (V-274): under the table the text gives way before the figures: it is set no larger than
// the table's type, down to 10 pt for that reason (C39_LAYOUT.textFloor).
// CR-0067: where the plan has sales with a later date, the two ways of the same sales stand here side by side, "All now" beside "In
// stages", in a second native table. Its lines are the plan in stages' own (views/plan-stages-vm.ts stageCompare); this file prints
// them and computes none. D529: in a deck that also holds What to Sell, and When, which gives the same comparison, the second table
// stands only where it adds no slide (beside the text under the table; or beside the text on the slide the text has of its own
// anyway), and nothing points to the other slide. In a deck without that slide the comparison stands nowhere else: it is drawn
// whatever room it takes (beside the text; else under the table for itself, the text after it at the full width; else beside the
// text on its own slide), and that slide's own words on the dates and on the tax follow the paragraphs here, so that no figure is
// without its basis (D460).

import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { chromeSlide, type Logo } from '../chrome.ts';
import { addFittedTable, fittedCell, pageHeights } from '../client-table.ts';
import { DECK_EMPTY, deckUnitName } from '../deck-format.ts';
import { CONTENT_AREA, fitTable, type FitTable } from '../fit.ts';
import { deckFootnote } from '../deck-notes.ts';
import { xmlSafe } from '../postprocess.ts';
import { slideProse } from '../prose.ts';
import type { Box } from '../units.ts';
import type { TableRowKind } from '../table-style.ts';
import { NO_MARGINAL_RELIEF, PLAN_TAX, type PlanTaxVM } from '../../../views/plan-tax-vm.ts';
import { stagesAlone, type PlanStagesVM, type StageCompareLine } from '../../../views/plan-stages-vm.ts'; // CR-0067, D529
import { planTaxLines, planTaxPrinted, type PlanTaxPrinted } from '../../../views/plan-tax-detail.ts';
import { PLAN_TWO_WAYS, twoWaysLines } from '../../../views/plan-two-ways.ts'; // CR-0082: one printing for the slide, the screen and the sheet
import { drawBullets, fitBullets, type BulletPage, type RichBullet } from './C-44-portfolio-observations.ts';
import { C54_LAYOUT, goldHeading, textNeed } from './C-54-weighted-analytics.ts';

export const C39_ID = 'C-39';
export const C39_TITLE = PLAN_TAX.title;
/** A tax of nothing, as a client reads it. */
export const C39_NIL = 'Nil';
/** Title, two headings and a third with the two ways, the paragraphs, the footnote, the preview marker. */
export const C39_LAYOUT = {
  textBoxBudget: 7, rowMax: 30, textMax: 14,
  /** CR-0067, the two ways beside the text: the share of the width the text keeps, the room between the two, and the height of a
   * row their table is given (so that its type stays near the text's: a row of 18.5 pt holds 11 pt). */
  stages: { text: 0.56, between: 9, row: 18.5 },
  /** The types the paragraphs are measured at, in turn, for the room the table keeps under it: 12 pt as designed, then smaller, down
   * to the least type of a dense table (FIT.table.denseMin). The first that holds every paragraph under the whole table is taken. */
  textSizes: [12, 11, 10, 9],
  /** The least type the paragraphs are drawn at while they were measured at 11 pt or more (as C-54 draws its own). */
  textMin: 11,
  /** CR-0082 (V-274): the figures are not to be the smallest thing on the slide. Where the table's type would be under the text's, the
   * text gives way first, down to this type and no further for that reason: under it the text goes only to save a slide (textSizes). */
  textFloor: 10,
} as const;

type TaxOn = Extract<PlanTaxVM, { kind: 'tax' }>;
export type C39Line = { key: string; kind: TableRowKind; cells: string[] };

/** The table's heading, with the one unit of its amounts. */
export const C39_TABLE_HEAD = `${PLAN_TAX.tableHead} (${deckUnitName('lakh').toUpperCase()})`;

/** CR-0067: over the table of the two ways, with the one unit of its amounts; and its column heads. */
export const C39_STAGES = { head: 'ALL NOW, OR IN STAGES', heads: PLAN_TWO_WAYS.heads } as const;
export const C39_STAGES_HEAD = `${C39_STAGES.head} (${deckUnitName('lakh').toUpperCase()})`;
export type C39StageLine = { key: string; kind: TableRowKind; cells: string[] };
/**
 * The lines of the two ways as the slide prints them: the cells of views/plan-two-ways.ts twoWaysLines, which the screen and the
 * sheet print too (CR-0082), in the slide's words for what is not known and for nothing. "NA" is never "Nil". An amount of exactly
 * nothing has the mark the table of the investors gives it on this slide (V-274: "Nil" on a line of a tax, "-" on any other line);
 * one that only rounds to nothing in the slide's unit reads 0.00; "-" stands too for what selling everything now sells, and is
 * taxed, in a later year; a side that has no figure of its kind is empty. `fy`: the review's financial year (the year everything
 * falls in if sold now).
 */
export function c39StageLines(compare: readonly StageCompareLine[], fy: number): C39StageLine[] {
  return twoWaysLines(compare, fy, { unknown: DECK_EMPTY.unknown, none: DECK_EMPTY.none, nil: C39_NIL }).map((l): C39StageLine => ({ key: l.key, kind: l.total ? 'grandTotal' : 'body', cells: l.cells.map(slideProse) }));
}
/** The two ways for a deck. `alone` (D529): the deck does not hold What to Sell, and When, so the comparison stands nowhere else in
 * it: it is drawn whatever room it takes, and `notes`, that slide's own words on the dates and the tax (views/plan-stages-vm.ts
 * stagesAlone), follow the slide's paragraphs. Not alone: drawn only where it adds no slide, and `notes` is empty. */
export type C39Stages = { lines: C39StageLine[]; alone: boolean; notes: ReadonlyArray<{ id: string; lead: string; text: string }> };
/** Only where some sale has a later date: else the two ways are one (D508) and there is nothing to set side by side. `withDates`: the
 * deck also holds What to Sell, and When. */
export function c39StagesOf(stages: PlanStagesVM | null | undefined, withDates: boolean): C39Stages | null {
  if (!stages || stages.kind !== 'stages' || stages.onlyTicked !== null) return null;
  return { lines: c39StageLines(stages.compare, stages.engine.fy), alone: !withDates, notes: withDates ? [] : stagesAlone(stages) };
}

/**
 * The amounts as the table prints them, in hundredths of a ₹ Lakh, and the table's lines: the view-model's own (CR-0066:
 * views/plan-tax-detail.ts, one function for this slide, the block of section 6 and the workbook's sheet). Here: the deck's
 * words for an amount not known ("NA"), an amount of nothing ("-") and a tax of nothing ("Nil"), and the slide's prose.
 */
export type C39Printed = PlanTaxPrinted;
export const c39Printed = planTaxPrinted;
export function c39Lines(vm: TaxOn): C39Line[] {
  return planTaxLines(vm, { unknown: DECK_EMPTY.unknown, none: DECK_EMPTY.none, nil: C39_NIL }).map((l): C39Line => ({ key: l.key, kind: l.total ? 'grandTotal' : 'body', cells: l.cells.map(slideProse) }));
}

/** The paragraphs as the deck draws them (C-54's drawParagraphs): the lead bold, the same indent. */
const bulletsOf = (ps: ReadonlyArray<{ lead: string; text: string }>): RichBullet[] => ps.map((p) => [{ text: `${xmlSafe(p.lead)} `, bold: true }, { text: xmlSafe(p.text) }]);
const INDENT = 12;

/** `pages`: every slide of the piece; `textPages`: the slides the text has of its own, 0 where it stands under the table;
 * `paragraphs`: how many paragraphs were drawn, which is every paragraph of the view-model. */
export type C39Result = { pages: number; textPages: number; paragraphs: number; footnote: string; size: number; textSize: number; lines: C39Line[]; /** CR-0067: the lines of the two ways drawn; none where the deck has none. */ stages: C39StageLine[]; charts: [] };
export function renderC39(pptx: PptxPresentation, vm: TaxOn, opts: { logo: Logo | null; previewMarker: string | null; measure: Measure; /** CR-0067: the two ways (c39StagesOf). */ stages?: C39Stages | null }): C39Result {
  const { measure } = opts;
  const L = C54_LAYOUT;
  const header = PLAN_TAX.heads.map(slideProse), rows = c39Lines(vm);
  const ways = opts.stages && opts.stages.lines.length > 0 ? opts.stages : null;
  // D529: in a deck without What to Sell, and When the two ways have their basis here, in that slide's words, after the slide's own paragraphs
  const once = vm.paragraphs.some((p) => p.text.includes(NO_MARGINAL_RELIEF)); // D548: said once on this slide, in its own paragraph on the surcharge
  const paragraphs = [...vm.paragraphs, ...(ways?.alone ? ways.notes.map((p) => ({ ...p, id: `stages-${p.id}`, text: once ? p.text.replace(` ${NO_MARGINAL_RELIEF}`, () => '') : p.text })) : [])].map((p) => ({ id: p.id as string, lead: slideProse(p.lead), text: slideProse(p.text) }));
  const head = L.heading + 3, w = CONTENT_AREA.w;
  const foot = deckFootnote(vm.foot.map(slideProse), measure);
  const last = rows[rows.length - 1]!;
  /** The table, with this much room kept under the rows of its last page. */
  const fit = (keep: number): FitTable<C39Line> => fitTable<C39Line>({
    box: { x: CONTENT_AREA.x, y: 0, w, h: CONTENT_AREA.h - L.under - head }, header, rows, cells: (r) => ({ texts: r.cells, bold: r.kind !== 'body' }), wrap: [0], shares: [2.2, 1.1, 1.1, 1.1, 1, 1, 1.2, 1.2, 1.1, 1.2], dense: true, onePage: true, rowMax: C39_LAYOUT.rowMax,
    kinds: { isTotal: (r) => r.kind === 'grandTotal', isGroupHeader: () => false, totalOnce: true }, measure, ...(keep > 0 ? { reserve: (own: readonly C39Line[]) => (own.includes(last) ? keep : 0) } : {}),
  });
  let alone: FitTable<C39Line> | null = null;
  /** The table laid out for itself. */
  const bare = (): FitTable<C39Line> => (alone ??= fit(0));
  const bottom = CONTENT_AREA.y + CONTENT_AREA.h - L.under;
  /** The room under the rows of a table's last page; and, of a box, the part the paragraphs have under their heading. */
  const under = (f: FitTable<C39Line>): Box => { const y = CONTENT_AREA.y + head + pageHeights(f.pages[f.pages.length - 1]!).reduce((a, h) => a + h, 0) + L.gap; return { x: CONTENT_AREA.x, y, w, h: bottom - y }; };
  const inside = (box: Box): Box => ({ x: box.x, y: box.y + L.heading + 4, w: box.w, h: box.h - L.heading - 4 });
  const bullets = bulletsOf(paragraphs);
  const whole: Box = { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w, h: bottom - CONTENT_AREA.y };
  const stageHeader = C39_STAGES.heads.map(slideProse);
  /**
   * The slide laid out with the two ways (`stage`) or without them. Their table is sized once, for itself: a row of its own height
   * each, so that its type stays near the text's. Beside the text it stands on the right, and the text keeps the left of the room.
   */
  const arrange = (stage: readonly C39StageLine[] | null) => {
    const S = C39_LAYOUT.stages, wText = stage ? Math.round(w * S.text) : w, xStage = CONTENT_AREA.x + wText + S.between, wStage = w - wText - S.between;
    const st = stage ? fitTable<C39StageLine>({
      box: { x: xStage, y: 0, w: wStage, h: (stage.length + 1) * S.row }, header: stageHeader, rows: stage, cells: (r) => ({ texts: r.cells, bold: r.kind !== 'body' }), wrap: [0], shares: [3.2, 1.2, 1.2, 1.3], dense: true, onePage: true, rowMax: S.row,
      // no row is the pager's total: the line of the tax in all keeps its place among the lines, and is only drawn as a total
      kinds: { isTotal: () => false, isGroupHeader: () => false }, measure,
    }) : null;
    if (st && (st.pages.length !== 1 || !st.fits)) throw new Error(`${C39_ID}: the table of the two ways does not fit (${stage!.length} lines)`);
    const stageNeed = st ? head + pageHeights(st.pages[0]!).reduce((a, h) => a + h, 0) : 0;
    /** The text's part of a box it shares with the two ways (the whole box where there are none). */
    const beside = (box: Box): Box => ({ ...box, w: wText });
    // 1. Under the table: the first type at which the table, on no more slides than it needs for itself, leaves room for every
    // paragraph and, on their right, for the two ways.
    let kept: FitTable<C39Line> | null = null, below: BulletPage | null = null;
    for (const z of C39_LAYOUT.textSizes) {
      const f = fit(Math.max(textNeed(paragraphs, wText, z, measure) + L.heading + 4, stageNeed) + L.gap);
      if (f.pages.length > 1 && f.pages.length > bare().pages.length) continue; // the text may not cost the table a slide
      if (under(f).h < stageNeed) continue; // nor may the two ways stand lower than the page
      // CR-0082 (V-274): nor may the text make the figures the smallest thing on the slide. Where the table's type comes out under the
      // text's, the text gives way first: it is measured at the next smaller type, which leaves the table more room, down to the floor;
      // and it is drawn no larger than the table's type, though never under the floor for that alone. (A text measured above the
      // floor stands under a table of at least its own type, so the most it is drawn at is never under the least.)
      if (z > C39_LAYOUT.textFloor && f.size < z) continue;
      const most = Math.min(C39_LAYOUT.textMax, Math.max(C39_LAYOUT.textFloor, f.size));
      const fitted = fitBullets(bullets, inside(beside(under(f))), most, INDENT, measure, Math.min(z, C39_LAYOUT.textMin));
      if (fitted.length === 1) { kept = f; below = fitted[0]!; break; }
    }
    // 2. No room for the text under the table at the least type: the text goes to a slide of its own (to more, if it must). The two
    // ways then stand under the table, the figures together, where that costs the table no slide, and the text has the full width.
    // 3. Where the table leaves them no room either, it keeps its page whole and they stand beside the text on its first slide.
    let figures: FitTable<C39Line> | null = null;
    if (!kept && st) { const f = fit(stageNeed + L.gap); if (f.pages.length <= bare().pages.length && under(f).h >= stageNeed) figures = f; }
    const t = kept ?? figures ?? bare();
    const shared = st !== null && !kept && !figures, textBox = shared ? beside(whole) : whole;
    const own = below ? [] : fitBullets(bullets, inside(textBox), C39_LAYOUT.textMax, INDENT, measure, Math.min(...C39_LAYOUT.textSizes));
    return { st, t, below, figures: figures !== null, shared, textBox, own, beside, xStage, wStage, pages: t.pages.length + own.length };
  };
  // D529: with What to Sell, and When in the deck the two ways stand here only where they add no slide; without it, whatever they take
  const lone = arrange(null), both = ways ? arrange(ways.lines) : null;
  const A = both && (ways!.alone || both.pages <= lone.pages) ? both : lone;
  const { st, t, below, own, pages } = A;
  const drawText = (s: ReturnType<typeof chromeSlide>, box: Box, page: BulletPage): void => {
    goldHeading(s, { ...box, h: L.heading }, PLAN_TAX.textHead, `${C39_ID} text heading`);
    drawBullets(s, page, inside(box), INDENT, `${C39_ID} text`);
  };
  /** The table of the two ways under its own heading, its top left corner at (x, y). */
  const drawStages = (s: ReturnType<typeof chromeSlide>, x: number, y: number): void => {
    if (!st) return;
    goldHeading(s, { x, y, w: A.wStage, h: L.heading }, slideProse(C39_STAGES_HEAD), `${C39_ID} stages heading`);
    addFittedTable(s, st, { x, y: y + head, name: `${C39_ID} stages table` }, [
      stageHeader.map((h): PptxTableCell => fittedCell(st, 'header', h)),
      // a difference is neither a gain nor a loss: a figure under nothing keeps the type's own colour here
      ...st.pages[0]!.rows.map((r) => r.cells.map((c, i): PptxTableCell => fittedCell(st, r.kind, c, { name: i === 0 }))),
    ], pageHeights(st.pages[0]!));
  };
  t.pages.forEach((page, p) => {
    const s = chromeSlide(pptx, { title: C39_TITLE, page: p + 1, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    goldHeading(s, { x: CONTENT_AREA.x, y: CONTENT_AREA.y, w, h: L.heading }, slideProse(C39_TABLE_HEAD), `${C39_ID} table heading`);
    addFittedTable(s, t, { x: CONTENT_AREA.x, y: CONTENT_AREA.y + head, name: `${C39_ID} table` }, [
      header.map((h): PptxTableCell => fittedCell(t, 'header', h)),
      ...page.rows.map((r) => r.cells.map((c, i): PptxTableCell => fittedCell(t, r.kind, c, { name: i === 0, negative: i > 0 && /^-/.test(c) && c !== DECK_EMPTY.none }))),
    ], pageHeights(page));
    if (p !== t.pages.length - 1) return;
    const u = under(t);
    if (below) { drawText(s, A.beside(u), below); drawStages(s, A.xStage, u.y); } else if (A.figures) drawStages(s, CONTENT_AREA.x, u.y);
  });
  own.forEach((page, i) => {
    const s = chromeSlide(pptx, { title: C39_TITLE, page: t.pages.length + i + 1, pages, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    drawText(s, A.textBox, page);
    if (A.shared && i === 0) drawStages(s, A.xStage, whole.y);
  });
  // every paragraph is drawn, or no deck is made: a client's slide never says less than the estimate has to say
  const drawn = below ? below.bullets.length : own.reduce((n, page) => n + page.bullets.length, 0);
  if (drawn !== paragraphs.length) throw new Error(`${C39_ID}: ${drawn} of ${paragraphs.length} paragraphs drawn`);
  return { pages, textPages: own.length, paragraphs: drawn, footnote: foot.text, size: t.size, textSize: below?.size ?? own[0]?.size ?? 0, lines: rows, stages: st && ways ? [...ways.lines] : [], charts: [] };
}

export function c39Renderer(vm: PlanTaxVM, measure: Measure, stages: C39Stages | null = null): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C39_ID) throw new Error(`the C-39 renderer cannot draw ${slide.id}`);
    if (vm.kind !== 'tax') throw new Error(`${C39_ID}: ${vm.line}`);
    const r = renderC39(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, stages });
    return { pages: r.pages, charts: r.charts };
  };
}
