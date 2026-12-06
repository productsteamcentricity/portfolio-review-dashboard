// A31 (plan M9a, workflow W-7): the deck the screen's picker downloads. One build path for the page (ui/wiring.ts) and
// the Node tests: the slide plan of views/deck-picker-vm.ts, the content renderers of every slide the plan can offer
// (C-08, C-21, C-22, C-24), and frame-build.ts's buildSelectedDeck (never buildDeckFromIds: review follow-up 4), in
// mode 'preview' with the one marker DECK_PREVIEW_MARKER. The approved disclaimer is not supplied (Q-07), so a release
// (final) deck is never built here. Every view-model is made from the input's review at the time of the call, so a deck
// holds nothing of an earlier review (architecture §15 "Export isolation").
//
// After the build the file is scanned: every slide must show the marker's own text (review follow-up: the scan looks for
// the constant's text, not only the marker shape's name).

import type { Review } from '../../model/review.ts';
import type { ReviewReturns } from '../../engine/returns/review-returns.ts';
import type { PptxLib } from './deck.ts';
import type { Logo } from './chrome.ts';
import { cambria } from './measure.ts';
import { buildSelectedDeck, type ContentRenderer, type SelectedDeck } from './frame-build.ts';
import type { Selection, SelectionRequest } from './deck-picker.ts';
import { RENDERED_COMPONENTS } from './manifest.ts';
import { renderC08 } from './components/C-08-asset-allocation.ts';
import { c21Renderer } from './components/C-21-holdings-sheet.ts';
import { c22Renderer } from './components/C-22-performance-sheet.ts';
import { c24Renderer } from './components/C-24-fund-irr.ts';
import { buildHoldingsVM, irrHookFrom } from '../../views/holdings.ts';
import { DECK_PREVIEW_MARKER, deckPerformanceVM, deckPlanOf, type DeckInputs, type DeckPlan } from '../../views/deck-picker-vm.ts';
import { frameDeckFileName } from '../../views/labels.ts';

/** W-56b C4: the words of a deck not saved because its review was removed or replaced while it was built. */
export const DECK_STALE = 'The deck was not saved: the review changed while it was being prepared.';

/** What a screen deck is built from: the plan's inputs and section 5's IRR returns (the holdings' IRR hook). */
export type ScreenDeckInput = DeckInputs & { irrReturns: ReviewReturns | null };

export type ScreenDeck =
  | { kind: 'deck'; bytes: Uint8Array; fileName: string; slideIds: string[]; slides: number; selection: Selection }
  | { kind: 'nothing-selected'; reason: string; selection: Selection };

/** The renderers of the content components, for this review and scope; each view-model is made when its slide is drawn. */
export function screenRenderers(inp: ScreenDeckInput, plan: DeckPlan): Record<string, ContentRenderer> {
  const asOnText = inp.overview.meta.asOnText;
  return {
    'C-08': (pptx, _slide, ctx) => {
      const r = renderC08(pptx, inp.overview, { logo: ctx.logo, measure: cambria, previewMarker: ctx.previewMarker });
      return { pages: r.pages, charts: r.charts };
    },
    'C-21': (pptx, slide, ctx) => {
      // The client of the scope only, with section 5's IRR hook (its subtotals from the IRR file), as section 5 shows it.
      const all = buildHoldingsVM(inp.review, { irr: irrHookFrom(inp.irrReturns) });
      const vm = { ...all, clients: all.clients.filter((c) => plan.scope.clientIds.includes(c.key)) };
      if (vm.clients.length === 0) throw new Error('C-21: the scope names no client of this review');
      return c21Renderer(vm, cambria, { asOnText, subtotals: 'where-group-ends' })(pptx, slide, ctx);
    },
    'C-22': (pptx, slide, ctx) => c22Renderer(deckPerformanceVM(inp.performance).vm, cambria)(pptx, slide, ctx),
    'C-24': (pptx, slide, ctx) => {
      if (!inp.returns) throw new Error('C-24: no IRR data');
      return c24Renderer(inp.returns, plan.scope.key, cambria, { sourceSentence: true })(pptx, slide, ctx);
    },
  };
}

/** Throws unless every slide of the file shows the marker's text. Exported for its refusal test (W-56b C1). */
export async function scanMarker(bytes: Uint8Array, lib: PptxLib): Promise<void> {
  const zip = await lib.JSZip.loadAsync(bytes);
  const unmarked: string[] = [];
  let slides = 0;
  for (const [name, entry] of Object.entries(zip.files)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(name)) continue;
    slides++;
    if (!(await entry.async('string')).includes(DECK_PREVIEW_MARKER)) unmarked.push(name);
  }
  if (slides === 0 || unmarked.length) throw new Error(`A preview deck is refused: ${unmarked.length} slide(s) do not show "${DECK_PREVIEW_MARKER}"`);
}

/** The deck of a download, or "nothing selected" with its reason (no file). */
export async function buildScreenDeck(
  inp: ScreenDeckInput, req: SelectionRequest,
  opts: { logo: Logo | null; now: () => string; /** Tests only: renderers standing in for the screen's (W-56b C1). */ renderers?: Readonly<Record<string, ContentRenderer>> },
  lib: PptxLib,
): Promise<ScreenDeck> {
  if (inp.overview.meta.previewMarker === null) throw new Error('A release deck needs the approved disclaimer (Q-07), which is not supplied yet');
  const plan = deckPlanOf(inp);
  const content = { ...screenRenderers(inp, plan), ...(opts.renderers ?? {}) };
  for (const c of RENDERED_COMPONENTS) if (!content[c]) throw new Error(`no screen renderer for ${c}`);
  const out: SelectedDeck = await buildSelectedDeck(plan.manifest, req, {
    title: `${inp.overview.meta.familyLabel} Portfolio review`,
    logo: opts.logo, artwork: null, coverText: null, closingText: null,
    mode: 'preview', disclaimer: null, previewMarker: DECK_PREVIEW_MARKER,
    content, now: opts.now,
  }, lib);
  if (out.kind === 'nothing-selected') return out;
  await scanMarker(out.deck.bytes, lib);
  const what = req.scope === 'full' ? { kind: 'full' as const }
    : req.scope === 'section' ? { kind: 'section' as const, title: plan.manifest.sections.find((s) => s.id === req.sectionId)?.title ?? req.sectionId }
      : { kind: 'picked' as const };
  return { kind: 'deck', bytes: out.deck.bytes, fileName: frameDeckFileName(inp.overview, what, plan.scope.filePart), slideIds: out.deck.built, slides: out.deck.slides, selection: out.selection };
}
