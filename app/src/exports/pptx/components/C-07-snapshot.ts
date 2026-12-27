// C-07 Review Snapshot (CR-0041: the owner's format): the title and ONE text box, a bullet for each fact of commentary/snapshot.ts,
// its label in bold; no tiles, no cards of findings, no fact without its figure. One slide, 14 pt or less, and a footnote of two
// lines at most. It replaces the renderer of C-07-review-snapshot.ts, which no deck draws any more.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { xmlSafe } from '../postprocess.ts';
import { deckFootnote, type FootSentence } from '../deck-notes.ts';
import { AFTER_PLAN, type SnapshotFact } from '../../../commentary/snapshot.ts';
import { C07_ID, C07_TITLE } from './C-07-review-snapshot.ts';
import { C44_LAYOUT, COMMENTARY_BOX, drawBullets, fitBullets, type BulletPage, type RichBullet } from './C-44-portfolio-observations.ts';

export { C07_ID, C07_TITLE };
export const C07_MAX_PT = 14;
/** Printed when no figure of the scope is known (a scope of no value). */
export const C07_NOTHING = 'No figure of this portfolio is available for this slide.';

export type SnapshotOptions = { logo: Logo | null; measure: Measure; previewMarker: string | null; footnote: readonly FootSentence[];
  /** With a plan (CR-0043): what it changes, under a label of its own. */
  after?: readonly SnapshotFact[] };
export type SnapshotResult = { pages: number; printed: string[]; footnote: string; size: number; charts: [] };

export function renderSnapshot(pptx: PptxPresentation, facts: readonly SnapshotFact[], opts: SnapshotOptions): SnapshotResult {
  const foot = deckFootnote(opts.footnote, opts.measure);
  const after = opts.after ?? [];
  const all = after.length === 0 ? facts : [...facts, { id: 'after', label: AFTER_PLAN, text: '', figures: [] }, ...after];
  const rich = (fs: readonly SnapshotFact[]): RichBullet[] => fs.map((f) => (f.text === '' ? [{ text: xmlSafe(f.label), bold: true }] : [{ text: `${xmlSafe(f.label)} `, bold: true }, { text: xmlSafe(f.text) }]));
  // the longer slide of a plan keeps clear of its footnote
  const box = after.length === 0 ? COMMENTARY_BOX : { ...COMMENTARY_BOX, h: COMMENTARY_BOX.h - 12 };
  const fit = (fs: readonly SnapshotFact[]): BulletPage[] => fitBullets(fs.length === 0 ? [[{ text: C07_NOTHING }]] : rich(fs), box, C07_MAX_PT, C44_LAYOUT.indent, opts.measure);
  // one slide; the portfolio after the plan has a slide of its own only when the two do not fit at 12 pt
  const one = fit(all);
  const pages = one.length === 1 || after.length === 0 ? [one[0]!] : [fit(facts)[0]!, fit(all.slice(facts.length))[0]!];
  pages.forEach((page, i) => {
    const slide = chromeSlide(pptx, { title: C07_TITLE, page: i + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    drawBullets(slide, page, box, C44_LAYOUT.indent, `${C07_ID} text`);
  });
  return { pages: pages.length, printed: all.map((f) => `${f.label} ${f.text}`.trim()), footnote: foot.text, size: pages[0]!.size, charts: [] };
}
