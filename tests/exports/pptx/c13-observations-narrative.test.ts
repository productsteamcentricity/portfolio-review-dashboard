// covers: E-121 U-59 U-61
// C-13 observations narrative (A35, plan M5). Known answers by hand on a synthetic run (obs-sample.ts): 9 fired cards in one
// driver give two slides, (1/2) with 8 and (2/2) with 1, every card once, in the composition's order; a stale analyst edit is
// not printed: the generated text is, and the slide says the edit was set aside; a fresh edit is printed exactly as typed; a
// card with no text is left out and counted on the slide; hostile text gives XML that parses.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C13_PER_SLIDE, c13Included, renderC13, SET_ASIDE_STALE } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { DRIVER_HEADING } from '../../../app/src/views/observations-vm.ts';
import { parseXml } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';
import { composition, editOf, vmOf, type Spec } from './obs-sample.ts';

const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' };
const onSlide = (s: { shapes: { name: string; text: string }[] }): string => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-13 notes').map((o) => o.text).join(' ');
const bullets = (s: { shapes: { name: string; text: string }[] }): string => s.shapes.filter((o) => / bullets$/.test(o.name)).map((o) => o.text).join('\n');

describe('C-13 observations narrative', () => {
  test('9 cards in one driver: (1/2) with 8, (2/2) with 1, each card once in order; every slide marked, linted, in the content area', async () => {
    const specs: Spec[] = Array.from({ length: 9 }, (_x, k) => ({ ruleId: `CON-0${(k % 9) + 1}`, subject: `s${k}` }));
    const c = composition(specs);
    const vm = vmOf(c);
    assert.ok(c13Included(vm));
    const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    assert.equal(result.pages, 2);
    assert.deepEqual(result.printed.map((p) => p.length), [8, 1]);
    assert.ok(C13_PER_SLIDE === 8);
    // Lesson (d): the cards across the pages equal the composition's cards, each once, in order.
    assert.deepEqual(result.printed.flat(), vm.groups.flatMap((g) => g.items.map((x) => x.key)));
    const titles = inv.slides.map((s) => s.shapes.find((o) => o.name === 'chrome title')!.text);
    assert.deepEqual(titles, ['OBSERVATIONS (1/2)', 'OBSERVATIONS (2/2)']);
    assert.equal(inv.slides[0]!.shapes.find((o) => o.name === 'C-13 risk heading')?.text ?? inv.slides[0]!.shapes.find((o) => o.name.startsWith('C-13 risk heading'))!.text, DRIVER_HEADING.risk);
    assert.ok(inv.slides[1]!.shapes.some((o) => o.text === `${DRIVER_HEADING.risk} (continued)`));
    for (const s of inv.slides) {
      assert.ok(s.xml.includes(MARKER));
      assertContentArea(s);
      assertLint(s);
      assert.ok(onSlide(s).startsWith('Family. Portfolio as on 30 Sep 2026.'), onSlide(s));
    }
    const all = inv.slides.map(bullets).join('\n');
    for (const x of vm.groups[0]!.items) assert.equal(all.split(x.text!).length - 1, 1, `${x.ruleId} printed once`);
  });

  test('risk then return headings in the view-model order; a stale edit is set aside with the note, a fresh edit printed as typed', async () => {
    const c = composition([{ ruleId: 'CON-01' }, { ruleId: 'PERF-06', driver: 'return' }, { ruleId: 'CON-02' }]);
    const fresh = 'The analyst words this finding in her own way, with 51.64% kept as typed.';
    const vm = vmOf(c, [editOf(c, 0, 'An edit made on figures that have changed since.', true), editOf(c, 1, fresh)]);
    assert.equal(vm.groups[0]!.items[0]!.edit!.stale, true);
    const { inv } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    assert.equal(inv.slides.length, 1);
    const s = inv.slides[0]!;
    const text = bullets(s);
    assert.ok(!text.includes('An edit made on figures'), 'the stale edit is not printed');
    assert.ok(text.includes(c.shown[0]!.text!.full), 'the generated text is printed instead');
    assert.ok(text.includes(fresh), 'the fresh edit is printed exactly');
    assert.ok(!text.includes(c.shown[1]!.text!.full));
    assert.ok(onSlide(s).includes(`${SET_ASIDE_STALE} (CON-01)`), onSlide(s));
    const risk = s.shapes.find((o) => o.name === 'C-13 risk bullets')!;
    const ret = s.shapes.find((o) => o.name === 'C-13 return bullets')!;
    assert.ok(risk.y < ret.y);
    assert.ok(s.shapes.some((o) => o.text === DRIVER_HEADING.return));
  });

  test('a card with no text is left out and counted on the slide; the "both" heading carries its note', async () => {
    const c = composition([{ ruleId: 'CON-01' }, { ruleId: 'CON-02', text: null }, { ruleId: 'REB-01', driver: 'both' }]);
    const vm = vmOf(c);
    const { inv, result } = await deckOf((pptx) => renderC13(pptx, vm, opts));
    assert.deepEqual(result.leftOut, [{ ruleId: 'CON-02', reason: 'no text' }]);
    const on = onSlide(inv.slides[0]!);
    assert.ok(on.includes('1 observation is left out of this slide: 1 with no text (CON-02).'), on);
    assert.ok(on.includes(vm.groups.find((g) => g.driver === 'both')!.note!), on);
  });

  test('hostile text: control characters dropped, markup and a leading = printed as text, XML parses', async () => {
    const c = composition([{ ruleId: 'CON-01', text: '=Fund <b>&"\'\u0001\u0007 holds 40.00% of the book.' }]);
    const { inv } = await deckOf((pptx) => renderC13(pptx, vmOf(c), { ...opts, scopeLabel: '=Client <b>&\u0001' }));
    const s = inv.slides[0]!;
    assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(s.xml));
    assert.ok(!s.xml.includes('<b>&'));
    assert.doesNotThrow(() => parseXml(s.xml));
    assert.ok(bullets(s).includes('=Fund <b>&"\' holds 40.00% of the book.'));
    assert.ok(onSlide(s).startsWith('=Client <b>&.'));
  });

  test('no fired narrative card: not included, and the renderer refuses', () => {
    const vm = vmOf(composition([{ ruleId: 'DQ-01', driver: 'none' }]));
    assert.equal(c13Included(vm), false);
    assert.throws(() => renderC13({ addSlide: () => { throw new Error('no'); } } as never, vm, opts), /no fired observation/);
  });
});
