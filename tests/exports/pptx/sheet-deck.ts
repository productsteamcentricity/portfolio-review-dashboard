// Shared by the M3b slide tests (c21-holdings, c22-performance, c24-fund-irr): a deck of one component's slides,
// written by PptxGenJS, post-processed as the deck builders do and read back as an inventory; the content-area and
// text-lint checks of deck-design-system.md §1, §2.5 and §8 items 4 and 8. Not a test file itself.

import assert from 'node:assert/strict';
import type { PptxPresentation } from '../../../app/src/exports/pptx/pptxgen-types.ts';
import { DECK_LAYOUT } from '../../../app/src/exports/pptx/deck.ts';
import { FONT } from '../../../app/src/exports/pptx/chrome.ts';
import { postprocessDeck, type PostprocessSpec } from '../../../app/src/exports/pptx/postprocess.ts';
import { lintText, type TextRun } from '../../../app/src/exports/pptx/text-lint.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide, type SlideInventory } from '../../helpers/slide-inventory.ts';
import { NOW } from './sample-vm.ts';

export const lib = loadPptxGenJS();
export const MARKER = 'Preview build, not for client use';

/** Builds a deck whose slides `draw` adds, and returns its bytes and inventory. */
export async function deckOf<R>(draw: (pptx: PptxPresentation) => R): Promise<{ bytes: Uint8Array; inv: SlideInventory; result: R }> {
  const pptx = new lib.PptxGenJS();
  pptx.layout = DECK_LAYOUT;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pptx.title = 'Synthetic test deck';
  const result = draw(pptx);
  const raw = await pptx.write({ outputType: 'uint8array' });
  const bytes = await postprocessDeck(raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer), { now: NOW(), charts: (result as { charts?: PostprocessSpec['charts'] } | undefined)?.charts ?? [] }, lib.JSZip);
  return { bytes, inv: await slideInventory(bytes, lib.JSZip), result };
}

/** §1 and §8 item 4: every object inside x 13 to 947 pt and above the footnote line (y 495 pt), chrome aside. */
export function assertContentArea(s: Slide): void {
  for (const o of s.shapes) {
    if (o.name.startsWith('chrome ')) continue;
    assert.ok(o.x >= 13 - 0.05 && o.x + o.w <= 947 + 0.05, `slide ${s.index}: ${o.name} outside x 13 to 947`);
    assert.ok(o.y >= 70 - 0.05 && o.y + o.h <= 495 + 0.05, `slide ${s.index}: ${o.name} ends at ${o.y + o.h}, below 495`);
  }
  for (const t of s.tables) {
    const bottom = t.y + t.rows.reduce((a, r) => a + r.h, 0);
    assert.ok(bottom <= 495 + 0.05, `slide ${s.index}: table ${t.name} ends at ${bottom}, below the footnote line`);
  }
}

/** §2.5 and §8 item 8: every text of the slide (shapes and table cells) passes lintText. */
export function assertLint(s: Slide): void {
  const runs: TextRun[] = [
    ...s.shapes.filter((o) => o.hasText).map((o): TextRun => ({ text: o.text, context: 'text' })),
    ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c): TextRun => ({ text: c.text, context: 'cell' })))),
    { text: s.notes, context: 'text' },
  ];
  assert.deepEqual(lintText(runs), [], `slide ${s.index}`);
}

/** The number of merged (rowSpan) cells in a slide's XML and their spans. */
export function rowSpans(s: Slide): number[] {
  return [...s.xml.matchAll(/<a:tc\b[^>]*\browSpan="(\d+)"/g)].map((m) => Number(m[1]));
}
