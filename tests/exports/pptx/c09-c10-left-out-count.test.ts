// covers: E-53 E-54 DA-17 BR-6.1
// Allocation slides C-09 and C-10 (piece W-117c): the box that replaces a chart that cannot be drawn, and the count that
// stands for names that cannot fit. The real chain: a synthetic base file -> the page's reader and engine -> the screen's
// view-model -> renderC09 / renderC10 -> postprocessDeck, read back as zip/XML only. Synthetic names only.
//
// Decisions, each the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it), never the
// owner's ruling:
//   D53 (set 21): "Chart not drawn." followed, in the same box, by the existing sentence that names who was left out and
//        why (D49 (a)); the footnote no longer carries that sentence.
//   D61 (set 24): when that sentence cannot fit (in the box, or in the footnote beside a drawn chart) the names give way
//        to "N clients with a market value of 0 or less, or with a negative part, are left out of the chart; their names
//        are in the notes under this slide." (and "N distributors ..."); the footnote no longer says "Further reasons
//        for a dash ..." when the slide shows no dash; never a refused deck (D26).
//   D65 (set 25): the count counts the NAMED clients or distributors only; a "not given" column left out keeps the D49
//        (a) sentence for that column alone; the singular "1 distributor ... is left out of the chart; its name is in the
//        notes under this slide."
// Ticket check 14 (W-117c): today 7 names of 120 "W" all left out already made the deck refuse; after D53 they fit the
// box (22 lines = 237.6 pt of 245), and 8 or more give way to the count.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { faultLines, packageFaults, readPackage } from '../../helpers/pptx-package.ts';
import { unzip } from '../../helpers/unzip.ts';
import { postprocessDeck } from '../../../app/src/exports/pptx/postprocess.ts';
import { CHROME, FONT, FOOTNOTE_LINES, typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { PptxPresentation } from '../../../app/src/exports/pptx/pptxgen-types.ts';
import {
  ENTITY_CHART_NOT_DRAWN, ENTITY_LAYOUT, entityNames, leftOutCountSentence, leftOutOfChartSentence, renderC09, renderC10,
} from '../../../app/src/exports/pptx/components/C-09-client-allocation.ts';
import { DASH_FALLBACK, MORE_NOTES } from '../../../app/src/exports/pptx/components/C-08-asset-allocation.ts';
import { entityMixOf } from '../../../app/src/views/entity-mix.ts';
import { ROUNDING_SENTENCE } from '../../../app/src/views/amc.ts';
import { isNotGivenColumn } from '../../../app/src/ui/matrix-text.ts';

const lib = loadPptxGenJS();
const NOW = '2026-10-24T00:00:00.000Z';
const CR = 10_000_000;
type Level = 'client' | 'distributor';

/** One entity's rows: `out` gives it a negative part, so it is left out of the chart (entity-mix.ts). */
function ent(level: Level, name: string, i: number, out: boolean, mix: 'one' | 'three' = 'one', asset = 'Equity'): BookRow[] {
  const who = level === 'distributor' ? { dist: name, client: `C${i}` } : { client: name, dist: 'Desk' };
  const mk = (a: string, cr: number, j: number): BookRow =>
    bookRow({ ...who, asset: a, name: `Fund ${i} ${a} ${j}`, mv: Math.round(cr * CR), invested: Math.round(Math.abs(cr) * CR * 0.8) });
  if (out) return [mk(asset, 1 + i * 0.01, 1), mk('Debt', -0.1, 2)];
  if (mix === 'three') return [mk('Equity', 1, 1), mk('Debt', 1, 2), mk('Hybrid', 1, 3)];
  return [mk(asset, 5 - i * 0.01, 1)];
}

/** A name of `len` characters, "W" (the widest glyph) after a two-digit number. */
const W = (i: number, len: number): string => `N${String(i).padStart(2, '0')}`.padEnd(len, 'W');

async function build(level: Level, rows: BookRow[], id: string) {
  const { review, vm } = reviewOf(nodeWiring(), { id, bytes: baseWith(rows) });
  const pptx = new lib.PptxGenJS() as PptxPresentation;
  pptx.layout = 'LAYOUT_WIDE';
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  const result = level === 'distributor'
    ? renderC10(pptx, vm, { withoutDistributor: review.totals.counts.withoutDistributor, logo: null, measure: cambria, previewMarker: null })
    : renderC09(pptx, vm, { withoutClient: review.totals.counts.withoutClient, logo: null, measure: cambria, previewMarker: null });
  const raw = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array;
  const bytes = await postprocessDeck(raw, { now: NOW, charts: result.charts }, lib.JSZip);
  const inv = await slideInventory(bytes, lib.JSZip as never);
  return { vm, result, bytes, inv, matrix: level === 'client' ? vm.matrices.client : vm.matrices.distributor };
}

const footOf = (s: Slide): string => s.shapes.find((x) => x.name === 'chrome footnote')?.text ?? '';
const boxOf = (s: Slide, level: Level): string | null => s.shapes.find((x) => x.name === entityNames(level === 'client' ? 'C-09' : 'C-10').chartEmpty)?.text ?? null;
const boxPt = (text: string): number => cambria.lines(text, typeSize('body'), false, ENTITY_LAYOUT.chart.w) * typeSize('body') * 1.2;
const LEVELS: Level[] = ['client', 'distributor'];
const noun = (level: Level): string => (level === 'client' ? 'Clients' : 'Distributors');

describe('D61 and D65: the count sentence, word for word', () => {
  test('plural (D61) and singular (D65 M2), clients and distributors', () => {
    assert.equal(leftOutCountSentence('client', 8), '8 clients with a market value of 0 or less, or with a negative part, are left out of the chart; their names are in the notes under this slide.');
    assert.equal(leftOutCountSentence('distributor', 10), '10 distributors with a market value of 0 or less, or with a negative part, are left out of the chart; their names are in the notes under this slide.');
    assert.equal(leftOutCountSentence('distributor', 1), '1 distributor with a market value of 0 or less, or with a negative part, is left out of the chart; its name is in the notes under this slide.');
    assert.equal(leftOutCountSentence('client', 1), '1 client with a market value of 0 or less, or with a negative part, is left out of the chart; its name is in the notes under this slide.');
    assert.equal(ENTITY_CHART_NOT_DRAWN, 'Chart not drawn.');
  });
});

for (const level of LEVELS) {
  describe(`${level}: every column of a block left out (D53, D61)`, () => {
    test('7 names of 120 "W": the whole sentence fits the box after D53 (the deck refused before W-117c)', async () => {
      const names = Array.from({ length: 7 }, (_x, i) => W(i + 1, 120));
      const { inv, result, bytes } = await build(level, names.flatMap((n, i) => ent(level, n, i + 1, true)), `w117c-7-${level}`);
      const s = inv.slides[0]!;
      const box = boxOf(s, level)!;
      assert.ok(box.startsWith(`${ENTITY_CHART_NOT_DRAWN} ${noun(level)} with a market value of 0 or less, or with a negative part, are left out of the chart: `), box);
      for (const n of names) assert.ok(box.includes(n), n);
      assert.ok(boxPt(box) <= ENTITY_LAYOUT.chart.h, `${boxPt(box)} pt`);
      assert.ok(!footOf(s).includes('left out of the chart'), footOf(s));
      assert.deepEqual([s.notes, result.overflowNotes], ['', []]);
      assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
    });

    for (const n of [8, 10]) {
      test(`${n} names of 120 "W": the count in the box, the full sentence in the notes, no refusal`, async () => {
        const names = Array.from({ length: n }, (_x, i) => W(i + 1, 120));
        const { inv, result, matrix, bytes } = await build(level, names.flatMap((x, i) => ent(level, x, i + 1, true)), `w117c-${n}-${level}`);
        const s = inv.slides[0]!;
        assert.equal(s.charts.length, 0);
        assert.equal(boxOf(s, level), `${ENTITY_CHART_NOT_DRAWN} ${leftOutCountSentence(level, n)}`);
        const full = leftOutOfChartSentence(level, matrix.columns.map((c) => c.label));
        assert.equal(s.notes, full);
        assert.deepEqual(result.overflowNotes, [full]);
        assert.ok(!footOf(s).includes('left out of the chart'), footOf(s));
        assert.ok(!footOf(s).includes(DASH_FALLBACK));
        assert.ok(s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length <= (ENTITY_LAYOUT.textBoxBudget as number));
        assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
      });
    }

    test('a later block (the 11th column and on) all left out: the D53 box on that block\'s chart page', async () => {
      const rows = [
        ...Array.from({ length: 10 }, (_x, i) => ent(level, `Good ${String(i + 1).padStart(2, '0')}`, i + 1, false)).flat(),
        ...ent(level, 'Late One', 11, true),
      ];
      const { inv, result } = await build(level, rows, `w117c-late-${level}`);
      const page = result.layout.findIndex((l) => l.block === 1 && l.chart);
      const s = inv.slides[page]!;
      assert.equal(boxOf(s, level), `Chart not drawn. ${noun(level)} with a market value of 0 or less, or with a negative part, are left out of the chart: Late One.`);
      assert.ok(!footOf(s).includes('left out of the chart'), footOf(s));
    });

    test('the "not given" column and 8 long names all left out: the count counts the named ones only (D65 M1)', async () => {
      const names = Array.from({ length: 8 }, (_x, i) => W(i + 2, 120));
      const rows = [...ent(level, '', 1, true), ...names.flatMap((x, i) => ent(level, x, i + 2, true))];
      const { inv, matrix } = await build(level, rows, `w117c-ng-all-${level}`);
      const ng = matrix.columns.find((c) => isNotGivenColumn(matrix, c))!;
      assert.ok(ng, 'the matrix has its "not given" column');
      const s = inv.slides[0]!;
      assert.equal(boxOf(s, level), `${ENTITY_CHART_NOT_DRAWN} ${leftOutCountSentence(level, 8)} ${leftOutOfChartSentence(level, [ng.label])}`);
      assert.equal(s.notes, leftOutOfChartSentence(level, matrix.columns.filter((c) => c !== ng).map((c) => c.label)));
    });
  });

  describe(`${level}: a chart IS drawn and long names are left out (V-126a F2, D61)`, () => {
    for (const [n, len] of [[9, 40], [9, 120], [3, 80]] as const) {
      test(`${n} names of ${len} "W" beside a drawn column: the count in the footnote, the names in the notes, no "dash" sentence`, async () => {
        const names = Array.from({ length: n }, (_x, i) => W(i + 1, len));
        const { inv, result } = await build(level, [...ent(level, 'Good One', 0, false), ...names.flatMap((x, i) => ent(level, x, i + 1, true))], `w117c-d${n}x${len}-${level}`);
        const s = inv.slides[0]!;
        assert.equal(s.charts.length, 1);
        const who = level === 'client' ? 'clients' : 'distributors';
        assert.equal(footOf(s), `Portfolio as on 30 Sep 2026. ${n + 1} ${who}. ${leftOutCountSentence(level, n)}`);
        assert.ok(cambria.lines(footOf(s), typeSize('footnote'), false, CHROME.footnote.w) <= FOOTNOTE_LINES);
        assert.ok(!footOf(s).includes(DASH_FALLBACK) && !footOf(s).includes('dash'), footOf(s));
        const full = leftOutOfChartSentence(level, result.layout[0]!.leftOut);
        assert.equal(s.notes, full);
        assert.deepEqual(result.overflowNotes, [full]);
        for (const x of names) assert.ok(s.notes.includes(x), x);
      });
    }

    test('one name of 200 "W": the singular (D65 M2)', async () => {
      const { inv } = await build(level, [...ent(level, 'Good One', 0, false), ...ent(level, W(1, 200), 1, true)], `w117c-one-${level}`);
      const s = inv.slides[0]!;
      assert.ok(footOf(s).endsWith(leftOutCountSentence(level, 1)), footOf(s));
      assert.equal(s.notes, leftOutOfChartSentence(level, [W(1, 200)]));
    });

    test('rounding (three equal parts) and an "Unknown" segment: both sentences stay in the footnote beside the count', async () => {
      const rows = [
        ...ent(level, 'Good Three', 0, false, 'three'), ...ent(level, 'Good Odd', 20, false, 'one', 'Mystery Bucket'),
        ...Array.from({ length: 3 }, (_x, i) => ent(level, W(i + 1, 120), i + 1, true)).flat(),
      ];
      const { inv, vm } = await build(level, rows, `w117c-round-${level}`);
      const unknown = vm.notes.find((x) => x.id === 'unknown')!;
      assert.ok(unknown, 'the review has the Unknown note');
      const f = footOf(inv.slides[0]!);
      for (const x of [leftOutCountSentence(level, 3), ROUNDING_SENTENCE, unknown.text]) assert.ok(f.includes(x), `${x} | ${f}`);
      assert.ok(!f.includes(DASH_FALLBACK) && !f.includes(MORE_NOTES), f);
      assert.ok(!inv.slides[0]!.notes.includes(ROUNDING_SENTENCE) && !inv.slides[0]!.notes.includes(unknown.text));
    });

    test('the "not given" column left out beside long names and a drawn column: not counted (D65 M1)', async () => {
      const rows = [...ent(level, 'Good One', 0, false), ...ent(level, '', 1, true), ...[2, 3].flatMap((i) => ent(level, W(i, 120), i, true))];
      const { inv, matrix } = await build(level, rows, `w117c-ng-drawn-${level}`);
      const ng = matrix.columns.find((c) => isNotGivenColumn(matrix, c))!;
      const s = inv.slides[0]!;
      const f = footOf(s);
      assert.ok(f.includes(`${leftOutCountSentence(level, 2)} ${leftOutOfChartSentence(level, [ng.label])}`), f);
      assert.equal(s.notes, leftOutOfChartSentence(level, [W(2, 120), W(3, 120)].sort((a, b) => matrix.columns.findIndex((c) => c.label === a) - matrix.columns.findIndex((c) => c.label === b))));
    });

    test('a left-out sentence that fits stays whole in the footnote (as before)', async () => {
      const { inv } = await build(level, [...ent(level, 'Good One', 0, false), ...ent(level, 'Short Out', 1, true)], `w117c-fits-${level}`);
      const s = inv.slides[0]!;
      assert.ok(footOf(s).endsWith(leftOutOfChartSentence(level, ['Short Out'])), footOf(s));
      assert.equal(s.notes, '');
    });
  });

  test(`${level}: hostile names (& < > ") escaped once in the box, the footnote and the notes`, async () => {
    const hostile = (i: number, len: number): string => `A&B <C> "D" ${i} `.padEnd(len, 'W');
    // In the notes (drawn chart, long names) and in the footnote (the "not given" sentence is not hostile; a short name is).
    const a = await build(level, [...ent(level, 'G & <H> "I"', 0, false), ...[1, 2, 3, 4].flatMap((i) => ent(level, hostile(i, 110), i, true))], `w117c-h1-${level}`);
    const b = await build(level, [...ent(level, 'J & <K>', 0, true), ...ent(level, 'L "M" >', 1, true)], `w117c-h2-${level}`);
    const c = await build(level, [...ent(level, 'G & <H> "I"', 0, false), ...ent(level, 'P & <Q> "R"', 1, true)], `w117c-h3-${level}`);
    assert.ok(a.inv.slides[0]!.notes.includes(hostile(1, 110)), a.inv.slides[0]!.notes);
    assert.ok(boxOf(b.inv.slides[0]!, level)!.includes('J & <K>'), boxOf(b.inv.slides[0]!, level)!);
    assert.ok(footOf(c.inv.slides[0]!).includes('P & <Q> "R"'), footOf(c.inv.slides[0]!));
    for (const { bytes } of [a, b, c]) {
      assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
      for (const [k, v] of unzip(bytes).files) {
        if (!/^ppt\/(slides|notesSlides)\/.+\.xml$/.test(k)) continue;
        const xml = new TextDecoder().decode(v);
        assert.ok(!/&amp;(amp|lt|gt|quot);/.test(xml), `${k}: escaped twice`);
      }
    }
  });
}

describe('generated cases: no input refuses, the count is true, the notes hold the names, no "dash" sentence without a dash', () => {
  function rng(seed: number): () => number {
    let s = seed;
    return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  }
  test('40 generated families (C-09 and C-10; 1 to 40 entities; names of 1 to 200 characters; the "not given" column present and absent)', async () => {
    const r = rng(117);
    const pool = 'abcdefghijklmnopqrstuvwxyzWWWWWWMMMM ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let checked = 0;
    for (let k = 0; k < 40; k++) {
      const level: Level = k % 2 === 0 ? 'client' : 'distributor';
      const n = 2 + Math.floor(r() * 39);
      const len = 1 + Math.floor(r() * 200);
      const pOut = [0.3, 0.7, 1][k % 3] as number;
      const rows: BookRow[] = [];
      for (let i = 0; i < n; i++) {
        let nm = `${i}`;
        while (nm.length < len) nm += pool[Math.floor(r() * pool.length)];
        rows.push(...ent(level, nm.trim(), i + 1, r() < pOut, r() < 0.3 ? 'three' : 'one'));
      }
      if (k % 4 === 1) rows.push(...ent(level, '', n + 1, r() < 0.5));
      const { inv, result, matrix } = await build(level, rows, `w117c-gen-${k}`);
      const mix = entityMixOf(matrix);
      result.layout.forEach((l, p) => {
        const s = inv.slides[p]!;
        const text = `${footOf(s)} ${boxOf(s, level) ?? ''}`;
        assert.ok(!footOf(s).includes(DASH_FALLBACK), `k=${k} p=${p}`);
        const box = boxOf(s, level);
        if (box !== null) assert.ok(boxPt(box) <= ENTITY_LAYOUT.chart.h, `k=${k} p=${p}`);
        const m = /(\d+) (?:clients?|distributors?) with a market value of 0 or less, or with a negative part, (?:is|are) left out of the chart; (?:its name is|their names are) in the notes under this slide\./.exec(text);
        if (!m) return;
        const named = mix.columns.filter((c) => l.leftOut.includes(c.label) && !isNotGivenColumn(matrix, c)).map((c) => c.label);
        assert.equal(Number(m[1]), named.length, `k=${k} p=${p}`);
        assert.ok(s.notes.includes(leftOutOfChartSentence(level, named)), `k=${k} p=${p}`);
        checked++;
      });
    }
    assert.ok(checked > 0, 'some generated pages print the count');
  });
});
