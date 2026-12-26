// Builds a deck from the slide plan (M9a): the frame slides this folder renders (cover C-01, title C-02, dividers C-03,
// disclaimer C-05, closing C-06) and the content slides whose renderers the caller supplies (for example C-08 from
// deck.ts's component), written by PptxGenJS into bytes and post-processed (postprocess.ts) so that two builds of the
// same input and clock are byte-identical. Like deck.ts the libraries arrive as arguments and the bytes are returned
// for a Blob download; nothing here is wired to a screen, and deck.ts is not changed.
//
// Guards, each refusing the build rather than producing a wrong deck:
//   - every slide built is producible under the plan (`unavailableReason` null), and a divider only with a slide of its
//     section in the same deck: no lone divider of an empty section;
//   - the order is the plan's declared order (positions), whatever the order of the request;
//   - the disclaimer is in every deck (no option turns it off): exactly one slide of the disclaimer role, at most one
//     closing slide, the disclaimer last or just before the closing, which is last; a final deck needs approved text that
//     is not the placeholder (Q-07);
//   - one explicit mode: 'final' (approved text, no marker) or 'preview' (a visible marker on every slide, the placeholder
//     may stand); any other combination is refused. The one mode feeds every renderer through ctx.previewMarker;
//   - plan and slide-manifest.json agree (a drift refuses the build here, it never throws at import);
//   - the page counts the renderers report equal the slides they produced;
//   - at least one content slide; a content slide without a supplied renderer is refused, never skipped.
// `buildSelectedDeck` returns a "nothing selected" result instead of a deck when the selection has no content slide.

import { planDriftRefusal, type DeckManifest, type DeckSlide } from './deck-manifest.ts';
import { SLIDE_MANIFEST, type SlideManifest } from './manifest.ts';
import { resolveSelection, unavailableReason, type Selection, type SelectionRequest } from './deck-picker.ts';
import type { PptxLib } from './deck.ts';
import { DECK_LAYOUT } from './deck.ts';
import type { ObservationMode } from '../../model/observation.ts';
import { CHROME_NAMES, FONT, type Logo } from './chrome.ts';
import { cambria, type Measure } from './measure.ts';
import type { PptxPresentation } from './pptxgen-types.ts';
import { postprocessDeck, xmlSafe, type BarLabels, type BarRepair, type ChartLabels } from './postprocess.ts';
import { renderC01 } from './components/C-01-cover.ts';
import { renderC02 } from './components/C-02-title.ts';
import { renderC03 } from './components/C-03-section-divider.ts';
import { C05_NAMES, DISCLAIMER_PLACEHOLDER_MARKER, disclaimerGuard, renderC05, visibleForm, type DisclaimerText } from './components/C-05-disclaimer.ts';
import { renderC06 } from './components/C-06-closing.ts';

/**
 * A content component's renderer: adds its slides (one or more pages) and returns its page count and chart labels (a
 * pie's, or a 100% stacked bar's since W-117a, C-09).
 */
export type ContentRenderer = (
  pptx: PptxPresentation, slide: DeckSlide, ctx: { logo: Logo | null; previewMarker: string | null },
) => { pages: number; charts: ReadonlyArray<ChartLabels | BarLabels | BarRepair> };

export type BuildMode = 'final' | 'preview';

/** The marker every renderer draws (null for none), or why the mode and marker may not build a deck. */
export function resolveMode(mode: unknown, previewMarker: unknown): { marker: string | null } | { refusal: string } {
  if (mode !== 'final' && mode !== 'preview') return { refusal: `the build mode must be 'final' or 'preview', not ${JSON.stringify(mode) ?? String(mode)}` };
  if (mode === 'final') {
    if (previewMarker === null || previewMarker === undefined) return { marker: null };
    return { refusal: 'A final deck is refused: it carries no preview marker, and one was given' };
  }
  const visible = typeof previewMarker === 'string' ? visibleForm(previewMarker) : '';
  if ((visible.match(/[\p{L}\p{N}]/gu) ?? []).length < 3) return { refusal: 'A preview deck is refused: it needs a visible preview marker (at least three letters or digits) for every slide' };
  return { marker: previewMarker as string };
}

export type FrameOptions = {
  /** The file's title property. */
  title: string;
  logo: Logo | null;
  /** The cover's name (null: no name line) and the review's as-on date (null: no date line); absent or null: neither. */
  cover?: { name: string | null; asOnDay: number | null } | null;
  /**
   * The title slide's (C-02) family label and the review's as-on date; absent or null: the report name only. W-118a (D55, D58): scopeLabel, the scope's label at a client or adviser scope (null at family
   * scope), and scopeWord, the file name's position word printed in its place when the label cannot fit.
   */
  titleSlide?: { familyLabel: string | null; asOnText: string | null; scopeLabel?: string | null; scopeWord?: string | null } | null;
  /** The closing slide's text; null for the default (awaiting the owner). */
  closingText?: string | null;
  /** W-109b (D7, the Moderator's decision under the owner's delegation of 10 Dec 2026): the review mode, a file property of the deck only (not `mode`, which is final or preview). */
  reviewMode?: ObservationMode;
  /** The one source of truth for final or preview; required, no default. */
  mode: BuildMode;
  /** The approved disclaimer (Q-07); null while it is not supplied (only a preview build may then be made). */
  disclaimer: DisclaimerText | null;
  /** Preview: the visible marker drawn on every slide ("Preview build, not for client use"). Final: null (or left out). */
  previewMarker?: string | null;
  /** slide-manifest.json as checked against the plan; by default the repository's (a test passes its own). */
  slideManifest?: SlideManifest;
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

/** Slides in the presentation so far, read from PptxGenJS itself: the numbering follows what was produced. */
function producedSlides(pptx: PptxPresentation): number {
  const slides = (pptx as unknown as { slides?: unknown }).slides;
  if (!Array.isArray(slides)) throw new Error('cannot count the slides produced, so the numbering cannot be checked');
  return slides.length;
}

/** What the file shows decides, whatever a renderer did: a preview deck has the marker on every slide, a final deck on none. */
async function checkMarkers(raw: Uint8Array, preview: boolean, slides: number, lib: PptxLib): Promise<void> {
  const shapeName = `name="${C05_NAMES.placeholder}"`;
  const zip = await lib.JSZip.loadAsync(raw);
  let files = 0;
  let marked = 0;
  for (const [name, entry] of Object.entries(zip.files)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(name)) continue;
    files++;
    const xml = await entry.async('string');
    if (xml.includes(`name="${CHROME_NAMES.previewMarker}"`)) marked++;
    if (!preview && (xml.includes(shapeName) || xml.includes(DISCLAIMER_PLACEHOLDER_MARKER))) throw new Error('A final deck is refused: the file holds the disclaimer placeholder');
  }
  if (files !== slides) throw new Error(`the file holds ${files} slide(s), the numbering ${slides}`);
  if (!preview && marked > 0) throw new Error(`A final deck is refused: ${marked} slide(s) show a preview marker (a content renderer must draw the marker it is given, none in a final deck)`);
  if (preview && marked !== slides) throw new Error(`A preview deck is refused: ${slides - marked} of ${slides} slide(s) show no preview marker`);
}

function asBytes(out: unknown): Uint8Array {
  if (out instanceof Uint8Array) return out;
  if (out instanceof ArrayBuffer) return new Uint8Array(out);
  throw new TypeError('PptxGenJS did not return bytes');
}

/** Builds the slides `ids` of the plan, in the plan's order. Throws on any guard above. */
export async function buildDeckFromIds(manifest: DeckManifest, ids: readonly string[], opts: FrameOptions, lib: PptxLib): Promise<FrameBuild> {
  // Mode, marker and disclaimer are read ONCE into plain values; nothing below reads them from `opts` again.
  const modeIn: unknown = opts.mode;
  const markerIn: unknown = opts.previewMarker;
  const discIn: unknown = opts.disclaimer;
  let disclaimer: DisclaimerText | null = null;
  if (discIn !== null && discIn !== undefined) {
    if (typeof discIn !== 'object') throw new Error('the disclaimer must be an object with a text, or null');
    const textIn: unknown = (discIn as { text?: unknown }).text;
    const sourceIn: unknown = (discIn as { source?: unknown }).source;
    if (typeof textIn !== 'string') throw new Error('the disclaimer text must be a string');
    if (sourceIn !== null && sourceIn !== undefined && typeof sourceIn !== 'string') throw new Error('the disclaimer source must be a string or null');
    disclaimer = { text: `${textIn}`, source: typeof sourceIn === 'string' ? `${sourceIn}` : null };
  }
  if (opts.logo && ![opts.logo.dataUri, opts.logo.darkUri ?? opts.logo.dataUri].every((u) => /^data:image\/(?:png|jpeg);base64,/.test(u))) throw new Error('the logo must be a PNG or JPEG data URI');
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
  const disclaimers = plan.filter((s) => s.role === 'disclaimer');
  const closings = plan.filter((s) => s.role === 'closing');
  if (disclaimers.length !== 1) throw new Error(`a deck holds exactly one disclaimer slide, this plan has ${disclaimers.length}`);
  if (closings.length > 1) throw new Error(`a deck holds at most one closing slide, this plan has ${closings.length}`);
  const tail = plan.slice(-2);
  const closingAt = plan.length - 1;
  if (closings.length === 1 ? (plan[closingAt] !== closings[0] || plan[closingAt - 1] !== disclaimers[0]) : plan[closingAt] !== disclaimers[0]) {
    throw new Error(`the disclaimer must be the last slide, or just before the closing slide, which is last (this deck ends ${tail.map((s) => s.id).join(', ')})`);
  }
  const driftRefusal = planDriftRefusal(opts.slideManifest ?? SLIDE_MANIFEST);
  if (driftRefusal !== null) throw new Error(driftRefusal);
  const mode = resolveMode(modeIn, markerIn);
  if ('refusal' in mode) throw new Error(mode.refusal);
  const marker = mode.marker;
  const refusal = disclaimerGuard(disclaimer, modeIn === 'final', opts.measure ?? cambria);
  if (refusal !== null) throw new Error(refusal);
  for (const s of plan) if (s.role === 'content' && !opts.content?.[s.component]) throw new Error(`no renderer supplied for ${s.id}`);

  const pptx = new lib.PptxGenJS();
  pptx.layout = DECK_LAYOUT;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pptx.title = xmlSafe(opts.title);
  pptx.subject = 'Portfolio review';
  pptx.author = 'Portfolio Review';
  pptx.company = 'Centricity';
  const charts: Array<ChartLabels | BarLabels | BarRepair> = [];
  const numbering: SlideNumbering[] = [];
  let next = 1;
  for (const s of plan) {
    let pages = 1;
    const before = producedSlides(pptx);
    if (s.role === 'cover') renderC01(pptx, { name: opts.cover?.name ?? null, asOnDay: opts.cover?.asOnDay ?? null, logo: opts.logo, previewMarker: marker, measure: opts.measure ?? cambria });
    else if (s.role === 'title') {
      renderC02(pptx, {
        familyLabel: opts.titleSlide?.familyLabel ?? null, asOnText: opts.titleSlide?.asOnText ?? null,
        scopeLabel: opts.titleSlide?.scopeLabel ?? null, scopeWord: opts.titleSlide?.scopeWord ?? null, logo: opts.logo, previewMarker: marker, measure: opts.measure ?? cambria,
      });
    }
    else if (s.role === 'divider') renderC03(pptx, { title: s.title, logo: opts.logo, previewMarker: marker });
    else if (s.role === 'disclaimer') renderC05(pptx, { disclaimer, logo: opts.logo, previewMarker: marker });
    else if (s.role === 'closing') renderC06(pptx, { text: opts.closingText ?? null, logo: opts.logo, previewMarker: marker });
    else if (s.role === 'content') {
      const out = (opts.content?.[s.component] as ContentRenderer)(pptx, s, { logo: opts.logo, previewMarker: marker });
      if (!(out.pages >= 1)) throw new Error(`${s.id} produced no slide`);
      pages = out.pages;
      charts.push(...out.charts);
    } else throw new Error(`${s.id}: no renderer for the ${s.role} slide yet`);
    const produced = producedSlides(pptx) - before;
    if (produced !== pages) throw new Error(`${s.id}: the renderer reported ${pages} slide(s) but produced ${produced}`);
    numbering.push({ id: s.id, section: s.section, first: next, pages: produced });
    next += produced;
  }
  const sections: DeckSectionEntry[] = [];
  for (const n of numbering) {
    const last = sections[sections.length - 1];
    if (last && last.id === n.section) last.slides += n.pages;
    else sections.push({ id: n.section, title: manifest.sections.find((x) => x.id === n.section)?.title ?? n.section, first: n.first, slides: n.pages });
  }
  const raw = asBytes(await pptx.write({ outputType: 'uint8array' }));
  await checkMarkers(raw, marker !== null, next - 1, lib);
  const bytes = await postprocessDeck(raw, { now: opts.now(), charts, ...(opts.reviewMode ? { reviewMode: opts.reviewMode } : {}) }, lib.JSZip);
  return { bytes, slides: next - 1, built: plan.map((s) => s.id), numbering, sections };
}

export type SelectedDeck =
  | { kind: 'deck'; deck: FrameBuild; selection: Selection }
  | { kind: 'nothing-selected'; reason: string; selection: Selection };

/** A download: the selection under the rules, then the deck, or "nothing selected" with its reason. */
export async function buildSelectedDeck(manifest: DeckManifest, req: SelectionRequest, opts: FrameOptions, lib: PptxLib): Promise<SelectedDeck> {
  const selection = resolveSelection(manifest, req);
  if (selection.empty !== null) return { kind: 'nothing-selected', reason: selection.empty, selection };
  if (req.scope === 'full' && !manifest.slides.some((m) => m.role === 'closing' && selection.ids.includes(m.id))) {
    throw new Error('the full deck needs its closing slide (C-06), and it is not in the selection');
  }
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
