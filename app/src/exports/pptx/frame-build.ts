// Builds the frame slides of a deck (M9a part 1): the cover (C-01) and the section dividers (C-03), written by
// PptxGenJS into bytes and post-processed (postprocess.ts) so that two builds of the same input and clock are
// byte-identical. Like deck.ts the libraries arrive as arguments and the bytes are returned for a Blob download;
// nothing here is wired to a screen, and deck.ts is not changed. Slides are taken from a selection of the deck plan
// (deck-picker.ts) in deck order; a selected slide that has no renderer in this file is reported, never skipped silently.

import type { DeckManifest } from './deck-manifest.ts';
import type { PptxLib } from './deck.ts';
import { DECK_LAYOUT } from './deck.ts';
import { FONT, type Logo } from './chrome.ts';
import { postprocessDeck, xmlSafe } from './postprocess.ts';
import { renderC01, type CoverArtwork } from './components/C-01-cover.ts';
import { renderC03 } from './components/C-03-section-divider.ts';

export type FrameOptions = {
  /** The file's title property. */
  title: string;
  logo: Logo | null;
  artwork: CoverArtwork | null;
  coverText: string | null;
  /** "Preview build, not for client use" on a preview build, null on a release build. */
  previewMarker: string | null;
  now: () => string;
};

export type FrameBuild = {
  bytes: Uint8Array;
  slides: number;
  /** The ids built, in order. */
  built: string[];
  /** Ids of the selection that this builder has no renderer for. */
  notBuilt: string[];
};

function asBytes(out: unknown): Uint8Array {
  if (out instanceof Uint8Array) return out;
  if (out instanceof ArrayBuffer) return new Uint8Array(out);
  throw new TypeError('PptxGenJS did not return bytes');
}

/** Builds the cover and divider slides among `ids`, in the order given. */
export async function buildFrameDeck(manifest: DeckManifest, ids: readonly string[], opts: FrameOptions, lib: PptxLib): Promise<FrameBuild> {
  if (opts.logo && !/^data:image\/(?:png|jpeg);base64,/.test(opts.logo.dataUri)) throw new Error('the logo must be a PNG or JPEG data URI');
  const pptx = new lib.PptxGenJS();
  pptx.layout = DECK_LAYOUT;
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pptx.title = xmlSafe(opts.title);
  pptx.subject = 'Portfolio review';
  pptx.author = 'Portfolio Review';
  pptx.company = 'Centricity';
  const built: string[] = [];
  const notBuilt: string[] = [];
  for (const id of ids) {
    const slide = manifest.slides.find((s) => s.id === id);
    if (slide?.id === 'C-01') {
      renderC01(pptx, { text: opts.coverText, artwork: opts.artwork, previewMarker: opts.previewMarker });
      built.push(id);
    } else if (slide?.role === 'divider') {
      renderC03(pptx, { title: slide.title, logo: opts.logo, previewMarker: opts.previewMarker });
      built.push(id);
    } else {
      notBuilt.push(id);
    }
  }
  if (built.length === 0) throw new Error('no cover or divider in the selection: nothing to build');
  const raw = asBytes(await pptx.write({ outputType: 'uint8array' }));
  const bytes = await postprocessDeck(raw, { now: opts.now(), charts: [] }, lib.JSZip);
  return { bytes, slides: built.length, built, notBuilt };
}
