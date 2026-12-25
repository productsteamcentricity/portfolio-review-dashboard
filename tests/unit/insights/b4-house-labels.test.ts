// covers: E-44 E-45 U-22 CR-0020 CIO pages: each fund house's figures carry that house's name (ticket W233)
// The fund-house item of several houses above the cap (D264 a) shows each house's share and rupees in the evidence panel
// and as Figure rows of the "Portfolio Observations" sheet. Known answer: every such figure is labelled with the house whose
// figures it shows ("Share of the mutual fund money with <house>", "Amount with <house>"), on the parity book family-a
// (family scope, two houses) and on representative book 1 (two houses, 28.8% and 25.8%). Before the fix every house's
// figures were labelled with the first house's name.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { REP_CASES } from '../../fixtures/cio-representative-books.ts';
import { scopeRunsOf } from '../../parity/cio-before-after.ts';
import { cioEvidenceOfFindings, cioPage1VM, NO_CIO, type CioRefs } from '../../../app/src/views/cio-pages-vm.ts';
import { cioPage1Sheet, CIO_P1_HEADERS } from '../../../app/src/exports/xlsx/sheets/cio-pages.ts';
import type { B4HouseFigures } from '../../../app/src/insights/tests/cio-b4.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { InsightRun } from '../../../app/src/insights/index.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { cioRunOfState, createStore } from '../../../app/src/ui/store.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { buildStockIndex } from '../../../app/src/engine/lookthrough/company.ts';
import { bookById } from '../../parity/both-books.ts';

type Run = { run: InsightRun; facts: PortfolioFacts };

const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const REFS: CioRefs = {
  erTable: refdataBlock('MF_ER_TABLE') as never, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>,
  ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never),
};

function familyA(): Run {
  const b = bookById('family-a');
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: b.base });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: 'family-a-irr.xlsx', bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  const r = cioRunOfState(store.get(), REFS);
  assert.ok(r && 'run' in r, 'family-a: the CIO engine ran');
  return r;
}

function rep1(): Run {
  const c = REP_CASES.map((mk) => mk()).find((x) => x.id === 'rep-1')!;
  const fam = scopeRunsOf(c).find((x) => x.scope === 'family');
  assert.ok(fam, 'rep-1: the family scope ran');
  return fam;
}

/** The fund-house finding of a run that names two or more houses. */
function houseFinding(run: InsightRun): InsightFinding & { figures: B4HouseFigures } {
  const all = [...run.selection.ranked, ...run.selection.supporting, ...run.selection.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]);
  const f = all.find((x) => x.testId === 'CIO-B4' && (x.figures as B4HouseFigures).kind === 'house' && ((x.figures as B4HouseFigures).over ?? []).length >= 2);
  assert.ok(f, 'a fund-house finding naming two or more houses');
  return f as InsightFinding & { figures: B4HouseFigures };
}

const FIG = /b4\.house\.(.+)\.(pct|cr)$/;
const labelFor = (house: string, k: string): string => (k === 'pct' ? `Share of the mutual fund money with ${house}` : `Amount with ${house}`);

function checkBook(name: string, r: Run, houses: readonly string[]): void {
  const f = houseFinding(r.run);
  const over = f.figures.over;
  assert.deepEqual(over.map((h) => h.house), houses, `${name}: the houses above the cap, largest first`);
  const houseOf = new Map(over.map((h) => [h.key, h.house]));
  const expectLabels = (rows: Array<{ id: string; label: string }>, where: string): void => {
    const hits = rows.filter((x) => FIG.test(x.id));
    assert.equal(hits.length, over.length * 2, `${name} ${where}: a share and an amount per house`);
    for (const x of hits) {
      const [, key, k] = FIG.exec(x.id)!;
      assert.equal(x.label, labelFor(houseOf.get(key!)!, k!), `${name} ${where}: ${x.id}`);
    }
    for (const h of houses) assert.ok(hits.some((x) => x.label === labelFor(h, 'pct')) && hits.some((x) => x.label === labelFor(h, 'cr')), `${name} ${where}: ${h} named`);
  };
  // the evidence panel, as the drill-down reads it and as page 1's item carries it
  expectLabels(cioEvidenceOfFindings(r, [f.id]).cells.map((c) => ({ id: c.id, label: c.label })), 'evidence of the finding');
  const vm = cioPage1VM(r, NO_CIO)!;
  const item = vm.sections.flatMap((s) => s.items).find((i) => i.findingIds.includes(f.id));
  assert.ok(item, `${name}: the fund-house item on page 1`);
  expectLabels(item.evidence.cells.map((c) => ({ id: c.id, label: c.label })), 'page 1 item');
  const byLabel = new Map(item.evidence.cells.map((c) => [c.label, c.value]));
  const near = (a: unknown, b: number): boolean => typeof a === 'number' && Math.abs(a - b) < 1e-6;
  for (const h of over) {
    assert.ok(near(byLabel.get(labelFor(h.house, 'pct')), h.pctOfMfBook), `${name}: ${h.house}'s share`);
    assert.ok(near(byLabel.get(labelFor(h.house, 'cr')), h.cr), `${name}: ${h.house}'s amount`);
  }
  // the workbook sheet's Figure rows
  const sheet = cioPage1Sheet({ scopeLabel: 'Family', run: r, state: NO_CIO });
  const H = sheet.columns.map((c) => c.header);
  const [cItem, cRow, cFig, cIds] = [CIO_P1_HEADERS.item, CIO_P1_HEADERS.row, CIO_P1_HEADERS.figure, CIO_P1_HEADERS.ids].map((h) => H.indexOf(h));
  const str = (c: unknown): string => (c && typeof c === 'object' && 'v' in c ? String((c as { v: unknown }).v) : '');
  // every item that shows the houses' figures (the item itself, and the overall view where it carries them)
  const byItem = new Map<string, Array<{ id: string; label: string }>>();
  for (const row of sheet.rows) {
    if (str(row[cRow!]) !== 'Figure' || !/^CIO-B4 /.test(str(row[cIds!])) || !FIG.test(str(row[cIds!]))) continue;
    const n = str(row[cItem!]);
    byItem.set(n, [...(byItem.get(n) ?? []), { id: str(row[cIds!]).slice('CIO-B4 '.length), label: str(row[cFig!]) }]);
  }
  assert.ok(byItem.size > 0, `${name}: the sheet has the houses' figure rows`);
  for (const [n, rows] of byItem) expectLabels(rows, `sheet item ${n}`);
}

describe('each fund house of a several-house item carries its own name (D264 a)', () => {
  test('family-a, family scope: Aditya Birla Sun Life and 360 ONE each label their own figures', () => {
    checkBook('family-a', familyA(), ['Aditya Birla Sun Life', '360 ONE']);
  });
  test('representative book 1: Axis, HDFC and ICICI Prudential (above the 20% cap of CR-0036) each label their own figures', () => {
    checkBook('rep-1', rep1(), ['Axis', 'HDFC', 'ICICI Prudential']);
  });
});
