// covers: CR-0020 D257 D239 D-026 CIO-D3 CIO-F2 CIO-G1 CIO-G3 CIO-H3 CIO-I2 insights stage 2 page texts
// W-211: the four supporting CIO pages' view-models (views/cio-stage2-vm.ts) on the synthetic fixture books of the stage-2
// page tests (books D, H, I, F, V, A). Known answers:
//   - every item prints the engine's stage-2 PageText item exactly, in order, under the same headings (one page state through
//     pages 1, 2 and the four, as pages-stage2.ts is built);
//   - deck ticks default on for the line behind the key observation, needs attention, what is right and for information,
//     off for to confirm and nothing to report; an edit keeps the finding's fingerprint and is stale when it moves;
//   - a table shows at most seven columns, the rest under "More columns"; every dash carries a numbered reason, each reason
//     once; the units are in the headers; the totals row is the model's;
//   - a chart with fewer than three points is not drawn; a page whose only line is "Nothing to report" gives no slide;
//   - no id-like text, no rank and no score anywhere in a page view-model.
// Synthetic books only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, v as present, type FundSpec } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';
import { withStage2Facts, type Stage2Spec } from '../../helpers/insight-stage2.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import { runStage2Insights, runAllInsights } from '../../../app/src/insights/run-all.ts';
import { printedFindings, stage2Pages } from '../../../app/src/insights/pages-stage2.ts';
import { page1TextOf, page2PageOf } from '../../../app/src/insights/language/pages-text.ts';
import { newPage } from '../../../app/src/insights/language/compose.ts';
import { cioEditOf, NO_CIO } from '../../../app/src/views/cio-pages-vm.ts';
import { cioStage2Of, cioStage2PageVM, S2_DECK_DEFAULT, S2_VISIBLE_COLUMNS, s2DeckPage, s2IdLint, s2Texts, STAGE2_IDS, type S2PageVM } from '../../../app/src/views/cio-stage2-vm.ts';

const D_SPECS: FundSpec[] = [
  { key: 'Alpha', cr: 10, cat: 'Flexi Cap' }, { key: 'Beta', cr: 8, cat: 'Large Cap' }, { key: 'Gamma', cr: 6, cat: 'Mid Cap' },
  { key: 'Index', cr: 12, cat: 'Index Funds', passive: true }, { key: 'Small', cr: 1.5, cat: 'Small Cap' }, { key: 'Debt', cr: 62.5, cls: 'Debt', cat: 'Corporate Bond' },
];
const D_RISK: Stage2Spec['risk'] = { asOf: '2026-11-30', funds: { Alpha: [-1.5, 104, 1.05], Beta: [2.0, 88], Gamma: [1.0, 99], Index: [-0.8, 101], Small: [-3.0, 110] } };
const bookD = (): PortfolioFacts => withStage2Facts(book(D_SPECS), { risk: D_RISK, tax: { 'Alpha#1': { ltGain: 2e7, stGain: 5e6 } } });
const bookH = (): PortfolioFacts => withStage2Facts(book([
  { key: 'FoF_US', cr: 3, cat: 'FoF Overseas', ter: [60, 20], holdings: [{ cr: 3, plan: 'regular' }] },
  { key: 'FoF_Gold', cr: 1, cls: 'Commodity', cat: 'FoF Domestic', ter: [25, 10], holdings: [{ cr: 1, plan: 'direct' }] },
  { key: 'Equity', cr: 46, cat: 'Flexi Cap', ter: [150, 60] },
]), { fundOfFunds: ['FoF_Gold', 'FoF_US'] });
const bookI = (years: number): PortfolioFacts => {
  const f = withDetail(book([{ key: 'DebtI', cr: 20, cls: 'Debt', cat: 'Gilt' }, { key: 'EqI', cr: 30 }]), {});
  const rows = [{ key: 'modDur', particulars: 'Modified duration (years)', band: '0-3', min: 0, max: 3, unit: 'yrs' as const, actual: years, why: null, breach: years > 3, deviation: null }];
  const withIps = { ...f, detail: { ...f.detail!, ips: present({ profile: 'Balanced', rows, cost: null }) } };
  return withStage2Facts(withIps, { duration: { years, baseCr: 20, lookedThrough: 1, fundsWith: 1, fundsWithout: 0 } });
};
const groupsF = (low: number, unrated: number): Array<[string, number, number]> => [['SOV', 4, 25], ['AAA/A1+', 6, 37.5], ['AA+', 2, 12.5], ['AA & Below', low, (low / 16) * 100], ['UNRATED', unrated, (unrated / 16) * 100]];
const bookF = (): PortfolioFacts => withStage2Facts(book([{ key: 'DebtF', cr: 16, cls: 'Debt', cat: 'Credit Risk' }, { key: 'EqF', cr: 24, cat: 'Flexi Cap' }]), { debtQuality: { exposureCr: 16, groups: groupsF(3.2, 0.8) } });
const bookA = (): PortfolioFacts => withStage2Facts(book([
  { key: 'PMS_A', cr: 2.0, product: 'PMS', house: 'Alpha AMC' }, { key: 'PMS_B', cr: 0.4, product: 'PMS', house: 'Beta AMC' },
  { key: 'AIF_C', cr: 3.0, product: 'AIF', house: 'Gamma' }, { key: 'AIF_D', cr: 0.8, product: 'AIF', house: 'Delta' },
  { key: 'EqA', cr: 30 }, { key: 'EqA2', cr: 20, cat: 'Large Cap' },
]), {});

const BOOKS: Array<[string, () => PortfolioFacts]> = [['D', bookD], ['H', bookH], ['I', () => bookI(3.6)], ['F', bookF], ['A', bookA]];
const NO_RANK = /\brank|\bscore/i;

const bundleOf = (f: PortfolioFacts) => cioStage2Of({ run: runInsights(f), facts: f }, null)!;

for (const [id, make] of BOOKS) {
  describe(`book ${id}: the four pages' view-models`, () => {
    const f = make();
    const b = bundleOf(f);
    // the engine's own path, as stage2-pages-books.test.ts builds it
    const run = runAllInsights(f);
    const state = newPage();
    const p1 = page1TextOf(run, state, f); const p2 = page2PageOf(run, state);
    const pages = stage2Pages({ run, stage2: runStage2Insights(f), facts: f, onPage1: printedFindings([p1, p2], run) }, state);
    test('every item is the engine\'s text, in order, under the same headings; ticks at their defaults', () => {
      for (const pid of STAGE2_IDS) {
        const vm = cioStage2PageVM(b, pid, NO_CIO);
        const p = pages.find((x) => x.id === pid)!;
        assert.deepEqual(vm.sections.map((s) => s.heading), p.text.sections.map((s) => s.heading), pid);
        assert.deepEqual(vm.sections.map((s) => s.items.map((i) => i.text)), p.text.sections.map((s) => s.items.map((i) => i.text)), pid);
        for (const s of vm.sections) for (const it of s.items) {
          assert.equal(it.inDeck, S2_DECK_DEFAULT[s.kind], `${pid} ${s.kind}`);
          assert.ok(it.key.startsWith(`s2:${pid}:`), it.key);
          assert.equal(it.edit, null);
        }
        assert.equal(vm.nothingOnly, p.text.sections.length === 1 && p.text.sections[0]!.heading === 'Nothing to report');
        assert.equal(s2DeckPage(vm, () => true) === null, vm.nothingOnly, `${pid}: no slide for a page with nothing to say`);
      }
    });
    test('tables: at most seven columns shown, units in the headers, a numbered reason behind every dash, the model\'s totals', () => {
      for (const pid of STAGE2_IDS) {
        const vm = cioStage2PageVM(b, pid);
        for (const t of vm.tables) {
          assert.ok(t.visible <= S2_VISIBLE_COLUMNS && t.visible === Math.min(S2_VISIBLE_COLUMNS, t.head.length), t.id);
          for (const r of t.rows) {
            assert.equal(r.cells.length, t.head.length);
            for (const c of r.cells) if (c.text === '—') assert.ok(c.code && t.notes.find((x) => x.code === c.code)?.text === c.title, `${t.id}: a dash has its reason's code`);
          }
          assert.equal(new Set(t.notes.map((x) => x.text)).size, t.notes.length, 'each reason once');
          assert.equal(new Set(t.notes.map((x) => x.code)).size, t.notes.length, 'each code once');
          const full = vm.fullTables.find((x) => x.id === t.id)!;
          assert.equal(t.rows.filter((r) => r.kind === 'total').length, full.rows.filter((r) => r.kind === 'total').length, 'the totals row as the model gives it');
          for (const [i, k] of t.keys.entries()) {
            const col = full.columns.find((c) => c.key === k)!;
            if (!['name', 'text', 'label'].includes(col.unit)) assert.ok(t.head[i]!.endsWith(`(${col.unit})`), `${t.head[i]}: unit in the header`);
          }
        }
        for (const c of vm.charts) assert.ok(c.bars.length + c.points.length >= 3, `${c.id}: three points at least`);
        assert.deepEqual(s2IdLint(vm), [], `${pid}: no id-like text`);
        for (const x of s2Texts(vm)) assert.doesNotMatch(x, NO_RANK);
      }
    });
  });
}

describe('edits and ticks on a supporting page', () => {
  test('book D: an edit is kept with its finding and goes stale when the fingerprint moves; an untick leaves the deck', () => {
    const b = bundleOf(bookD());
    const vm = cioStage2PageVM(b, 'quality');
    const it = vm.sections.flatMap((s) => s.items).find((i) => i.findingIds.length > 0)!;
    assert.ok(it, 'the quality page has an item from a finding');
    const e = cioEditOf(it, vm.scopeKey, 'The analyst words this reading herself.');
    const st = { ...NO_CIO, edits: { [it.key]: { ...e, editedAt: '2026-12-21 10:00' } }, ticks: { [it.key]: false } };
    const vm2 = cioStage2PageVM(b, 'quality', st);
    const it2 = vm2.sections.flatMap((s) => s.items).find((i) => i.key === it.key)!;
    assert.equal(it2.text, 'The analyst words this reading herself.');
    assert.equal(it2.generated, it.generated);
    assert.equal(it2.edit!.stale, false);
    assert.equal(it2.inDeck, false);
    const deck = s2DeckPage(vm2, () => true);
    assert.ok(!deck || !deck.sections.some((s) => s.items.some((x) => x.text === 'The analyst words this reading herself.')), 'unticked: out of the deck');
    const stale = { ...st, edits: { [it.key]: { ...st.edits[it.key]!, fingerprint: 'fp1_0000000000000000' } }, ticks: {} };
    const vm3 = cioStage2PageVM(b, 'quality', stale);
    const it3 = vm3.sections.flatMap((s) => s.items).find((i) => i.key === it.key)!;
    assert.equal(it3.edit!.stale, true);
    const d3 = s2DeckPage(vm3, () => true)!;
    assert.ok(d3.setAside.some((x) => x.kind === 'stale') && d3.sections.some((s) => s.items.some((x) => x.text === it.generated)), 'a stale edit prints the engine\'s text');
  });
  test('the evidence panel of an item is the shared one: plain labels, a basis line with the test\'s plain name', () => {
    const b = bundleOf(bookD());
    const vm = cioStage2PageVM(b, 'quality');
    const it = vm.sections.flatMap((s) => s.items).find((i) => i.testIds.includes('CIO-D3'));
    if (!it) return;
    const ev = it.evidence;
    assert.match(ev.basis, /^Basis: Risk earned: /);
    assert.ok(ev.figures.length > 0);
    for (const x of ev.figures) assert.doesNotMatch(`${x.label} ${x.base} ${x.source}`, /insights\.|CIO-/);
  });
});
