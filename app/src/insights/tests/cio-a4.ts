// CIO-A4 (rule bank DIV-11): sub-scale positions. A line (a fund, or a holding that is no fund) is sub-scale when it is
// under D-030's small-position floor (1.5% of the book) or under the ticket floor in rupees (a default awaiting the owner,
// which makes the result depend on the size of the book), and it is not the only line of its role (category, else asset
// class). Relevant when the sub-scale lines together hold at least 3% of the book. Could mislead: a deliberate satellite
// (gold, overseas, a fund of funds) is not clutter: it is listed apart and not counted.

import type { CioTest } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import { D030, INSIGHT_DEFAULTS } from '../defaults.ts';
import { bookOf, clean, derived, holdingRow, linesOf, subScale } from '../shared.ts';

export type A4Figures = {
  lines: number; linesCr: number; shareOfBook: number;
  /** The floors applied: D-030's share and the ticket in Crore. */
  floorPct: number; ticketFloorCr: number;
  /** Satellites under the floors, not counted. */
  satellites: number; satellitesCr: number;
};

export const CIO_A4: CioTest = {
  id: 'CIO-A4', version: 1, section: 'construction', family: 'same-job',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const { small, satellites } = subScale(linesOf(facts), book.cr);
    const cr = clean(small.reduce((t, l) => t + l.valueCr, 0));
    const share = cr / book.cr;
    if (small.length === 0 || share < INSIGHT_DEFAULTS.a4MinTotalShare) {
      return { kind: 'silent', reason: `sub-scale lines hold ${clean(share)} of the book, under ${INSIGHT_DEFAULTS.a4MinTotalShare}` };
    }
    const satCr = clean(satellites.reduce((t, l) => t + l.valueCr, 0));
    const cls = evidenceClassOf({ coverage: 1, asOfs: [facts.asOf], reviewAsOf: facts.asOf });
    const figures: A4Figures = {
      lines: small.length, linesCr: cr, shareOfBook: clean(share), floorPct: D030.smallPositionPct, ticketFloorCr: INSIGHT_DEFAULTS.a4TicketFloorCr,
      satellites: satellites.length, satellitesCr: satCr,
    };
    return {
      kind: 'findings', findings: [{
        subjects: small.map((l) => l.key), affectedValueCr: cr, affectedShare: clean(share), severity: 'watch', material: true,
        evidenceClass: cls.cls, classWhy: cls.why, coverage: 1, figures,
        evidence: [derived(facts, 'a4.lines', small.length, 'count'), derived(facts, 'a4.linesCr', cr, 'cr'), derived(facts, 'a4.shareOfBook', share * 100, 'pct')],
        rows: { funds: [], pairs: [], companies: [], holdings: small.flatMap((l) => l.holdings.map((h) => holdingRow(h, book.cr))) },
        guards: satellites.length > 0 ? [{ code: 'satellite-not-clutter', subjects: satellites.map((l) => l.key), effect: 'excluded' }] : [],
      }],
    };
  },
};
