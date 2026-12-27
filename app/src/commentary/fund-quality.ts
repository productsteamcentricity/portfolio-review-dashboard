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
import { deckDifference, deckPct } from '../exports/pptx/deck-format.ts';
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
