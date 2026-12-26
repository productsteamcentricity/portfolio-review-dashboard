// covers: E-61 KI-090 M3
// Slide C-24 fund-irr, contributors and laggards (deck-design-system.md §4, §6; Q-77, Q-48) on the synthetic standard
// family with its synthetic IRR file (tests/fixtures/make-irr-files.ts, irr-standard): the two lists of a scope beside
// each other, each figure equal to the returns view-model's string, the method and coverage in the footnote, an empty
// list's sentence, a negative contribution in red, no slide without IRR data, the tree page refused, the text lint and
// content area, and the frame builder with its preview marker.

import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import type { LoadedIrrFile } from '../../../app/src/ingest/load-irr.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { buildReturnsVM, deckNoteText, ppFigure, printedOnDeck } from '../../../app/src/views/returns.ts';
import type { ReturnsScopeVM } from '../../../app/src/views/returns-vm.ts';
import { present } from '../../../app/src/engine/value.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C24_NAMES, c24Included, c24Renderer, renderC24 } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { buildDeckManifest, isBuilt, planDrift } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { resolveSelection } from '../../../app/src/exports/pptx/deck-picker.ts';
import { buildDeckFromIds } from '../../../app/src/exports/pptx/frame-build.ts';
import { plannedComponents, SLIDE_MANIFEST } from '../../../app/src/exports/pptx/manifest.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { irrFixtures } from '../../fixtures/make-irr-files.ts';
import { assertContentArea, assertLint, deckOf, lib, MARKER } from './sheet-deck.ts';
import { NOW, standardVM } from './sample-vm.ts';
import { c25Renderer } from '../../../app/src/exports/pptx/components/C-25-cost-analysis.ts';
import { portfolioCost } from '../../../app/src/engine/cost.ts';
import { buildCostVM } from '../../../app/src/views/cost-vm.ts';

const w = nodeWiring();
const { review } = reviewOf(w, fixtureById('syn-standard'));
const loaded = w.loadIrrFile!(irrFixtures().find((f) => f.id === 'irr-standard')!.bytes, 'irr-standard.xlsx') as LoadedIrrFile;
const VM = buildReturnsVM(returnsForReview(review, loaded.irr), review, { source: { ...loaded.source, stage: 'review' } });
const opts = { logo: null, measure: cambria, previewMarker: null };
const family = VM.scopes.find((s) => s.kind === 'family')!;
const foot = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '';
const tableOf = (s: Slide, name: string) => s.tables.find((t) => t.name === name);

test('the family: five contributors beside the lines behind their benchmark, every figure the view-model\'s string', async () => {
  const { inv, result } = await deckOf((p) => renderC24(p, family, opts));
  assert.equal(result.pages, 1);
  const s = inv.slides[0]!;
  assert.equal(s.shapes.find((o) => o.name === 'chrome title')!.text, 'CONTRIBUTORS AND LAGGARDS');
  const c = tableOf(s, C24_NAMES.table('contributors'))!;
  const l = tableOf(s, C24_NAMES.table('laggards'))!;
  assert.deepEqual(c.rows[0]!.cells.map((x) => x.text), ['Instrument', 'Market Value (Cr.)', 'Allocation', 'XIRR', 'Contribution']); // W-186 (W184-4): the live slide's column
  // Known answer (the view-model's, hand-checked in the returns tests): the PMS leads with 27.14% x 16.00% = 4.34 pp;
  // CR-0036: the laggards are the lines behind their benchmark, furthest first, by XIRR less benchmark XIRR in the last column.
  assert.deepEqual(c.rows.slice(1).map((r) => r.cells.map((x) => x.text)), family.lists[0]!.rows.map((r) => [r.label, r.cmv!.display.text, r.allocation.display.text, r.xirr.display.text, r.contribution.display.text]));
  assert.deepEqual(c.rows[1]!.cells.slice(2).map((x) => x.text), ['27.14%', '16.00%', '4.34 pp']);
  assert.deepEqual(l.rows[0]!.cells.map((x) => x.text), ['Instrument', 'Market Value (Cr.)', 'Allocation', 'XIRR', 'XIRR less Benchmark']);
  assert.deepEqual(l.rows.slice(1).map((r) => r.cells.map((x) => x.text)), vmLines(family, 'laggards'));
  assert.equal(l.rows.length, 3);
  for (const f of result.figures) {
    const [list, row, col] = f.cell.split(':') as [string, string, string];
    const t = tableOf(s, C24_NAMES.table(list as 'contributors'))!;
    assert.equal(t.rows[Number(row)]!.cells[Number(col)]!.text, f.text);
  }
  assert.equal(result.figures.length, (5 + 2) * 4); // W-186: four figures a line (the market value)
  // Left and right columns of the analytics grid; centred figures; the borders of §2.3.
  assert.equal(c.x, 13);
  assert.equal(l.x, 486);
  for (const t of [c, l]) for (const r of t.rows.slice(1)) {
    assert.equal(r.cells[0]!.align, 'l');
    for (const x of r.cells.slice(1)) assert.equal(x.align, 'ctr');
    for (const x of r.cells) assert.deepEqual(x.borders.T, { width: 0.5, colour: 'D9D9D9' });
  }
  // The scope, the method and the coverage first in the footnote; the rest in the slide notes.
  assert.ok(foot(s).startsWith('Family. Contribution in percentage points: allocation x XIRR (an approximation, not an attribution). Contributions cover 6 holdings; none is left out.'), foot(s));
  const all = `${foot(s)} ${s.notes}`;
  // W-141 re-pin (D111): the slide prints each note in its deck form, without its decision or parity id.
  // W-115c re-pin (D126 (3)): a note a client slide does not print (the reconcile note) is left out.
  for (const n of family.notes.filter((x) => !x.id.startsWith('missing-') && printedOnDeck(x, family))) assert.ok(all.includes(deckNoteText(n)), n.id);
  assert.ok(!all.includes('reconcile rule'), 'the reconcile note is not on the slide');
  assert.ok(s.shapes.filter((o) => o.hasText).length <= 7);
  assertContentArea(s);
  assertLint(s);
});

test('a client with no laggard: the list\'s sentence instead of a table', async () => {
  const real = VM.scopes.find((s) => s.pickerLabel === 'Client: Sample Client A')!;
  const a = { ...real, lists: real.lists.map((l) => (l.id === 'laggards' ? { ...l, rows: [], emptyText: 'No line is behind its benchmark.' } : l)) };
  const { inv } = await deckOf((p) => renderC24(p, a, opts));
  const s = inv.slides[0]!;
  assert.equal(tableOf(s, C24_NAMES.table('laggards')), undefined);
  // W-43b (F1): the screen's own words for an empty list, "<title>: <sentence>" (contributions-table.tsx).
  assert.equal(s.shapes.find((o) => o.name === C24_NAMES.empty('laggards'))!.text, 'Laggards: No line is behind its benchmark.');
  assert.equal(tableOf(s, C24_NAMES.table('contributors'))!.rows.length, 4);
  assertContentArea(s);
  assertLint(s);
});

/** The lists a slide deck draws, in order: each list's id and its lines (instrument, allocation, XIRR, contribution). */
function listsDrawn(slides: readonly Slide[]): Array<{ id: string; lines: string[][]; empty: string | null }> {
  const out: Array<{ id: string; lines: string[][]; empty: string | null }> = [];
  for (const s of slides) {
    for (const id of ['contributors', 'laggards', 'drags'] as const) {
      const t = tableOf(s, C24_NAMES.table(id));
      const e = s.shapes.find((o) => o.name === C24_NAMES.empty(id));
      if (!t && !e) continue;
      let entry = out.find((x) => x.id === id);
      if (!entry) { entry = { id, lines: [], empty: null }; out.push(entry); }
      if (t) entry.lines.push(...t.rows.slice(1).map((r) => r.cells.map((c) => c.text)));
      if (e) entry.empty = e.text;
    }
  }
  return out;
}

const vmLines = (scope: ReturnsScopeVM, id: string): string[][] =>
  scope.lists.find((l) => l.id === id)!.rows.map((r) => [r.label, r.cmv!.display.text, r.allocation.display.text, r.xirr.display.text, (id === 'laggards' ? r.against! : r.contribution).display.text]);

test('F1, the reviewer\'s case: a fund with a negative return is drawn among the drags, as on screen; no list is dropped', async () => {
  // Client A of the standard family with the Flexi Cap fund's XIRR set to -5.00%: three lines, all contributors (the
  // engine ranks by contribution whatever its sign); the Flexi Cap line is the one drag and, 17.10 pp behind its benchmark's
  // 12.10%, the first laggard too (CR-0036). Known
  // answer, the view-model's: 22.91% x -5.00% = -1.15 pp.
  const w2 = nodeWiring();
  const { review: r2 } = reviewOf(w2, fixtureById('syn-standard'));
  for (const h of r2.holdings) if (h.instrumentName.startsWith('Sample Flexi')) h.xirr = { ...h.xirr, v: -5 } as typeof h.xirr;
  const vm2 = buildReturnsVM(returnsForReview(r2, loaded.irr), r2, { source: { ...loaded.source, stage: 'review' } });
  const a = vm2.scopes.find((s) => s.pickerLabel === 'Client: Sample Client A')!;
  assert.deepEqual(a.lists.map((l) => l.id), ['contributors', 'laggards', 'drags']);
  const { inv, result } = await deckOf((p) => renderC24(p, a, opts));
  const drawn = listsDrawn(inv.slides);
  // Every list the view-model gives, in its order, every line with the view-model's strings.
  assert.deepEqual(drawn.map((d) => d.id), ['contributors', 'laggards', 'drags']);
  for (const d of drawn) assert.deepEqual(d.lines, vmLines(a, d.id), d.id);
  assert.deepEqual(drawn.find((d) => d.id === 'drags')!.lines, [['Sample Flexi Cap Fund - Regular Plan - Growth', '0.45', '22.91%', '-5.00%', '-1.15 pp']]);
  assert.deepEqual(drawn.find((d) => d.id === 'laggards')!.lines[0], ['Sample Flexi Cap Fund - Regular Plan - Growth', '0.45', '22.91%', '-5.00%', '-17.10 pp']);
  for (const f of result.figures) {
    const [list, row, col] = f.cell.split(':') as [string, string, string];
    assert.equal(tableOf(inv.slides[f.page - 1]!, C24_NAMES.table(list as 'drags'))!.rows[Number(row)]!.cells[Number(col)]!.text, f.text);
  }
  assert.equal(result.figures.length, (3 + 1 + 1) * 4);
  for (const s of inv.slides) { assertContentArea(s); assertLint(s); }
});

test('F1: lists that do not fit one slide continue on a further slide, "(n/N)", never a line dropped', async () => {
  const scope = structuredClone(family) as ReturnsScopeVM;
  const proto = scope.lists[0]!.rows[0]!;
  const drags = scope.lists.find((l) => l.id === 'drags')!;
  drags.rows = Array.from({ length: 30 }, (_x, i) => ({ ...structuredClone(proto), key: `syn-drag-${i}`, label: `Synthetic Drag Fund ${String(i + 1).padStart(2, '0')}` }));
  const { inv, result } = await deckOf((p) => renderC24(p, scope, opts));
  assert.ok(result.pages >= 2, `pages ${result.pages}`);
  assert.deepEqual(inv.slides.map((s) => s.shapes.find((o) => o.name === 'chrome title')!.text), inv.slides.map((_s, i) => `CONTRIBUTORS AND LAGGARDS (${i + 1}/${inv.slides.length})`));
  const drawn = listsDrawn(inv.slides);
  assert.deepEqual(drawn.map((d) => d.id), ['contributors', 'laggards', 'drags']);
  for (const d of drawn) assert.deepEqual(d.lines, vmLines(scope, d.id), d.id);
  const later = inv.slides[1]!.shapes.find((o) => o.name === C24_NAMES.sectionLabel('drags'))!;
  assert.equal(later.text, 'Drags (continued)');
  for (const s of inv.slides) { assertContentArea(s); assertLint(s); }
});

test('F5: the notes that explain a figure never go to the slide notes; when they do not fit, the lists continue on a further slide', async () => {
  // Six drags, each contribution explained by its own long note (about 190 characters): six notes cannot share one
  // two-line footnote, so the drags run over further slides, each slide's footnote holding the notes of its own figures.
  const scope = structuredClone(family) as ReturnsScopeVM;
  const proto = scope.lists[0]!.rows[0]!;
  const drags = scope.lists.find((l) => l.id === 'drags')!;
  const noteText = (k: number): string => `Synthetic missing-value note ${k}: the contribution of this line is not available because its synthetic XIRR is missing from the supplied data of the test file here.`;
  drags.rows = Array.from({ length: 6 }, (_x, i) => {
    const r = structuredClone(proto);
    r.key = `syn-drag-${i}`;
    r.label = `Synthetic Drag Fund ${i + 1}`;
    r.contribution = { ...r.contribution, notes: [`missing-syn-${i}`] };
    return r;
  });
  scope.notes = [...scope.notes, ...drags.rows.map((_r, i) => ({ id: `missing-syn-${i}`, text: noteText(i + 1) }))] as typeof scope.notes;
  const { inv, result } = await deckOf((p) => renderC24(p, scope, opts));
  assert.ok(result.pages >= 2, `pages ${result.pages}`);
  let seen = 0;
  for (const s of inv.slides) {
    const f = foot(s);
    const t = tableOf(s, C24_NAMES.table('drags'));
    for (const r of t?.rows.slice(1) ?? []) {
      const k = Number(r.cells[0]!.text.replace('Synthetic Drag Fund ', ''));
      seen += 1;
      assert.ok(f.includes(noteText(k)), `slide ${s.index}: the note of drag ${k} is not in its footnote`);
    }
    for (let k = 1; k <= 6; k++) assert.ok(!s.notes.includes(noteText(k)), `slide ${s.index}: note ${k} in the slide notes`);
  }
  assert.equal(seen, 6);
});

test('F8: the C-21 title and the C-24 scope placement are marked in the code as house defaults', () => {
  const src = (f: string): string => readFileSync(new URL(`../../../app/src/exports/pptx/components/${f}`, import.meta.url), 'utf8');
  /** The comment lines just above the first line that contains `code`. */
  const commentAbove = (text: string, code: string): string => {
    const lines = text.split(String.fromCharCode(10));
    const at = lines.findIndex((l) => l.includes(code));
    assert.ok(at > 0, code);
    const out: string[] = [];
    for (let i = at - 1; i >= 0 && /^\s*(\/\/|\/\*\*|\*)/.test(lines[i]!); i--) out.unshift(lines[i]!.replace(/^\s*(\/\/|\/\*\*|\*\/|\*)/, '').trim());
    return out.join(' ');
  };
  assert.match(commentAbove(src('C-21-holdings-sheet.ts'), 'export const C21_TITLE'), /default awaiting the owner/);
  assert.match(commentAbove(src('C-24-fund-irr.ts'), '`${scope.pickerLabel}.`'), /default awaiting the owner/);
});

test('KI-090: a figure below zero is red', async () => {
  const scope = structuredClone(family) as ReturnsScopeVM;
  const lag = scope.lists[1]!.rows[0]!;
  lag.against = ppFigure(lag.contribution.key, present(-0.72, 'pct', { sources: [], method: 'synthetic' }));
  const { inv } = await deckOf((p) => renderC24(p, scope, opts));
  const cell = tableOf(inv.slides[0]!, C24_NAMES.table('laggards'))!.rows[1]!.cells[4]!;
  assert.equal(cell.text, '-0.72 pp');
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
    title: 'Synthetic', logo: null, artwork: null, coverText: null, mode: 'preview' as const, previewMarker: MARKER, disclaimer: null,
    // W-175: the Annexure now holds C-25 (always in a deck)
    content: { 'C-24': c24Renderer(VM, family.key, cambria), 'C-25': c25Renderer(buildCostVM(portfolioCost([], { plan: 'regular', distributor: null, overrides: {} }, null)), cambria) }, now: NOW,
  };
  const deck = await buildDeckFromIds(m, ids, o, lib);
  assert.ok(deck.bytes.length > 0);
});

test('through the frame builder: the preview marker; two builds byte-identical', async () => {
  const m = buildDeckManifest({ mode: 'RO', data: { 'C-24': { present: true } }, rendered: ['C-24'] });
  const o = {
    title: 'Synthetic', logo: null, artwork: null, coverText: null, mode: 'preview' as const, previewMarker: MARKER, disclaimer: null,
    content: { 'C-24': c24Renderer(VM, family.key, cambria) }, now: NOW,
  };
  const one = await buildDeckFromIds(m, ['C-24', 'C-05'], o, lib);
  const two = await buildDeckFromIds(m, ['C-24', 'C-05'], o, lib);
  assert.deepEqual(one.bytes, two.bytes);
  const inv = await slideInventory(one.bytes, lib.JSZip);
  const s = inv.slides.find((x) => x.tables.some((t) => t.name === C24_NAMES.table('contributors')))!;
  assert.equal(s.shapes.find((x) => x.name === 'chrome preview marker')!.text, MARKER);
});
