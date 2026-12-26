// covers: E-53 E-54 DA-17 BR-6.1
// Allocation slides C-09 and C-10 (piece W-117c): the box that replaces a chart that cannot be drawn, and the count that
// stands for names that cannot fit. The real chain: a synthetic base file -> the page's reader and engine -> the screen's
// view-model -> renderC09 / renderC10 -> postprocessDeck, read back as zip/XML only. Synthetic names only.
//
// D49 (a), D61, D65 (the Moderator's decisions of 10 Dec 2026): the footnote names who is left out and why; when the names do not
// fit its two lines, a count of the NAMED ones stands for them, and a "not given" column keeps its own sentence. CR-0038: the
// deck carries no slide notes, so the count points nowhere, and the box of a chart that is not drawn says that alone.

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
  ENTITY_CHART_NOT_DRAWN, entityNames, leftOutCountSentence, leftOutOfChartSentence, renderC09, renderC10,
} from '../../../app/src/exports/pptx/components/C-09-client-allocation.ts';
import { entityMixOf } from '../../../app/src/views/entity-mix.ts';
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
const LEVELS: Level[] = ['client', 'distributor'];

describe('D61 and D65: the count sentence, word for word', () => {
  test('plural (D61) and singular (D65 M2), clients and distributors', () => {
    assert.equal(leftOutCountSentence('client', 8), '8 clients with a market value of 0 or less, or with a negative part, are left out of the chart.');
    assert.equal(leftOutCountSentence('distributor', 10), '10 distributors with a market value of 0 or less, or with a negative part, are left out of the chart.');
    assert.equal(leftOutCountSentence('distributor', 1), '1 distributor with a market value of 0 or less, or with a negative part, is left out of the chart.');
    assert.equal(leftOutCountSentence('client', 1), '1 client with a market value of 0 or less, or with a negative part, is left out of the chart.');
    assert.equal(ENTITY_CHART_NOT_DRAWN, 'Chart not drawn.');
  });
});

const twoLines = (s: Slide): boolean => cambria.lines(footOf(s), typeSize('footnote'), false, CHROME.footnote.w) <= FOOTNOTE_LINES;

for (const level of LEVELS) {
  describe(`${level}: who the chart leaves out`, () => {
    for (const [n, len, drawn] of [[1, 20, true], [3, 80, true], [9, 40, true], [9, 120, true], [8, 120, false], [10, 120, false]] as const) {
      test(`${n} of ${len} letters, ${drawn ? 'beside a drawn column' : 'and nobody else'}: the names, or the count when they do not fit; no slide notes`, async () => {
        const names = Array.from({ length: n }, (_x, i) => W(i + 1, len));
        const { inv, result, bytes, matrix } = await build(level, [...(drawn ? ent(level, 'Good One', 0, false) : []), ...names.flatMap((x, i) => ent(level, x, i + 1, true))], `w117c-${n}x${len}-${level}`);
        const at = result.layout.findIndex((l) => l.chart);
        const s = inv.slides[at]!;
        assert.equal(s.charts.length, drawn ? 1 : 0);
        assert.equal(boxOf(s, level), drawn ? null : ENTITY_CHART_NOT_DRAWN);
        const full = leftOutOfChartSentence(level, matrix.columns.map((c) => c.label).filter((x) => x !== 'Good One'));
        assert.ok(footOf(s).includes(n === 1 ? full : leftOutCountSentence(level, n)), footOf(s));
        assert.ok(twoLines(s));
        assert.equal(s.notes, '');
        assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
      });
    }

    test('a later block (the 11th column) left out: said on that block\'s chart page alone', async () => {
      const rows = [...Array.from({ length: 10 }, (_x, i) => ent(level, `Good ${String(i + 1).padStart(2, '0')}`, i + 1, false)).flat(), ...ent(level, 'Late One', 11, true)];
      const { inv, result } = await build(level, rows, `w117c-late-${level}`);
      result.layout.forEach((l, p) => assert.equal(footOf(inv.slides[p]!).includes(leftOutOfChartSentence(level, ['Late One'])), l.block === 1 && l.chart, `page ${p + 1}`));
    });

    test('the "not given" column left out beside long names: not counted, named by its own sentence (D65 M1)', async () => {
      const rows = [...ent(level, 'Good One', 0, false), ...ent(level, '', 1, true), ...[2, 3].flatMap((i) => ent(level, W(i, 120), i, true))];
      const { inv, matrix, result } = await build(level, rows, `w117c-ng-drawn-${level}`);
      const ng = matrix.columns.find((c) => isNotGivenColumn(matrix, c))!;
      const f = footOf(inv.slides[result.layout.findIndex((l) => l.chart)]!);
      assert.ok(f.includes(`${leftOutCountSentence(level, 2)} ${leftOutOfChartSentence(level, [ng.label])}`), f);
    });

    test('hostile names (& < > ") escaped once', async () => {
      const { inv, bytes } = await build(level, [...ent(level, 'G & <H> "I"', 0, false), ...ent(level, 'P & <Q> "R"', 1, true)], `w117c-h3-${level}`);
      assert.ok(footOf(inv.slides[0]!).includes('P & <Q> "R"'), footOf(inv.slides[0]!));
      assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
      for (const [k, v] of unzip(bytes).files) if (/^ppt\/slides\/.+\.xml$/.test(k)) assert.ok(!/&amp;(amp|lt|gt|quot);/.test(new TextDecoder().decode(v)), `${k}: escaped twice`);
    });
  });
}

describe('generated cases: no input refuses, the count is true, the footnote keeps its two lines', () => {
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
        assert.ok(twoLines(s) && s.notes === '', `k=${k} p=${p}`);
        for (const sh of s.shapes) if (!sh.name.startsWith('chrome')) assert.ok(sh.y >= 70 && sh.y + sh.h <= 495.1 && sh.x >= 12.9 && sh.x + sh.w <= 947.1, `k=${k} p=${p} ${sh.name}`);
        const m = /(\d+) (?:clients?|distributors?) with a market value of 0 or less, or with a negative part, (?:is|are) left out of the chart\./.exec(footOf(s));
        if (!m) return;
        const named = mix.columns.filter((c) => l.leftOut.includes(c.label) && !isNotGivenColumn(matrix, c)).map((c) => c.label);
        assert.equal(Number(m[1]), named.length, `k=${k} p=${p}`);
        checked++;
      });
    }
    assert.ok(checked > 0, 'some generated pages print the count');
  });
});
