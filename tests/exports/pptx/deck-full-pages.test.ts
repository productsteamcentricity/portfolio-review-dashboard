// covers: AC-20 E-137
// CR-0049: the Market Update slides of the client deck. A side note that repeats a box's sentence is printed once, and the notes left
// share the room of the three; no line of a chart runs over a figure printed beside it. The month's own data (public market figures).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { lineLabels, renderC04, sideNotes } from '../../../app/src/exports/pptx/components/C-04-market-update.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { MarketDeck, MarketSlide } from '../../../app/src/views/market-update.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { deckOf, MARKET_AREA, assertContentArea } from './sheet-deck.ts';

const month = (): MarketSlide[] => (JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', 'MARKET_UPDATE.json'), 'utf8')) as { slides: MarketSlide[] }).slides;
type Debt = Extract<MarketSlide, { layout: 'debt' }>;
const debt = (): Debt => structuredClone(month().find((s): s is Debt => s.layout === 'debt')!);
const drawn = async (slides: MarketSlide[]) => (await deckOf((pptx) => renderC04(pptx, { slides, numbers: slides.map((_s, i) => i + 1) } as unknown as MarketDeck, { logo: null, previewMarker: null, measure: cambria }))).inv.slides;

/** The side notes of a drawn Debt Update: its boxes at the right of the chart, from the top. */
const panels = (s: Slide) => s.shapes.filter((x) => x.hasText && x.text !== '' && Math.abs(x.x - 8.49 * 72) < 1).sort((a, b) => a.y - b.y);
const ROOM = { top: 3.28 * 72, bottom: 7.08 * 72 };

test('Debt Update: a side note equal to a sentence of a box is left out, and only that one; the others fill the room', async () => {
  const d = debt();
  d.boxes = [['The first sentence.', 'The seeded sentence of 1.25%.'], ['Another.'], ['A third.']];
  const says = async (notes: string[]) => { const s = (await drawn([{ ...d, notes } as MarketSlide]))[0]!; assertContentArea(s, MARKET_AREA); return panels(s); };
  // the seeded repeat, with spaces at its ends
  const two = await says(['Note one.', ' The seeded sentence of 1.25%. ', 'Note three.']);
  assert.deepEqual(two.map((x) => x.text), ['Note one.', 'Note three.']);
  assert.ok(Math.abs(two[0]!.y - ROOM.top) < 1 && Math.abs(two[1]!.y + two[1]!.h - ROOM.bottom) < 1, 'from the top of the room to its foot');
  assert.ok(Math.abs(two[0]!.h - two[1]!.h) < 1 && two[1]!.y - two[0]!.y - two[0]!.h < 17, 'as high as each other, with one small gap');
  // one word, one figure, one mark or the case differs: every note is printed, where the client deck has the three
  for (const near of ['The seeded sentence of 1.26%.', 'The seeded statement of 1.25%.', 'The seeded sentence of 1.25%', 'the seeded sentence of 1.25%.', 'The first sentence. The seeded sentence of 1.25%.']) {
    const three = await says(['Note one.', near, 'Note three.']);
    assert.deepEqual(three.map((x) => x.text), ['Note one.', near, 'Note three.']);
    assert.deepEqual(three.map((x) => [x.y, x.h].map((v) => Math.round((v / 72) * 100) / 100)), [[3.28, 1.28], [4.78, 1.04], [6.04, 1.04]]);
  }
  // a repeat of another note is not a repeat of a box
  assert.equal((await says(['Note one.', 'Note one.', 'Note three.'])).length, 3);
  const one = await says(['', 'Note two.', 'Another.']);
  assert.deepEqual(one.map((x) => [x.text, Math.round(x.h)]), [['Note two.', Math.round(ROOM.bottom - ROOM.top)]]);
  assert.equal((await says(['Another.', 'A third.', ''])).length, 0);
});

test('Debt Update of the month: no sentence stands twice, and the data still holds what the slide leaves out', async () => {
  const d = debt();
  const before = structuredClone(d);
  const s = (await drawn([d]))[0]!;
  const said = s.shapes.flatMap((x) => x.text.split('\n')).map((t) => t.trim()).filter((t) => t !== '');
  assert.deepEqual(said.filter((t, i) => said.indexOf(t) !== i), []);
  assert.deepEqual(d, before);
  for (const t of [...d.boxes.flat(), ...d.notes]) assert.ok(said.includes(t.trim()), t);
  assert.equal(sideNotes(d).length, d.notes.filter((t) => t.trim() !== '' && !d.boxes.flat().includes(t)).length);
});

type Label = { position: string | null; x: number };
/** The labels of a line chart as the file has them: the side of the point and the shift, in shares of the chart's width. */
function labelsOf(xml: string): { values: number[]; labels: Label[] } {
  const values = [...(/<c:val>.*?<\/c:val>/s.exec(xml)?.[0] ?? '').matchAll(/<c:v>([^<]+)<\/c:v>/g)].map((m) => Number(m[1]));
  const labels = [...xml.matchAll(/<c:dLbl>.*?<\/c:dLbl>/gs)].map((m) => ({ position: /<c:dLblPos val="(\w+)"/.exec(m[0])?.[1] ?? null, x: Number(/<c:x val="(-?[\d.eE-]+)"/.exec(m[0])?.[1] ?? 0) }));
  return { values, labels };
}
/** The figures a line runs over. The plot is the share of the frame PowerPoint gives it (0.916 of the width, 0.839 of the height, measured on its
 * pictures of the Gold and Brent slides); a label's middle stands 13 pt from its point. */
function crossed(values: readonly number[], labels: readonly Label[], w: number, h: number, axisTop: number): string[] {
  const step = (w * 0.916) / values.length;
  const pts = values.map((v, i) => ({ x: (i + 0.5) * step, y: h * 0.839 * (1 - v / axisTop) }));
  return labels.flatMap((l, i) => {
    const text = values[i]!.toFixed(2);
    const half = cambria.width(text, 9, false) / 2;
    const cx = pts[i]!.x + l.x * w, cy = pts[i]!.y + (l.position === 'b' ? 13 : -13);
    const over = pts.slice(1).some((b, k) => {
      const a = pts[k]!;
      const from = Math.max(cx - half, a.x), to = Math.min(cx + half, b.x);
      if (from > to) return false;
      const at = (x: number): number => a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
      const [p, q] = [at(from), at(to)];
      return Math.max(p, q) >= cy - 5 && Math.min(p, q) <= cy + 5; // the figures are 10 pt high
    });
    return over ? [text] : [];
  });
}

test('Gold and Brent: the line runs over none of its figures, at any height of the axis', async () => {
  const lines = month().filter((s) => s.layout === 'line');
  assert.equal(lines.length, 2);
  // CR-0065: the two share one slide, each chart as wide as on a slide of its own and 2.97 in high; one of them alone (the other
  // left out in section 8) has the whole slide, 6.05 in high, as before
  const alone = [...await drawn([lines[0]!]), ...await drawn([lines[1]!])], shared = await drawn(lines);
  assert.deepEqual([alone.map((s) => s.charts.length), shared.map((s) => s.charts.length)], [[1, 1], [2]]);
  let seeded = 0;
  for (const [charts, h] of [[alone.flatMap((s) => s.charts), 6.05 * 72], [shared[0]!.charts, 2.97 * 72]] as const) for (const c of charts) {
    const { values, labels } = labelsOf(c.xml);
    assert.ok(values.length >= 12 && labels.length === values.length, `${labels.length} labels for ${values.length} points`);
    for (const top of [1, 1.1, 1.25, 1.5]) assert.deepEqual(crossed(values, labels, 12.2 * 72, h, Math.max(...values) * top), [], `the axis ends at ${top} of the highest point, the chart ${h} pt high`);
    seeded += crossed(values, values.map(() => ({ position: 't', x: 0 })), 12.2 * 72, h, Math.max(...values) * 1.2).length;
  }
  assert.ok(seeded > 0, 'every figure straight above its point is found crossed');
  // steps, flats, peaks and dips of any size
  for (const vs of [[1, 9, 1, 9, 9, 1], [5, 5, 9, 9, 2, 2], [1, 2, 4, 8, 16, 15], [9, 8, 1, 1, 1, 7]]) {
    assert.deepEqual(crossed(vs, lineLabels(vs, 0.02).map((l) => ({ position: l.position ?? null, x: l.offset?.x ?? 0 })), 12.2 * 72, 6.05 * 72, 18), [], vs.join(', '));
  }
});
