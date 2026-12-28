// W-178: C-40, the Centricity AI Analyst's slides (deck-design-system.md C-40; parity row E-69; the live deck's 'aia' group,
// 08_exporters.js), in a With Rebalancing deck only: the plan summary (three KPI tiles, the action counts, the portfolio-level
// effect with its direction), the source-to-destination table, the rationale of each holding acted on, and the holdings not
// assessed. Each says it is a draft for the adviser (the live page's words). Native editable tables in Cambria with the design
// system's tokens; every cell is the view-model's text (views/ai-analyst-vm.ts, the screen's), nothing is computed here.
//
// Departures from the live slides (listed in the W-178 report): the rationale is a paginated two-column table instead of
// three text boxes a slide (a long rationale then runs on instead of overflowing its box); amounts are in the review's unit
// (OD-35), named in the footnote; the column widths are the live inches scaled to the 934 pt table.

import type { PptxPresentation, PptxTableCell } from '../pptxgen-types.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import type { AiaResult } from '../../../engine/ai-analyst/types.ts';
import type { DisplayUnit } from '../../../model/review.ts';
import { chromeSlide, colour, FONT, typeSize, type ColourToken } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import { inchBox } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import { slideProse } from '../prose.ts';
import { DECK_EMPTY, deckDifference, deckPct } from '../deck-format.ts';
import { addFittedTable, clientFootnote, pageHeights } from '../client-table.ts';
import { FIT, fitTable } from '../fit.ts';
import { addKpiStrip, KPI_STRIP_LAYOUT } from '../native-objects.ts';
import { plainText } from '../../../views/format.ts';
import { addOverflow, fitFootnote, headerCell, tableBorders } from './C-21-holdings-sheet.ts';
import { renderWide, type WideCell, type WideRow } from './C-27-rebalancing.ts';
import { AIA, aiaActing, aiaBoxes, aiaKpis, PROVISIONAL_PLAN } from '../../../views/ai-analyst-vm.ts';
import { formatAmount, formatAmountPlain } from '../../../engine/ai-analyst/text.ts';
import { unitName } from '../../../views/format.ts';

const { unknown: NA, none: NONE } = DECK_EMPTY;
export const C40_ID = 'C-40';
export const C40_TITLE = 'Centricity AI Analyst';

/** The live deck's action colours (ACTCOL): Exit ink, Retain gold, Partial tan, New Addition and Top-Up greys. */
export const C40_ACTION: Readonly<Record<string, { fill: ColourToken; color: ColourToken }>> = {
  Exit: { fill: 'ink', color: 'white' }, Retain: { fill: 'gold', color: 'white' }, 'Partial Rebalance': { fill: 'tan', color: 'ink' },
  'New Addition': { fill: 'grey85', color: 'ink' }, 'Top-Up': { fill: 'grey75', color: 'ink' },
};

/** CR-0043 (D328): beside the adviser's plan (C-27) the draft says that it is another plan. */
export const C40_OWN = "The AI Analyst's own draft, separate from the adviser's plan.";

/** CR-0043: a sentence of the draft in the deck's form: a difference under 1% in bps, from there on as a percentage. */
export const c40Text = (t: string): string => t.replace(/([+-]?)(\d+(?:\.\d+)?) ?pp\b/g, (_all, sign: string, n: string) => `${sign}${deckDifference(Number(n))}`);

/** The draft sentence as a client slide prints it (the screen's AIA.draft names the browser and the embedded data). */
export const C40_DRAFT = 'This is a draft for the adviser to review, not an instruction. Every figure is computed from the portfolio file and the fund data of this review.';

/** The deck's draft line (the live footnote's first sentence) and the data dates. */
export function c40Draft(P: AiaResult): string {
  const v = P.vintages;
  return `*A draft for the adviser, not an instruction. Every figure is computed from the portfolio file and the fund data of this review. `
    + `A full redemption requires at least two independent faults of the fund, one of them from rules 1–4, and a funded destination. `
    + `AMC concentration is assessed at the ${P.amcCap}% Centricity house cap, on the mutual-fund book. `
    + `Ranks ${P.packLoaded ? v.ranks || NA : 'not used, so no fund score is shown'} · manager history ${v.fmgr || NA} · performance ${v.performance || NA} · analytics ${v.analytics || NA}.`;
}

// ---------------------------------------------------------------------------------------------------------------
// The summary

export type SummaryTable = { heads: string[]; colW: number[]; rows: WideCell[][] };
export function c40Summary(P: AiaResult, unit: DisplayUnit): { kpis: { value: string; label: string }[]; actions: SummaryTable; effect: SummaryTable } {
  const sm = P.summary!;
  const kpis = aiaKpis(P, unit).map((k, i) => ({ value: k.value, label: i === 2 ? `Holdings assessed${sm.notAssessed ? ` · ${sm.notAssessed} not` : ''}` : k.label.charAt(0).toUpperCase() + k.label.slice(1) }));
  const boxes = aiaBoxes(P, unit);
  const actions: SummaryTable = {
    heads: ['Action', 'Count', 'Value'], colW: [140, 56, 104],
    rows: boxes.map((b) => [{ text: b.action, align: 'left', ...C40_ACTION[b.action]! }, { text: String(b.n) }, { text: b.amount || NONE }]),
  };
  const rows: WideCell[][] = [];
  const dir = (label: string, a: number | null, b: number | null): void => {
    if (a === null || b === null) return;
    const better = b < a - 0.005, worse = b > a + 0.005;
    const color: ColourToken = worse ? 'negative' : better ? 'positive' : 'textBody';
    rows.push([{ text: label, align: 'left' }, { text: `${a.toFixed(2)}%` }, { text: `${b.toFixed(2)}%`, color }, { text: worse ? 'worse' : better ? 'improved' : 'unchanged', color }]);
  };
  dir('Highest overlap between two holdings, including hybrid funds', sm.overlapBefore, sm.overlapAfter);
  const bw = sm.amcBeforeWho, aw = sm.amcAfterWho;
  dir(`Largest AMC concentration${bw && aw && bw !== aw ? ` (before: ${bw}; after: ${aw})` : aw ? ` (${aw})` : ''}`, sm.amcBefore, sm.amcAfter);
  rows.push([{ text: 'Number of funds', align: 'left' }, { text: String(sm.fundsBefore) }, { text: String(sm.fundsAfter) },
    { text: sm.fundsAfter < sm.fundsBefore ? 'simplified' : sm.fundsAfter > sm.fundsBefore ? 'more funds' : 'unchanged' }]);
  return { kpis, actions, effect: { heads: ['Portfolio-level effect', 'Before', 'After', 'Direction'], colW: [330, 76, 76, 90], rows } };
}

const cellOf = (c: WideCell): PptxTableCell => ({
  text: xmlSafe(c.text),
  options: { bold: c.bold === true, color: colour(c.color ?? 'textBody'), fill: { color: colour(c.fill ?? 'white') }, align: c.align ?? 'center', valign: 'middle', border: tableBorders() },
});

/** CR-0049: the summary's strip and its two tables, sized to the page: both tables end at the same height, whatever their rows. */
const SUMMARY = { x: 13, w: 934, strip: 101.5, tables: 161, bottom: 495, gap: 20, actions: 300, rowMax: 100 } as const;

/** The label under the title; it says so when the plan was made without the MF Screener pack (CR-0041). */
const labelOf = (label: string, P: Pick<AiaResult, 'packLoaded'>): string => (P.packLoaded ? label : `${label}. ${PROVISIONAL_PLAN}`);

function renderSummary(pptx: PptxPresentation, P: AiaResult, unit: DisplayUnit, ctx: { logo: Parameters<ContentRenderer>[2]['logo']; previewMarker: string | null }, measure: Measure, notes: string[], besidePlan: boolean): void {
  const s = c40Summary(P, unit);
  const draft = slideProse(c40Draft(P));
  const f = fitFootnote([draft, `Amounts in ${unitName(unit)}.`], measure, [draft]);
  const slide = chromeSlide(pptx, { title: `${C40_TITLE} — Rebalancing Plan`, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: f.text });
  addOverflow(slide, f.overflow, notes);
  sectionLabel(slide, 13, 76, 900, { text: labelOf(besidePlan ? "Executive summary (draft), separate from the adviser's plan" : 'Executive summary (draft)', P), name: `${C40_ID} section label` });
  addKpiStrip(slide, { x: SUMMARY.x, y: SUMMARY.strip, w: SUMMARY.w, h: KPI_STRIP_LAYOUT.h }, s.kpis, C40_ID, true);
  const h = SUMMARY.bottom - SUMMARY.tables;
  const table = (t: SummaryTable, x: number, w: number, name: string): void => {
    // the header stays at its own height, so the box is the one in which the rows alone reach the end of the area
    const row = Math.min(SUMMARY.rowMax, (h - FIT.table.rowMax) / t.rows.length);
    const fit = fitTable<WideCell[]>({
      box: { x, y: SUMMARY.tables, w, h: row * (t.rows.length + 1) }, header: t.heads, rows: t.rows, cells: (r) => ({ texts: r.map((c) => c.text) }), wrap: [0], shares: t.colW, measure,
      rowMax: row, kinds: { isTotal: () => false, isGroupHeader: () => false },
    });
    addFittedTable(slide, fit, { x, y: SUMMARY.tables, name }, [t.heads.map((c) => headerCell(xmlSafe(c))), ...t.rows.map((r) => r.map(cellOf))], pageHeights(fit.pages[0]!));
  };
  table(s.actions, SUMMARY.x, SUMMARY.actions, `${C40_ID} actions table`);
  table(s.effect, SUMMARY.x + SUMMARY.actions + SUMMARY.gap, SUMMARY.w - SUMMARY.actions - SUMMARY.gap, `${C40_ID} effect table`);
}

// ---------------------------------------------------------------------------------------------------------------
// The source-to-destination table, the rationale and the holdings not assessed

export const C40_PAIR_HEADS = ['Fund to be rebalanced', 'Score', 'Rebal. amount', 'Total CMV', 'Actionable', 'Rebalancing opportunity', 'Score', 'Amount invested', 'Total CMV'] as const;
export const C40_PAIR_COLW = [216, 52, 77, 73, 92, 216, 52, 80, 76] as const;
const scoreCell = (score: number | null | undefined, rank: string, pack: boolean): string => (score == null ? (pack ? 'not ranked' : NA) : `${score.toFixed(1)}${rank ? `\n${rank}` : ''}`);

export function c40PairRows(P: AiaResult, unit: DisplayUnit): WideRow[] {
  const n = (v: number): string => formatAmountPlain(v, unit);
  const { acting } = aiaActing(P);
  const rows: WideRow[] = [];
  acting.forEach((r, i) => {
    const g = r.signals.find((x) => x.id === 'score')?.evidence as { score?: number; rank?: number; of?: number } | undefined;
    const src = (first: boolean): WideCell[] => first ? [
      { text: `${plainText(r.name)}${r.merged ? `\n${r.plans.join(' + ')} plans combined` : ''}`, align: 'left' },
      { text: scoreCell(g?.score, g?.rank != null && g.of != null ? `${g.rank}/${g.of}` : '', P.packLoaded) },
      { text: n(r.release) }, { text: n(r.cmv) }, { text: r.action, bold: true, ...C40_ACTION[r.action]! },
    ] : [{ text: '' }, { text: '' }, { text: '' }, { text: '' }, { text: '' }];
    if (!r.destinations.length) {
      rows.push({ key: `s${i}d0`, cells: [...src(true), { text: r.degraded ? 'no destination could be funded' : NONE, align: 'left', color: 'negative' }, { text: NONE }, { text: NONE }, { text: NONE }] });
      return;
    }
    r.destinations.forEach((d, k) => rows.push({
      key: `s${i}d${k}`,
      cells: [...src(k === 0), { text: plainText(d.name), align: 'left' },
        { text: scoreCell(d.desc?.score, d.desc?.rank != null && d.desc.of != null ? `${d.desc.rank}/${d.desc.of}` : '', P.packLoaded) },
        { text: n(d.amount) }, { text: n((d.heldCmv || 0) + d.amount) }],
    }));
  });
  if (acting.length) {
    let rel = 0, src = 0, inv = 0;
    const fin = new Map<string, number>();
    for (const r of acting) { rel += r.release; src += r.cmv; for (const d of r.destinations) { inv += d.amount; fin.set(d.name, (fin.get(d.name) ?? d.heldCmv ?? 0) + d.amount); } }
    const dest = [...fin.values()].reduce((a, b) => a + b, 0);
    rows.push({ key: 'grand', total: true, cells: [
      { text: `GRAND TOTAL: ${acting.length} fund${acting.length === 1 ? '' : 's'} rebalanced`, align: 'left' }, { text: '' }, { text: n(rel) }, { text: n(src) }, { text: '' },
      { text: `${fin.size} distinct destination${fin.size === 1 ? '' : 's'}`, align: 'left' }, { text: '' }, { text: n(inv) }, { text: n(dest) }] });
  }
  return rows;
}

export function c40PairLead(unit: DisplayUnit): string[] {
  return [
    `*“Total CMV” is the whole position — Regular and Direct plans together where both are held; for a destination it is the value after the trade. Amounts in ${unitName(unit)}.`,
    C40_DRAFT,
  ];
}

/** What gives way when the footnote's two lines are full (the screen and the workbook have it). */
export function c40PairGeneral(P: AiaResult): string[] {
  const { retainedFully } = aiaActing(P);
  return [
    'The grand total counts a destination fed by more than one fund once.',
    ...(retainedFully.length ? [`${retainedFully.length} holding${retainedFully.length === 1 ? '' : 's'} retained in full are not listed.`] : []),
  ];
}

export const C40_RATIONALE_HEADS = ['Holding and action', 'Rationale'] as const;
export const C40_RATIONALE_COLW = [250, 684] as const;
export function c40RationaleRows(P: AiaResult, unit: DisplayUnit): WideRow[] {
  return aiaActing(P).acting.map((r, i) => ({
    key: `r${i}`,
    cells: [
      { text: `${plainText(r.name)}\n${r.action}${r.release > 0 ? ` · ${formatAmount(r.release, unit)} (${deckPct(r.releasePct)} of the holding)` : ''}`, align: 'left', bold: true },
      { text: c40Text(r.rationale.map((x) => x.text).join(' ')).replace(`${r.releasePct.toFixed(1)}% of the holding`, () => `${deckPct(r.releasePct)} of the holding`), align: 'left' },
    ],
  }));
}

export const C40_NA_HEADS = ['Holding', 'Client', 'Product', 'Value', 'Weight', 'Why not'] as const;
export const C40_NA_COLW = [244, 93, 115, 86, 72, 324] as const;
export function c40NaRows(P: AiaResult, unit: DisplayUnit): WideRow[] {
  return P.notAssessed.map((x, i) => ({ key: `n${i}`, cells: [
    { text: plainText(x.name), align: 'left' }, { text: x.client, align: 'left' }, { text: x.product, align: 'left' }, { text: formatAmountPlain(x.cmv, unit) }, { text: `${x.wt.toFixed(2)}%` }, { text: x.reason, align: 'left' },
  ] }));
}

/** Every C-40 page (`besidePlan`: the deck holds the adviser's plan too): the summary, the table (when a holding is acted on), the rationale, the holdings not assessed. */
export function c40Renderer(P: AiaResult, unit: DisplayUnit, measure: Measure, besidePlan = false): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C40_ID) throw new Error(`the C-40 renderer cannot draw ${slide.id}`);
    if (!P.ok || !P.recs.length) throw new Error('C-40: the AI Analyst has no draft');
    const notes: string[] = [];
    renderSummary(pptx, P, unit, ctx, measure, notes, besidePlan);
    const lead = (...xs: string[]): string[] => clientFootnote([...(besidePlan ? [C40_OWN] : []), ...xs], measure).kept;
    let pages = 1;
    const base = { logo: ctx.logo, measure, previewMarker: ctx.previewMarker };
    const pairs = c40PairRows(P, unit);
    if (pairs.length) {
      pages += renderWide(pptx, { ...base, id: C40_ID, title: `${C40_TITLE} — Rebalancing`, label: labelOf('Funds to be rebalanced, and the rebalancing opportunity (draft)', P), heads: C40_PAIR_HEADS, colW: C40_PAIR_COLW, rows: pairs, rowMax: 60, lead: lead(...c40PairLead(unit), ...c40PairGeneral(P)), general: [] }).pages;
      pages += renderWide(pptx, { ...base, id: C40_ID, title: `${C40_TITLE} — Analyst Rationale`, label: labelOf('Why each holding is acted on (draft)', P), heads: C40_RATIONALE_HEADS, colW: C40_RATIONALE_COLW, rows: c40RationaleRows(P, unit),
        lead: lead('*Each sentence is composed from the evidence of the holding; a clause with no supporting number is not written. Expected effects are computed from this plan, not asserted.', C40_DRAFT), general: [] }).pages;
    }
    if (P.notAssessed.length) {
      pages += renderWide(pptx, { ...base, id: C40_ID, title: `${C40_TITLE} — Not Assessed`, label: 'Holdings with too little reference data', heads: C40_NA_HEADS, colW: C40_NA_COLW, rows: c40NaRows(P, unit),
        lead: lead('*Listed rather than omitted. A holding with too little reference data to form a view is reported as such and is never given a recommendation by default.', `Amounts in ${unitName(unit)}.`), general: [] }).pages;
    }
    return { pages, charts: [] };
  };
}
