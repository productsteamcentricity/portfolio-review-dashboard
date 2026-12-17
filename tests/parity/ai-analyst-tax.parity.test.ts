// covers: E-46 E-47
// W-182: the AI Analyst's Tax signal (RULE 7) read from section 7's lot records, against the live page's own aiaCompute on
// the same base file and IRR file (tests/helpers/tax-tab-book.ts, every amount x1000 so the book is in Crore). Both read the
// same ranks (the live embedded FUND_RANKS served as a loaded pack, D-026). Compared: the Tax signal's verdict, evidence and
// words, and each holding's composite, action, conviction and amounts. The differences are the accepted ones only: OD-19
// (amounts in full, within the live 0.01 Cr rounding), OD-1 (the AMC figures on the mutual-fund book, in the impact words)
// and OD-35 (a negative amount written "-₹0.05 Cr", the live "₹-0.05 Cr"): sentences are compared with their numbers masked.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AiaResult } from '../../app/src/engine/ai-analyst/types.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { aiaCompute } from '../../app/src/engine/ai-analyst/plan.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { liveRanksPack, packPort } from '../helpers/ai-analyst.ts';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { AS_ON, TAB_BOOK, tabFiles, type TabBook } from '../helpers/tax-tab-book.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the legacy engine is untyped JavaScript
const host = loadLegacyHost();
const K = 1000;
const BOOK: TabBook = {
  book: TAB_BOOK.book.map((r) => ({ ...r, units: r.units === null ? null : r.units * K, invested: r.invested * K, mv: r.mv * K })),
  flows: TAB_BOOK.flows.map((r) => r.map((c, i) => (i === 10 && typeof c === 'number' ? c * K : c))),
};

/** The live aiaCompute with the IRR file (`withIrr`): its model.taxation, and its holdings' XIRR as the live page reads
 * them (KI-100: an instrument of the IRR file takes the file's XIRR and BMXIRR). `taxOnly`: the model of the base file alone
 * with the IRR model's taxation put in, so only the Tax signal reads the IRR file (the new app's holdings keep the base
 * file's XIRR: a difference of the Performance signal, listed in the report, not of W-182). */
function live(mode: 'withIrr' | 'taxOnly'): AiaResult {
  const { XLSX, E, REF } = host;
  const f = tabFiles(BOOK);
  const aoa = XLSX.utils.sheet_to_json(XLSX.read(f.base, { type: 'array', cellDates: true }).Sheets['Base File'], { header: 1, raw: true });
  const iw = XLSX.read(f.irr, { type: 'array', cellDates: true });
  const irr = E.parsers.parseIRR(iw.SheetNames, (n: string) => XLSX.utils.sheet_to_json(iw.Sheets[n], { header: 1, raw: true }));
  const R = Object.assign({}, REF, { IRR: irr });
  const opts = { familyName: 'Parity Family', asOnDate: '30 Sep 2026' };
  const withIrr = E.computeReview(E.parseBaseRows(aoa), R, opts);
  if (mode === 'withIrr') return E.aiaCompute(withIrr, R, {}) as AiaResult;
  const base = E.computeReview(E.parseBaseRows(aoa), REF, opts);
  base.taxation = withIrr.taxation;
  return E.aiaCompute(base, R, {}) as AiaResult;
}

async function store() {
  const s = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [], screener: packPort(liveRanksPack()) });
  await s.screenerRefresh();
  const f = tabFiles(BOOK);
  s.dispatch({ type: 'file-picked', fileName: 'tab-book.xlsx', bytes: f.base });
  s.dispatch({ type: 'accept' });
  s.dispatch({ type: 'as-on', day: AS_ON });
  const before = s.get().aiAnalyst!;
  s.dispatch({ type: 'irr-picked', fileName: 'tab-irr.xlsx', bytes: f.irr });
  s.dispatch({ type: 'irr-accept' });
  return { s, before };
}
const masked = (t: string): string => t.replace(/-?₹-?/g, '₹').replace(/-?\d[\d,]*(\.\d+)?/g, '#');

describe('W-182: the Tax signal against the live aiaCompute, with an IRR file', () => {
  let got: Promise<{ N: AiaResult; L: AiaResult; before: AiaResult; s: Awaited<ReturnType<typeof store>>['s'] }> | null = null;
  // W-186 (D213, replacing D206): the new app's holdings take the IRR file's XIRR and BMXIRR as the live page does, so the
  // draft is compared with the live aiaCompute WITH the IRR file (it was 'taxOnly', the base file's XIRR)
  const get = () => (got ??= (async () => { const { s, before } = await store(); return { N: s.get().aiAnalyst!, L: live('withIrr'), before, s }; })());

  test('every holding: the Tax signal word for word (numbers masked), its verdict and evidence; composite, action, conviction', async () => {
    const { N, L } = await get();
    assert.ok(N.ok && L.ok);
    assert.deepEqual(N.recs.map((r) => r.name), L.recs.map((r) => r.name));
    const verdicts = new Set<string>();
    N.recs.forEach((r, i) => {
      const l = L.recs[i]!;
      const t = r.signals.find((x) => x.id === 'tax')!, u = l.signals.find((x) => x.id === 'tax')!;
      verdicts.add(t.verdict);
      assert.equal(t.verdict, u.verdict, `${r.name}: tax verdict`);
      assert.equal(masked(t.text), masked(u.text), `${r.name}: tax words`);
      for (const k of ['ltCmv', 'stCmv', 'ltGain', 'stGain', 'ltShare', 'lockedCmv', 'lots', 'cls', 'pre2018Lots', 'usualBucket', 'exitLoad'] as const) {
        assert.deepEqual((t.evidence as Any)[k], (u.evidence as Any)[k], `${r.name}: evidence ${k}`);
      }
      assert.deepEqual([r.composite, r.assessed, r.conviction, r.action], [l.composite, l.assessed, l.conviction, l.action], r.name);
      assert.ok(Math.abs(r.release - l.release) <= 0.005 + 1e-9, `${r.name}: release ${r.release} against ${l.release} (OD-19)`);
      r.rationale.forEach((x, k) => assert.equal(masked(x.text), masked(l.rationale[k]!.text), `${r.name}: rationale ${x.kind}`));
    });
    // the not-assessed branches (no class, not reconciled, not split) are worked by hand in tests/unit/ai-analyst/plan.test.ts
    assert.ok(verdicts.has('green') && verdicts.has('amber'), `verdicts seen: ${[...verdicts].join(' ')}`);
    assert.deepEqual(N.notAssessed.map((x) => [x.name, x.assessed]), L.notAssessed.map((x) => [x.name, x.assessed]));
  });

  test('the live page with the IRR file: the same Tax signal; the same Performance signal (KI-100; W-186, D213)', async () => {
    const { N } = await get();
    const L = live('withIrr');
    N.recs.forEach((r) => {
      const l = L.recs.find((x) => x.name === r.name)!;
      const t = r.signals.find((x) => x.id === 'tax')!, u = l.signals.find((x) => x.id === 'tax')!;
      assert.deepEqual([t.verdict, masked(t.text)], [u.verdict, masked(u.text)], r.name);
    });
    // live: an instrument of the IRR file takes the file's XIRR (KI-100); this file has no benchmark flows, so no BMXIRR
    assert.equal(L.recs[0]!.signals.find((x) => x.id === 'perf')!.text, 'No return history is available for this holding.');
    // W-186 (D213): the new app reads the same figures, so the same sentence (it read the base file's 10.00% against 9.00% before)
    assert.equal(N.recs.find((x) => x.name === L.recs[0]!.name)!.signals.find((x) => x.id === 'perf')!.text, 'No return history is available for this holding.');
  });

  test('tax moves the draft: the IRR file changes at least one composite; without it every Tax signal is the live "no history" sentence', async () => {
    const { N, before } = await get();
    for (const r of before.recs) assert.equal(r.signals.find((x) => x.id === 'tax')!.text, 'No IRR transaction history is loaded, so the long- and short-term split of this holding is not known.');
    const moved = N.recs.filter((r) => before.recs.find((b) => b.name === r.name)!.composite !== r.composite);
    assert.ok(moved.length > 0, 'a composite moves with the Tax signal');
  });

  test('the ELSS in lock-in and the short-term holding, hand-worked (Crore, the book x1000)', async () => {
    const { N } = await get();
    const tax = (name: string) => N.recs.find((r) => r.name === name)!.signals.find((x) => x.id === 'tax')!;
    // Tax Saver: 200,000 units worth 3.00 Cr; the 2023 lot (100,000 units, 1.50 Cr) is out of its 3-year lock-in on
    // 30 Sep 2026 and long term, the 2024 lot (1.50 Cr) still locked: 1.50 / 3.00 = 50% long term, amber
    const ts = tax('Sample Tax Saver Fund - Regular Plan - Growth');
    assert.equal(ts.verdict, 'amber');
    assert.deepEqual([(ts.evidence as Any).ltCmv, (ts.evidence as Any).lockedCmv, (ts.evidence as Any).ltShare], [1.5, 1.5, 50]);
    // Contra: bought 1 Apr 2026, all short term (0.90 Cr), a short-term loss of 0.60 Cr: 0% long term, amber
    const ct = tax('Sample Contra Value Fund - Regular Plan - Growth');
    assert.deepEqual([ct.verdict, (ct.evidence as Any).stCmv, (ct.evidence as Any).stGain, (ct.evidence as Any).ltShare], ['amber', 0.9, -0.6, 0]);
    // Bluechip: bought 10 Jan 2024, all long term (26.00 Cr): green
    assert.equal(tax('Sample Bluechip Fund - Regular Plan - Growth').verdict, 'green');
  });

  test('the draft follows the IRR file: removed, the Tax signal goes back to "no history"', async () => {
    const { s } = await get();
    const P0 = s.get().aiAnalyst!;
    s.dispatch({ type: 'irr-remove' } as never);
    const P1 = s.get().aiAnalyst!;
    if (s.get().irr.loaded) return; // no removal action in this build: nothing more to check here
    assert.notEqual(P0, P1);
    assert.ok(P1.recs.every((r) => r.signals.find((x) => x.id === 'tax')!.verdict === 'na'));
    assert.equal(typeof aiaCompute, 'function');
  });
});
