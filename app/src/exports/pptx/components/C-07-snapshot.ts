// C-07 Review Snapshot (CR-0041: the owner's format): the title and ONE text box, a bullet for each fact of commentary/snapshot.ts,
// its label in bold; no tiles, no cards of findings, no fact without its figure. One slide, 14 pt or less, and a footnote of two
// lines at most. It replaces the renderer of C-07-review-snapshot.ts, which no deck draws any more.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { xmlSafe } from '../postprocess.ts';
import { deckFootnote, proposedTitle, type FootSentence } from '../deck-notes.ts';
import type { SnapshotFact } from '../../../commentary/snapshot.ts';
import { C07_ID, C07_TITLE } from './C-07-review-snapshot.ts';
import { C44_LAYOUT, COMMENTARY_BOX, drawBullets, fitBullets, type RichBullet } from './C-44-portfolio-observations.ts';

export { C07_ID, C07_TITLE };
/** CR-0047: the Snapshot of the portfolio now and after the adviser's plan, a slide of its own beside the other proposed ones. */
export const C07_POST_ID = 'C-07:post';
export const C07_MAX_PT = 14;
/** CR-0049: the free room of the page stands between the facts, up to this many ems, so that eight short lines reach down the page. */
export const C07_AIR = 2.4;
/** The room kept free between the last fact and the footnote, in ems, when the spaces give it. */
export const C07_FOOT = 1.2;
/** Printed when no figure of the scope is known (a scope of no value). */
export const C07_NOTHING = 'No figure of this portfolio is available for this slide.';

export type SnapshotOptions = { logo: Logo | null; measure: Measure; previewMarker: string | null; footnote: readonly FootSentence[]; /** The proposed Snapshot's title and id. */ post?: boolean };
export type SnapshotResult = { pages: 1; printed: string[]; footnote: string; size: number; charts: [] };

export function renderSnapshot(pptx: PptxPresentation, facts: readonly SnapshotFact[], opts: SnapshotOptions): SnapshotResult {
  const foot = deckFootnote(opts.footnote, opts.measure);
  const slide = chromeSlide(pptx, { title: opts.post ? proposedTitle(C07_TITLE) : C07_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const bullets: RichBullet[] = facts.length === 0 ? [[{ text: C07_NOTHING }]] : facts.map((f) => [{ text: `${xmlSafe(f.label)} `, bold: true }, { text: xmlSafe(f.text) }]);
  const page = fitBullets(bullets, COMMENTARY_BOX, C07_MAX_PT, C44_LAYOUT.indent, opts.measure, C07_AIR, C07_FOOT)[0]!;
  drawBullets(slide, page, COMMENTARY_BOX, C44_LAYOUT.indent, `${opts.post ? C07_POST_ID : C07_ID} text`);
  return { pages: 1, printed: facts.map((f) => `${f.label} ${f.text}`), footnote: foot.text, size: page.size, charts: [] };
}
