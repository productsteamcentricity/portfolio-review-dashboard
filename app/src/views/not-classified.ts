// The "Other, not classified" notice of section 2 (A17, plan M2.2; E-15, KI-051). The view-model of engine/classify/
// review-classes.ts notClassifiedOf: every sentence and every printed figure of the notice, so the component does no arithmetic.
//
// Scope: the family, the same scope and the same denominator (Totals.cmv) as the allocation above it; section 2 has no scope
// picker and the notice says so. The share of each row and the headline are engine figures printed at two decimals. The
// headline is printed from the UNROUNDED sum of the listed values; each row is rounded on its own, so the listed shares can
// differ from the headline by a hundredth in the last place: when they do, a note says so (never a silent mismatch).
// Names from the base file are data: this model returns them as given and the component renders them as text.
// Nothing here moves a holding out of its product line: that is a default awaiting the owner (NC_DEFAULT_NOTE).

import type { DisplayUnit } from '../model/review.ts';
import type { NotClassified, NotClassifiedRow } from '../engine/classify/review-classes.ts';
import { displayMoney, displayPct, displayRounded, plural, unitHeader } from './format.ts';

export const NC_TITLE = 'Other, not classified';
export const NC_SCOPE = 'Scope: the whole family, as in the allocation above (this section has no scope picker).';
/** True today (tested): aggregate/allocation.ts groups by the holding's own product text. */
export const NC_KEEPS = 'Their figures stay in the allocation under the base file\'s own product label.';
export const NC_DEFAULT_NOTE = 'Default awaiting the owner: this notice only reports. Whether a holding that is not classified should leave its product line and show as its own line "Other, not classified" is an owner question; it would change the allocation figures above.';
export const NC_ROUNDING_NOTE = 'Each listed share is rounded on its own, so together they can differ from the headline share by a hundredth of a percent in the last place. The headline is computed from the unrounded sum.';
export const NC_NO_VALUE_NOTE = 'These holdings have no market value: they are listed apart and are in no share.';

export type NotClassifiedRowVM = { key: string; name: string; valueText: string; shareText: string; reason: string; negative: boolean };
export type NotClassifiedVM = {
  headline: string;
  scope: string;
  valueHeader: string;
  shareHeader: string;
  rows: NotClassifiedRowVM[];
  /** Holdings with no market value, listed apart (name and reason only). */
  withoutValue: { key: string; name: string; reason: string }[];
  withoutValueNote: string | null;
  keeps: string;
  roundingNote: string | null;
  defaultNote: string;
};

const hundredths = (pct: number): number => Math.round(displayRounded(pct, 2) * 100);

function rowVM(r: NotClassifiedRow, unit: DisplayUnit): NotClassifiedRowVM {
  const value = displayMoney(r.cmv, unit);
  const share = displayPct(r.sharePct, 2);
  return { key: r.holdingId, name: r.name, valueText: value.text, shareText: share.text, reason: r.reason, negative: value.negative };
}

/** null when no holding is not classified (the notice is then not shown at all). */
export function buildNotClassifiedVM(nc: NotClassified, unit: DisplayUnit): NotClassifiedVM | null {
  if (nc.count === 0) return null;
  const what = plural(nc.count, 'holding', 'holdings');
  let headline: string;
  if (nc.sharePct.kind === 'value') headline = `${what} (${displayPct(nc.sharePct, 2).text} of the portfolio) could not be classified`;
  else if (nc.rows.length === 0) headline = `${what} could not be classified; none has a market value`;
  else headline = `${what} could not be classified (the share of the portfolio is not available: ${nc.sharePct.reason})`;
  const rows = nc.rows.map((r) => rowVM(r, unit));
  let roundingNote: string | null = null;
  if (nc.sharePct.kind === 'value' && nc.rows.every((r) => r.sharePct.kind === 'value')) {
    const listed = nc.rows.reduce((s, r) => s + (r.sharePct.kind === 'value' ? hundredths(r.sharePct.v) : 0), 0);
    if (listed !== hundredths(nc.sharePct.v)) roundingNote = NC_ROUNDING_NOTE;
  }
  return {
    headline,
    scope: NC_SCOPE,
    valueHeader: `Market value ${unitHeader(unit)}`,
    shareHeader: 'Share of portfolio',
    rows,
    withoutValue: nc.withoutValue.map((r) => ({ key: r.holdingId, name: r.name, reason: r.reason })),
    withoutValueNote: nc.withoutValue.length > 0 ? NC_NO_VALUE_NOTE : null,
    keeps: NC_KEEPS,
    roundingNote,
    defaultNote: NC_DEFAULT_NOTE,
  };
}
