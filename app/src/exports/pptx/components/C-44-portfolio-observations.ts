// C-44 portfolio-observations (CR-0020; CR-0041: the owner's format): the title and ONE text box, a bullet for each item the analyst
// ticked in section 3, in the owner's order (commentary/slide.ts), six to eight by default. A bullet opens with its finding in bold,
// then the evidence and what we would do, and names the slide that prints the evidence. The words are the page's own (the rules of
// commentary/ or the analyst's edit), never re-worded here. The type is sized to the page, 14 pt down to 12; only an analyst who
// ticks more than a page holds gets a second slide. The footnote is the data date and what the figures rest on, two lines at most.

import type { PptxPresentation, PptxTextRun } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { type Box, inchBox } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import type { UploadItem } from '../../upload-marks.ts';
import { deckFootnote, uploadSentence } from '../deck-notes.ts';
import { FIT, sizesDown } from '../fit.ts';
import { richLines } from './C-04-market-update.ts';
import { sentenceUnits } from './C-13-observations-narrative.ts';
import { deckSetAsideSentences } from '../deck-reasons.ts';
import { CIO_PAGE1_TITLE, type CioKind } from '../../../views/cio-pages-vm.ts';
import type { ObservationBullets } from '../../../commentary/slide.ts';
import { leadOf } from '../../../commentary/say.ts';

export const C44_ID = 'C-44';
export const C44_TITLE = CIO_PAGE1_TITLE;
/** The text box of a commentary slide (the Observations and the Review Snapshot): 0.18, 1.10 in, 12.95 x 5.75 in. */
export const COMMENTARY_BOX: Box = { x: 12.96, y: 79.2, w: 932.4, h: 414 };
export const C44_LAYOUT = { indent: 18, textBoxBudget: 4 } as const;
export const C44_MAX_PT = 14;

/** A paragraph: its runs, the first bold. */
export type RichBullet = ReadonlyArray<{ text: string; bold?: boolean }>;
export type BulletPage = { size: number; gap: number; bullets: RichBullet[] };

const heightAt = (bs: readonly RichBullet[], size: number, w: number, measure: Measure): number => bs.reduce((h, b) => h + richLines(b.map((r) => ({ ...r })), size, w, measure), 0) * size * FIT.leading;

/** Bullets set in one box: the largest type from `max` down to 12 pt that holds them all, the rest of the room between them; more
 * than 12 pt holds go on to further pages at 12 pt. */
export function fitBullets(bullets: readonly RichBullet[], box: Box, max: number, indent: number, measure: Measure, /** The greatest space after a bullet, and the room the spaces leave free above the footnote, in ems. */ air = 1, foot = 0): BulletPage[] {
  const w = box.w - indent - FIT.slack;
  const least = (size: number): number => size * 0.35;
  const page = (bs: RichBullet[], size: number): BulletPage => {
    const gaps = Math.max(1, bs.length - 1);
    return { size, bullets: bs, gap: Math.max(least(size), Math.min(size * air, (box.h - size * foot - heightAt(bs, size, w, measure)) / gaps)) };
  };
  const holds = (bs: readonly RichBullet[], size: number): boolean => heightAt(bs, size, w, measure) + least(size) * (bs.length - 1) <= box.h + 1e-9;
  const size = sizesDown(max, FIT.text.min).find((z) => holds(bullets, z));
  if (size !== undefined) return [page([...bullets], size)];
  const min = FIT.text.min;
  const pages: RichBullet[][] = [[]];
  for (const b of bullets) {
    const cur = pages[pages.length - 1]!;
    if (cur.length > 0 && !holds([...cur, b], min)) pages.push([b]); else cur.push(b);
  }
  return pages.map((bs) => page(bs, min));
}

/** The one text box of a commentary slide. */
export function drawBullets(slide: ReturnType<typeof chromeSlide>, p: BulletPage, box: Box, indent: number, name: string): void {
  const runs: PptxTextRun[] = p.bullets.flatMap((b, i) => b.map((r, j) => ({
    text: r.text,
    options: { bold: r.bold === true, ...(j === 0 ? { bullet: { code: '2022', indent } } : {}), ...(j === b.length - 1 && i < p.bullets.length - 1 ? { breakLine: true } : {}) },
  })));
  slide.addText(runs, { ...inchBox(box), fontFace: FONT, fontSize: p.size, color: colour('textBody'), align: 'left', valign: 'top', margin: [0, 0, 0, 0], paraSpaceAfter: p.gap, objectName: name });
}

export type C44Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; asOnText: string | null;
  /** The client or adviser of the deck; empty for the family. */
  scopeLabel?: string;
  /** What the shares of the equity rest on, when some holdings are not looked through. */
  coverage?: string | null;
  /** The scope's holdings read from an uploaded statement (upload-marks.ts scopeUploadItems). */
  upload?: readonly UploadItem[] };
export type C44Result = { pages: number; printed: Array<Array<{ kind: CioKind; text: string }>>; footnotes: string[]; size: number; charts: [] };

export const c44Included = (page: ObservationBullets | null | undefined): boolean => !!page && page.bullets.length > 0;

export function renderC44(pptx: PptxPresentation, page: ObservationBullets, opts: C44Options): C44Result {
  if (!c44Included(page)) throw new Error('C-44: no part of the page is ticked for the deck');
  const { measure } = opts;
  const { indent } = C44_LAYOUT;
  const foot = deckFootnote([
    opts.scopeLabel ? `${opts.scopeLabel}.` : null, opts.asOnText ? `Portfolio as on ${opts.asOnText}.` : null, opts.coverage ?? null, ...deckSetAsideSentences(page.setAside), uploadSentence(opts.upload ?? [], ['holding', 'holdings']),
  ], measure);
  // An analyst's text may run over any page: at 12 pt a bullet longer than the box is cut at its sentences.
  const box = COMMENTARY_BOX;
  const kindOf = new Map<RichBullet, { kind: CioKind; text: string }>();
  const bullets = page.bullets.flatMap((b) => {
    const pieces: string[] = [];
    let cur = '';
    for (const u of sentenceUnits(xmlSafe(b.text) + b.see)) {
      const next = cur === '' ? u : `${cur} ${u}`;
      if (cur !== '' && measure.lines(next, FIT.text.min, true, box.w - indent) * FIT.text.min * FIT.leading > box.h) { pieces.push(cur); cur = u; } else cur = next;
    }
    pieces.push(cur);
    return pieces.map((t, i) => {
      const { lead, rest } = i === 0 ? leadOf(t) : { lead: '', rest: t };
      const rich: RichBullet = lead === '' ? [{ text: rest }] : [{ text: `${lead} `, bold: true }, { text: rest }];
      kindOf.set(rich, { kind: b.kind, text: t });
      return rich;
    });
  });
  const pages = fitBullets(bullets, box, C44_MAX_PT, indent, measure);
  pages.forEach((p, i) => {
    const slide = chromeSlide(pptx, { title: C44_TITLE, page: i + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    drawBullets(slide, p, box, indent, `${C44_ID} text`);
  });
  return { pages: pages.length, printed: pages.map((p) => p.bullets.map((b) => kindOf.get(b)!)), footnotes: pages.map(() => foot.text), size: pages[0]!.size, charts: [] };
}

/** C-44 for one scope's deck, as a content renderer of the frame builder. */
export function c44Renderer(page: ObservationBullets, asOnText: string | null, measure: Measure, upload?: readonly UploadItem[], scopeLabel = '', coverage: string | null = null): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C44_ID) throw new Error(`the C-44 renderer cannot draw ${slide.id}`);
    const r = renderC44(pptx, page, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, asOnText, scopeLabel, coverage, ...(upload ? { upload } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
