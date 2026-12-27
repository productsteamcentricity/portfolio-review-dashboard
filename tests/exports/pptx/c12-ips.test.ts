// covers: CR-0024 E-51 U-17 OD-13 KI-018 CR-0027
// C-12 IPS profile compliance (W-180): the slide prints section 2's view-model (views/ips-vm.ts) cell for cell, the status
// in green within the band and in red beyond it; CR-0039: the 28 rows are on ONE slide, the asset class and the asset type one merged
// cell beside their rows; a book with nothing to measure still gives every row, each
// "NA"; and the screen deck carries C-12 for the profile and plan chosen in section 2.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { IPS_PROFILES, IPS_ROWS, type IpsActual, type IpsKey } from '../../../app/src/engine/ips.ts';
import { buildIpsVM, type IpsVM } from '../../../app/src/views/ips-vm.ts';
import { deckSpelling } from '../../../app/src/exports/pptx/client-table.ts';
import { C12_NAMES, C12_RANGE_NOTE, c12Texts, renderC12 } from '../../../app/src/exports/pptx/components/C-12-ips-compliance.ts';
import { colour } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, rowSpans, tableSizes } from './sheet-deck.ts';

/** Every actual 12.5% (1.25 yrs, 125 bps), the BBB row missing. */
function actuals(over: Partial<Record<IpsKey, IpsActual>> = {}): Record<IpsKey, IpsActual> {
  const out = {} as Record<IpsKey, IpsActual>;
  for (const r of IPS_ROWS) out[r[4]] = { v: r[5] === 'yrs' ? 1.25 : r[5] === 'bps' ? 0.0125 : 0.125, why: null };
  return { ...out, rtBBB: { v: null, why: 'not measured apart' }, ...over };
}
const tableText = (s: Slide): string[][] => s.tables.find((t) => t.name === C12_NAMES.table)!.rows.map((r) => r.cells.map((c) => c.text));
/** The rows as the slide prints them: a merged label once, over the rows it covers. */
const merged = (rows: string[][]): string[][] => rows.map((r, i) => r.map((t, c) => (c < 2 && i > 0 && rows[i - 1]!.slice(0, c + 1).join('|') === r.slice(0, c + 1).join('|') ? '' : t)));
const footOf = (s: Slide): string => s.shapes.find((x) => x.name === 'chrome footnote')!.text;
const draw = (vm: IpsVM) => deckOf((pptx) => renderC12(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));

// W-243 (release/batch-4): CR-0027's tests name Balanced, as CR-0025 made main's tests do (index 2 of the five profiles was
// Balanced; since CR-0025 index 2 is Growth).
const BALANCED = IPS_PROFILES.indexOf('Balanced');
describe('C-12: the IPS profile compliance slide', () => {
  test('CR-0027 round 2 (D268 A): the sentence on the hybrids with no split on file stays on the slide, in the footnote', async () => {
    const want = 'Hybrid funds with no equity and debt split on file: Rs 1.05 Cr (3.00% of the portfolio), on no row.';
    const vm = buildIpsVM(actuals(), BALANCED, 'regular', { cr: 1.050222, share: 0.0300178 });
    assert.equal(vm.unsplit, want);
    const { result } = await draw(vm);
    assert.ok(result.footnotes.length >= 1 && result.footnotes.every((t) => t.includes(want.replace('Rs ', '\u20b9'))), result.footnotes[0]);
    const none = await draw(buildIpsVM(actuals(), BALANCED, 'regular'));
    assert.ok(none.result.footnotes.every((t) => !t.includes('no equity and debt split')), 'nothing when there is none');
  });
  test('CR-0027 round 3 (R2-2): the sentence on the holdings in no IPS class stays on the slide too, after the hybrids\' one', async () => {
    const one = 'Hybrid funds with no equity and debt split on file: Rs 1.05 Cr (3.00% of the portfolio), on no row.';
    const two = 'Holdings with no asset class for the IPS rows: Rs 0.50 Cr (5.00% of the portfolio), on no row.';
    const vm = buildIpsVM(actuals(), BALANCED, 'regular', { cr: 1.050222, share: 0.0300178 }, { cr: 0.5, share: 0.05 });
    assert.equal(vm.unclassed, two);
    assert.deepEqual(vm.slide.notes.slice(0, 2), [one, two]);
    const { result } = await draw(vm);
    assert.ok(result.footnotes.length >= 1 && result.footnotes.every((t) => t.includes(`${one} ${two}`.replace(/Rs /g, () => '\u20b9'))), result.footnotes[0]);
    const alone = await draw(buildIpsVM(actuals(), BALANCED, 'regular', null, { cr: 0.5, share: 0.05 }));
    assert.ok(alone.result.footnotes.every((t) => t.includes(two.replace('Rs ', () => '\u20b9'))), alone.result.footnotes[0]);
    const none = await draw(buildIpsVM(actuals(), BALANCED, 'regular', null, null));
    assert.ok(none.result.footnotes.every((t) => !t.includes('no asset class for the IPS rows')), 'nothing when there is none');
  });
  test('CR-0024 round 2: the Single Scheme row names its scheme on one line, the longest fund-table name and a PMS name cut at a word', async () => {
    for (const name of ['Nippon India Nifty AAA CPSE Bond Plus SDL - Apr 2027 Maturity 60:40 Index Fund(G)-Direct Plan', 'SC Autograph Vibrant India Equity Portfolio (erstwhile Long Term Value Compounder)']) {
      const line = { key: 'k', name, cmv: 2, holdings: [{ id: 'a', name, client: null, cmv: 1 }, { id: 'b', name, client: null, cmv: 1 }] } as never;
      // W-241: Balanced by name (main's index 2 of five profiles; index 2 is Growth since CR-0025)
      const vm = buildIpsVM(actuals({ snScheme: { v: 0.2, why: null, line } }), IPS_PROFILES.indexOf('Balanced'), 'regular');
      assert.equal(vm.rows.find((r) => r.key === 'snScheme')!.particulars, `Single Scheme exposure: ${name} (2 holdings)`, 'the screen keeps the whole name');
      const { inv } = await draw(vm);
      const row = inv.slides.flatMap((x) => tableText(x).slice(1)).find((r) => r[2]!.startsWith('Single Scheme exposure'))!;
      assert.match(row[2]!, /^Single Scheme exposure: \S.*\.\.\. \(2 holdings\)$/);
      assert.ok(name.startsWith(row[2]!.slice('Single Scheme exposure: '.length).replace(/\.\.\. \(2 holdings\)$/, '')), row[2]);
    }
  });
  test('CR-0039: one slide, cell for cell the view-model, the labels merged, status colours, the type size', async () => {
    const vm = buildIpsVM(actuals(), 1, 'regular');
    // hand-worked, Balanced: Equity 12.50% against 40-60% is -27.50%; Mid Cap 12.50% in 0-30% is Within; duration 1.25 yrs
    // in 0-3 Within; cost 125 bps against Max 75 bps is +50.00 bps
    const st = (k: string) => vm.rows.find((r) => r.key === k)!.status;
    assert.deepEqual([st('effEq'), st('mdCap'), st('modDur'), st('portCost'), st('rtBBB')], ['-27.50%', 'Within', 'Within', '+50.00 bps', '—']);
    const { inv, result } = await draw(vm);
    assert.equal(result.pages, 1);
    const s = inv.slides[0]!;
    assertContentArea(s); assertLint(s);
    const [head, ...rows] = tableText(s);
    assert.deepEqual(head, ['Asset Class', 'Asset Type', 'Particulars', 'IPS Range', 'Portfolio Actual', 'Status']);
    assert.deepEqual(rows, merged(vm.rows.map(c12Texts)));
    assert.equal(rowSpans(s).filter((x) => x > 1).length, rowSpans(s).length, 'only cells over two rows or more are merged');
    // each merged label covers the rows of its section: the four sections' spans add up to the 28 rows
    const sections = vm.rows.reduce<number[]>((a, r, i) => { if (i > 0 && r.section === vm.rows[i - 1]!.section) a[a.length - 1]! += 1; else a.push(1); return a; }, []);
    assert.ok(sections.filter((x) => x > 1).every((x) => rowSpans(s).includes(x)), `${sections.join(' ')} in ${rowSpans(s).join(' ')}`);
    assert.deepEqual(tableSizes(s), [9], '28 rows on one slide');
    assert.ok(s.shapes.some((x) => (x.text ?? '').startsWith('IPS PROFILE COMPLIANCE: BALANCED')));
    assert.equal(footOf(s), `${C12_RANGE_NOTE} NA: not available.`);
    assert.equal(s.notes, '');
    for (const c of [colour('positive'), colour('negative')]) assert.ok(s.xml.includes(c.replace('#', '')), c);
  });

  test('particulars that take two lines are printed whole; the table then takes a second slide', async () => {
    const vm = buildIpsVM(actuals(), 2, 'direct');
    const long = { ...vm, rows: vm.rows.map((r) => ({ ...r, particulars: `${r.particulars} ${"with a long explanatory clause that wraps over lines ".repeat(3).trim()}` })) };
    const { inv } = await draw(long);
    assert.ok(inv.slides.length > 1);
    assert.deepEqual(inv.slides.flatMap((s) => tableText(s).slice(1)).map((r) => r[2]), long.rows.map((r) => deckSpelling(r.particulars)));
    for (const s of inv.slides) assertContentArea(s);
  });

  test('empty input: every actual missing gives every row with "NA"', async () => {
    const all = {} as Record<IpsKey, IpsActual>;
    for (const r of IPS_ROWS) all[r[4]] = { v: null, why: 'the book has no market value' };
    const vm = buildIpsVM(all, 1, 'regular');
    assert.ok(vm.rows.every((r) => r.actual === '—' && r.status === '—' && r.state === 'none'));
    const { inv } = await draw(vm);
    const rows = inv.slides.flatMap((s) => tableText(s).slice(1));
    assert.equal(rows.length, 28);
    assert.ok(rows.every((r) => r[4] === 'NA' && r[5] === 'NA'));
  });
});

describe('W-180: the screen deck carries C-12 as section 2 shows it', () => {
  test('the Portfolio overview section deck at the family scope: C-12 for the profile chosen', async () => {
    const { buildScreenDeck } = await import('../../../app/src/exports/pptx/screen-deck.ts');
    const { deckInputsOf } = await import('../../../app/src/ui/store.ts');
    const { loadPptxGenJS } = await import('../../helpers/pptxgenjs.ts');
    const { slideInventory } = await import('../../helpers/slide-inventory.ts');
    const TF = await import('../../helpers/two-families.ts');
    const { baseWith } = await import('../../helpers/full-review.ts');
    const { memoryPrefs } = await import('../../helpers/sample-review.ts');
    const { acknowledgeAllCatalogue } = await import('../../helpers/catalogue-ack.ts');
    const { createStore } = await import('../../../app/src/ui/store.ts');
    const { IPS_BOOK } = await import('../../helpers/ips-book.ts');
    const { refdataBlock } = await import('../../helpers/legacy-engine.ts');
    const { ipsVMOf } = await import('../../../app/src/views/ips-vm.ts');
    const store = createStore({ wiring: TF.familyWiring().w, prefs: memoryPrefs().prefs, logos: TF.pageLogos(), screener: TF.screenerPort().port });
    store.dispatch({ type: 'file-picked', fileName: 'ips.xlsx', bytes: baseWith(IPS_BOOK as never) });
    store.dispatch({ type: 'accept' });
    acknowledgeAllCatalogue(store);
    store.dispatch({ type: 'ips-profile', profile: 2 });
    const st = store.get();
    const table = refdataBlock('MF_ER_TABLE') as never;
    const inp = { ...deckInputsOf(st)!, irrReturns: null, cost: { choice: st.cost, erTable: table } };
    assert.equal(inp.ipsProfile, 2, 'the deck reads the profile of section 2 (Growth, CR-0025)');
    const lib = loadPptxGenJS();
    const deck = await buildScreenDeck(inp, { scope: 'section', sectionId: 'portfolio-overview', include: ['C-12'] }, { logo: null, now: () => '2026-12-17T00:00:00.000Z' }, lib);
    assert.equal(deck.kind, 'deck');
    if (deck.kind !== 'deck') return;
    assert.ok(deck.slideIds.includes('C-12'), deck.slideIds.join(' '));
    const inv = await slideInventory(deck.bytes, lib.JSZip);
    const vm = ipsVMOf({ review: st.review!, lookthrough: st.lookthrough.result, choice: st.cost, erTable: table, profile: 2 });
    const pages = inv.slides.filter((x) => x.tables.some((t) => t.name === C12_NAMES.table));
    assert.equal(pages.length, 1);
    assert.deepEqual(tableText(pages[0]!).slice(1), merged(vm.rows.map(c12Texts)));
    assert.ok(pages[0]!.shapes.some((x) => (x.text ?? '').startsWith('IPS PROFILE COMPLIANCE: GROWTH')));
    assert.ok(vm.slide.notes[0]!.includes('each fund at the plan it is held in'), vm.slide.notes[0]);
  });
});
