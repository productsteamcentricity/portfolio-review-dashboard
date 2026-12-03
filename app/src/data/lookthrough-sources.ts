// The look-through's reference data from the page's blocks (plan M4b, piece V3; contract I-33; architecture §17.2): the four
// analytics blocks, the vendor's negative rows of the hybrid schemes, the rating map and the as-on dates VINTAGE records.
// Only EQUITY_ANALYTICS has a recorded date; HYBRID_ANALYTICS, DEBT_ANALYTICS and STOCK_INFO record none, and each keeps its
// own missing date (never the equity block's). An uploaded MF Monitor stands in for MF_PERF (the yield, the duration and the
// gold and silver sheets), as it does for the matcher.
// It reads the page through data/refdata.ts, so it is not a pure layer; the engine gets the result as an argument.

import type { LookthroughBlockName, LookthroughSources } from '../engine/lookthrough/provider.ts';
import type { MonitorBlocks } from '../ingest/load-monitor.ts';
import type { RatingMap } from '../engine/lookthrough/ratings.ts';
import { parseRatingMap } from '../engine/lookthrough/ratings.ts';
import { asOnOf, blockId, domBlockText, readBlock, type BlockText } from './refdata.ts';

const DATED: readonly LookthroughBlockName[] = ['EQUITY_ANALYTICS', 'HYBRID_ANALYTICS', 'DEBT_ANALYTICS', 'STOCK_INFO'];

/** The look-through's sources; null when the page carries none of the analytics blocks (no look-through at all). */
export function lookthroughSourcesFrom(overrides: MonitorBlocks = {}, text: BlockText = domBlockText): LookthroughSources | null {
  const E = readBlock('EQUITY_ANALYTICS', text);
  const H = readBlock('HYBRID_ANALYTICS', text);
  const D = readBlock('DEBT_ANALYTICS', text);
  if (E === null && H === null && D === null) return null;
  const asOn: LookthroughSources['asOn'] = {};
  for (const name of DATED) asOn[name] = asOnOf(name, text);
  return {
    EQUITY_ANALYTICS: E, HYBRID_ANALYTICS: H, DEBT_ANALYTICS: D, STOCK_INFO: readBlock('STOCK_INFO', text),
    STOCK_RET: readBlock('STOCK_RET', text), MF_PERF: overrides.MF_PERF ?? readBlock('MF_PERF', text),
    HYBRID_ROWS: readBlock('HYBRID_ROWS', text), asOn,
  };
}

/** The rating map (data/owner/rating-map.json); null when the page has none or it is refused (a wrong place is worse than none). */
export function ratingMapFrom(text: BlockText = domBlockText): RatingMap | null {
  const r = ratingMapOrReason(text);
  return 'map' in r ? r.map : null;
}

/** W-29b (review F4): the rating map for the wiring; a missing or refused map throws with its reason, which the store keeps
 * and section 4 prints ("could not be computed: ..."), never "this page carries no look-through data". */
export function ratingMapForLookthrough(text: BlockText = domBlockText): RatingMap {
  const r = ratingMapOrReason(text);
  if ('map' in r) return r.map;
  throw new Error(r.reason);
}

/** W-29b (review F4): the rating map, or what happened to it in words for the screen: absent from the page, unreadable, or
 * refused with the reason of the check (engine/lookthrough/ratings.ts parseRatingMap). */
export function ratingMapOrReason(text: BlockText = domBlockText): { map: RatingMap } | { reason: string } {
  const raw = readBlock('RATING_MAP', text);
  if (raw === null) {
    return { reason: text(blockId('RATING_MAP')) === null ? 'this page carries no rating map, which the look-through needs'
      : 'the rating map on this page is not readable data, and the look-through needs it' };
  }
  try {
    return { map: parseRatingMap(raw) };
  } catch (err) {
    return { reason: `the rating map on this page was refused (${err instanceof Error ? err.message : String(err)}), and the look-through needs it` };
  }
}
