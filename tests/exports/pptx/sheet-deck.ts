// Shared by the M3b slide tests (c21-holdings, c22-performance, c24-fund-irr): a deck of one component's slides,
// written by PptxGenJS, post-processed as the deck builders do and read back as an inventory; the content-area and
// text-lint checks of deck-design-system.md §1, §2.5 and §8 items 4 and 8. Not a test file itself.

import assert from 'node:assert/strict';
import type { PptxPresentation } from '../../../app/src/exports/pptx/pptxgen-types.ts';
import { DECK_LAYOUT } from '../../../app/src/exports/pptx/deck.ts';
import { CONTENT_AREA } from '../../../app/src/exports/pptx/fit.ts';
import { FONT } from '../../../app/src/exports/pptx/chrome.ts';
import { postprocessDeck } from '../../../app/src/exports/pptx/postprocess.ts';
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
  const bytes = await postprocessDeck(raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer), { now: NOW(), charts: [] }, lib.JSZip);
  return { bytes, inv: await slideInventory(bytes, lib.JSZip), result };
}

const AREA = CONTENT_AREA;
const BOTTOM = AREA.y + AREA.h;

/** §1 and §8 item 4: every object inside the content area (CR-0039: fit.ts CONTENT_AREA, 0.10 in at the sides, down to 6.88 in), chrome aside. */
export function assertContentArea(s: Slide): void {
  for (const o of s.shapes) {
    if (o.name.startsWith('chrome ')) continue;
    assert.ok(o.x >= AREA.x - 0.05 && o.x + o.w <= AREA.x + AREA.w + 0.05, `slide ${s.index}: ${o.name} at ${o.x} to ${o.x + o.w}, outside the content area`);
    assert.ok(o.y >= 70 - 0.05 && o.y + o.h <= BOTTOM + 0.05, `slide ${s.index}: ${o.name} ends at ${o.y + o.h}, below ${BOTTOM}`);
  }
  for (const t of s.tables) {
    const bottom = t.y + t.rows.reduce((a, r) => a + r.h, 0);
    assert.ok(bottom <= BOTTOM + 0.05, `slide ${s.index}: table ${t.name} ends at ${bottom}, below the footnote line`);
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

/** A cell's or a head's text with its no-break space ("(₹ Cr)") as an ordinary one. */
export const spaced = (t: string): string => t.replace(/\u00a0/g, () => ' ');

/** The type sizes of a slide's tables, smallest first. */
export const tableSizes = (s: Slide): number[] => [...new Set(s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.flatMap((c) => c.runs.flatMap((u) => (u.size === null ? [] : [u.size]))))))].sort((a, b) => a - b);

/** The number of merged (rowSpan) cells in a slide's XML and their spans. */
export function rowSpans(s: Slide): number[] {
  return [...s.xml.matchAll(/<a:tc\b[^>]*\browSpan="(\d+)"/g)].map((m) => Number(m[1]));
}
