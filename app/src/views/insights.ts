// W-187 item 3 (D214; the owner's rule of 17 Dec 2026: the same analysis as the live page): the live deck's insight lines
// (index.html 08_exporters buildPPTX, INS), ported rule by rule from the NEW build's own figures. Every number in a sentence
// is a figure's display text exactly as its table prints it (with its marker); every test against a threshold reads the
// figure's own value; nothing is computed a second time. One sentence for the slide and for the screen block under its
// table. No long dash (D-029). In a Review Only review (mode 'RO') a sentence that proposes an action is cut back to its
// fact (the live deck has no such mode).
//
// The live rules and what differs, by slide:
//   - asset (C-08, section 2): the class the portfolio leans on (half of the value or more) or that none does, the other classes,
//     the risk profile only when the analyst chose one (CR-0037), then the market-cap mix of the equity looked through.
//   - amc (C-11, section 2's fund houses): only where the cap is tested (the family, OD-1). What new money could do about a
//     house above the cap proposes an action: cut in Review Only.
//   - equity (C-15, section 4): the largest RANKED sector (the engine's sectorTop3, which never ranks catch-all lines, the
//     owner's ruling of 4 Dec 2026; live takes the first sector line) and the engine's top-10 company share.
//   - overlap (C-17, section 4): the highest pair among the funds in the matrix (the funds ticked in section 4; live: every
//     eligible fund), the first such pair in matrix order on a tie (as live); from half of the holdings, what keeping one of the
//     two would cost, cut in Review Only.
// CR-0041: the words are the owner's commentary standard, no longer live's (the finding first, then what follows from it); the
// rules, the figures and their order of choice are live's.
//   - live builds no insight for debt analytics (C-16), the post-rebalancing analytics, or performance (its `perf` line is
//     built but never printed): none here either.

import type { OverviewVM } from './overview-vm.ts';
import type { AmcVM, OverlapVM } from './overlap-vm.ts';
import type { EquityVM } from './lookthrough-vm.ts';
import type { AmcConcentration } from '../model/lookthrough.ts';
import type { CellDisplay } from './format.ts';
import { MISSING_MARKER, PARTIAL_MARKER, STALE_MARKER } from '../config/formats.ts';
import { ASSET_LABEL } from '../model/review.ts';
import { withMark } from './note-mark.ts';

/** The label printed before the sentence (live's "INSIGHT", gold bold on the slide). */
export const INSIGHT_LABEL = 'INSIGHT';

export type InsightMode = 'RO' | 'RB';

/** A figure's text as its table prints it, with the mark of its note ("18.15%*", which the table's note explains), or null when it is a dash (a sentence never quotes a missing figure). */
function shown(d: CellDisplay): string | null {
  if (d.text === MISSING_MARKER || d.text === '') return null;
  return withMark(d.text, d.marker);
}

/** What a marker means, in words, for a clause whose figures the slide's tables do not print (C-08's market-cap mix). */
function markerWords(markers: ReadonlySet<string>): string {
  const w = [...markers].map((m) => (m === PARTIAL_MARKER ? 'partial coverage' : m === STALE_MARKER ? 'stale data' : m));
  return w.length === 0 ? '' : ` (${w.join(', ')})`;
}

/** CR-0068: what is not classified is no class: a sentence calls it a part of the portfolio. */
export const NOT_A_CLASS = 'the part not classified';

/** The class inside a sentence. */
export function className(name: string): string {
  if (name === ASSET_LABEL.Unknown) return NOT_A_CLASS;
  return /^[A-Z][a-z]+$/.test(name) ? name.toLowerCase() : name;
}

/** The market-cap class in the sentence ("Large Cap" -> "large caps"). */
function capName(label: string): string {
  return label.replace(/ Cap$/, ' caps').toLowerCase();
}
/** CR-0076: the line of the arbitrage funds' cash in the market caps and the sectors (engine/lookthrough/block.ts): a part of the equity
 * look-through, the last line of the table, and no size or sector, so no sentence ranks it. */
export const isArbitrageCashRow = (r: { key?: string }): boolean => r.key?.endsWith('.beside:cash') === true;

/** "a, b and c". */
const list = (xs: readonly string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const num = (f: { value: { kind: string; v?: unknown } }): number => (f.value.kind === 'value' ? (f.value.v as number) : 0);
/** An asset class at or above this share is the one the portfolio leans on; a pair of funds at or above it is nearly one fund. */
const HALF = 50;

/** C-08 and section 2's allocation: the asset mix, with the market-cap mix of the equity looked through. `profile`: the risk profile
 * the analyst chose for the review; null: the sentence names none (CR-0037: a profile is never read off the equity share). */
export function assetInsight(overview: Pick<OverviewVM, 'charts'>, equity: Pick<EquityVM, 'marketCap'> | null, profile: string | null): string | null {
  const slices = overview.charts.asset.slices;
  if (slices.length === 0 || slices.some((s) => s.pct.value.kind !== 'value' || shown(s.pct.display) === null)) return null;
  const ranked = [...slices].sort((a, b) => num(b.pct) - num(a.pct));
  const mix = (of: typeof ranked): string => list(of.map((s, i) => `${className(s.category)} ${i === 0 ? 'is ' : ''}${shown(s.pct.display)}`));
  const top = ranked[0]!;
  const against = profile === null ? '' : `Reviewed against the ${profile} risk profile, `;
  const lead = num(top.pct) >= HALF
    ? `${top.category === ASSET_LABEL.Unknown ? `${shown(top.pct.display)} of the portfolio is not classified` : `the portfolio leans on ${className(top.category)}, at ${shown(top.pct.display)} of its value`}${ranked.length > 1 ? `; ${mix(ranked.slice(1))}` : ''}.`
    : `no asset class holds half of the portfolio: ${mix(ranked)}.`;
  let out = against + (against === '' ? lead.charAt(0).toUpperCase() + lead.slice(1) : lead);
  const caps = equity ? equity.marketCap.rows.filter((r) => shown(r.pct.display) !== null) : [];
  if (caps.some((r) => !isArbitrageCashRow(r)) && caps.length === (equity?.marketCap.rows.length ?? 0)) {
    // The look-through's figures are not in C-08's table, so their markers are said in words, once, not beside each figure.
    const marks = new Set(caps.flatMap((r) => (r.pct.display.marker ? [r.pct.display.marker] : [])));
    out += ` Within the equity${markerWords(marks)}, ${list(caps.map((r, i) => (isArbitrageCashRow(r) ? `the cash of arbitrage funds ${r.pct.display.text}` : `${capName(r.label)} ${i === 0 ? 'are ' : ''}${r.pct.display.text}`)))}.`;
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
  const one = above.length === 1;
  if (above.length > 0) {
    return `${list(above.map((h) => `${h.name} (${shown(h.pct.display)})`))} ${one ? 'is' : 'are each'} above the ${cap} cap for one fund house.`
      + (mode === 'RB' ? ` New money placed with other houses would bring ${one ? 'it' : 'them'} down without a forced exit.` : '')
      + (ng ? ` A further ${ngPct} of the mutual fund book (${ngN}) names no fund house.` : '');
  }
  const mx = houses[0] ?? null;
  if (!mx) {
    return ng ? `${ng.holdingCount > 1 ? `None of the ${ng.holdingCount} mutual fund holdings names` : 'The only mutual fund holding does not name'} its fund house (${ngPct} of the mutual fund book), so concentration by house cannot be assessed.` : null;
  }
  const safe = `No fund house is above the ${cap} cap. The largest, ${mx.name}, runs ${shown(mx.pct.display)} of the mutual fund book`;
  if (!ng) return `${safe}.`;
  if (amc.notGiven?.capSafe === true) return `${safe}, and would stay inside the cap even with all ${ngPct} of the book that names no house (${ngN}).`;
  return `The largest named fund house, ${mx.name}, runs ${shown(mx.pct.display)} of the mutual fund book, inside the ${cap} cap. The house of a further ${ngPct} (${ngN}) is not known, so the spread across houses cannot be confirmed.`;
}

/** C-15 and section 4's equity: the largest ranked sector and the top-10 company share (live INS.equity). `firstSector` is
 * the engine's largest ranked sector key (ScopeLookthrough equity.sectorTop3.keys[0]), null when none is ranked. CR-0076 (D530): where
 * an arbitrage fund is held both are shares of the shares held, as every finding on them is, and the line says so. */
export function equityInsight(vm: Pick<EquityVM, 'sectors' | 'topTen' | 'shares'>, firstSector: string | null): string | null {
  const e = vm.shares ?? vm, [of, ofIt] = vm.shares ? ['the shares held', 'them'] : ['the equity', 'it'];
  const row = firstSector === null ? null : e.sectors.rows.find((r) => r.key === `lt.equity.sectors.${firstSector}`) ?? null;
  const sector = row && shown(row.pct.display) !== null ? `${row.label} is the largest sector, at ${shown(row.pct.display)} of ${of}` : null;
  const top = e.topTen.count > 0 ? shown(e.topTen.figure.display) : null;
  if (top === null) return sector === null ? null : `${sector}.`;
  const n = e.topTen.count;
  const stocks = n === 1 ? 'the one stock ranked is' : `the ${n >= 10 ? 'ten' : n} largest stocks are`;
  return sector === null ? `${stocks.charAt(0).toUpperCase()}${stocks.slice(1)} ${top} of ${of}.` : `${sector}, and ${stocks} ${top} of ${ofIt}.`;
}

/** The pair of funds of the matrix that share most, with the figure as the matrix prints it; null when no pair shares anything. */
export function highestPair(vm: Pick<OverlapVM, 'matrix' | 'funds'>): { a: string; b: string; text: string; v: number } | null {
  let best: { v: number; text: string; r: number; c: number } | null = null;
  vm.matrix.cells.forEach((row, r) => row.forEach((cell, c) => {
    if (c <= r || cell.kind !== 'pair' || !cell.figure || cell.figure.value.kind !== 'value') return;
    const t = shown(cell.figure.display);
    if (t !== null && cell.figure.value.v > (best?.v ?? 0)) best = { v: cell.figure.value.v, text: t, r, c };
  }));
  const b = best as { v: number; text: string; r: number; c: number } | null;
  const label = (i: number): string => vm.funds.find((f) => f.index === vm.matrix.fundIndexes[i])?.label ?? '';
  return b === null ? null : { a: label(b.r), b: label(b.c), text: b.text, v: b.v };
}

/** C-17 and section 4's overlap: the highest pair of the matrix (live INS.overlap). */
export function overlapInsight(vm: Pick<OverlapVM, 'matrix' | 'funds' | 'unavailable'>, mode: InsightMode): string | null {
  if (vm.unavailable !== null || vm.matrix.fundIndexes.length < 2) return null;
  const b = highestPair(vm);
  if (b === null) return 'No fund pair shows material overlap.';
  return `Highest overlap: ${b.a} and ${b.b} at ${b.text}.` + (mode === 'RB' && b.v >= HALF ? ' Keeping one of the two would lose little variety.' : '');
}
