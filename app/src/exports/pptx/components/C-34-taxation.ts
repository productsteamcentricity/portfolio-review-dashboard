// W-176: the Taxation slides C-34 to C-38 (deck-design-system.md §4: tax-lt-st, tax-totals, tax-holding-detail,
// tax-harvesting, tax-losses), a port of the live deck's TAXATION block (08_exporters.js): the same five slides, the same
// tables, columns and footnotes, at the deck's scope (family or one client; the harvest assumptions are section 7's). Every figure is the tab's view-model's (views/tax-vm.ts);
// nothing here computes a value. Native editable tables and text (never a picture), drawn by the shared flow
// (C-15-analytics-equity.ts renderFlow) in one full-width column; a table that does not fit runs onto further slides, so a
// long book never overflows. The live deck cut the class table at 14 rows and the totals at a page; here they continue.
//
// Defaults awaiting the owner: the column widths; the slide titles use a colon in place of the live's em dash (D-029).

import type { PptxPresentation } from '../pptxgen-types.ts';
import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { kpiTile, KPI } from '../blocks.ts';
import { renderFlow, sentence, type FlowCell, type FlowResult, type FlowRow, type FlowTable } from './C-15-analytics-equity.ts';
import { xmlSafeCopy } from './C-21-holdings-sheet.ts';
import type { TaxCell, TaxHarvestVM, TaxRollRow, TaxVM } from '../../../views/tax-vm.ts';
import type { Figure } from '../../../views/overview-vm.ts';

type TaxOn = Extract<TaxVM, { kind: 'tax' }>;
export const C34_TITLES: Readonly<Record<string, string>> = {
  'C-34': 'Taxation: Long Term vs Short Term', 'C-35': 'Taxation: Totals', 'C-36': 'Taxation: Holding Detail',
  'C-37': 'Tax Harvesting', 'C-38': 'Tax Harvesting: Holdings at a Loss',
};
/** One full-width column: the content band of every slide (13 to 947 points). */
/**
 * Text boxes a slide (§8 item 7; a default awaiting the owner, as the other flow slides'): title, footnote, preview marker, a label
 * per table, the notes box, and on the first page of C-34 and C-37 the three tiles' value and label.
 */
export const C34_LAYOUT = { textBoxBudget: { first: 13, continued: 7 } } as const;
const FULL = [{ x: 13, w: 934 }] as const;
const KPI_TOP = 76;
const BELOW_KPI = KPI_TOP + KPI.h + 10;

const f = (figure: Figure): FlowCell => ({ figure });
const t = (text: string): FlowCell => ({ text });
type Ctx = { logo: Parameters<typeof renderFlow>[1]['logo']; previewMarker: string | null; scopeLabel?: string };
/** The deck's scope sentence first in every footnote ("Family.", "Client: ..."), as the other content slides. */
/** W-163 (D189): a client slide says "portfolio file" and "transactions file", never "base file" or "IRR file". */
const plain = (x: string): string => x.replace(/\bbase file(s?)\b/g, 'portfolio file$1').replace(/\bIRR file(s?)\b/g, 'transactions file$1');
const scoped = (ctx: Ctx, lead: string[]): string[] => (ctx.scopeLabel ? [sentence(ctx.scopeLabel), ...lead] : lead).map(plain);
const c = (x: TaxCell): FlowCell => ('figure' in x ? { figure: x.figure } : { text: x.text });

function title(vm: TaxOn, id: string): string {
  return `${C34_TITLES[id] as string}${vm.scope === 'family' ? '' : `, ${vm.scopeLabel}`}`;
}

/** Three KPI tiles across the top of the first page, as the live deck's kpi(). */
function kpis(tiles: Array<{ figure: Figure; label: string; name: string }>) {
  return (slide: Parameters<NonNullable<Parameters<typeof renderFlow>[1]['decorate']>>[0], page: number): void => {
    if (page !== 1) return;
    const w = KPI.w; const gap = (934 - 3 * w) / 2;
    tiles.forEach((k, i) => kpiTile(slide, 13 + i * (w + gap), KPI_TOP, { display: k.figure.display, label: k.label, name: k.name, labelLines: 2 }));
  };
}

export function renderC34(pptx: PptxPresentation, vm: TaxOn, measure: Measure, ctx: Ctx): FlowResult {
  const u = `CMV (${vm.unitHead}.)`;
  const rows: FlowRow[] = vm.classes.map((r) => ({ key: r.key, cells: [t(r.cls), t(r.ltAfter), t(r.ltRate), t(r.stRate), c(r.lt), c(r.st), f(r.gl), f(r.cmv)] }));
  const table: FlowTable = { id: 'classes', label: 'By tax class', heads: ['Tax class', 'Long term after', 'LTCG rate', 'STCG rate', 'LTCG G/L', 'STCG G/L', 'Total G/L', u], colW: [220, 130, 80, 80, 105, 105, 105, 105], rows };
  const k = vm.kpis;
  return renderFlow(pptx, {
    id: 'C-34', title: title(vm, 'C-34'), tables: [table], lead: scoped(ctx, [vm.deck.classFoot]), general: [], notes: [],
    columns: FULL, top: BELOW_KPI, logo: ctx.logo, measure, previewMarker: ctx.previewMarker,
    decorate: kpis([
      { figure: k.lt, label: `LTCG Gain/Loss (on ${k.ltCmv.display.text} long term)`, name: 'C-34 ltcg' },
      { figure: k.st, label: `STCG Gain/Loss (on ${k.stCmv.display.text} short term)`, name: 'C-34 stcg' },
      { figure: k.gl, label: `Total Gain/Loss (unclassified ${k.unclass.display.text}${k.fundLevel ? `; fund level ${k.fundLevel.gain.display.text}` : ''}${k.glMissing ? `; ${k.glMissing} without invested value` : ''})`, name: 'C-34 total' },
    ]),
  });
}

export function renderC35(pptx: PptxPresentation, vm: TaxOn, measure: Measure, ctx: Ctx): FlowResult {
  const fl = vm.fundColumn;
  const heads = (first: string): string[] => [first, 'Holdings', 'CMV', 'LTCG G/L', 'STCG G/L', 'Unclass.', ...(fl ? ['Fund level'] : []), 'Total G/L'];
  const colW = fl ? [107, 42, 50, 50, 50, 50, 50, 50] : [125, 45, 55, 55, 55, 55, 55];
  const row = (r: TaxRollRow, total = false): FlowRow => ({ key: r.key, total, cells: [t(r.label), t(String(r.n)), f(r.cmv), f(r.lt), f(r.st), f(r.unclass), ...(fl ? [f(r.fund)] : []), f(r.gl)] });
  const tables: FlowTable[] = [
    { id: 'product', label: 'By product', heads: heads('Product'), colW, rows: vm.products.map((r) => row(r)) },
    { id: 'asset', label: 'By asset class', heads: heads('Asset class'), colW, rows: vm.assets.map((r) => row(r)) },
    { id: 'grand', label: `${vm.scopeLabel}: grand total`, heads: heads(''), colW, rows: [row({ ...vm.grand, label: 'All products, all asset classes' }, true)] },
  ];
  return renderFlow(pptx, {
    id: 'C-35', title: title(vm, 'C-35'), tables,
    lead: scoped(ctx, [
      '*Product is the base file’s own Product column and asset class its own asset tag; neither is re-derived. Both roll-ups cover the same holdings, so each sums to the grand total. Unclassified is Gain/Loss not split into long and short term (no reconciled lot history, no tax class, ELSS units in lock-in, or a PMS or Cat I/II AIF, which is not split), carried at the total.'
      + (fl ? ' Fund level is the Gain/Loss of Cat III AIFs, taxed inside the fund.' : ''),
      ...(vm.glMissingNote ? [vm.glMissingNote] : []),
    ]),
    general: [], notes: [], logo: ctx.logo, measure, previewMarker: ctx.previewMarker,
  });
}

export function renderC36(pptx: PptxPresentation, vm: TaxOn, measure: Measure, ctx: Ctx): FlowResult {
  const rows: FlowRow[] = [];
  for (const k of vm.classes) {
    if (k.holdings.length === 0) continue;
    const ns = 'text' in k.lt ? k.lt.text : null;
    rows.push({ key: `${k.key}.banner`, cells: [t(`${k.cls}: ${k.n} holding${k.n === 1 ? '' : 's'}`), t(''), t(''), t(''), t(''), t(''),
      ns ? t(ns) : f(k.ltCmv), c(k.lt), t(''), ns ? t(ns) : f(k.stCmv), c(k.st), t(String(k.lots))] });
    for (const h of k.holdings) {
      const s = h.split;
      rows.push({ key: h.key, cells: [t(h.name), t(h.client), t(h.units), t(h.first), t(h.latest),
        ...('why' in s ? Array.from({ length: 6 }, () => t(s.short)) : [t(s.ltUnits), f(s.ltCmv), f(s.ltGain), t(s.stUnits), f(s.stCmv), f(s.stGain)]),
        t(String(h.lots))] });
    }
  }
  const T = vm.classTotal;
  rows.push({ key: 'grand', total: true, cells: [t(`GRAND TOTAL${vm.scope === 'family' ? '' : `, ${vm.scopeLabel}`}: ${T.nPos} holding${T.nPos === 1 ? '' : 's'}`), t(''), t(''), t(''), t(''), t(''),
    f(T.ltCmv), f(T.lt), t(''), f(T.stCmv), f(T.st), t(String(T.lots))] });
  const table: FlowTable = {
    id: 'detail', label: 'By holding, grouped by tax class',
    heads: ['Holding', 'Client', 'Units', 'First lot', 'Latest lot', 'LTCG units', 'Amt. avail. (LTCG)', 'LTCG G/L', 'STCG units', 'Amt. avail. (STCG)', 'STCG G/L', 'Lots'],
    colW: [190, 85, 68, 60, 60, 68, 78, 68, 68, 78, 68, 43], rows,
  };
  return renderFlow(pptx, {
    id: 'C-36', title: title(vm, 'C-36'), tables: [table], lead: scoped(ctx, [vm.deck.detailFoot, `The grand total is for the whole ${vm.scope === 'family' ? 'family' : 'client'}, printed once, on the last page.`]), general: [], notes: [],
    columns: FULL, logo: ctx.logo, measure, previewMarker: ctx.previewMarker,
  });
}

export function renderC37(pptx: PptxPresentation, vm: TaxOn, H: TaxHarvestVM, measure: Measure, ctx: Ctx): FlowResult {
  const rows: FlowRow[] = H.deckPools.map((p) => ({ key: p.key, cells: [t(p.cls), t(p.term), t(p.rate), f(p.gross), c(p.used), f(p.left), c(p.tax)] }));
  if (H.exemptionRow) rows.push({ key: 'exemption', cells: [t(`${H.exemptionRow.label}${H.multi ? ' (each client’s own)' : ''}`), t('Long term'), t(H.exemptionRow.rate), t(''), t(''), f(H.exemptionRow.left), f(H.exemptionRow.tax)] });
  const table: FlowTable = { id: 'pools', label: 'Gain pools after set-off', heads: ['Gain pool', 'Head', 'Rate', 'Gain', 'Loss set off', 'Taxable after', 'Tax after'], colW: [300, 100, 100, 110, 110, 107, 107], rows };
  return renderFlow(pptx, {
    id: 'C-37', title: title(vm, 'C-37'), tables: [table],
    lead: scoped(ctx, [...H.deckNotes, `${H.footnotes[0] as string} ${H.footnotes.slice(1).join(' ')}`]),
    general: [], notes: [], columns: FULL, top: BELOW_KPI, logo: ctx.logo, measure, previewMarker: ctx.previewMarker,
    decorate: kpis([
      { figure: H.kpis.before, label: 'Estimated tax before harvesting', name: 'C-37 before' },
      { figure: H.kpis.after, label: 'After setting off available losses', name: 'C-37 after' },
      { figure: H.kpis.saving, label: 'Estimated tax saved', name: 'C-37 saving' },
    ]),
  });
}

export function renderC38(pptx: PptxPresentation, vm: TaxOn, H: TaxHarvestVM, measure: Measure, ctx: Ctx): FlowResult {
  const dash = (x: Figure | null): FlowCell => (x ? f(x) : t('—'));
  const rows: FlowRow[] = H.candidates.map((x) => ({ key: x.key, cells: [t(x.name), t(x.client), t(x.cls), f(x.cmv), dash(x.lt), dash(x.st), f(x.total)] }));
  const T = H.candidateTotal!;
  rows.push({ key: 'grand', total: true, cells: [t(`GRAND TOTAL${vm.scope === 'family' ? '' : `, ${vm.scopeLabel}`}: ${T.n} holding${T.n === 1 ? '' : 's'}`), t(''), t(''), f(T.cmv), f(T.lt), f(T.st), f(T.total)] });
  const table: FlowTable = { id: 'losses', label: 'Holdings sitting at a loss, largest loss first', heads: ['Holding', 'Client', 'Tax class', 'CMV', 'Long-term loss', 'Short-term loss', 'Total loss'], colW: [300, 140, 190, 76, 76, 76, 76], rows };
  return renderFlow(pptx, {
    id: 'C-38', title: title(vm, 'C-38'), tables: [table],
    lead: scoped(ctx, [`Largest loss first. A short-term loss may be set against both short- and long-term gains; a long-term loss only against long-term gains. The grand total covers every holding at a loss for the whole ${vm.scope === 'family' ? 'family' : 'client'}. Selling is a decision for the adviser: this slide lists what is available, not a recommendation.`]),
    general: [], notes: [], columns: FULL, logo: ctx.logo, measure, previewMarker: ctx.previewMarker,
  });
}

/** The renderers of C-34 to C-38 for the screen deck; each refuses a slide the view-model has no figures for. */
export function taxRenderers(source: TaxVM, measure: Measure, scopeLabel?: string): Record<string, ContentRenderer> {
  const one = (id: string, draw: (pptx: PptxPresentation, vm: TaxOn, ctx: Ctx) => FlowResult): ContentRenderer => (pptx, slide, ctx) => {
    if (slide.id !== id) throw new Error(`the ${id} renderer cannot draw ${slide.id}`);
    if (source.kind !== 'tax') throw new Error(`${id}: ${source.text}`);
    const r = draw(pptx, xmlSafeCopy(source), { ...ctx, ...(scopeLabel ? { scopeLabel } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
  const harvest = (vm: TaxOn, id: string): TaxHarvestVM => {
    if (!vm.harvest || 'why' in vm.harvest) throw new Error(`${id}: no harvest in the scope`);
    return vm.harvest;
  };
  return {
    'C-34': one('C-34', (p, vm, ctx) => renderC34(p, vm, measure, ctx)),
    'C-35': one('C-35', (p, vm, ctx) => renderC35(p, vm, measure, ctx)),
    'C-36': one('C-36', (p, vm, ctx) => renderC36(p, vm, measure, ctx)),
    'C-37': one('C-37', (p, vm, ctx) => renderC37(p, vm, harvest(vm, 'C-37'), measure, ctx)),
    'C-38': one('C-38', (p, vm, ctx) => renderC38(p, vm, harvest(vm, 'C-38'), measure, ctx)),
  };
}
