// W-187 item 3 (D214; the owner's rule of 17 Dec 2026: the same analysis as the live page): the live deck's insight lines
// (index.html 08_exporters buildPPTX, INS), ported rule by rule from the NEW build's own figures. Every number in a sentence
// is a figure's display text exactly as its table prints it (with its marker); every test against a threshold reads the
// figure's own value; nothing is computed a second time. One sentence for the slide and for the screen block under its
// table. No long dash (D-029). In a Review Only review (mode 'RO') a sentence that proposes an action is cut back to its
// fact (the live deck has no such mode).
//
// The live rules and what differs, by slide:
//   - asset (C-08, section 2): equity share = the asset-class slices whose name says "equity"; at 85 or more "aggressive",
//     60 or more "growth-oriented", 40 or more "balanced", else "conservative"; then every slice "<share> <class>"; then the
//     market-cap mix of the equity looked through (the family's) when there is one. A class name is lower-cased only when
//     it is one capitalised word ("Equity" -> "equity"; "REITs/InvITs" stays): live lower-cases every name.
//   - amc (C-11, section 2's fund houses): only where the cap is tested (the family, OD-1); live has one family book only.
//     The clause "the named houses cover x% of the mutual-fund book" is left out: no figure of the new build gives it.
//     "Trimming toward the cap reduces house-level concentration." proposes an action: cut in Review Only.
//   - equity (C-15, section 4): the largest RANKED sector (the engine's sectorTop3, which never ranks catch-all lines, the
//     owner's ruling of 4 Dec 2026; live takes the first sector line) and the engine's top-10 company share ("top-10 stocks"
//     in live; "the top N" when fewer than ten are ranked).
//   - overlap (C-17, section 4): the highest pair among the funds in the matrix (the funds ticked in section 4; live: every
//     eligible fund), the first such pair in matrix order on a tie (as live). "Consolidating highly-overlapping schemes
//     reduces duplication." proposes an action: cut in Review Only.
//   - live builds no insight for debt analytics (C-16), the post-rebalancing analytics, or performance (its `perf` line is
//     built but never printed): none here either.

import type { OverviewVM } from './overview-vm.ts';
import type { AmcVM, OverlapVM } from './overlap-vm.ts';
import type { EquityVM } from './lookthrough-vm.ts';
import type { AmcConcentration } from '../model/lookthrough.ts';
import type { CellDisplay } from './format.ts';
import { MISSING_MARKER, PARTIAL_MARKER, STALE_MARKER } from '../config/formats.ts';

/** The label printed before the sentence (live's "INSIGHT", gold bold on the slide). */
export const INSIGHT_LABEL = 'INSIGHT';

export type InsightMode = 'RO' | 'RB';

/** A figure's text as its table prints it, its marker in brackets ("18.15% (p)": the table prints it raised, and its note
 * explains it), or null when it is a dash (a sentence never quotes a missing figure). */
function shown(d: CellDisplay): string | null {
  if (d.text === MISSING_MARKER || d.text === '') return null;
  return d.marker ? `${d.text} (${d.marker})` : d.text;
}

/** What a marker means, in words, for a clause whose figures the slide's tables do not print (C-08's market-cap mix). */
function markerWords(markers: ReadonlySet<string>): string {
  const w = [...markers].map((m) => (m === PARTIAL_MARKER ? 'partial coverage' : m === STALE_MARKER ? 'stale data' : m));
  return w.length === 0 ? '' : ` (${w.join(', ')})`;
}

function className(name: string): string {
  return /^[A-Z][a-z]+$/.test(name) ? name.toLowerCase() : name;
}

/** Live's thresholds (index.html INS.asset): the equity share in percent of total market value. */
export const PROFILE_BANDS: ReadonlyArray<{ min: number; word: string }> = [
  { min: 85, word: 'aggressive' }, { min: 60, word: 'growth-oriented' }, { min: 40, word: 'balanced' }, { min: -Infinity, word: 'conservative' },
];

/** The market-cap class as live names it in the sentence ("Large Cap" -> "Large"). */
function capName(label: string): string {
  return label.replace(/ Cap$/, '');
}

/** C-08 and section 2's allocation: the risk profile and the asset mix, with the market-cap mix of the equity looked through. */
export function assetInsight(overview: Pick<OverviewVM, 'charts'>, equity: Pick<EquityVM, 'marketCap'> | null): string | null {
  const slices = overview.charts.asset.slices;
  if (slices.length === 0 || slices.some((s) => s.pct.value.kind !== 'value' || shown(s.pct.display) === null)) return null;
  let eq = 0;
  for (const s of slices) if (/equity/i.test(s.category) && s.pct.value.kind === 'value') eq += s.pct.value.v;
  const word = (PROFILE_BANDS.find((b) => eq >= b.min) as { word: string }).word;
  const mix = slices.map((s) => `${shown(s.pct.display)} ${className(s.category)}`).join(', ');
  let out = `The portfolio reflects ${word === 'aggressive' ? 'an' : 'a'} ${word} risk profile, with ${mix}.`;
  const caps = equity ? equity.marketCap.rows.filter((r) => shown(r.pct.display) !== null) : [];
  if (caps.length > 0 && caps.length === (equity?.marketCap.rows.length ?? 0)) {
    // The look-through's figures are not in C-08's table, so their markers are said in words, once, not beside each figure.
    const marks = new Set(caps.flatMap((r) => (r.pct.display.marker ? [r.pct.display.marker] : [])));
    out += ` Market-cap mix${markerWords(marks)}: ${caps.map((r) => `${capName(r.label)} ${r.pct.display.text}`).join(', ')}.`;
  }
  return out;
}

/** C-11 and section 2's fund houses: live INS.amc, rule by rule, where the cap is tested. */
export function amcInsight(amc: Pick<AmcConcentration, 'notGiven' | 'capPct'>, vm: AmcVM, mode: InsightMode): string | null {
  if (!vm.cap.tested || vm.cap.text === null || vm.breachNames === null) return null;
  const cap = vm.cap.text;
  const houses = vm.rows.filter((r) => r.kind === 'house');
  const ngRow = vm.rows.find((r) => r.kind === 'not-given') ?? null;
  const ng = ngRow && amc.notGiven ? ngRow : null;
  const ngN = ng ? (ng.holdingCount === 1 ? '1 holding' : `${ng.holdingCount} holdings`) : '';
  const ngPct = ng ? shown(ng.pct.display) : null;
  if ((ng && ngPct === null) || houses.some((h) => shown(h.pct.display) === null)) return null;
  const above = houses.filter((h) => h.capStatus === 'above');
  if (above.length > 0) {
    const names = above.map((h) => `${h.name} (${shown(h.pct.display)})`).join(', ');
    return `${names} ${above.length > 1 ? 'breach' : 'breaches'} the ${cap} per-AMC cap.`
      + (mode === 'RB' ? ' Trimming toward the cap reduces house-level concentration.' : '')
      + (ng ? ` AMC not given: ${ngPct} of the mutual-fund book (${ngN}) has no AMC in the base file.` : '');
  }
  const mx = houses[0] ?? null;
  if (!ng) return mx ? `AMC exposure is well diversified. The largest fund house is ${mx.name} at ${shown(mx.pct.display)}, within the ${cap} per-AMC cap.` : null;
  if (!mx) {
    return `${ng.holdingCount > 1 ? `None of the ${ng.holdingCount} mutual-fund holdings has an AMC` : 'The only mutual-fund holding has no AMC'} in the base file (AMC not given, ${ngPct} of the mutual-fund book), so concentration by fund house cannot be assessed.`;
  }
  if (amc.notGiven?.capSafe === true) {
    return `AMC exposure is well diversified. The largest fund house is ${mx.name} at ${shown(mx.pct.display)}, within the ${cap} per-AMC cap even if it held all ${ngPct} of the mutual-fund book that has no AMC in the base file (${ngN}).`;
  }
  return `The largest named fund house is ${mx.name} at ${shown(mx.pct.display)}, within the ${cap} per-AMC cap. AMC not given: ${ngPct} (${ngN}) has no AMC in the base file, so diversification across fund houses cannot be confirmed.`;
}

/** C-15 and section 4's equity: the largest ranked sector and the top-10 company share (live INS.equity). `firstSector` is
 * the engine's largest ranked sector key (ScopeLookthrough equity.sectorTop3.keys[0]), null when none is ranked. */
export function equityInsight(vm: Pick<EquityVM, 'sectors' | 'topTen'>, firstSector: string | null): string | null {
  const row = firstSector === null ? null : vm.sectors.rows.find((r) => r.key === `lt.equity.sectors.${firstSector}`) ?? null;
  const sector = row && shown(row.pct.display) !== null ? `${row.label} is the largest sector at ${shown(row.pct.display)} of equity; ` : '';
  const top = vm.topTen.count > 0 ? shown(vm.topTen.figure.display) : null;
  if (top === null) return sector === '' ? null : `${sector.slice(0, -2)}.`;
  const lead = vm.topTen.count >= 10 ? 'the top 10 stocks' : vm.topTen.count === 1 ? 'the one stock ranked' : `the top ${vm.topTen.count} stocks`;
  const s = `${sector}${lead} account${vm.topTen.count === 1 ? 's' : ''} for ${top} of the equity sleeve.`;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** C-17 and section 4's overlap: the highest pair of the matrix (live INS.overlap). */
export function overlapInsight(vm: Pick<OverlapVM, 'matrix' | 'funds' | 'unavailable'>, mode: InsightMode): string | null {
  if (vm.unavailable !== null || vm.matrix.fundIndexes.length < 2) return null;
  let best: { v: number; text: string; r: number; c: number } | null = null;
  vm.matrix.cells.forEach((row, r) => row.forEach((cell, c) => {
    if (c <= r || cell.kind !== 'pair' || !cell.figure || cell.figure.value.kind !== 'value') return;
    const t = shown(cell.figure.display);
    if (t !== null && cell.figure.value.v > (best?.v ?? 0)) best = { v: cell.figure.value.v, text: t, r, c };
  }));
  const b = best as { v: number; text: string; r: number; c: number } | null;
  if (b === null) return 'No fund pair shows material overlap.';
  const label = (i: number): string => vm.funds.find((f) => f.index === vm.matrix.fundIndexes[i])?.label ?? '';
  return `Highest overlap: ${label(b.r)} and ${label(b.c)} at ${b.text}.` + (mode === 'RB' ? ' Consolidating highly-overlapping schemes reduces duplication.' : '');
}
