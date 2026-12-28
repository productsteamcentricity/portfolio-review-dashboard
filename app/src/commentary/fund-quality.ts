// CR-0041: the Fund Quality and Risk slide (C-46) in the deck's figures. The engine's page keeps a share at one decimal and a gap in
// whole bps at the plan held; beside the deck's other slides that is a second figure for one quantity. Here the same table is printed
// as those slides print it: shares at two decimals from the unrounded value; a fund's gap to its benchmark from its Regular figure
// and the benchmark's as the Performance slide prints them (D293), in bps under one percent and as a percentage from there on. No
// row, order or view is changed, and a cell without a figure stays as it is.

import type { PortfolioFacts } from '../insights/facts.ts';
import type { InsightRun } from '../insights/index.ts';
import type { D2Figures } from '../insights/tests/cio-d2.ts';
import type { S2DeckPage, S2PageVM } from '../views/cio-stage2-vm.ts';
import { fundName } from '../insights/language/format.ts';
import type { DisplayUnit } from '../model/review.ts';
import { deckAmount, deckDifference, deckMoney, deckPct } from '../exports/pptx/deck-format.ts';
import type { Scene, Tenor } from './observations.ts';

const TABLE = 'quality.funds';
const GAP_OF: Readonly<Record<string, Tenor>> = { g1y: '1Y', g3y: '3Y', g5y: '5Y' };
const IN_BPS = / \((?:bps|basis points)\)$/;

export function deckQuality(page: S2DeckPage, full: S2PageVM['fullTables'], facts: PortfolioFacts, gap: Scene['regularGap'], run: InsightRun): S2DeckPage {
  const raw = full.find((t) => t.id === TABLE);
  if (!raw) return page;
  const keyOf = new Map(facts.funds.map((f) => [fundName(f.label), f.key]));
  const tables = page.tables.map((t) => (t.id !== TABLE || t.rows.length !== raw.rows.length ? t : {
    ...t,
    head: t.head.map((h, i) => (t.keys[i]! in GAP_OF || t.keys[i] === 'alpha' ? h.replace(IN_BPS, () => '') : h)),
    rows: t.rows.map((r, n) => ({
      ...r,
      cells: r.cells.map((c, i) => {
        const k = t.keys[i]!, x = raw.rows[n]!.cells[k];
        if (c.code !== undefined || x === undefined || !('n' in x) || typeof x.n !== 'number') return c;
        if (k === 'share') return { ...c, text: deckPct(x.n * 100) };
        if (k === 'alpha') return { ...c, text: deckDifference(x.n / 100) };
        if (!(k in GAP_OF)) return c;
        const g = gap(keyOf.get(r.cells[0]!.text) ?? '', GAP_OF[k]!);
        return { ...c, text: deckDifference(g === null ? x.n / 100 : -g) };
      }),
    })),
  }));
  // the engine's sentence on the funds' standing prints its share at one decimal: the finding holds the unrounded share
  const d2 = [...run.selection.ranked, ...run.selection.supporting].find((f) => f.testId === 'CIO-D2');
  const shares = d2 ? Object.values((d2.figures as unknown as D2Figures).byReading).map((b) => b.share * 100) : [];
  const words = (t: string): string => t.replace(/(\d+\.\d)%(?= of the equity fund money|, is in the funds read as )/g, (m, one: string) => {
    const hit = [...new Set(shares.filter((s) => s.toFixed(1) === one).map((s) => deckPct(s)))];
    return hit.length === 1 ? hit[0]! : m;
  });
  return { ...page, tables, sections: page.sections.map((s) => ({ ...s, items: s.items.map((i) => (i.edited ? i : { ...i, text: words(i.text) })) })) };
}

/** CR-0043 (D330): the deck's one unit of money. The engine's tables and charts of values are in Crore; in a deck in lakh they print in lakh, from
 * the unrounded value. A deck in Crore is as it was. */
export function inDeckUnit(page: S2DeckPage, full: S2PageVM['fullTables'], unit: DisplayUnit): S2DeckPage {
  if (unit === 'crore') return page;
  const CR = /\(Rs Cr\)/;
  const tables = page.tables.map((t) => {
    const raw = full.find((x) => x.id === t.id);
    const cols = t.head.map((h) => CR.test(h));
    if (!raw || raw.rows.length !== t.rows.length || !cols.includes(true)) return t;
    return {
      ...t, head: t.head.map((h) => h.replace(CR, () => '(Rs lakh)')),
      rows: t.rows.map((r, n) => ({ ...r, cells: r.cells.map((c, i) => {
        const x = raw.rows[n]!.cells[t.keys[i]!];
        return cols[i] && c.code === undefined && x !== undefined && 'n' in x && typeof x.n === 'number' ? { ...c, text: deckAmount(x.n, unit) } : c;
      }) })),
    };
  });
  const charts = page.charts.map((c) => (!CR.test(c.y) ? c : { ...c, y: c.y.replace(CR, () => '(Rs lakh)'), bars: c.bars.map((b) => ({ ...b, value: b.value * 100, text: deckMoney(b.value, unit) })) }));
  return { ...page, tables, charts };
}

/** CR-0048 (D356): the unit of the Cost Efficiency slide (C-47), its values and its fees: a fund's yearly fee is too small to read in Crore. */
export const COST_UNIT: DisplayUnit = 'lakh';

/** C-47 in its one unit: the values, the fees and the chart's bars, each from the unrounded figure. The headers name the unit. */
export function deckCost(page: S2DeckPage, full: S2PageVM['fullTables'], unit: DisplayUnit = COST_UNIT): S2DeckPage {
  const YEARLY = /\(Rs a year\)/;
  const said = unit === 'lakh' ? '(Rs lakh)' : '(Rs Cr)';
  const values = inDeckUnit({ ...page, charts: [] }, full, unit);
  const tables = values.tables.map((t) => {
    const raw = full.find((x) => x.id === t.id);
    const cols = t.head.map((h) => YEARLY.test(h));
    if (!raw || raw.rows.length !== t.rows.length || !cols.includes(true)) return t;
    return {
      ...t, head: t.head.map((h) => h.replace(YEARLY, () => said)),
      rows: t.rows.map((r, n) => ({ ...r, cells: r.cells.map((c, i) => {
        const x = raw.rows[n]!.cells[t.keys[i]!];
        return cols[i] && c.code === undefined && x !== undefined && 'n' in x && typeof x.n === 'number' ? { ...c, text: `${deckAmount(x.n / 1e7, unit)}${/ \(assumed\)$/.test(c.text) ? ' (assumed)' : ''}` } : c;
      }) })),
    };
  });
  const charts = page.charts.map((c) => (c.id !== 'cost.fees' ? c : {
    ...c, y: c.y.replace(/^Fee a year \(Rs(?: Cr| lakh)?\)/, () => `Fee a year ${said}`),
    bars: c.bars.map((b) => ({ ...b, value: b.value / (unit === 'lakh' ? 1e5 : 1e7), text: `${deckMoney(b.value / 1e7, unit)}, ${b.text.slice(b.text.lastIndexOf(', ') + 2)}` })),
  }));
  return { ...page, tables, charts };
}
