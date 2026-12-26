// covers: E-52 DA-03 KI-091 D-039 M1.4
// CR-0038: a pie of the deck with many small classes, through the real reader, engine, view-model and deck. The two six-class base
// books of pie-6-oclock.ts once put a small slice at 6 o'clock, its label on the legend (N13, the Office acceptance of 27 Oct 2026).
// The pie has no legend now: every slice is named beside it. What stays checked: every slice carries its label, the plot area has a
// layout of its own, so that PowerPoint does not move the pie, every small slice's label is outside the pie, and each label moved off
// its slice has a leader line. (That the labels do not touch one another is checked by their boxes in native-objects.test.ts.)

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { all, kid, parseXml, slideInventory, textAt, type Chart, type Slide } from '../../helpers/slide-inventory.ts';
import { buildDeck, sixSliceVM } from './sample-vm.ts';
import { sixOClockFixtures } from './pie-6-oclock.ts';

const { JSZip } = loadPptxGenJS();
const pie = (s: Slide): Chart => s.charts.find((x) => x.name === 'C-08 asset pie')!;

function assertPie(s: Slide, n: number): void {
  const c = pie(s);
  assert.deepEqual([c.type, c.legend, c.labels.length, c.labels.filter((l) => l.deleted).length], ['pieChart', null, n, 0]);
  const plot = all(parseXml(c.xml), 'c:plotArea')[0]!;
  assert.equal(plot.children[0]?.name, 'c:layout', 'c:layout comes first in c:plotArea (CT_PlotArea)');
  const m = kid(kid(plot, 'c:layout'), 'c:manualLayout')!;
  const val = (k: string): number => Number(kid(m, k)!.attrs.val);
  assert.ok(val('c:x') >= 0 && val('c:y') >= 0 && val('c:x') + val('c:w') <= 1 && val('c:y') + val('c:h') <= 1, 'the pie inside its chart');
  const total = c.values.reduce<number>((a, v) => a + (v ?? 0), 0);
  c.values.forEach((v, i) => {
    if (((v ?? 0) / total) * 100 < 25) assert.equal(c.labels[i]!.position, 'outEnd', `${c.categories[i]}: outside`);
    assert.ok(textAt(s, `pie:asset:${i}`)!.startsWith(`${c.categories[i]} `));
  });
  assert.match(c.xml, /<c:showLeaderLines val="1"\/><c:leaderLines>/);
}

describe('a pie of many small classes', () => {
  test('the hand-worked six slices', async () => assertPie((await buildDeck(sixSliceVM())).inv.slides[0]!, 6));
  for (const f of sixOClockFixtures()) {
    test(`${f.id}: through the reader, the engine and the deck`, async () => {
      const w = nodeWiring();
      const { review, vm } = reviewOf(w, f);
      await w.exportDeck(review, vm, null);
      assertPie((await slideInventory(w.last.pptx!.bytes, JSZip)).slides[0]!, vm.charts.asset.slices.length);
    });
  }
});
