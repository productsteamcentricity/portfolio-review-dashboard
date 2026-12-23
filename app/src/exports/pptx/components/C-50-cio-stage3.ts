// C-50 to C-53 cio-stage3 (CR-0020 stage 3, W-232): the four stage-3 CIO pages, one slide each (continued on further slides
// when long), placed with the section each concerns: C-50 Economic look-through after Equity analytics (C-15), C-51 Liquidity
// and cash flow after Holdings (C-21), C-52 Discussion points after Portfolio Observations (C-44), C-53 Data and methodology
// at the end of the Annexure. Each is drawn by the stage-2 slide (C-46-cio-reading.ts renderC46) from views/cio-stage3-vm.ts
// s3DeckPage: the ticked sentences under their part labels, the ticked discussion points by their number, the page's chart as
// native shapes, then its tables with the screen's seven columns, paginated, never in a smaller type. A page with nothing
// ticked makes no slide. Nothing is computed or re-worded here; no engine version, rule code, rank or score is printed.

import type { Measure } from '../measure.ts';
import type { ContentRenderer } from '../frame-build.ts';
import type { UploadItem } from '../../upload-marks.ts';
import type { Stage3PageId } from '../../../insights/pages-stage3.ts';
import type { S3DeckPage } from '../../../views/cio-stage3-vm.ts';
import { renderC46 } from './C-46-cio-reading.ts';

/** The slide of each page, and the page of each slide. */
export const C50_IDS: Readonly<Record<Stage3PageId, string>> = { lookthrough: 'C-50', liquidity: 'C-51', points: 'C-52', methodology: 'C-53' };
export const C50_PAGE_OF: Readonly<Record<string, Stage3PageId>> = { 'C-50': 'lookthrough', 'C-51': 'liquidity', 'C-52': 'points', 'C-53': 'methodology' };

/** One of C-50 to C-53 for one scope's page, as a content renderer of the frame builder. */
export function c50Renderer(page: S3DeckPage, scopeLabel: string, asOnText: string | null, measure: Measure, upload?: readonly UploadItem[]): ContentRenderer {
  return (pptx, slide, ctx) => {
    const id = slide.id.split(':')[0]!;
    if (C50_PAGE_OF[id] !== page.id) throw new Error(`the ${C50_IDS[page.id]} renderer cannot draw ${slide.id}`);
    const r = renderC46(pptx, id, page, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, ...(upload ? { upload } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
