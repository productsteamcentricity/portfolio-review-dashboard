// C-56 logo page (CR-0062): the first page of a deck, before the cover: the logo the analyst chose, alone, centred on a white page, in
// its form for a white ground (an uploaded logo as given). Nothing else: no band, no title, no footnote, and no preview marker (the
// cover behind it carries the marker of a preview build; frame-build.ts and screen-deck.ts except this one slide by its plan id).
// The logo is an object of the slide's layout (CR-0022: View > Slide Master removes or replaces it once), so the slide itself holds
// no object. A deck without a logo has no logo page: frame-build.ts leaves it out, never an empty page.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { LAYOUT_NAMES, layoutOf, TALL_LOGO_IDS, type Logo } from '../chrome.ts';
import { inchBox, type Box } from '../units.ts';
import { inches, logoOnWhite, PLACEHOLDER_NAMES } from './placeholder-chrome.ts';

export const C56_ID = 'C-56';
export const C56_TITLE = 'Logo page';

/** The room of the logo, in inches: 5.8 wide and 1.6 high, its centre the slide's; `logoTall`: 7 wide, for a logo whose tagline
    runs past its word (TALL_LOGO_IDS; CR-0081), so that the word stands no smaller than it did. */
export const C56_LAYOUT = {
  logo: inches((13.3334 - 5.8) / 2, (7.5 - 1.6) / 2, 5.8, 1.6),
  logoTall: inches((13.3334 - 7) / 2, (7.5 - 1.6) / 2, 7, 1.6),
} as const;

/** The largest box of the logo's shape in its room, centred in it. */
export function centredLogo(logo: { widthPx: number; heightPx: number; id?: string }, room: Box = logo.id !== undefined && TALL_LOGO_IDS.has(logo.id) ? C56_LAYOUT.logoTall : C56_LAYOUT.logo): Box {
  if (!(logo.widthPx > 0) || !(logo.heightPx > 0)) throw new RangeError('logo size must be positive');
  const k = Math.min(room.w / logo.widthPx, room.h / logo.heightPx);
  const [w, h] = [logo.widthPx * k, logo.heightPx * k];
  return { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2, w, h };
}

export function renderC56(pptx: PptxPresentation, opts: { logo: Logo }): void {
  const layout = layoutOf(pptx, LAYOUT_NAMES.logoPage, opts.logo, () => [
    { image: { data: logoOnWhite(opts.logo), ...inchBox(centredLogo(opts.logo)), altText: 'Logo', objectName: PLACEHOLDER_NAMES.logo } },
  ]);
  pptx.addSlide({ masterName: layout });
}
