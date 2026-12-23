// covers: CR-0020 CIO-B7 CIO-E3 D-029 insights stage 3 page texts
// W-232: every finding shape of the four stage-3 pages renders on screen, on its slide and in its sheet without throwing,
// on the fixture books of the stage-3 known answers (tests/fixtures/stage3-books.ts; synthetic facts) and on a book with no
// look-through:
//   - "Needs attention": CIO-B7 on book AS (Bank, mostly through active funds), CIO-E3 on book LQ (money locked); book LT,
//     where CIO-B1 and CIO-B3 already make the items and CIO-B7 is silent, has only its own figures ("For information");
//   - "What is right" and "To confirm": the same CIO-B7 finding given a positive severity, and a data-limited class;
//   - not evaluated: CIO-E3 on book LQ with lines whose terms are not on file (a "To confirm" line);
//   - none: book LQ without those lines (CIO-E3 silent) and a book with no look-through ("Nothing to report").
// Known answers: the sections come in the page data's order with their items; a finding item is ticked for the deck by
// default and carries "Show evidence"; a page's own figure line is not ticked and has no "Show evidence"; with nothing ticked
// a page has no slide; with every line ticked each page with something to say has its slide inside the content area; every
// sheet writes (no NaN, no throw).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { bookLQ, bookLT, withEquityBlock } from '../fixtures/stage3-books.ts';
import { book } from '../helpers/insight-facts.ts';
import { withDetail } from '../helpers/insight-detail.ts';
import { runAllInsights, runStage2Insights } from '../../app/src/insights/run-all.ts';
import { runStage3Insights, type Stage3Run } from '../../app/src/insights/stage3/run.ts';
import { stage3Pages } from '../../app/src/insights/pages-stage3.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';
import type { InsightFinding, TestResult } from '../../app/src/insights/finding.ts';
import { cioStage3Of, cioStage3PageVM, s3DeckPage, STAGE3_IDS, type CioStage3 } from '../../app/src/views/cio-stage3-vm.ts';
import type { CioStage2 } from '../../app/src/views/cio-stage2-vm.ts';
import { NO_CIO, type CioState } from '../../app/src/views/cio-pages-vm.ts';
import { cioStage3Sheets, cioStage3AuditLine } from '../../app/src/exports/xlsx/sheets/cio-stage3.ts';
import { writeWorkbook } from '../../app/src/exports/xlsx/writer.ts';
import { C50_IDS } from '../../app/src/exports/pptx/components/C-50-cio-stage3.ts';
import { renderC46 } from '../../app/src/exports/pptx/components/C-46-cio-reading.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from '../exports/pptx/sheet-deck.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const Block = (await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'cio-stage3.tsx')))['CioStage3Block'] as never;
const OPTS = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Nov 2026' };
const fns = { onSave: () => undefined, onRevert: () => undefined, onTick: () => undefined, onEvidence: () => undefined };

/** The bundle of a book, as the store makes it (cioStage3Of on the scope's facts). */
const bundleOf = (f: PortfolioFacts): CioStage3 => cioStage3Of({ facts: f, scopeKey: f.scopeKey, asOf: f.asOf } as unknown as CioStage2, () => ({}), 'shape')!;
/** The bundle of a book whose first CIO-B7 finding is given another shape. */
function reshaped(f: PortfolioFacts, change: (x: InsightFinding) => InsightFinding): CioStage3 {
  const run = runStage3Insights(f, {});
  const results: TestResult[] = run.results.map((r) => (r.kind === 'fired' && (r.testId as string) === 'CIO-B7' ? { ...r, findings: [change(r.findings[0]!), ...r.findings.slice(1)] } : r));
  const s3: Stage3Run = { ...run, results };
  const all = [...runAllInsights(f).results, ...runStage2Insights(f), ...results];
  const pages = stage3Pages({ facts: f, stage3: s3, results: all });
  const byId = new Map(all.flatMap((r) => (r.kind === 'fired' ? r.findings : [])).flatMap((x) => [x, ...(x.children ?? [])]).map((x) => [x.id, x]));
  return { pages, facts: f, byId, pool: [...byId.values()], scopeKey: f.scopeKey, asOf: f.asOf };
}
const ticksOf = (b: CioStage3): CioState => {
  const ticks: Record<string, boolean> = {};
  for (const id of STAGE3_IDS) { const vm = cioStage3PageVM(b, id); for (const it of [...vm.sections.flatMap((s) => s.items), ...vm.points]) ticks[it.key] = true; }
  return { ...NO_CIO, ticks };
};
const noLookThrough = (f: PortfolioFacts): PortfolioFacts => { const { detail: _d, ...rest } = f; return rest as PortfolioFacts; };
/** Book AS of tests/unit/insights/stage3-wording-fixes.test.ts (W-231): CIO-B3 makes IT its item and CIO-B7 fires on Bank alone
 * (13 Cr, 43.3% of the equity, all through actively managed funds). */
function bookAS(): PortfolioFacts {
  const PP = 'Parag Parikh Flexi Cap Fund-Reg(G)'; const MI = 'Mirae Asset Large Cap Fund-Reg(G)'; const KS = 'Kotak Short Term Fund(G)';
  const f = book([{ key: PP, cr: 20, cat: 'Flexi Cap Fund', companies: [['HDFC Bank Ltd.', 4]] }, { key: MI, cr: 10, cat: 'Large Cap Fund', companies: [['Infosys Ltd.', 5]] }, { key: KS, cr: 20, cls: 'Debt', cat: 'Short Duration' }]);
  const d = withDetail(f, { funds: { [PP]: { exp: { eq: 100, sectors: [['Bank', 50], ['IT', 50]] } }, [MI]: { exp: { eq: 100, sectors: [['IT', 40], ['Bank', 30], ['Other', 30]] } }, [KS]: { exp: { debt: 100 } } } });
  return withEquityBlock(d, 30, [['IT', 14], ['Bank', 13], ['Other', 3]], [['HDFC Bank Ltd.', 0.8], ['Infosys Ltd.', 0.5]]);
}

const SHAPES: Array<[string, () => CioStage3, Partial<Record<string, string[]>>]> = [
  ['attention: CIO-B7 on book AS', () => bundleOf(bookAS()), { lookthrough: ['Needs attention'] }],
  ['for information: CIO-B7 silent on book LT', () => bundleOf(bookLT()), { lookthrough: ['For information'] }],
  ['attention: CIO-E3 on book LQ', () => bundleOf(bookLQ()), { liquidity: ['Needs attention'] }],
  ['right: a positive CIO-B7', () => reshaped(bookAS(), (x) => ({ ...x, severity: 'positive' })), { lookthrough: ['What is right'] }],
  ['confirm: a data-limited CIO-B7', () => reshaped(bookAS(), (x) => ({ ...x, evidenceClass: 'data-limited', classWhy: ['coverage 0.5 is under 0.6'] })), { lookthrough: ['To confirm'] }],
  ['not evaluated: CIO-E3 with terms not on file (book LQ-U)', () => bundleOf(bookLQ(1)), { liquidity: ['To confirm'] }],
  ['none: CIO-E3 silent (book LQ-S)', () => bundleOf(bookLQ(1, false)), {}],
  ['none: no look-through detail', () => bundleOf(noLookThrough(bookLT())), { lookthrough: ['Nothing to report'] }],
];

describe('every finding shape renders and exports', () => {
  for (const [name, make, want] of SHAPES) {
    test(name, async () => {
      const b = make();
      for (const pid of STAGE3_IDS) {
        const vm = cioStage3PageVM(b, pid);
        const p = b.pages.find((x) => x.id === pid)!;
        assert.deepEqual(vm.sections.map((s) => s.heading), p.text.sections.map((s) => s.heading), `${pid}: the page data's parts`);
        for (const h0 of want[pid] ?? []) assert.ok(vm.sections.some((s) => s.heading === h0), `${pid}: ${h0} in ${vm.sections.map((s) => s.heading).join(', ')}`);
        for (const s of vm.sections) for (const it of s.items) {
          const finding = it.findingIds.length > 0;
          assert.equal(it.hasEvidence, finding || p.text.sections.flatMap((q) => q.items).find((x) => x.text === it.generated)!.evidence.length > 0, `${pid}: evidence where the page data carries it`);
          assert.equal(it.inDeck, s.kind === 'attention' || s.kind === 'right', `${pid} ${s.kind}: the default tick`);
          if (finding) assert.ok(it.evidence.basis.length > 0, 'the evidence panel builds');
        }
        // on screen
        const r = render(h(Block, { vm, scopeLabel: 'Family', fns }));
        const g = r.byId.get(`group-cio-${pid}`)!;
        assert.ok(g.startsWith(`CIO reading: ${vm.title}`));
        for (const s of vm.sections) s.items.forEach((it, i) => {
          assert.ok(r.byId.get(`cio-text-${pid}-${s.kind}-${i + 1}`)!.startsWith(it.text));
          assert.equal(r.byId.has(`cio-show-${pid}-${s.kind}-${i + 1}`), it.hasEvidence, 'Show evidence only with evidence');
          assert.ok(r.byId.has(`cio-editor-${pid}-${s.kind}-${i + 1}`) && r.byId.has(`cio-tick-${pid}-${s.kind}-${i + 1}`), 'Edit and the tick');
        });
        for (const it of vm.points) assert.ok(r.byId.get(`cio-text-${pid}-point-${it.n}`)!.startsWith(it.text));
        assert.doesNotMatch(g, /NaN|undefined|\[object/);
        // the deck: by default only a finding's line; every line ticked: a slide inside the content area
        const byDefault = s3DeckPage(vm, () => true);
        assert.equal(byDefault !== null, vm.sections.some((s) => s.kind === 'attention' || s.kind === 'right'), `${pid}: a slide by default only for a finding`);
        const all = s3DeckPage(cioStage3PageVM(b, pid, ticksOf(b)), () => true);
        if (vm.nothingOnly) { assert.equal(all, null); continue; }
        assert.ok(all);
        const { inv } = await deckOf((pp) => renderC46(pp, C50_IDS[pid], all, OPTS));
        for (const sl of inv.slides) { assertContentArea(sl); assertLint(sl); }
      }
      // the sheets and the Audit Log line write
      const sheets = cioStage3Sheets(b, ticksOf(b), 'Family');
      assert.equal(sheets.length, 4);
      assert.ok(writeWorkbook({ sheets, definedNames: [] }).length > 0);
      assert.match(cioStage3AuditLine(b, NO_CIO, 'Family')!.summary, /^CIO stage 3 pages written: Economic look-through \d+ items/);
    });
  }
});
