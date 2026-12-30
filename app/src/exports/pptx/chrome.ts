// Slide chrome of every content slide (deck-design-system.md §1): the black header bar with its gold rule, the
// title, the logo, the footnote and the black footer band, which carries the preview marker on a preview build
// (D-039). Positions in points on the 960 x 540 canvas. Colours and sizes come from tokens.json and, for the client-ready deck, deck-tokens.json only.
// CR-0022: the logo is an object of each slide LAYOUT that carries it (two here: LAYOUT_NAMES), never of the slide and
// not of the slide master, so View > Slide Master removes or replaces it once on each layout, for every slide on that
// layout. A layout's objects lie under the slide's, so the header bar, its rule and the footer band are
// the layout's too ("Content, dark title band"); the title, the footnote and the preview marker stay on the slide.
// The logo there stands on black: its light form (LogoAsset.dataUri).

import tokens from '../../config/tokens.json' with { type: 'json' };
import deckTokens from '../../config/deck-tokens.json' with { type: 'json' };
import type { PptxMasterProps, PptxPresentation, PptxSlide, PptxTextMargin } from './pptxgen-types.ts';
import { hex, inchBox, type Box } from './units.ts';

export type ColourToken = keyof typeof tokens.colour | keyof typeof deckTokens.colour;
export type TypeRole = keyof typeof tokens.type | keyof typeof deckTokens.type;

/** The deck font: the first family of the token font stack (Cambria). */
export const FONT: string = (tokens.font.split(',')[0] as string).trim();

/** A colour token as PptxGenJS takes it ('RRGGBB'). */
export function colour(name: ColourToken): string {
  return hex({ ...tokens.colour, ...deckTokens.colour }[name]);
}

/** A colour given as '#RRGGBB' or 'RRGGBB' (a view-model's category colour) as PptxGenJS takes it. */
export function normaliseColour(c: string): string {
  if (!/^#?[0-9A-Fa-f]{6}$/.test(c)) throw new RangeError(`not an RGB colour: ${c}`);
  return (c.startsWith('#') ? c.slice(1) : c).toUpperCase();
}

function luminance(rgb: string): number {
  const ch = [0, 2, 4].map((i) => parseInt(rgb.slice(i, i + 2), 16) / 255);
  const lin = ch.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (lin[0] as number) + 0.7152 * (lin[1] as number) + 0.0722 * (lin[2] as number);
}

/** WCAG contrast ratio of two colours ('RRGGBB' or '#RRGGBB'), from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(normaliseColour(a));
  const lb = luminance(normaliseColour(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The type scale in points (deck-design-system.md §2.2). */
export function typeSize(role: TypeRole): number {
  return { ...tokens.type, ...deckTokens.type }[role];
}

/**
 * A component's declared text sizes (deck-design-system.md §2.2; decision D9, the Moderator's decision under the owner's
 * delegation of 10 Dec 2026, he can overturn it: no visual change, the sizes built are declared). Keyed by shape role (the
 * shape name without its running number, as the AC-20 test reads it); each value is a type token, or one token for the
 * bold runs and one for the regular runs. `dense`: the component may set body text at the dense token (8 pt, §2.2).
 * Read by the tests only; nothing on a slide changes.
 */
export type SizeDeclaration = {
  readonly dense: boolean;
  readonly roles: Readonly<Record<string, TypeRole | { readonly bold: TypeRole; readonly regular: TypeRole }>>;
};

/**
 * Text boxes a slide of a component may hold (§8 item 7): one number for every slide, or one for the first slide of the
 * component and one for each continued slide.
 */
export type TextBoxBudget = number | { readonly first: number; readonly continued: number };

/** No inner margin: text starts at the edge of its box, so the box is the measured width. */
export const NO_MARGIN: PptxTextMargin = [0, 0, 0, 0];

export const CHROME = {
  headerBar: { x: 0, y: 0, w: 960, h: 64.8 },
  headerRule: { x: 0, y: 63.4, w: 960, h: 3.6 },
  title: { x: 13, y: 10.1, w: 738, h: 47.5 },
  logoBox: { x: 768, y: 13, w: 178.8, h: 38.9 },
  /** A logo whose tagline runs past its word (TALL_LOGO_IDS; CR-0081): 2.6 in wide, as on the current page, 8.6 pt clear of the title's box, the title's margins above and below. */
  logoBoxTall: { x: 759.6, y: 10.1, w: 187.2, h: 44.6 },
  footerBand: { x: 0, y: 520.6, w: 960, h: 19.4 },
  previewMarker: { x: 13, y: 520.6, w: 931, h: 19.4 },
  footnote: { x: 13, y: 498.2, w: 931, h: 18.7 },
} as const satisfies Record<string, Box>;

/** Lines the footnote box holds (deck-design-system.md §1). */
export const FOOTNOTE_LINES = 2;

/** Object names of the chrome, as they appear in the slide XML. */
export const CHROME_NAMES = {
  headerBar: 'chrome header bar',
  headerRule: 'chrome header rule',
  title: 'chrome title',
  logo: 'chrome logo',
  footerBand: 'chrome footer band',
  previewMarker: 'chrome preview marker',
  footnote: 'chrome footnote',
} as const;

export type Logo = { dataUri: string; /** The form for a white ground (the cover, the closing slide); the logo as given when absent. */ darkUri?: string; widthPx: number; heightPx: number; id?: string };

/** Built-in logos with a tagline under the word and past its end, placed in CHROME.logoBoxTall (and in the wider room of C-56) so the tagline reads (CR-0022, CR-0081). */
export const TALL_LOGO_IDS: ReadonlySet<string> = new Set(['gpc']);

/** The box a logo is fitted into on a dark title band. */
export function logoBoxFor(logo: { id?: string }): Box {
  return logo.id !== undefined && TALL_LOGO_IDS.has(logo.id) ? CHROME.logoBoxTall : CHROME.logoBox;
}

export type ChromeOptions = {
  /** The component's title in its normal case; the slide shows it in upper case. */
  title: string;
  /** 1-based page of the component and its page count: "(n/N)" is added when there is more than one. */
  page: number;
  pages: number;
  logo: Logo | null;
  /** "Preview build, not for client use" on a preview build, null on a release build. */
  previewMarker: string | null;
  /** The footnote text; no box when empty. */
  footnote: string;
};

/** The slide title as shown: upper case, with "(n/N)" on a component that runs over several pages. */
export function slideTitle(title: string, page: number, pages: number): string {
  const upper = title.replace(/ — /g, () => ': ').toUpperCase(); // D-029: no long dash in a title
  return pages > 1 ? `${upper} (${page}/${pages})` : upper;
}

/** The logo fitted into the logo box: aspect kept, right edge on the box's right edge, centred vertically. */
export function fitLogo(logo: { widthPx: number; heightPx: number }, box: Box = CHROME.logoBox): Box {
  if (!(logo.widthPx > 0) || !(logo.heightPx > 0)) throw new RangeError('logo size must be positive');
  const scale = Math.min(box.w / logo.widthPx, box.h / logo.heightPx);
  const w = logo.widthPx * scale;
  const h = logo.heightPx * scale;
  return { x: box.x + box.w - w, y: box.y + (box.h - h) / 2, w, h };
}

/** The names of the slide layouts that carry the logo (CR-0022; CR-0062: the logo page's). */
export const LAYOUT_NAMES = { content: 'Content, dark title band', cover: 'Cover, white ground', divider: 'Section divider', closing: 'Closing, white ground', logoPage: 'Logo page, white ground' } as const;

const LAYOUTS = new WeakMap<PptxPresentation, Map<string, string>>();

/**
 * The name of a slide layout of this presentation, defined the first time a slide asks for it: one per kind and logo
 * (a second logo in one deck gets "<name> (2)"). Only layouts a slide uses are written.
 */
export function layoutOf(pptx: PptxPresentation, base: string, logo: Logo | null, objects: () => PptxMasterProps['objects']): string {
  let known = LAYOUTS.get(pptx);
  if (!known) { known = new Map(); LAYOUTS.set(pptx, known); }
  const key = `${base}\n${logo?.dataUri ?? ''}`;
  const have = known.get(key);
  if (have) return have;
  const same = [...known.keys()].filter((k) => k.startsWith(`${base}\n`)).length;
  const name = same === 0 ? base : `${base} (${same + 1})`;
  pptx.defineSlideMaster({ title: name, background: { color: colour('white') }, objects: objects() });
  known.set(key, name);
  return name;
}

/** A content slide: on the "Content, dark title band" layout (bar, rule, footer band, logo), with the slide's own chrome. */
export function chromeSlide(pptx: PptxPresentation, opts: ChromeOptions): PptxSlide {
  const ink = colour('ink');
  const name = layoutOf(pptx, LAYOUT_NAMES.content, opts.logo, () => [
    { rect: { ...inchBox(CHROME.headerBar), fill: { color: ink }, line: { type: 'none' }, objectName: CHROME_NAMES.headerBar } },
    { rect: { ...inchBox(CHROME.headerRule), fill: { color: colour('gold') }, line: { type: 'none' }, objectName: CHROME_NAMES.headerRule } },
    { rect: { ...inchBox(CHROME.footerBand), fill: { color: ink }, line: { type: 'none' }, objectName: CHROME_NAMES.footerBand } },
    ...(opts.logo ? [{ image: { data: opts.logo.dataUri, ...inchBox(fitLogo(opts.logo, logoBoxFor(opts.logo))), altText: 'Logo', objectName: CHROME_NAMES.logo } }] : []),
  ]);
  const slide = pptx.addSlide({ masterName: name });
  addChrome(slide, opts);
  return slide;
}

/** The slide's own chrome: the title, the footnote and the preview marker (the rest is the layout's, chromeSlide). */
export function addChrome(slide: PptxSlide, opts: ChromeOptions): void {
  slide.addText(slideTitle(opts.title, opts.page, opts.pages), {
    ...inchBox(CHROME.title), fontFace: FONT, fontSize: typeSize('title'), bold: true, color: colour('white'),
    align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: CHROME_NAMES.title,
  });
  if (opts.footnote !== '') {
    slide.addText(opts.footnote, {
      ...inchBox(CHROME.footnote), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
      color: colour('textFootnote'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: CHROME_NAMES.footnote,
    });
  }
  if (opts.previewMarker) {
    slide.addText(opts.previewMarker, {
      ...inchBox(CHROME.previewMarker), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
      color: colour('white'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: CHROME_NAMES.previewMarker,
    });
  }
}
