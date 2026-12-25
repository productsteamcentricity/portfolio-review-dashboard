// covers: CR-0020 D257 CIO-D3 CIO-F2 CIO-F3 CIO-G1 CIO-G3 CIO-H3 CIO-I2 CIO-X2 CIO-X4 insights stage 2 page texts on the parity books
// The four stage-2 page texts (pages-stage2.ts) on the two parity books (synthetic), family and client scope: every sentence
// and every evidence label passes the language lints; no finding prints on two pages; the tax of acting is never an item of
// its own; a page with nothing to say has one line; the text is deterministic; stage 1's output is untouched. With
// STAGE2_PAGES set to a file path, the pages are printed there as the code prints them (the owner's draft is made from it).
// W-208 round 4 (D257): the evidence tables reconcile with the dashboard's own sections on both books and both scopes: the
// cost total is the IPS "Portfolio Cost" row, the fund values are the holdings', the rating shares are the debt analytics'.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { stage2FactsOf, storeOf } from '../../helpers/stage2-books.ts';
import { lintStage2Pages } from '../../helpers/stage2-pages-lint.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { printedFindings, stage2Pages, type Stage2Page } from '../../../app/src/insights/pages-stage2.ts';
import { page1TextOf, page2PageOf, pageSentences, printPage } from '../../../app/src/insights/language/pages-text.ts';
import { newPage } from '../../../app/src/insights/language/compose.ts';
import { lintDeck } from '../../../app/src/insights/language/lint.ts';
import { evidenceRowsOf, unlabelledMetrics } from '../../../app/src/insights/language/bank/stage2-common.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import { printChart, printTable, type Cell, type EvidenceTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import { fundCr, isEquityFund } from '../../../app/src/insights/shared.ts';
import { SUPPORT_HEADING } from '../../helpers/stage2-pages-lint.ts';

const n = (c: Cell | undefined): number => { assert.ok(c && 'n' in c, 'a number'); return (c as { n: number }).n; };
const table = (p: Stage2Page, id: string): EvidenceTable | undefined => p.evidence.tables.find((t) => t.id === id);

const printed: string[] = [];
for (const id of ['family-a', 'sweep-1'] as const) {
  describe(`stage 2 pages on ${id}`, () => {
    const store = storeOf(id);
    const fam = stage2FactsOf(store);
    const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!;
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    const cl = stage2FactsOf(store);
    for (const [scope, x] of [['family', fam], ['client', cl]] as const) {
      test(`${scope} scope: four pages, lint clean, no finding twice, X4 attached only, deterministic`, () => {
        const before = JSON.stringify(runAllInsights(x.facts));
        const run = runAllInsights(x.withS2);
        const s2 = runStage2Insights(x.withS2);
        // one page state through page 1, page 2 and the four pages: a deck that carries all six repeats no phrasing
        const state = newPage();
        const p1 = page1TextOf(run, state, x.withS2);
        const p2 = page2PageOf(run, state);
        const onPage1 = printedFindings([p1, p2], run);
        const pages = stage2Pages({ run, stage2: s2, facts: x.withS2, onPage1 }, state);
        const deck = [...(p1 ? pageSentences(p1) : []), ...(p2 ? pageSentences(p2) : []), ...pages.flatMap((p) => pageSentences(p.text))];
        assert.deepEqual(lintDeck(deck).map((l) => l.message), [], 'no sentence of eight words or more twice in the six pages');
        assert.equal(JSON.stringify(runAllInsights(x.facts)), before, 'stage 1 untouched by building the pages');
        assert.deepEqual(pages.map((p) => p.text.title), ['Fund quality and risk', 'Cost efficiency', 'Debt portfolio', 'PMS and AIF']);
        const s2f: InsightFinding[] = s2.flatMap((r) => (r.kind === 'fired' ? r.findings : []));
        const lints = lintStage2Pages(pages, s2f);
        assert.deepEqual(lints.map((l) => `${l.page}: ${l.finding.rule}: ${l.finding.message} | ${l.item}`), []);
        for (const f of s2f) assert.deepEqual(unlabelledMetrics(f), [], `${f.testId}: every figure has a label`);
        const ids = pages.flatMap((p) => p.text.sections.flatMap((s) => s.items.flatMap((i) => i.findingIds)));
        assert.equal(new Set(ids).size, ids.length, 'no finding on two pages');
        for (const p of pages) for (const s of p.text.sections) for (const it of s.items) assert.ok(!(it.findingIds.length === 1 && it.findingIds[0]!.startsWith('CIO-X4')), 'X4 is never an item of its own');
        for (const p of pages) assert.ok(p.text.sections.length > 0 && p.text.sections.every((s) => s.items.length > 0), `${p.text.title} is never empty`);
        const again = newPage(); page1TextOf(run, again, x.withS2); page2PageOf(run, again);
        assert.equal(JSON.stringify(stage2Pages({ run, stage2: s2, facts: x.withS2, onPage1 }, again)), JSON.stringify(pages), 'deterministic');
        for (const p of pages) assert.ok(!p.text.sections.some((s) => /Set out on/.test(s.heading)), 'no pointer section');
        for (const p of pages) if (p.supports.length > 0) assert.ok(onPage1.has(p.supports[0]!) && p.text.sections[0]!.heading === SUPPORT_HEADING, 'the supporting line is on a page-1 finding');
        printed.push(printAll(`${id} (${scope} scope)`, pages, s2f));
        reconcile(x, pages);
      });
    }
  });
}

/** The tables against the dashboard's own figures (D257 1b). */
function reconcile(x: ReturnType<typeof stage2FactsOf>, pages: readonly Stage2Page[]): void {
  const f = x.withS2;
  const [quality, cost, debt, alts] = pages as [Stage2Page, Stage2Page, Stage2Page, Stage2Page];
  // the cost total is the IPS "Portfolio Cost" row (the figure the IPS table prints, and the row's own split)
  const ips = f.detail!.ips!;
  assert.equal(ips.kind, 'value');
  const row = ips.kind === 'value' ? ips.v.rows.find((r) => r.key === 'portCost')! : null;
  const ct = table(cost, 'cost.lines')!;
  const total = ct.rows.find((r) => r.kind === 'total')!;
  assert.ok(Math.abs(n(total.cells.ratio) - row!.actual!) < 0.5, `cost total ${n(total.cells.ratio)} bp against the IPS row ${row!.actual} bp`);
  assert.ok(Math.abs(n(total.cells.ratio) - (ips.kind === 'value' ? ips.v.cost!.bp : NaN)) < 1e-9, 'cost total equals the IPS cost figure unrounded');
  const lines = ct.rows.filter((r) => r.kind !== 'total');
  const fees = lines.reduce((t, r) => t + ('n' in (r.cells.rupees ?? { t: '' }) ? (r.cells.rupees as { n: number }).n : 0), 0);
  assert.ok(Math.abs(fees - n(total.cells.rupees)) < 1, `the fees of the lines (${fees}) add to the total (${n(total.cells.rupees)})`);
  // CR-0036 (item 7): the total is on the value with a ratio; a line with none says so and is left out
  assert.ok(Math.abs(lines.filter((r) => 'n' in (r.cells.rupees ?? { t: '' })).reduce((t, r) => t + n(r.cells.value), 0) - n(total.cells.value)) < 1e-6, 'the values of the cost lines with a ratio add to the total\'s value');
  // the fund values are the holdings'
  const hv = new Map(f.holdings.map((h) => [h.id, h.valueCr.kind === 'value' ? h.valueCr.v : 0]));
  const qt = table(quality, 'quality.funds');
  const eq = f.funds.filter(isEquityFund);
  if (qt) {
    const rows = qt.rows.filter((r) => r.kind !== 'total');
    assert.equal(rows.length, eq.length);
    const sum = eq.reduce((t, fd) => t + fd.holdingIds.reduce((u, id) => u + hv.get(id)!, 0), 0);
    assert.ok(Math.abs(rows.reduce((t, r) => t + n(r.cells.value), 0) - sum) < 1e-9, 'equity fund values are the holdings\' values');
    assert.ok(Math.abs(n(qt.rows.find((r) => r.kind === 'total')!.cells.value) - sum) < 1e-9);
    for (const fd of eq) assert.ok(Math.abs(fundCr(fd) - fd.holdingIds.reduce((u, id) => u + hv.get(id)!, 0)) < 1e-9);
  } else assert.equal(eq.length, 0);
  const at = table(alts, 'alternates.lines');
  if (at) {
    const pa = f.holdings.filter((h) => h.product.kind === 'value' && (h.product.v === 'PMS' || h.product.v === 'AIF')).reduce((t, h) => t + (hv.get(h.id) ?? 0), 0);
    assert.ok(Math.abs(n(at.rows.find((r) => r.kind === 'total')!.cells.value) - pa) < 1e-9, 'PMS and AIF values are the holdings\'');
  }
  // the rating shares are the debt analytics' (the debt look-through's seven groups)
  const rt = table(debt, 'debt.ratings');
  const groups = x.scope.debt.ratingGroups.lines.filter((l) => l.kind === 'component' && l.pct.kind === 'value');
  if (rt) {
    const rows = rt.rows.filter((r) => r.kind !== 'total');
    assert.deepEqual(rows.map((r) => n(r.cells.share)), groups.map((l) => (l.pct as { v: number }).v), 'rating shares are the debt analytics\'');
    assert.deepEqual(rows.map((r) => (r.cells.group as { t: string }).t), groups.map((l) => l.label));
  }
}

function printAll(id: string, pages: readonly Stage2Page[], s2f: readonly InsightFinding[]): string {
  const out = [`# ${id}`, ''];
  for (const p of pages) {
    out.push(`What the page is for: ${p.purpose}`, '', printPage(p.text).trimEnd(), '');
    for (const t of p.evidence.tables) out.push(printTable(t), '');
    for (const c of p.evidence.charts) out.push(printChart(c), '');
  }
  out.push('Evidence rows of the stage-2 findings:');
  for (const f of s2f) for (const r of evidenceRowsOf(f)) out.push(`- ${r.label}: ${r.value} (on ${r.base}; ${r.source}; as of ${r.asOf})`);
  return out.join('\n');
}

test('the printed pages (STAGE2_PAGES)', () => {
  const path = process.env.STAGE2_PAGES;
  if (path) writeFileSync(path, `${printed.join('\n\n')}\n`, 'utf8');
  assert.equal(printed.length, 4);
});
