// Builds a deck from the slide plan (M9a): the frame slides this folder renders (cover C-01, dividers C-03,
// disclaimer C-05, closing C-06) and the content slides whose renderers the caller supplies (for example C-08 from
// deck.ts's component), written by PptxGenJS into bytes and post-processed (postprocess.ts) so that two builds of the
// same input and clock are byte-identical. Like deck.ts the libraries arrive as arguments and the bytes are returned
// for a Blob download; nothing here is wired to a screen, and deck.ts is not changed.
//
// Guards, each refusing the build rather than producing a wrong deck:
//   - every slide built is producible under the plan (`unavailableReason` null), and a divider only with a slide of its
//     section in the same deck: no lone divider of an empty section;
//   - the order is the plan's declared order (positions), whatever the order of the request;
//   - the disclaimer is in every deck (no option turns it off), and a final (release) deck needs its approved text (Q-07);
//   - at least one content slide; a content slide without a supplied renderer is refused, never skipped.
// `buildSelectedDeck` returns a "nothing selected" result instead of a deck when the selection has no content slide.

import type { DeckManifest, DeckSlide } from './deck-manifest.ts';
import { DISCLAIMER_ID, resolveSelection, unavailableReason, type Selection, type SelectionRequest } from './deck-picker.ts';
import type { PptxLib } from './deck.ts';
import { DECK_LAYOUT } from './deck.ts';
import { FONT, type Logo } from './chrome.ts';
import { cambria, type Measure } from './measure.ts';
import type { PptxPresentation } from './pptxgen-types.ts';
import { postprocessDeck, xmlSafe, type ChartLabels } from './postprocess.ts';
import { renderC01, type CoverArtwork } from './components/C-01-cover.ts';
import { renderC03 } from './components/C-03-section-divider.ts';
import { disclaimerGuard, renderC05, type DisclaimerText } from './components/C-05-disclaimer.ts';
import { renderC06 } from './components/C-06-closing.ts';

/** A content component's renderer: adds its slides (one or more pages) and returns its page count and chart labels. */
export type ContentRenderer = (
  pptx: PptxPresentation, slide: DeckSlide, ctx: { logo: Logo | null; previewMarker: string | null },
) => { pages: number; charts: readonly ChartLabels[] };

export type FrameOptions = {
  /** The file's title property. */
  title: string;
  logo: Logo | null;
  artwork: CoverArtwork | null;
  coverText: string | null;
  /** The closing slide's text; null for the default (awaiting the owner). */
  closingText?: string | null;
  /** The approved disclaimer (Q-07); null while it is not supplied (only a preview build may then be made). */
  disclaimer: DisclaimerText | null;
  /** "Preview build, not for client use" on a preview build, null on a release (final) build. */
  previewMarker: string | null;
  /** Renderers of content components, by component id (for example 'C-08'). */
  content?: Readonly<Record<string, ContentRenderer>>;
  measure?: Measure;
  now: () => string;
};

/** Where each plan slide sits in the file (1-based slide numbers; a paginated component takes several). */
export type SlideNumbering = { id: string; section: string; first: number; pages: number };
/** The sections the deck holds, in order, with the slide number each starts on. */
export type DeckSectionEntry = { id: string; title: string; first: number; slides: number };

export type FrameBuild = {
  bytes: Uint8Array;
  /** Slides in the file. */
  slides: number;
  /** The plan ids built, in deck order. */
  built: string[];
  numbering: SlideNumbering[];
  sections: DeckSectionEntry[];
};

function asBytes(out: unknown): Uint8Array {
  if (out instanceof Uint8Array) return out;
  if (out instanceof ArrayBuffer) return new Uint8Array(out);
  throw new TypeError('PptxGenJS did not return bytes');
}

/** Builds the slides `ids` of the plan, in the plan's order. Throws on any guard above. */
export async function buildDeckFromIds(manifest: DeckManifest, ids: readonly string[], opts: FrameOptions, lib: PptxLib): Promise<FrameBuild> {
  if (opts.logo && !/^data:image\/(?:png|jpeg);base64,/.test(opts.logo.dataUri)) throw new Error('the logo must be a PNG or JPEG data URI');
  const wanted = new Set(ids);
  for (const id of wanted) if (!manifest.slides.some((s) => s.id === id)) throw new Error(`${id} is not a slide of this deck`);
  const plan = manifest.slides.filter((s) => wanted.has(s.id));
  for (const s of plan) {
    const r = unavailableReason(manifest, s);
    if (r !== null) throw new Error(`${s.id} cannot be in the deck: ${r}`);
  }
  for (const d of plan.filter((s) => s.role === 'divider')) {
    if (!plan.some((s) => s.section === d.section && s.role === 'content')) throw new Error(`${d.id} would stand alone: no slide of its section is in the deck`);
  }
  if (!plan.some((s) => s.role === 'content')) throw new Error('nothing selected: no content slide in the deck');
  if (!plan.some((s) => s.id === DISCLAIMER_ID)) throw new Error('a deck is never built without the disclaimer (C-05)');
  const refusal = disclaimerGuard(opts.disclaimer, opts.previewMarker === null, opts.measure ?? cambria);
  if (refusal !== null) throw new Error(refusal);
  for (const s of plan) if (s.role === 'content' && !opts.content?.[s.component]) throw new Error(`no renderer supplied for ${s.id}`);

  const pptx = new lib.PptxGenJS();
  pptx.layout = DECK_LAYOUT;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pptx.title = xmlSafe(opts.title);
  pptx.subject = 'Portfolio review';
  pptx.author = 'Portfolio Review';
  pptx.company = 'Centricity';
  const charts: ChartLabels[] = [];
  const numbering: SlideNumbering[] = [];
  let next = 1;
  for (const s of plan) {
    let pages = 1;
    if (s.role === 'cover') renderC01(pptx, { text: opts.coverText, artwork: opts.artwork, previewMarker: opts.previewMarker });
    else if (s.role === 'divider') renderC03(pptx, { title: s.title, logo: opts.logo, previewMarker: opts.previewMarker });
    else if (s.role === 'disclaimer') renderC05(pptx, { disclaimer: opts.disclaimer, logo: opts.logo, previewMarker: opts.previewMarker });
    else if (s.role === 'closing') renderC06(pptx, { text: opts.closingText ?? null, logo: opts.logo, previewMarker: opts.previewMarker });
    else if (s.role === 'content') {
      const out = (opts.content?.[s.component] as ContentRenderer)(pptx, s, { logo: opts.logo, previewMarker: opts.previewMarker });
      if (!(out.pages >= 1)) throw new Error(`${s.id} produced no slide`);
      pages = out.pages;
      charts.push(...out.charts);
    } else throw new Error(`${s.id}: no renderer for the ${s.role} slide yet`);
    numbering.push({ id: s.id, section: s.section, first: next, pages });
    next += pages;
  }
  const sections: DeckSectionEntry[] = [];
  for (const n of numbering) {
    const last = sections[sections.length - 1];
    if (last && last.id === n.section) last.slides += n.pages;
    else sections.push({ id: n.section, title: manifest.sections.find((x) => x.id === n.section)?.title ?? n.section, first: n.first, slides: n.pages });
  }
  const raw = asBytes(await pptx.write({ outputType: 'uint8array' }));
  const bytes = await postprocessDeck(raw, { now: opts.now(), charts }, lib.JSZip);
  return { bytes, slides: next - 1, built: plan.map((s) => s.id), numbering, sections };
}

export type SelectedDeck =
  | { kind: 'deck'; deck: FrameBuild; selection: Selection }
  | { kind: 'nothing-selected'; reason: string; selection: Selection };

/** A download: the selection under the rules, then the deck, or "nothing selected" with its reason. */
export async function buildSelectedDeck(manifest: DeckManifest, req: SelectionRequest, opts: FrameOptions, lib: PptxLib): Promise<SelectedDeck> {
  const selection = resolveSelection(manifest, req);
  if (selection.empty !== null) return { kind: 'nothing-selected', reason: selection.empty, selection };
  return { kind: 'deck', deck: await buildDeckFromIds(manifest, selection.ids, opts, lib), selection };
}

/**
 * Per-section download (A30): the cover, the chosen sections (each with its divider), the disclaimer and the closing,
 * numbered for the subset. Sections are taken in the plan's order; an unknown section, one without a download, or one
 * with no slide to produce is reported in `selection.left` and adds nothing.
 */
export function buildSectionsDeck(manifest: DeckManifest, sectionIds: readonly string[], opts: FrameOptions, lib: PptxLib): Promise<SelectedDeck> {
  return buildSelectedDeck(manifest, { scope: 'sections', sectionIds }, opts, lib);
}
