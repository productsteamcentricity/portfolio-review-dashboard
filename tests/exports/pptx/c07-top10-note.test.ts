// covers: E-121 U-60 M5b CON-04 AC-03
// W-107b (decision D4, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it; W-107
// addendum D4 items 1 to 7 as amended by ticket check 9 amendments 7 to 11): the Review Snapshot (C-07) states the top 10
// company share in a note of its own after the F9 note, in CON-04's words up to "portfolio" (rule bank line 393), on the base
// the equity screen's tables name ("shares of the gross equity looked through", LT_MIX_SHARE_OF), the coverage as the figure's
// p mark. Through the REAL engine (equity.ts top10 via lookthroughForReview / computeEquity), equityVM, c07Facts and renderC07;
// CON-04 through the real adapter, framework and composer. Synthetic names only ("Invented Company n"; the funds are the made-up
// funds of tests/helpers/lookthrough-world.ts).
// Hand-worked figures (one fund of 1.00 Crore unless said; a company's share of the fund is its share of the gross equity):
//   12 companies 8.40 7.10 6.30 5.20 4.80 4.10 3.60 3.30 2.90 2.50 1.20 0.80: the ten largest = 48.20 -> "48.20%", count 10.
//   exactly those ten: 48.20 -> "48.20%", count 10.   4 companies 8.40 7.10 6.30 5.20 = 27.00 -> "The top 4 holdings", 27.00%.
//   1 company 8.40: fewer than two ranked -> "The top 10 holdings share is not shown: fewer than two companies are ranked."
//   Partial: the fund at 0.90 Crore and a fund of funds of 0.10 Crore with no look-through: coverage 0.90 / 1.00 = 90.00%; the
//     share is of the part looked through: 0.90 x 48.20% / 0.90 = 48.20% -> "48.20%p".
//   CON-04 firing: 12 companies 12, 11, ..., 1 (78 listed): ten largest 12 + 11 + ... + 3 = 75 -> "75.00%" (60 bar, D-030).
//   CON-04 firing with its coverage clause: the fund at 0.75 and the fund of funds at 0.25: coverage 75.00% (below 0.8):
//     card "The top 10 holdings are 75.00% of the equity portfolio across the 75.00% of the equity holdings with look-through
//     data, ..."; note "The top 10 holdings are 75.00%p of the equity portfolio (shares of the gross equity looked through)."

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { EquityVM } from '../../../app/src/views/lookthrough-vm.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { computeEquity } from '../../../app/src/engine/lookthrough/equity.ts';
import { present } from '../../../app/src/engine/value.ts';
import { excelFixed } from '../../../app/src/views/format.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { equityVM, LT_MIX_SHARE_OF } from '../../../app/src/views/lookthrough.ts';
import { observationInputOf } from '../../../app/src/observations/adapter.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { CON_04 } from '../../../app/src/observations/rules/con-04.ts';
import { fmtPct } from '../../../app/src/observations/rules/shared.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { observationsVM } from '../../../app/src/views/observations-vm.ts';
import { buildAmcVM } from '../../../app/src/views/amc.ts';
import { C07_TOP10_NOT_AVAILABLE, C07_TOP10_ONE, c07Facts, renderC07, type C07Facts } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { assertContentArea, deckOf, MARKER } from './sheet-deck.ts';
import { standardVM } from './sample-vm.ts';

const CR = 1e7;
const AS_OF = '2026-10-31';
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '31 Oct 2026' };
let fno = 0;
const fund = (name: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset: 'Equity', mv: Math.round(cr * CR), folio: `T${++fno}`, ...over });
const PAPA = (cr = 1) => fund('Papa Flexi Cap Fund-Reg(G)', cr, { cat: 'Flexi Cap Fund' });
const FOF = (cr: number) => fund('Tango Overseas Fund of Fund', cr, { cat: 'FoF' });
const cos = (ws: readonly number[]) => ws.map((pct, i) => ({ key: `name:invented company ${i + 1}`, label: `Invented Company ${i + 1}`, pct, marketCap: null }));
const W12 = [8.4, 7.1, 6.3, 5.2, 4.8, 4.1, 3.6, 3.3, 2.9, 2.5, 1.2, 0.8];
const TWELVE_DOWN = Array.from({ length: 12 }, (_, i) => 12 - i);

/** The family scope of a synthetic book on the made-up world; with `companies`, every equity record lists those companies
 * (the engine's computeEquity on the scope's own items, as engine-metrics.test.ts does). */
function scopeOf(book: readonly BookRow[], companies: ReturnType<typeof cos> | null = null, noSectors = false): ScopeLookthrough {
  const review = reviewOf(book);
  const fam = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((s) => s.basis.scope.kind === 'family')!;
  if (!companies && !noSectors) return fam;
  const hs = review.holdings.filter((h) => h.inclusion.status === 'included');
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)] as const)))
    .map((x) => (x.lt.equity ? { ...x, lt: { ...x.lt, equity: { ...x.lt.equity, ...(companies ? { companies } : {}), ...(noSectors ? { sectors: [] } : {}) } } } : x));
  return { ...fam, equity: computeEquity(items, present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' })) };
}
function vmOf(book: readonly BookRow[], s: ScopeLookthrough): EquityVM {
  const names = new Map(reviewOf(book).holdings.map((h) => [h.id, h.instrumentName] as const));
  return equityVM(s, { unit: 'crore', holdingLabel: (id: string) => names.get(id as never) ?? 'Holding without a name' } as never);
}
const factsOf = (equity: EquityVM | null, amc = false): C07Facts => c07Facts({ overview: standardVM(), scope: 'family', equity, ...(amc ? { amc: AMC() } : {}) });
/** The notes from the top 10 note on (it follows the F9 note; the F10 note follows it when there is an overlap). */
const topNotes = (f: C07Facts): string[] => { const i = f.notes.findIndex((n) => n.startsWith('The top ')); return i < 0 ? [] : f.notes.slice(i); };
const AMC = () => {
  const book = [fund('Invented Large Cap Fund-Reg(G)', 3, { amc: 'House A Mutual Fund' }), fund('Invented Mid Cap Fund-Reg(G)', 2, { amc: 'House B Mutual Fund' })];
  const s = lookthroughForReview(reviewOf(book), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((x) => x.basis.scope.kind === 'family')!;
  return buildAmcVM({ amc: s.amc, holdings: [] });
};
/** The rendered slide (no observation fired) of some facts: every text of its notes and tiles. */
async function slideOf(facts: C07Facts) {
  const c = composeRun(evaluateRules([CON_04], { scopeKey: 'family', mode: 'RO', asOf: AS_OF, metrics: {} } as never), [CON_04]);
  const { inv } = await deckOf((pptx) => renderC07(pptx, { vm: observationsVM(c, {}), composition: c, facts, rules: RULES }, opts));
  const sl = inv.slides[0]!;
  return { all: sl.shapes.map((o) => o.text).join(' '), tile: (id: string) => sl.shapes.find((o) => o.name === `C-07 ${id} value`)!.text };
}
const sentenceOf = (n: number, text: string) => `The top ${n} holdings are ${text} of the equity portfolio (shares of the gross equity looked through).`;
/** CON-04 on the scope through the real adapter, framework and composer. */
function con04(s: ScopeLookthrough) {
  const metrics = observationInputOf(s, 'RO', AS_OF).metrics;
  const c = composeRun(evaluateRules([CON_04], { scopeKey: 'family', mode: 'RO', asOf: AS_OF, metrics } as never), [CON_04]);
  return { c, metrics };
}

describe('W-107b D4: the top 10 company share on the Review Snapshot (case table)', () => {
  test('12 companies: the ten largest, 48.20% (hand-worked), count 10; the display is the engine\'s value at two decimals', () => {
    const book = [PAPA()];
    const s = scopeOf(book, cos(W12));
    const vm = vmOf(book, s);
    assert.deepEqual([s.equity.top10.n, vm.topTen.count], [10, 10]);
    const v = (s.equity.top10.pct as { v: number }).v;
    assert.ok(Math.abs(v - 48.2) < 1e-9, String(v));
    assert.equal(vm.topTen.figure.display.text, `${excelFixed(v, 2)}%`);
    assert.deepEqual(topNotes(factsOf(vm)), [sentenceOf(10, '48.20%')]);
    assert.equal(LT_MIX_SHARE_OF, 'shares of the gross equity looked through');
  });

  test('the engine\'s own sum decides the second decimal (D-039): 2.505 for 2.50 gives the display of the engine value', () => {
    const book = [PAPA()];
    const s = scopeOf(book, cos([...W12.slice(0, 9), 2.505]));
    const v = (s.equity.top10.pct as { v: number }).v;
    const vm = vmOf(book, s);
    assert.equal(vm.topTen.figure.display.text, `${excelFixed(v, 2)}%`);
    assert.deepEqual(topNotes(factsOf(vm)), [sentenceOf(10, `${excelFixed(v, 2)}%`)]);
  });

  test('exactly 10 companies: 48.20%, count 10', () => {
    const book = [PAPA()];
    const vm = vmOf(book, scopeOf(book, cos(W12.slice(0, 10))));
    assert.equal(vm.topTen.count, 10);
    assert.deepEqual(topNotes(factsOf(vm)), [sentenceOf(10, '48.20%')]);
  });

  test('4 companies (fewer than ten): "The top 4 holdings are 27.00% ..." (CON-04\'s top_n)', () => {
    const book = [PAPA()];
    const vm = vmOf(book, scopeOf(book, cos(W12.slice(0, 4))));
    assert.equal(vm.topTen.count, 4);
    assert.deepEqual(topNotes(factsOf(vm)), [sentenceOf(4, '27.00%')]);
  });

  test('1 company: the share is not shown (fewer than two ranked), never "The top 1 holdings"', () => {
    const book = [PAPA()];
    const f = factsOf(vmOf(book, scopeOf(book, cos([8.4]))));
    assert.deepEqual(topNotes(f), [C07_TOP10_ONE]);
    assert.ok(!f.notes.some((n) => n.includes('The top 1 holdings')));
  });

  test('look-through missing for part of the equity book: the p mark on the figure, the coverage notes already on the slide, no CON-04 clause', () => {
    const book = [PAPA(0.9), FOF(0.1)];
    const vm = vmOf(book, scopeOf(book, cos(W12.slice(0, 10))));
    assert.equal(vm.topTen.figure.display.marker, 'p');
    const f = factsOf(vm);
    assert.deepEqual(topNotes(f), [sentenceOf(10, '48.20%p')]);
    assert.ok(f.notes.includes('Coverage: 90.00% of 1.00 Crore.'), f.notes.join(' | '));
    assert.ok(f.notes.some((n) => n.startsWith('Shares of the gross equity that could be looked through') && n.endsWith('p marks these shares.')), f.notes.join(' | '));
    assert.ok(f.displays.some((d) => d.text === '48.20%' && d.marker === 'p' && d.footnoteStatus === 'PARTIAL COVERAGE'), 'the figure is among the displays the status sentences explain');
    assert.ok(!f.notes.some((n) => n.includes('with look-through data')), 'CON-04\'s coverage clause is not printed');
  });

  // W-107b-fix (decision D105 of the Moderator under the owner's delegation of 10 Dec 2026, he can overturn it): a missing
  // figure is stated directly with the engine's reason; never through "A dash marks ..." or "Why a dash" (no dash is printed
  // for it); a reason carrying a working mark is not printed on the slide; no equity: no note.
  test('a record that names no company: "not available" with the engine\'s reason, stated directly (D105 item 3)', () => {
    const book = [fund('Sierra Nameless Fund-Reg(G)', 1)];
    const vm = vmOf(book, scopeOf(book));
    assert.equal(vm.topTen.figure.value.kind, 'missing');
    assert.deepEqual(topNotes(factsOf(vm)), [`${C07_TOP10_NOT_AVAILABLE}: no holding of the scope lists a company: each has no company list, or one whose only lines name no company (cash, the source's own "Others") or give no weight.`]);
  });

  test('company lines all unranked: the reason carries a working mark, so the slide stops at "is not available." (D105 item 4); the screen keeps it', async () => {
    const book = [PAPA()];
    const lines = [{ key: 'name:others', label: 'Others', pct: 30, marketCap: null }, { key: 'name:short ltd.', label: 'Short Ltd.', pct: -5, marketCap: null }];
    const vm = vmOf(book, scopeOf(book, lines));
    const f = factsOf(vm);
    assert.deepEqual(topNotes(f), [`${C07_TOP10_NOT_AVAILABLE}.`]);
    const x = await slideOf(f);
    assert.ok(x.all.includes(`${C07_TOP10_NOT_AVAILABLE}.`), x.all);
    assert.ok(!/awaiting the owner|not ranked by a default/i.test(x.all), 'the mark\'s words appear nowhere on the slide');
    // the screen's own text keeps the reason unchanged (the company table's sentence and the figure's note)
    assert.ok(vm.topTen.notes.some((n) => n.text.includes('not ranked by a default awaiting the owner')), JSON.stringify(vm.topTen.notes));
  });

  test('the dash sentence explains only a dash the slide shows (D105 item 3, both ways)', async () => {
    // no dash for the top 10: the missing figure adds no "A dash marks a figure that is missing" sentence
    const book = [fund('Sierra Nameless Fund-Reg(G)', 1)];
    const a = await slideOf(factsOf(vmOf(book, scopeOf(book))));
    assert.ok(a.all.includes(`${C07_TOP10_NOT_AVAILABLE}: no holding of the scope lists a company`), a.all);
    assert.ok(!a.all.includes('A dash marks a figure that is missing'), a.all);
    assert.ok(!a.all.includes('Why a dash'), a.all);
    // a dash the slide shows (the F6 tile, no sector split): the sentence prints, for that dash
    const b0 = [PAPA()];
    const vmB = vmOf(b0, scopeOf(b0, cos(W12), true));
    assert.equal(vmB.topThreeSectors.display.text, MISSING_MARKER);
    const b = await slideOf(factsOf(vmB));
    assert.equal(b.tile('F6'), MISSING_MARKER);
    assert.ok(b.all.includes('A dash marks a figure that is missing'), b.all);
    assert.ok(b.all.includes(sentenceOf(10, '48.20%')), b.all);
  });

  test('no equity looked through: no top 10 note (D105 item 1; the F5 and F6 dash reason says it); never 0', async () => {
    const book = [fund('Delta Corporate Bond Fund-Reg(G)', 1, { asset: 'Debt', cat: 'Corporate Bond Fund' })];
    const f = factsOf(vmOf(book, scopeOf(book)));
    assert.deepEqual(topNotes(f), []);
    assert.deepEqual(topNotes(factsOf(null)), []);
    const x = await slideOf(factsOf(null));
    assert.ok(!/top 10 holdings|The top \d+ holdings/.test(x.all), x.all);
    assert.ok(x.all.includes('this scope has no equity looked through: Market-cap exposure, Sector exposure.'), x.all);
  });

  test('a holding of negative value in the scope', () => {
    const book = [PAPA(), fund('Quebec Large Cap Fund-Reg(G)', -0.1, { cat: 'Large Cap Fund' })];
    const vm = vmOf(book, scopeOf(book, cos(W12.slice(0, 10))));
    const f = factsOf(vm);
    // the engine leaves the holding of negative value out by design and counts the coverage by holdings: 1 of 2, so the p mark
    assert.deepEqual(topNotes(f), [sentenceOf(10, '48.20%p')]);
    assert.ok(f.notes.includes('Coverage: 1 of 2 holdings.'), f.notes.join(' | '));
    assert.deepEqual(vm.topTen.notes.map((n) => n.text), ['p marks a figure with partial coverage.']);
  });

  test('the F9 note has lost its last sentence; the top 10 note follows it, also with no fund house', () => {
    const book = [PAPA()];
    const vm = vmOf(book, scopeOf(book, cos(W12)));
    const f = factsOf(vm, true);
    const i = f.notes.findIndex((n) => n.startsWith('Concentration: the largest fund house is '));
    assert.ok(i >= 0 && !f.notes[i]!.includes('top 10'), f.notes[i]);
    assert.equal(f.notes.find((n, k) => k > i && n.startsWith('The top ')), sentenceOf(10, '48.20%'));
    assert.ok(!f.notes.some((n) => n.includes('The top 10 stock share is not shown on this slide yet.')));
  });
});

describe('W-107b D4: the count and the figure equal CON-04\'s own (ticket check 9 amendment 9)', () => {
  test('4 and 12 companies: topTen.count equals CON-04\'s top_n; when CON-04 fires its card figure equals the note\'s figure', () => {
    for (const ws of [[30, 25, 20, 15], TWELVE_DOWN]) {
      const book = [PAPA()];
      const s = scopeOf(book, cos(ws));
      const vm = vmOf(book, s);
      const { c } = con04(s);
      const card = c.shown.find((x) => x.observation.ruleId === 'CON-04');
      assert.ok(card, `CON-04 fires on ${ws.join(' ')}`);
      const fills = (card as unknown as { observation: { fills: Record<string, string> } }).observation.fills;
      assert.equal(fills['top_n'], String(vm.topTen.count));
      assert.equal(fills['top10_pct'], vm.topTen.figure.display.text);
      assert.equal(fmtPct((s.equity.top10.pct as { v: number }).v), vm.topTen.figure.display.text);
    }
  });
});

describe('W-107b D4: on the rendered slide', () => {
  test('CON-04 fires on the same slide: its card and the note state one figure (the card with its coverage clause, the note with the p mark)', async () => {
    const book = [PAPA(0.75), FOF(0.25)];
    const s = scopeOf(book, cos(TWELVE_DOWN));
    const vm = vmOf(book, s);
    const { c } = con04(s);
    const card = c.shown.find((x) => x.observation.ruleId === 'CON-04')!;
    const cardText = 'The top 10 holdings are 75.00% of the equity portfolio across the 75.00% of the equity holdings with look-through data, so a few companies drive the result.';
    assert.equal(card.text?.full, cardText);
    const { inv } = await deckOf((pptx) => renderC07(pptx, { vm: observationsVM(c, {}), composition: c, facts: factsOf(vm, true), rules: RULES }, opts));
    assert.equal(inv.slides.length, 1);
    const sl = inv.slides[0]!;
    const rows = sl.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text);
    const notes = sl.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-07 notes').map((o) => o.text).join(' ');
    assert.ok(rows.some((r) => r.includes(cardText)), rows.join(' | '));
    assert.ok(notes.includes(sentenceOf(10, '75.00%p')), notes);
    assert.ok(notes.includes('Coverage: 75.00% of 1.00 Crore.'), notes);
    assertContentArea(sl);
  });
});
