// covers: I-34 M5b E-132 U-61
// W-101 fix 2 (financial review B2; the owner's ruling of 10 Dec 2026, 'Accept both (Recommended)'): on C-07 a card's sentence parts print
// first and its Evidence part last, so a row too long for the slide is cut in the evidence (which continues on the
// Observations slide) and never loses the Diagnosis. Long PERF-06 cards with ahead lines (W-101 fix 1), through the real
// rule, composer, view-model and C-07 renderer. Fund and benchmark names are synthetic and long on purpose.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { PERF_06 } from '../../../app/src/observations/rules/perf-06.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { observationsVM } from '../../../app/src/views/observations-vm.ts';
import { c07Facts, CONTINUED_C13, renderC07 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { assertContentArea, deckOf, MARKER } from './sheet-deck.ts';
import { standardVM } from './sample-vm.ts';

const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const BENCH = 'Sample LargeMidcap 250 Total Return Benchmark Index';
const NAMES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliet'];
const row = (n: string, o: Record<string, number>) => ({ key: n, name: `${n} Large and Midcap Opportunities Fund-Regular Plan(G)`, category: 'Large & Mid Cap Fund', bench: BENCH, ...o });
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '31 Oct 2026' };

async function c07Of(funds: unknown[]) {
  const c = composeRun(evaluateRules([PERF_06], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { 'perf.byFund.vsBenchmark': val(funds) } }), [PERF_06]);
  const vm = observationsVM(c, {}, [PERF_06]);
  const card = vm.groups.flatMap((g) => g.items)[0]!;
  const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts: c07Facts({ overview: standardVM(), scope: 'family' }), rules: RULES }, opts));
  const slide = inv.slides[0]!;
  const rows = slide.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text);
  return { card, rows, result, slide };
}

describe('W-101 fix 2, the owner\'s ruling of 10 Dec 2026, \'Accept both (Recommended)\': C-07 prints the diagnosis before the evidence', () => {
  const cases: Array<[string, (i: number) => Record<string, number>, number, string]> = [
    ['8 funds, 1Y and 5Y lag, 3Y ahead', (i) => ({ r1y: 8 - i * 0.25, bm1y: 9.25, r3y: 14.5 + i * 0.25, bm3y: 13.5, r5y: 14 - i * 0.25, bm5y: 15.75 }), 8, 'lag on both the 1Y and 5Y readings'],
    ['8 funds, 3Y and 5Y lag, 1Y ahead', (i) => ({ r1y: 10.5 + i * 0.25, bm1y: 9.25, r3y: 12 - i * 0.25, bm3y: 13.5, r5y: 14 - i * 0.25, bm5y: 15.75 }), 8, 'lag on both the 3Y and 5Y readings'],
    ['10 funds, all three lag', (i) => ({ r1y: 8 - i * 0.25, bm1y: 9.25, r3y: 12 - i * 0.25, bm3y: 13.5, r5y: 14 - i * 0.25, bm5y: 15.75 }), 10, 'lag on all three readings, 1Y, 3Y and 5Y'],
  ];
  for (const [name, fig, n, phrase] of cases) {
    test(`${name}: row 1 holds the full Diagnosis sentence; the row is cut in the evidence and continues on C-13; the slide stays in its area`, async () => {
      const { card, rows, result, slide } = await c07Of(NAMES.slice(0, n).map((x, i) => row(x, fig(i))));
      const diagnosis = card.parts.find((p) => p.label === 'Diagnosis')!.text;
      assert.ok(diagnosis.includes(phrase), diagnosis);
      assert.ok(diagnosis.endsWith('so they warrant a switch review rather than continued monitoring.'), diagnosis);
      assert.deepEqual(result.cut, [card.key], 'the row is too long for the slide and is cut');
      assert.ok(rows[0]!.startsWith(`Diagnosis: ${diagnosis}`), rows[0]!.slice(0, 300));
      assert.ok(rows[0]!.split('\n')[0]!.endsWith(CONTINUED_C13), rows[0]!.slice(-200));
      assertContentArea(slide);
    });
  }

  test('a short card prints whole: Diagnosis, then Evidence, then the data-quality line', async () => {
    const { card, rows, result } = await c07Of([row('Alpha', { r1y: 8, bm1y: 9, r3y: 14, bm3y: 13, r5y: 14, bm5y: 15 })]);
    assert.deepEqual(result.cut, []);
    const ev = card.parts.find((p) => p.label === 'Evidence')!.text;
    const dia = card.parts.find((p) => p.label === 'Diagnosis')!.text;
    assert.equal(rows[0]!.split('\n')[0], `Diagnosis: ${dia} Evidence: ${ev}`);
    assert.deepEqual(card.parts.map((p) => p.label), ['Evidence', 'Diagnosis'], 'the screen card keeps section 3\'s order');
  });
});
