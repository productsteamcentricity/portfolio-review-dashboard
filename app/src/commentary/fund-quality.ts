// CR-0043 (D330): the tables and charts of the supporting CIO pages in the deck's one unit of money.

import type { S2DeckPage, S2PageVM } from '../views/cio-stage2-vm.ts';
import type { DisplayUnit } from '../model/review.ts';
import { deckAmount, deckMoney } from '../exports/pptx/deck-format.ts';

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
