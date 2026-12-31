// covers: E-61 KI-090 M3
// Slide C-24 fund-irr, contributors and laggards (Q-77, Q-48; CR-0039, the owner's brief of 26 Dec 2026) on the synthetic
// standard family with its synthetic IRR file (tests/fixtures/make-irr-files.ts, irr-standard): the contributors over the
// laggards of a scope, each table with its title row, each figure the returns view-model's (a contribution as a percentage),
// an empty list's sentence, the drags not on the slide, no slide without IRR data, the tree page refused, the text lint and
// content area, and the frame builder with its preview marker.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LoadedIrrFile } from '../../../app/src/ingest/load-irr.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { buildReturnsVM, ppFigure } from '../../../app/src/views/returns.ts';
import type { ReturnsScopeVM } from '../../../app/src/views/returns-vm.ts';
import { present } from '../../../app/src/engine/value.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C24_BASIS, C24_METHOD, C24_NAMES, c24Included, c24Renderer, renderC24 } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { buildDeckManifest, isBuilt, planDrift } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { resolveSelection } from '../../../app/src/exports/pptx/deck-picker.ts';
import { buildDeckFromIds } from '../../../app/src/exports/pptx/frame-build.ts';
import { plannedComponents, SLIDE_MANIFEST } from '../../../app/src/exports/pptx/manifest.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { irrFixtures } from '../../fixtures/make-irr-files.ts';
import { assertContentArea, assertLint, deckOf, lib, MARKER, spaced, tableSizes } from './sheet-deck.ts';
import { NOW, standardVM } from './sample-vm.ts';
import { c25Renderer } from '../../../app/src/exports/pptx/components/C-25-cost-analysis.ts';
import { portfolioCost } from '../../../app/src/engine/cost.ts';
import { buildCostVM } from '../../../app/src/views/cost-vm.ts';
import { contributorsVMOf } from '../../../app/src/views/returns.ts';
import { familyBook } from '../../fixtures/deck-books.ts';
import { storeOf } from '../../helpers/deck-books-run.ts';

const w = nodeWiring();
const { review } = reviewOf(w, fixtureById('syn-standard'));
const loaded = w.loadIrrFile!(irrFixtures().find((f) => f.id === 'irr-standard')!.bytes, 'irr-standard.xlsx') as LoadedIrrFile;
const VM = buildReturnsVM(returnsForReview(review, loaded.irr), review, { source: { ...loaded.source, stage: 'review' } });
const opts = { logo: null, measure: cambria, previewMarker: null };
const family = VM.scopes.find((s) => s.kind === 'family')!;
const foot = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '';
const tableOf = (s: Slide, name: string) => s.tables.find((t) => t.name === name);

const HEAD = ['Instrument', 'Market Value (₹ Cr)', '% Allocation', 'Fund XIRR (%)', 'Contribution (%)'];
/** The last column: a contribution as a percentage; a laggard's difference from its benchmark, in bps under 1% (CR-0036). */
const last = (f: { shown: { kind: string; v?: number }; display: { text: string } }): string => (Math.abs(f.shown.v!) < 1 && f.display.text.startsWith('-') ? `${Math.round(f.shown.v! * 100)} bps` : f.display.text.replace(' pp', '%'));
/** A list's lines as the deck prints them: the view-model's figures, the contribution's "pp" as a percentage; a laggard's reason under its name (CR-0072). */
const deckLines = (scope: ReturnsScopeVM, id: string): string[][] => scope.lists.find((l) => l.id === id)!.rows
  .map((r) => [id === 'laggards' && r.reason ? `${r.label}\n${r.reason}` : r.label, r.cmv!.display.text, r.allocation.display.text, r.xirr.display.text, last(id === 'laggards' ? r.against! : r.contribution)]);
/** The lines of a list on the slides: its table's rows under the title row and the column heads. */
const drawn = (slides: readonly Slide[], id: 'contributors' | 'laggards'): string[][] =>
  slides.flatMap((s) => tableOf(s, C24_NAMES.table(id))?.rows.slice(2).map((r) => r.cells.map((c) => c.text)) ?? []);
const titleRow = (s: Slide, id: 'contributors' | 'laggards') => tableOf(s, C24_NAMES.table(id))!.rows[0]!.cells[0]!;

// CR-0044: the book's gold ETF fund of funds is behind its benchmark too; read like an index fund, it is not ranked, and the footnote says so.
test('the family: five contributors over the one line behind its benchmark that is ranked, filling the page, every figure the view-model\'s', async () => {
  const { inv, result } = await deckOf((p) => renderC24(p, family, opts));
  assert.equal(result.pages, 1);
  const s = inv.slides[0]!;
  assert.equal(s.shapes.find((o) => o.name === 'chrome title')!.text, 'CONTRIBUTORS AND LAGGARDS');
  const c = tableOf(s, C24_NAMES.table('contributors'))!;
  const l = tableOf(s, C24_NAMES.table('laggards'))!;
  assert.deepEqual(['contributors', 'laggards'].map((id) => titleRow(s, id as 'laggards').text), ['TOP 5 CONTRIBUTORS (By Weighted Contribution Since Purchase)', 'TOP 1 LAGGARD (By Return Since Purchase Against Benchmark)']);
  assert.deepEqual([titleRow(s, 'contributors').fill, titleRow(s, 'laggards').fill], ['C6E0B4', '931621'], 'the current dashboard\'s colours');
  assert.deepEqual(c.rows[1]!.cells.map((x) => spaced(x.text)), HEAD);
  // CR-0036: the laggards are the lines behind their benchmark, furthest first, by XIRR less benchmark XIRR in the last column.
  assert.deepEqual(l.rows[1]!.cells.map((x) => spaced(x.text)), [...HEAD.slice(0, 4), 'XIRR less Benchmark']);
  // Known answer (the view-model's, hand-checked in the returns tests): the PMS leads with 27.14% x 16.00% = 4.34%.
  assert.deepEqual(drawn(inv.slides, 'contributors'), deckLines(family, 'contributors'));
  assert.deepEqual(drawn(inv.slides, 'laggards'), deckLines(family, 'laggards'));
  assert.deepEqual(c.rows[2]!.cells.slice(2).map((x) => x.text), ['27.14%', '16.00%', '4.34%']);
  for (const f of result.figures) {
    const [list, row, col] = f.cell.split(':') as [string, string, string];
    assert.equal(tableOf(s, C24_NAMES.table(list as 'contributors'))!.rows[Number(row)]!.cells[Number(col)]!.text, f.text);
  }
  assert.equal(result.figures.length, (5 + 1) * 4);
  // One under the other, at one type size and with the same columns; centred figures; the borders of §2.3.
  assert.equal(c.x, l.x);
  assert.ok(l.y >= c.y + c.rows.reduce((a, r) => a + r.h, 0));
  assert.deepEqual(tableSizes(s), [14]);
  for (const t of [c, l]) for (const r of t.rows.slice(2)) {
    assert.equal(r.cells[0]!.align, 'l');
    for (const x of r.cells.slice(1)) assert.equal(x.align, 'ctr');
    for (const x of r.cells) assert.deepEqual(x.borders.T, { width: 0.5, colour: 'D9D9D9' });
  }
  assert.equal(foot(s), `${C24_BASIS.xirr} ${C24_METHOD} Laggards: 1 fund of funds that holds index funds or ETFs and 1 line with no such figure are not ranked.`, 'the family needs no scope label');
  assert.equal(s.notes, '');
  assertContentArea(s);
  assertLint(s);
});

test('a client with no laggard: the list\'s sentence in its table; the footnote names the client', async () => {
  const real = VM.scopes.find((s) => s.pickerLabel === 'Client: Sample Client A')!;
  const a = { ...real, lists: real.lists.map((l) => (l.id === 'laggards' ? { ...l, rows: [], emptyText: 'No line is behind its benchmark.' } : l)) };
  const { inv } = await deckOf((p) => renderC24(p, a, opts));
  const s = inv.slides[0]!;
  assert.deepEqual(tableOf(s, C24_NAMES.table('laggards'))!.rows.map((r) => r.cells[0]!.text), ['LAGGARDS', 'No line compared with its benchmark since purchase (XIRR) is behind it.']);
  assert.equal(drawn(inv.slides, 'contributors').length, 3);
  assert.ok(foot(s).startsWith('Client: Sample Client A. '), foot(s));
  assertContentArea(s);
  assertLint(s);
});

test('CR-0039: a fund with a negative return: its XIRR red; the drags list stays on the screen', async () => {
  // Client A of the standard family with the Flexi Cap fund's XIRR set to -5.00%: known answer, the view-model's:
  // 22.91% x -5.00% = -1.15%, a drag and no contributor (CR-0072). The line, 17.10 behind its benchmark's 12.10%, is the first laggard (CR-0036).
  const w2 = nodeWiring();
  const { review: r2 } = reviewOf(w2, fixtureById('syn-standard'));
  for (const h of r2.holdings) if (h.instrumentName.startsWith('Sample Flexi')) h.xirr = { ...h.xirr, v: -5 } as typeof h.xirr;
  const vm2 = buildReturnsVM(returnsForReview(r2, loaded.irr), r2, { source: { ...loaded.source, stage: 'review' } });
  const a = vm2.scopes.find((s) => s.pickerLabel === 'Client: Sample Client A')!;
  assert.deepEqual(a.lists.map((l) => l.id), ['contributors', 'laggards', 'drags']);
  const { inv } = await deckOf((p) => renderC24(p, a, opts));
  assert.deepEqual(inv.slides[0]!.tables.map((t) => t.name), [C24_NAMES.table('contributors'), C24_NAMES.table('laggards')]);
  for (const id of ['contributors', 'laggards'] as const) if (a.lists.find((l) => l.id === id)!.rows.length > 0) assert.deepEqual(drawn(inv.slides, id), deckLines(a, id));
  const lines = inv.slides[0]!.tables.flatMap((t) => t.rows).filter((r) => r.cells[0]!.text.startsWith('Sample Flexi'));
  assert.equal(lines.length, 1);
  assert.equal(lines[0]!.cells[3]!.runs[0]!.colour, '931621');
  assert.deepEqual([drawn(inv.slides, 'contributors').length, drawn(inv.slides, 'laggards')[0]], [2, [lines[0]!.cells[0]!.text, '0.45', '22.91%', '-5.00%', '-17.10%']]);
  assert.deepEqual(a.lists[2]!.rows.map((r) => [r.label, r.contribution.display.text]), [[lines[0]!.cells[0]!.text, '-1.15 pp']]);
});

test('F1: a list that does not fit one slide continues on a further slide, "(n/N)", never a line dropped', async () => {
  const scope = structuredClone(family) as ReturnsScopeVM;
  const proto = scope.lists[0]!.rows[0]!;
  scope.lists.find((l) => l.id === 'laggards')!.rows = Array.from({ length: 30 }, (_x, i) => ({ ...structuredClone(proto), key: `syn-${i}`, label: `Synthetic Fund ${String(i + 1).padStart(2, '0')}` }));
  const { inv, result } = await deckOf((p) => renderC24(p, scope, opts));
  assert.ok(result.pages >= 2, `pages ${result.pages}`);
  assert.deepEqual(inv.slides.map((s) => s.shapes.find((o) => o.name === 'chrome title')!.text), inv.slides.map((_s, i) => `CONTRIBUTORS AND LAGGARDS (${i + 1}/${inv.slides.length})`));
  const names = inv.slides.flatMap((s) => tableOf(s, C24_NAMES.table('laggards'))?.rows.map((r) => r.cells[0]!.text).filter((t) => t.startsWith('Synthetic')) ?? []);
  assert.deepEqual(names, scope.lists.find((l) => l.id === 'laggards')!.rows.map((r) => r.label));
  for (const s of inv.slides) { assertContentArea(s); assertLint(s); }
});

test('KI-090: a figure below zero is red', async () => {
  const scope = structuredClone(family) as ReturnsScopeVM;
  const lag = scope.lists[1]!.rows[0]!;
  lag.against = ppFigure(lag.contribution.key, present(-0.72, 'pct', { sources: [], method: 'synthetic' }));
  const { inv } = await deckOf((p) => renderC24(p, scope, opts));
  const cell = tableOf(inv.slides[0]!, C24_NAMES.table('laggards'))!.rows[2]!.cells[4]!;
  assert.equal(cell.text, '-72 bps');
  assert.equal(cell.runs[0]!.colour, '931621');
});

test('no IRR data, no slide; the tree page is refused; the manifest rule is "data"', () => {
  assert.equal(c24Included(null), false);
  assert.equal(c24Included({ ...VM, scopes: [] }), false);
  assert.equal(c24Included(VM), true);
  const c24 = SLIDE_MANIFEST.sections.flatMap((s) => s.components).find((c) => c.id === 'C-24')!;
  assert.equal(c24.include, 'data');
  assert.equal(SLIDE_MANIFEST.sections.find((s) => s.components.includes(c24))!.id, 'analytics-overlap', 'the catalogue');
  assert.equal(buildDeckManifest({ mode: 'RO', data: {} }).slides.find((s) => s.id === 'C-24')!.section, 'portfolio-overview', 'the deck: Portfolio Update (CR-0035, client-plan.ts)');
  assert.equal(buildDeckManifest({ mode: 'RO', data: {} }).slides.find((s) => s.id === 'C-24')!.dataPresent, false);
  assert.deepEqual(planDrift(SLIDE_MANIFEST), []);
  assert.deepEqual(plannedComponents(SLIDE_MANIFEST, standardVM()).map((p) => p.component.id), ['C-08']);
  const r = c24Renderer(VM, family.key, cambria);
  const tree = buildDeckManifest({ mode: 'RO', data: {} }).slides.find((s) => s.id === 'C-24:tree')!;
  assert.throws(() => r(new lib.PptxGenJS(), tree, { logo: null, previewMarker: null }), /tree page is not built/);
});

test('the tree page C-24:tree is not built: the default full selection never offers it, and a full deck builds (review, medium)', async () => {
  assert.equal(isBuilt('C-24'), true);
  assert.equal(isBuilt('C-24:tree'), false);
  const m = buildDeckManifest({ mode: 'RO', data: { 'C-24': { present: true }, 'C-24:tree': { present: true } } });
  assert.equal(m.slides.find((x) => x.id === 'C-24:tree')!.built, false);
  const sel = resolveSelection(m, { scope: 'full' });
  assert.ok(sel.ids.includes('C-24'));
  assert.ok(!sel.ids.includes('C-24:tree'), sel.ids.join(' '));
  // The two sections that hold C-24 and its tree page: the tree page is not offered, and the deck builds (before, the
  // tree page reached the C-24 renderer and the whole build threw).
  const two = resolveSelection(m, { scope: 'sections', sectionIds: ['portfolio-overview', 'annexure'] });
  assert.ok(!two.ids.includes('C-24:tree'), two.ids.join(' '));
  const ids = two.ids.filter((id) => id !== 'C-08'); // no renderer of it here
  const o = {
    title: 'Synthetic', logo: null, mode: 'preview' as const, previewMarker: MARKER, disclaimer: null,
    // W-175: the Annexure now holds C-25 (always in a deck)
    content: { 'C-24': c24Renderer(VM, family.key, cambria), 'C-25': c25Renderer(buildCostVM(portfolioCost([], { plan: 'regular', distributor: null, overrides: {} }, null)), cambria) }, now: NOW,
  };
  const deck = await buildDeckFromIds(m, ids, o, lib);
  assert.ok(deck.bytes.length > 0);
});

test('through the frame builder: the preview marker; two builds byte-identical', async () => {
  const m = buildDeckManifest({ mode: 'RO', data: { 'C-24': { present: true } }, rendered: ['C-24'] });
  const o = {
    title: 'Synthetic', logo: null, mode: 'preview' as const, previewMarker: MARKER, disclaimer: null,
    content: { 'C-24': c24Renderer(VM, family.key, cambria) }, now: NOW,
  };
  const one = await buildDeckFromIds(m, ['C-24', 'C-05'], o, lib);
  const two = await buildDeckFromIds(m, ['C-24', 'C-05'], o, lib);
  assert.deepEqual(one.bytes, two.bytes);
  const inv = await slideInventory(one.bytes, lib.JSZip);
  const s = inv.slides.find((x) => x.tables.some((t) => t.name === C24_NAMES.table('contributors')))!;
  assert.equal(s.shapes.find((x) => x.name === 'chrome preview marker')!.text, MARKER);
});

const drawnRows = (scope: ReturnsScopeVM, id: string) => scope.lists.find((l) => l.id === id)!.rows;
test('CR-0036, CR-0072: the laggards\' ranking: what is left out is counted by its reason; a list ranked by the 3Y return says so in its title, its head and the foot', async () => {
  const scope = structuredClone(family) as ReturnsScopeVM;
  Object.assign(scope.lists.find((l) => l.id === 'laggards')!, { basis: '3Y', lastHead: '3Y Return less Benchmark' });
  scope.laggardsNotRankedText = 'Laggards: 1 liquid or overnight fund, 2 index funds or ETFs and 3 lines with no such figure are not ranked.';
  const { inv } = await deckOf((p) => renderC24(p, scope, opts));
  const l = tableOf(inv.slides[0]!, C24_NAMES.table('laggards'))!;
  assert.deepEqual([l.rows[0]!.cells[0]!.text, l.rows[1]!.cells[4]!.text], ['TOP 1 LAGGARD (By 3Y Return Against Category Benchmark)', '3Y Return less Benchmark']);
  assert.equal(foot(inv.slides[0]!), `${C24_BASIS['3Y']} ${C24_METHOD} ${scope.laggardsNotRankedText}`);
  assertLint(inv.slides[0]!);
});

test('CR-0039 (V-231 M1): the holdings that are not ranked are counted with the reason, and only then', async () => {
  const review = storeOf(familyBook(), w).get().review!;
  const slideOf = async (holdings: typeof review.holdings, key = 'family') => {
    const scope = contributorsVMOf(null, { ...review, holdings }).scopes.find((x) => x.key === key)!;
    const { inv, result } = await deckOf((p) => renderC24(p, scope, { ...opts, sourceSentence: true, asOnText: '30 Sep 2026' }));
    assert.equal(result.pages, inv.slides.length);
    for (const s of inv.slides) assertLint(s);
    return { foot: foot(inv.slides[0]!), scope, names: [...drawn(inv.slides, 'contributors'), ...drawn(inv.slides, 'laggards')].map((r) => r[0]!) };
  };
  const all = await slideOf(review.holdings);
  assert.equal(all.scope.notRankedText, undefined);
  // CR-0036: the lines the laggards' ranking leaves out, counted again from the book (one line an instrument; no benchmark XIRR here is missing)
  const passive = new Set(review.holdings.filter((h) => /\bindex\b|\bETF\b/i.test(h.instrumentName)).map((h) => h.instrumentName)).size;
  assert.equal(passive, 2);
  assert.ok(all.foot.includes(' Laggards: 2 index funds or ETFs are not ranked. ') && !all.foot.includes('Contributors:'), all.foot);
  assert.ok(drawnRows(all.scope, 'laggards').every((r) => !/\bindex\b|\bETF\b/i.test(r.label)));
  // the two largest lines of the book without an XIRR: neither is on the slide, and the footnote says that two are missing
  const cr = (h: (typeof review.holdings)[number]): number => (h.cmv.kind === 'value' ? h.cmv.v : 0);
  const top = [...review.holdings].sort((a, b) => cr(b) - cr(a)).slice(0, 2);
  const none = { kind: 'missing', status: 'NOT AVAILABLE', reason: 'invented' } as unknown as (typeof top)[number]['xirr'];
  const blanked = await slideOf(review.holdings.map((h) => (top.includes(h) ? { ...h, xirr: none } : h)));
  for (const h of top) assert.ok(!blanked.names.includes(h.instrumentName), h.instrumentName);
  assert.match(blanked.scope.coverageText, /2 holdings are left out/);
  assert.ok(blanked.foot.includes(' Contributors: 2 holdings without an XIRR are not ranked. Laggards: '), blanked.foot);
  assert.ok(blanked.foot.includes(C24_METHOD) && blanked.foot.includes('XIRR: as given in the portfolio file.'), blanked.foot);
  // CR-0059 (D446): beside figures marked (c) or (a) the source says that those are computed from the file's rows
  const marked = async (marks: readonly string[]): Promise<string> => {
    const scope = { ...all.scope, lists: all.scope.lists.map((l) => ({ ...l, rows: l.rows.map((r, i) => (l.id === 'contributors' && marks[i] ? { ...r, xirr: { ...r.xirr, display: { ...r.xirr.display, text: `${r.xirr.display.text} (${marks[i]})` } } } : r)) })) };
    return foot((await deckOf((p) => renderC24(p, scope as typeof all.scope, { ...opts, sourceSentence: true, asOnText: '30 Sep 2026' }))).inv.slides[0]!);
  };
  for (const [marks, what] of [[['c'], '(c)'], [['a'], '(a)'], [['a', 'c'], '(c) and (a)']] as const) {
    const f = await marked(marks);
    assert.ok(f.includes(`XIRR: as given in the portfolio file; the figures marked ${what} are computed from its purchase rows.`), f);
    assert.ok(!f.includes('XIRR: as given in the portfolio file. '), f);
  }
  assert.ok(all.foot.includes('XIRR: as given in the portfolio file.') && !all.foot.includes('the figures marked'), all.foot);
  // the other reason, and both: one holding with no value besides
  const novalue = await slideOf(review.holdings.map((h) => (h === top[0] ? { ...h, cmv: none } : h)));
  assert.ok(novalue.foot.includes(' 1 holding without a positive market value is not ranked. '), novalue.foot);
  const both = await slideOf(review.holdings.map((h) => (h === top[0] ? { ...h, cmv: none } : h === top[1] ? { ...h, xirr: none } : h)));
  assert.ok(both.foot.includes(' 1 holding without a positive market value is not ranked. Contributors: 1 holding without an XIRR is not ranked. '), both.foot);
  // a client's slide counts its own holdings only
  const client = `client:${top[0]!.clientId}`;
  const mine = await slideOf(review.holdings.map((h) => (top.includes(h) ? { ...h, xirr: none } : h)), client);
  const n = top.filter((h) => h.clientId === top[0]!.clientId).length;
  assert.ok(mine.foot.includes(` Contributors: ${n === 1 ? '1 holding without an XIRR is' : '2 holdings without an XIRR are'} not ranked. `), mine.foot);
});
