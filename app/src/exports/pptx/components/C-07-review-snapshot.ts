// CR-0041: no deck draws this any more (C-07-snapshot.ts does); its helpers are still tested. To be removed with batch 7.
//
// C-07 review-snapshot, Review Only variant (deck-design-system.md §4 row C-07, §3 "Verdict banner"; architecture §11; rule
// bank §4 item 9; deck A slide 4 geometry; plan piece A35, M5): exactly one a deck, Review Only mode only (the With
// Rebalancing variant is not built; deck-picker-vm.ts says so). From the top:
//   - the banner: the asset-allocation insight (views/insights.ts assetInsight, the sentence C-08 carries) when the builder gives
//     one that fits; else it says that no verdict is written; never a sentence of this module's own about the portfolio;
//   - the facts strip (architecture §11, F1 to F11), two rows of tiles: each fact a view-model's figure for THIS scope as the
//     screen prints it (its display string, marker and notes); a fact no view-model gives is the dash with a TRUE reason on the
//     slide ("not shown on this slide yet", or why the scope has none) (W-66b B1);
//   - "What is working": up to 4 cards (observations/snapshot.ts reviewOnlySnapshotSlots `working`); the positives beyond are
//     counted on the slide (W-66b B6);
//   - "What needs attention": up to 6 rows that always cover the three families (concentration, overlap, fund quality): the
//     slots' `attention` in the composition's order, and for each family not among them a row of its own: its first fired
//     observation shown (a pointer line when that card is under "What is working", W-66b B6), else its status, which leads with
//     what the app did, in the deck's plain words (W-115a1: deck-reasons.ts; no rule id, status in capitals or engine key, the
//     Moderator's decisions D102, D103, D106, D109), and says "no finding on the data supplied" only when every built rule of
//     it was evaluated; rules of the family not built are counted (W-66b B5).
// Each card carries its data quality line in the deck's form (W-115a1: deck-reasons.ts deckDataQuality; nothing when OK). A card's text follows C-13's
// rule (deckTextOf). W-104a: an attention row too long for the one C-07 is cut at a part end (a generated row: its whole
// labelled parts, in c07Parts' order, a part not ending a sentence joined with the next; an analyst-edited row: its whole
// sentences, split only at an accepted sentence end, c07EditedUnits), never inside a sentence, and says it continues on
// the Observations slide (W-66b C-F1); when even each row's first unit does not fit, a row becomes its family's title
// with that note (the Moderator's default; the title by his decision D30 of 10 Dec 2026). W-104b, the owner's ruling 23 of
// 10 Dec 2026, "Shorten the list (Recommended)": before a lagging-funds row (PERF-06's switch-review sentence) becomes its
// family's title, it prints that sentence with as many fund names as fit, then "and N other funds" and the rest of his
// sentence unchanged (c07ShortenedSwitchText). A "What is working" text can still be cut at a word end (a
// follow-up). DIV-03 prints its Evidence first (the owner's ruling 25 of 10 Dec 2026); the continuation notes, the banner
// and the status rows carry no working mark (the owner's ruling 24 of 10 Dec 2026). The deck is refused only when no
// layout exists.
// Every figure is the view-model's; the only arithmetic is the layout. Observation modules read: views/observations-vm.ts
// (the card's display fields), observations/snapshot.ts (the slots), the composition's shown and suppressed observations'
// id, ruleId, severity, text presence and suppressedReason; and, for ruling 23 only (TC-8 amendment 2), one PERF-06
// finding's evidence items (its fund names, c07SwitchFunds), never parsed from the printed sentence; never its fills.

import type { Figure, OverviewVM } from '../../../views/overview-vm.ts';
import type { CellDisplay } from '../../../views/format.ts';
import type { EquityVM } from '../../../views/lookthrough-vm.ts';
import type { AmcVM, OverlapVM } from '../../../views/overlap-vm.ts';
import { deckCapSentence } from '../../../views/amc.ts';
import type { HoldingsClientVM } from '../../../views/holdings.ts';
import type { ObservationCard, ObservationsVM } from '../../../views/observations-vm.ts';
import type { Composition } from '../../../observations/compose.ts';
import { reviewOnlySnapshotSlots, SNAPSHOT_ATTENTION_MAX, SNAPSHOT_FAMILIES, type SnapshotFamily } from '../../../observations/snapshot.ts';
import { MISSING_MARKER } from '../../../config/formats.ts';
import { INSIGHT_LABEL } from '../../../views/insights.ts';
import type { PptxPresentation, PptxSlide, PptxTextRun } from '../pptxgen-types.ts';
import { SHAPE } from '../pptxgen-types.ts';
import { chromeSlide, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { displayRuns, insightBox, insightHeight, KPI, kpiGeometry, sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, displayText, markerNotes, noteBoxHeight, statusSentences, xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeLevel, placeNotes, sentence } from './C-15-analytics-equity.ts';
import { byHolding, fundHoldings, uploadLevels, uploadPageDetails, vmUploadItems, type UploadDetail, type UploadItem, type UploadLevel } from '../../upload-marks.ts';
import { APPROVED_ADVICE_EXCEPTIONS, WORDING_AWAITING_OWNER } from '../../../observations/compose.ts';
import { fillTemplate } from '../../../observations/framework.ts';
import type { Observation } from '../../../model/observation.ts';
import { PERF_06_SWITCH_READINGS, PERF_06_SWITCH_TEXT, PERF_TENORS } from '../../../observations/rules/perf-06.ts';
import { fmtPct, nameList } from '../../../observations/rules/shared.ts';
import { OBSERVATION_THRESHOLDS } from '../../../observations/thresholds.ts';
import { comparedFunds, selectOverlap } from '../../../engine/overlap.ts';
import type { OverlapResult } from '../../../model/lookthrough.ts';
import { C13_TITLE, deckTextOf, endsSentence, hasWithheld, observationLead, SENTENCE_ABBREVIATIONS, sentenceUnits, type SetAside } from './C-13-observations-narrative.ts';
import {
  couldNotBeAssessed, couldNotBeAssessedCounted, type DirectDateGap, deckDataQuality, deckLeftOutReason, deckLeftOutSentence, deckSetAsideSentences, deckWithheldSentence, didNotFire, hiddenRow,
  leftOutRow, noFindingRow, noTestOfKindRow, noteSentence, otherDidNotFire, outcomeNoteOf, runOnFamilyOnly, R_NO_EQUITY, SOME_NOT_BUILT, top10PlainReason, TOP10_PLAIN_REASONS, underWorkingRow,
  whereSentence, type SwotWhere,
} from '../deck-reasons.ts';

/** W-115d1a (the Moderator's decisions D150 (M4) and D151 (3) under the owner's delegation of 10 Dec 2026; he can overturn
 * them; ticket items A8, A9 as amended by ticket check 27 amendment 3): the line for the findings the slide has no room for,
 * in one voice ("finding"), no reason given (the old "(six rows at most, each family kept)" was untrue when a row gave way for
 * room), then D140's where-sentence when it is true for all of them. */
export function furtherSentence(n: number, kind: 'positive' | 'attention', where: SwotWhere): string {
  const lead = kind === 'positive'
    ? (n === 1 ? '1 further positive finding is not on this slide.' : `${n} further positive findings are not on this slide.`)
    : (n === 1 ? '1 further finding needing attention is not on this slide.' : `${n} further findings needing attention are not on this slide.`);
  const w = whereSentence(n, where);
  return w === null ? lead : `${lead} ${w}`;
}

export const C07_ID = 'C-07';
/** The slide title (the deck plan's "Review snapshot"): a default awaiting the owner. */
export const C07_TITLE = 'Review Snapshot';
/** Deck A slide 4's banner label. */
export const C07_BANNER_LABEL = 'OUR VIEW';
/** Default awaiting the owner: the banner while no verdict is written (SYN-01 is not built). */
// W-104a: the owner's ruling 24 of 10 Dec 2026, "Remove them now (Recommended)": the working mark is not printed on a slide.
// W-115a1 (the Moderator's decision D103, E10, under the owner's delegation of 10 Dec 2026; he can overturn it): no rule id and
// no "this build" on a client slide.
export const C07_NO_VERDICT = 'No overall verdict is written in this review.';
export const C07_WORKING = 'What is working';
export const C07_ATTENTION = 'What needs attention';
/** Default awaiting the owner: the "What is working" area with no positive observation to print. */
// W-115d1b (the Moderator's decisions D122 (10) and D151 (3) under the owner's delegation of 10 Dec 2026; he can overturn them;
// ticket item B10): "finding", one voice on the slide; true also when a positive finding is held back
export const C07_NO_WORKING = 'No positive finding is shown on the data supplied.';
/** W-66b B1: the reason of a fact the deck receives no view-model figure for. */
// W-115d1b (the Moderator's decision D155 under the owner's delegation of 10 Dec 2026; he can overturn it): without "yet"
export const C07_NOT_SHOWN = 'not shown on this slide';
/** Default awaiting the owner: the tile of a fact whose text is in the notes under the cards. */
export const C07_IN_NOTES = 'In the notes below';
export const FAMILY_TITLE: Readonly<Record<SnapshotFamily, string>> = { concentration: 'Concentration', overlap: 'Overlap', 'fund-quality': 'Fund quality' };
/** The words the status row of a family with no fired rule used to carry when no neutral fact line printed. NO LONGER
 * PRINTED (W-107a-fix, decision D76 of the Moderator under the owner's delegation of 10 Dec 2026, he can overturn it); kept
 * so the tests can assert that no row carries them. */
export const NEUTRAL_NOT_BUILT = 'its neutral fact line is not built yet';
/** W-66b C-F1, default awaiting the owner: the end of a card text cut to fit the one C-07 (the working mark removed from
 * the printed text by the owner's ruling 24 of 10 Dec 2026, "Remove them now (Recommended)"). */
export const CONTINUED_C13 = ' (continued on the Observations slide)';
/** W-66c N2: the end of a cut text when the deck has no Observations slide or that slide leaves the card out (ruling 24 as
 * above). W-115d1a (the Moderator's decisions D148 (6) and D151 under the owner's delegation of 10 Dec 2026; he can overturn
 * them; ticket item A7): no pointer to the screen, a section of which the client never sees. */
export const CONTINUED_NOT_IN_DECK = ' (the full text is not in this deck)';
/** The end of a cut text of a card in no group of the observations (not on the Observations slide): W-115d1a (A7), the same
 * words as CONTINUED_NOT_IN_DECK. The row keeps its own rule (it is not shortened, W-104b), chosen by its kind, never by
 * these words. */
export const CONTINUED_S3 = CONTINUED_NOT_IN_DECK;

export const C07_LAYOUT = {
  banner: { x: 13, y: 76, w: 934, h: 36 },
  tiles: { y: 118, rowGap: 2.5, colGap: 2, perRow: 6 },
  labelsY: 222,
  working: { x: 13, w: 300 },
  attention: { x: 323, w: 624 },
  lineHeight: 9.6,
  pad: 4,
  gap: 4,
  /**
   * Text boxes on the slide (§8 item 7; decision D10, the Moderator's decision under the owner's delegation of 10 Dec 2026,
   * he can overturn it): the largest count in the AC-20 test decks (title, footnote, preview marker, notes, verdict, 11 fact
   * values and 11 labels, two section labels, "working none", four attention rows). A deck drawing more fails AC-20.
   */
  textBoxBudget: 34,
} as const;
import type { SizeDeclaration } from '../chrome.ts';
/**
 * The sizes built, declared (decision D9, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can
 * overturn it; no visual change): C-07 is dense. A fact value is kpiValue bold, or dense for a text tile; the attention rows
 * and "working none" are dense; the verdict label is insightLabel and its sentence insightText.
 */
export const C07_SIZES = {
  dense: true,
  roles: {
    'C-07 Fn value': { bold: 'kpiValue', regular: 'dense' },
    'C-07 attention N': 'dense',
    'C-07 working none': 'dense',
    'C-07 verdict text': { bold: 'insightLabel', regular: 'insightText' },
  },
} as const satisfies SizeDeclaration;

// ---------------------------------------------------------------------------------------------------------------
// The facts strip

/** One fact of the strip: a figure's display, or a short text of display strings (F4, F5), or null with its reason. */
export type C07Fact = { id: string; label: string; display: CellDisplay | null; text?: string; why: string | null };
export type C07Facts = {
  facts: C07Fact[]; notes: string[]; displays: CellDisplay[];
  /** W-74b: the upload line (placeNotes Detail: five names, or the count when that does not fit); absent when none is marked. */
  details?: UploadDetail[];
};

/** The view-models the deck has for the scope (screen-deck.ts builds each as the screen does). */
export type C07Sources = {
  overview: OverviewVM;
  scope: 'family' | 'client' | 'advisor';
  /** The client's holdings sheet (its grand total row), for a client scope. */
  client?: HoldingsClientVM | null;
  equity?: EquityVM | null;
  amc?: AmcVM | null;
  overlap?: OverlapVM | null;
  /** W-66c N3: why there is no overlap view-model for the strip (the caller knows: the scope's overlap, or the ticks). */
  overlapWhy?: string | null;
  /** W-74: the funds of the scope's overlap read from an uploaded statement, by the engine's fund index. */
  overlapUploaded?: ReadonlyMap<number, UploadItem>;
  /** W-107a (F10, the share of pairs at or above the high-overlap threshold): c07OverlapHigh of the scope's overlap. */
  overlapHigh?: C07OverlapHigh | null;
  /** W-115d1a (the Moderator's decision D151 (1) under the owner's delegation of 10 Dec 2026; he can overturn it; ticket check
   * 27 amendment 1): the sentence naming the scope's mutual-fund holdings of negative market value (deck-reasons.ts
   * negativeMfSentence, from the engine's own list of funds left out of the fund-house figures); printed after the F9 note.
   * It never changes F9 or any figure. */
  negativeMf?: string | null;
  /** W-115d1b (ticket check 27 amendment 4): the number of sectors the engine ranks for the scope (model/lookthrough.ts
   * sectorTop3.n); absent = not known, then the line keeps "the top three sectors". */
  sectorsRanked?: number;
};

/** W-107a, CR-0036: the pairs of the funds compared (engine/overlap.ts comparedFunds) that have a figure (`total`) and those at or above the approved high-overlap
 * threshold (`high`, observations/thresholds.json overlap_pair_high_pct, D-030; never the analyst's threshold). */
export type C07OverlapHigh = { high: number; total: number; thresholdText: string };
export function c07OverlapHigh(result: OverlapResult): C07OverlapHigh {
  const selected = comparedFunds(result);
  const t = OBSERVATION_THRESHOLDS.values.overlap_pair_high_pct;
  // selectOverlap counts a pair only when it has a figure; a pair reading 35.00 is at 35 (the engine's figures are rounded)
  return { high: selectOverlap(result, { selected, thresholdPct: t }).pairs.length, total: selectOverlap(result, { selected, thresholdPct: 0 }).pairs.length, thresholdText: fmtPct(t) };
}
/** W-107a: the share sentence in the rule bank's words (§6, DIV-04 evidence: "{pairs_high} of the {pairs_total} pairs share
 * {pair_high_pct} or more."); for one pair "0 of the 1 pair shares 35.00% or more." (the singular is the Moderator's grammar
 * default, ticket check 8 W-107 amendment 1). Null when no pair has a figure. */
export function c07OverlapShareSentence(x: C07OverlapHigh): string | null {
  if (x.total <= 0) return null;
  // W-107a-fix (decision D79 of the Moderator under the owner's delegation of 10 Dec 2026, he can overturn it): the singular
  // verb when exactly 1 of N pairs is at or above it ("1 of the 6 pairs shares ..."); 0 and 2 or more keep "share"
  return x.total === 1 ? `${x.high} of the 1 pair shares ${x.thresholdText} or more.` : `${x.high} of the ${x.total} pairs ${x.high === 1 ? 'shares' : 'share'} ${x.thresholdText} or more.`;
}

/** W-107b (decision D4, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it), worded by the
 * Moderator's decision D113 (same delegation, he can overturn it; after the financial review V-138b F1, F3): the note names
 * COMPANIES (on this slide "holdings" are the client's funds) and its base, the gross equity looked through. */
export const C07_TOP10_BASE = 'of the gross equity looked through';
export const C07_TOP10_NOT_AVAILABLE = 'The share of the 10 largest companies is not available';
export const C07_TOP10_ONE = 'The share of the largest companies is not shown: fewer than two companies are ranked.';
/** W-107b fix 2 (decision D112 of the Moderator under the same delegation, he can overturn it; reviews V-138a F1, V-138b F2):
 * a mark is never detected by words. The slide prints the engine's reason for a missing figure ONLY when that reason is on this
 * allow-list of reasons known to be plain, compared by exact equality: today the engine's own "no company listed" reason. Every
 * other reason (a working mark, a ruling, the engine's method, a company name, a reason added later) gives the bare sentence. */
// W-115a1: ONE allow-list for the deck (D112): this is deck-reasons.ts's row for the top-10 path, not a second list.
export const C07_TOP10_PLAIN_REASONS: readonly string[] = TOP10_PLAIN_REASONS;
/** W-107b: the note of the top 10 company share (the engine's equity.ts `top10`, through EquityVM.topTen). The count is the
 * engine's (`top10.n`, CON-04's top_n). Partial coverage is the figure's p mark (its display is pushed to `displays`, so the
 * slide's status sentences explain it once) beside the coverage notes the slide already prints; CON-04's coverage clause is not
 * printed (one coverage, one wording). D105 (the Moderator's decision under the same delegation, he can overturn it): (1) no
 * equity looked through (`eq` null): no note, the F5 and F6 dash reason already says so; (3) a missing figure is stated directly,
 * never through "A dash marks ..." or "Why a dash" (no dash is printed for it); never 0. D112: its reason only from the
 * allow-list above; the screen keeps every reason. */
export function c07TopTenNotes(eq: EquityVM | null, printed: readonly string[], display: (d: CellDisplay) => void): string[] {
  if (!eq) return [];
  const t = eq.topTen;
  if (t.figure.value.kind === 'missing') {
    const reason = t.figure.value.reason;
    const plain = C07_TOP10_PLAIN_REASONS.includes(reason) ? top10PlainReason(reason) : null;
    const s = plain !== null ? `${C07_TOP10_NOT_AVAILABLE}: ${plain}.` : `${C07_TOP10_NOT_AVAILABLE}.`;
    return printed.includes(s) ? [] : [s];
  }
  if (t.count < 2) return [C07_TOP10_ONE];
  display(t.figure.display);
  return [`The ${t.count} largest companies are ${displayText(t.figure.display)} ${C07_TOP10_BASE}.`];
}

const dashOf = (id: string, label: string, why: string): C07Fact => ({ id, label, display: null, why });
const fig = (id: string, label: string, f: Figure): C07Fact => ({ id, label, display: f.display, why: null });
const labelOf = (overview: OverviewVM, id: string, fallback: string): string => overview.kpis.find((k) => k.id === id)?.label ?? fallback;

/**
 * W-163: the plainer words of this slide (the Moderator's decision D189 (2) under the owner's delegation of 10 Dec 2026; he can
 * overturn it): U1 "the client's holdings" for the holdings sheet, U8 "portfolio" for "scope". The screen and the workbook keep
 * their own words.
 */
export const C07_WORDS = {
  totals: 'the totals of the client\'s holdings.',
  noTotal: 'the client\'s holdings have no total',
  noHoldings: 'the client\'s holdings are not available',
  noEquity: R_NO_EQUITY,
  noHouse: 'this portfolio has no fund house share',
  noOverlap: 'the overlap of this portfolio is not available',
} as const;

/** W-163 (D189 U3, corrected by D193, the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it):
 * the F10 dash reason when no pair of the ticked funds reaches the threshold. It names how many funds were compared (`compared`,
 * the number of funds ticked, read from the overlap view-model's matrix, never from words): the analyst may have ticked only
 * some of the funds, and "these funds" has no antecedent on C-07. */
export function c07NoPairText(compared: number, thresholdText: string): string {
  return `no pair of the ${compared} funds compared is at or above ${thresholdText}`;
}

/** W-163 (D189 U2, corrected by D193): the end of the F10 note's first sentence: nothing at a threshold of 0, otherwise
 * ", at or above x" (the subset is named at the head of the sentence, c07PairSentence). */
export function c07PairOf(thresholdPct: number, thresholdText: string): string {
  return thresholdPct === 0 ? '' : `, at or above ${thresholdText}`;
}

/** W-163 (D193): the F10 note's first sentence, "Overlap: the highest pair of the <n> funds compared is <A> and <B>, <x>%."
 * with the threshold clause after the figure when the threshold is above 0. <n> is the number of funds ticked. */
export function c07PairSentence(compared: number, labelA: string, labelB: string, figureText: string, thresholdPct: number, thresholdText: string): string {
  return `Overlap: the highest pair of the ${compared} funds compared is ${labelA} and ${labelB}, ${figureText}${c07PairOf(thresholdPct, thresholdText)}.`;
}

/** W-66b B1: the facts strip (architecture §11) from the view-models the deck receives for this scope (see the header). */
export function c07Facts(src: C07Sources): C07Facts {
  const ov = src.overview;
  const notes: string[] = [];
  const displays: CellDisplay[] = [];
  const keep = (f: C07Fact): C07Fact => { if (f.display) displays.push(f.display); return f; };
  // F1 to F3: the family's KPIs; a client's grand total row of its holdings sheet; an adviser has no totals view-model.
  let f123: C07Fact[];
  if (src.scope === 'family') {
    const kpi = (id: string) => ov.kpis.find((k) => k.id === id);
    f123 = (['cmv', 'invested', 'gain'] as const).map((id, i) => {
      const k = kpi(id);
      return k ? fig(`F${i + 1}`, k.label, k.figure) : dashOf(`F${i + 1}`, labelOf(ov, id, id), 'the overview gives no such figure');
    });
    const ids = new Set(['cmv', 'invested', 'gain'].flatMap((id) => kpi(id)?.figure.notes ?? []));
    notes.push(...ov.notes.filter((n) => ids.has(n.id)).map((n) => n.text));
    const abs = kpi('absReturn');
    if (abs) { notes.push(`${abs.label}: ${displayText(abs.figure.display)}.`); displays.push(abs.figure.display); }
  } else if (src.scope === 'client' && src.client) {
    const grand = src.client.rows.find((r) => r.level === 'grand');
    const cell = (id: 'cmv' | 'invested' | 'gain', i: number): C07Fact => (grand
      ? { id: `F${i + 1}`, label: labelOf(ov, id, id), display: grand.cells[id], why: null }
      : dashOf(`F${i + 1}`, labelOf(ov, id, id), C07_WORDS.noTotal));
    f123 = [cell('cmv', 0), cell('invested', 1), cell('gain', 2)];
    notes.push(`${xmlSafe(src.client.title)}: ${C07_WORDS.totals}`);
    if (grand) {
      notes.push(`${labelOf(ov, 'absReturn', 'Absolute return')}: ${displayText(grand.cells.absReturn)}.`);
      displays.push(grand.cells.absReturn);
      const markers = [grand.cells.cmv, grand.cells.invested, grand.cells.gain, grand.cells.absReturn].flatMap((d) => (d.marker ? [d.marker] : []));
      notes.push(...markerNotes(src.client.notes, markers).map(xmlSafe));
    }
  } else {
    // W-115d1b (D155): without "yet"
    const why = src.scope === 'advisor' ? 'an adviser\'s totals are not shown on this slide' : C07_WORDS.noHoldings;
    f123 = [dashOf('F1', labelOf(ov, 'cmv', 'Current value'), why), dashOf('F2', labelOf(ov, 'invested', 'Invested value'), why), dashOf('F3', labelOf(ov, 'gain', 'Unrealised gain/loss'), why)];
  }
  f123.forEach(keep);
  // F4: the family's asset allocation (the overview's asset rows), as section 2 and C-08 print it.
  let f4: C07Fact;
  const assets = ov.allocation.rows.filter((r) => r.kind === 'asset');
  if (src.scope !== 'family') f4 = dashOf('F4', 'Asset allocation', 'the asset allocation is drawn for the family only');
  else if (assets.length === 0) f4 = dashOf('F4', 'Asset allocation', 'the overview has no asset line');
  else { f4 = { id: 'F4', label: 'Asset allocation (share of value)', display: null, text: assets.map((r) => `${xmlSafe(r.label)} ${displayText(r.pct.display)}`).join(', '), why: null }; displays.push(...assets.map((r) => r.pct.display)); }
  // F5, F6: the scope's equity look-through, as section 4 prints it.
  const eq = src.equity && src.equity.exposure.value.kind === 'value' && src.equity.exposure.value.v > 0 ? xmlSafeCopy(src.equity) : null;
  const noEq = C07_WORDS.noEquity;
  const caps = eq ? eq.marketCap.rows : [];
  const f5: C07Fact = eq && caps.length > 0
    ? { id: 'F5', label: 'Market-cap exposure', display: null, text: caps.map((r) => `${r.label} ${displayText(r.pct.display)}`).join(', '), why: null }
    : dashOf('F5', 'Market-cap exposure', eq ? 'the equity look-through has no market-cap line' : noEq);
  if (eq && caps.length > 0) displays.push(...caps.map((r) => r.pct.display));
  const f6: C07Fact = eq ? keep(fig('F6', 'Sector exposure', eq.topThreeSectors)) : dashOf('F6', 'Sector exposure', noEq);
  if (eq) {
    notes.push(eq.mix.text, sentence(eq.asOn), sentence(`Coverage: ${eq.coverage.text}`));
    notes.push(`Sector exposure: ${eq.topThreeLabel}, ${eq.mix.shareOf}.`);
    const ids = new Set([...eq.topThreeSectors.notes, ...caps.flatMap((r) => r.pct.notes)]);
    notes.push(...eq.notes.filter((n) => ids.has(n.id)).map((n) => n.text));
    // W-115b (the Moderator's decision D126 (4) under the owner's delegation of 10 Dec 2026; he can overturn it; ticket check 21
    // amendment 5): this slide has no sector table, total or "Other sectors" row, so the line names the lines left out only; the
    // full form (true on C-15) is printed where only the screen's form is given (a view-model made without the deck flag)
    // W-115d1b (the Moderator's decision D145 (2) under the owner's delegation of 10 Dec 2026; he can overturn it; ticket check 27
    // amendment 4): "the ranked sectors" when the engine ranks fewer than three (the scope's sectorTop3.n, given by the caller)
    const ranked = src.sectorsRanked !== undefined && src.sectorsRanked < 3 ? 'the ranked sectors' : 'the top three sectors';
    if (eq.sectorsNotRankedParts) { if (eq.sectorsNotRankedParts.length > 0) notes.push(`Not counted among ${ranked}: ${eq.sectorsNotRankedParts.join('; ')}.`); }
    else if (eq.sectorsNotRanked) notes.push(eq.sectorsNotRanked);
  }
  // F9: the largest fund house's share of the scope's mutual-fund book (section 4's AMC view-model, C-11).
  const amc = src.amc ? xmlSafeCopy(src.amc) : null;
  const top = amc?.rows.find((r) => r.kind === 'house') ?? null;
  const f9 = amc && top ? keep(fig('F9', 'Largest fund house share', top.pct)) : dashOf('F9', 'Concentration', C07_WORDS.noHouse);
  if (amc && top) {
    // W-163 (D189 U4): no "largest fund house" sentence when its share is missing; the cap sentence stays
    const cap = sentence(deckCapSentence(amc.capSentence));
    notes.push(top.pct.value.kind === 'missing' ? cap : `Concentration: the largest fund house is ${top.name}, ${displayText(top.pct.display)} of the mutual fund book. ${cap}`);
    const ids = new Set(top.pct.notes);
    notes.push(...amc.notes.filter((n) => ids.has(n.id)).map((n) => n.text));
  }
  if (src.negativeMf) notes.push(src.negativeMf);
  // W-107b: the top 10 company share, a note of its own after the F9 note (it prints whether or not a fund house exists)
  notes.push(...c07TopTenNotes(eq, notes, (d) => displays.push(d)));
  // F10: the highest pair of the funds ticked in section 4, at or above its threshold (the overlap view-model, C-17). W-115d1a
  // (the Moderator's decisions D148 (6) and D151 under the owner's delegation of 10 Dec 2026; he can overturn them; ticket items
  // A1, A2): the slide says "the selected funds", never the screen's section.
  const ol = src.overlap ? xmlSafeCopy(src.overlap) : null;
  const pair = ol?.pairs[0] ?? null;
  const f10 = ol && pair ? keep(fig('F10', 'Highest overlap pair', pair.figure))
    : dashOf('F10', 'Overlap', ol ? c07NoPairText(ol.matrix.fundIndexes.length, ol.meta.thresholdText) : src.overlapWhy ?? C07_WORDS.noOverlap);
  // W-107a: the share of the ticked pairs at or above the high-overlap threshold ends the F10 note (a protected note)
  const share = ol && pair && src.overlapHigh ? c07OverlapShareSentence(src.overlapHigh) : null;
  // W-163 (D193): the sentence names how many funds were compared (the funds ticked: the matrix's rows), at every threshold
  if (ol && pair) notes.push(`${c07PairSentence(ol.matrix.fundIndexes.length, pair.labelA, pair.labelB, displayText(pair.figure.display), ol.meta.thresholdPct, ol.meta.thresholdText)}${share ? ` ${share}` : ''}`, sentence(ol.asOn));
  // W-74: the holdings behind F5 and F6 (the equity look-through) and the two funds of F10 read from an uploaded statement,
  // with section 4's mark, and its dates sentence (protected notes)
  const upEq = eq ? vmUploadItems(eq.contributors) : [];
  const upPair = ol && pair ? [pair.a, pair.b].flatMap((i) => { const m = src.overlapUploaded?.get(i); return m ? fundHoldings({ ...m, label: xmlSafe(m.label) }) : []; }) : [];
  const details = uploadPageDetails('snapshot', byHolding([...upEq, ...upPair]));
  const facts: C07Fact[] = [
    ...f123, f4, f5, f6,
    dashOf('F7', 'Performance against benchmark', C07_NOT_SHOWN), dashOf('F8', 'Risk-adjusted metrics', C07_NOT_SHOWN),
    f9, f10, dashOf('F11', 'Fund quality', C07_NOT_SHOWN),
  ];
  return { facts, notes, displays, ...(details.length > 0 ? { details } : {}) };
}

/** The sentences giving the reason of each dash of the strip, one a reason. */
export function dashSentences(facts: readonly C07Fact[]): string[] {
  const byWhy = new Map<string, string[]>();
  for (const f of facts) if (!f.display && f.text === undefined && f.why) byWhy.set(f.why, [...(byWhy.get(f.why) ?? []), f.label]);
  return [...byWhy].map(([why, labels]) => (why === C07_NOT_SHOWN ? `A dash marks a fact ${C07_NOT_SHOWN}: ${labels.join(', ')}.` : `A dash marks a fact left blank, ${why}: ${labels.join(', ')}.`));
}

const DASH: CellDisplay = { text: MISSING_MARKER, marker: null, footnoteStatus: null, negative: false };

/** A fact tile (blocks.ts kpiTile's geometry): a figure at the KPI size, or a short text of display strings at 8 pt. */
function factTile(slide: PptxSlide, x: number, y: number, f: { display: CellDisplay | null; text: string | null; label: string; name: string }): void {
  const g = kpiGeometry(x, y);
  slide.addShape(SHAPE.rect, { ...inchBox(g.tile), fill: { color: colour('cream') }, line: { color: colour('grey85'), width: 0.75 }, objectName: `${f.name} tile` });
  slide.addShape(SHAPE.rect, { ...inchBox(g.strip), fill: { color: colour('gold') }, line: { type: 'none' }, objectName: `${f.name} strip` });
  const d = f.display ?? DASH;
  slide.addText(f.text !== null ? f.text : displayRuns(d), {
    ...inchBox(g.value), fontFace: FONT, fontSize: f.text !== null ? typeSize('dense') : typeSize('kpiValue'), bold: f.text === null,
    color: f.text === null && d.negative ? colour('negative') : colour('ink'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: `${f.name} value`,
  });
  slide.addText(f.label, {
    ...inchBox(g.label), fontFace: FONT, fontSize: typeSize('kpiLabel'), color: colour('textLabel'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: `${f.name} label`,
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The slide

type Row =
  | { kind: 'card'; card: ObservationCard; text: string | null; edited: boolean; setAside: SetAside | null; family: SnapshotFamily | null }
  | { kind: 'status'; text: string; family: SnapshotFamily };

export type C07Input = {
  vm: ObservationsVM;
  composition: Composition;
  facts: C07Facts;
  /** The rules of the run (their ids): a family's rules not among them are not built (W-66b B5). */
  rules: readonly { id: string }[];
  /** W-66b F2: the line of a deck with no Observations slide (C-13), or null when it has one. W-115d1b (ticket check 27
   * amendment 1): the line itself, printed as its own sentence (screen-deck.ts gives the deck reason, NO_FINDING_DECK or
   * NO_C13_DECK, by branch); never the picker's words. */
  noObservations?: string | null;
  /** W-66c N2: whether THIS deck holds the Observations slide (C-13); default true. */
  observationsInDeck?: boolean;
  /** W-119b (the Moderator's decision D33 confirmed in Set 11 under the owner's delegation of 10 Dec 2026; he can overturn
   * it): the keys of the cards THIS deck's Observations slide leaves out (C-13's c13LeftOutKeys, computed once a deck by
   * screen-deck.ts); such a row says CONTINUED_NOT_IN_DECK, never that it continues on the Observations slide. */
  c13LeftOut?: ReadonlySet<string>;
  /** W-115a1: whether the scope's equity is looked through (the F5/F6 test, screen-deck.ts); absent = not known, so a
   * concentration row never says "no equity looked through" on a guess (the fallback prints). */
  equityLookedThrough?: boolean;
  /** W-156 (D163 (4)(b), D179 (1), D181 (2)): the date gap that explains every fund of the scope not compared (screen-deck.ts);
   * absent = no cause is printed. */
  directDateGap?: DirectDateGap;
  /** D227: the banner's sentence, longest first (views/insights.ts assetInsight with and without the market-cap mix): the first
   * that fits is printed under INSIGHT. None = the "no verdict" line. */
  headlines?: readonly (string | null)[];
};
/**
 * W-104a (TC-8 amendment 6): how an attention row prints: whole; its first `count` units (c07GeneratedUnits for a generated
 * row, c07EditedUnits for an edited one) and the continuation; or, the last resort, the family's title and the continuation
 * (TC-7 amendment 5, the Moderator's default; the title, not the rule id, by his decision D30 of 10 Dec 2026). W-104b (the
 * owner's ruling 23 of 10 Dec 2026): `short`, a PERF-06 switch-review row printing its first `names` fund names and "and
 * `others` other funds" (c07ShortenedSwitchText), tried before the title row.
 */
export type C07CutForm = { kind: 'whole' } | { kind: 'parts'; count: number } | { kind: 'short'; names: number; others: number } | { kind: 'name' };
export type C07Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null };
export type C07Result = {
  pages: 1;
  working: string[];
  /** The attention rows printed: a card's key, or "status:<family>". */
  attention: string[];
  /** Families each covered by a printed row (a pointer to a "working" card counts). */
  covered: SnapshotFamily[];
  /** Card keys whose text was cut to fit (W-66b C-F1): every card not printed whole. */
  cut: string[];
  /** W-104a (TC-8 amendment 6): each cut attention row's form, by card key. */
  cutForms: Record<string, C07CutForm>;
  facts: { id: string; text: string }[];
  footnotes: string[];
  boxes: string[][];
  overflowNotes: string[];
  charts: [];
};

/** W-66b B5: the status row of a family none of whose observations is printed (see the header). W-115a1 (the Moderator's
 * decisions D102, D103, D106 and D109 under the owner's delegation of 10 Dec 2026, he can overturn them; ticket check 19
 * amendments 1, 3, 6): the deck form only, every word from deck-reasons.ts: no rule id, no status in capitals, no engine key or
 * reason. A family that could not be assessed leads with "<Family>: could not be assessed: <plain reasons>." (a rule silent for
 * coverage or stale data counts here, never as "did not fire"); the other tests are counts; the rules' outcome notes print as
 * their own sentences (W-107a's neutral lines); SOME_NOT_BUILT ends a family with a rule not built. The
 * composition's results are read (structured), never the view-model's line; the screen keeps its technical lines. */
function familyStatus(fam: SnapshotFamily, composition: Composition, vm: ObservationsVM, rules: readonly { id: string }[], equityLookedThrough: boolean | undefined, directDateGap?: DirectDateGap): string {
  const ids = SNAPSHOT_FAMILIES[fam];
  const built = ids.filter((id) => rules.some((r) => r.id === id));
  const notBuilt = ids.filter((id) => !built.includes(id));
  const title = FAMILY_TITLE[fam];
  const testedIds = new Set(vm.notTested.map((r) => r.ruleId));
  const rows = composition.notFired.filter((r) => built.includes(r.ruleId) && !testedIds.has(r.ruleId));
  const couldNot = rows.filter((r) => !didNotFire(r));
  const didNot = rows.filter(didNotFire);
  const notTested = vm.notTested.filter((r) => built.includes(r.ruleId)).length;
  // W-107a: the neutral fact lines: a rule evaluated that found nothing and carries an outcome note (E4: the note alone)
  const neutral = didNot.map(outcomeNoteOf).filter((n): n is string => n !== null).map((n) => xmlSafe(noteSentence(n)));
  const out: string[] = [];
  if (couldNot.length > 0 || notTested > 0) {
    // W-115d1b (D150 (M1), ticket item B2): the count opens the lead when another test of the row is counted
    const ctx = { ...(equityLookedThrough === undefined ? {} : { equityLookedThrough }), ...(directDateGap ? { directDateGap } : {}) };
    if (couldNot.length > 0) out.push(notTested > 0 || didNot.length > 0 ? couldNotBeAssessedCounted(title, couldNot, ctx) : couldNotBeAssessed(title, couldNot, ctx));
    if (notTested > 0) out.push(couldNot.length > 0 ? runOnFamilyOnly(notTested) : `${title}: ${runOnFamilyOnly(notTested)}`);
    if (didNot.length > 0) out.push(otherDidNotFire(didNot.length));
    out.push(...neutral);
  } else if (built.length > 0) {
    out.push(noFindingRow(title), ...neutral);
  } else {
    out.push(noTestOfKindRow(title)); // W-115d1b (D151 (2); ticket check 27 amendment 2)
  }
  if (notBuilt.length > 0) out.push(SOME_NOT_BUILT);
  return out.join(' ');
}

/** W-74b, W-74c: the slide with the upload line as five names, else the count line (required content: upload-marks.ts
 * uploadLevels); when even the count line leaves no layout, C-07's existing over-full rule refuses with its own message. */
export function renderC07(pptx: PptxPresentation, input: C07Input, opts: C07Options): C07Result {
  const levels = uploadLevels(input.facts.details ?? []);
  // the five names in full first (the box may grow: rows give way to it, as to any protected note), then the later forms
  if (levels.length > 1) levels[0] = { ...levels[0]!, maxBoxH: Number.POSITIVE_INFINITY };
  for (let i = 0; ; i++) {
    try {
      // W-104a (TC-7 amendment 4): a row becomes its finding's name only at the last upload level
      return renderC07Once(pptx, input, opts, levels[i]!, i === levels.length - 1);
    } catch (e) {
      if (i === levels.length - 1 || !(e instanceof Error) || !/^C-07: (no layout exists|the notes that must stay|the "What is working" card)/.test(e.message)) throw e;
    }
  }
}

function renderC07Once(pptx: PptxPresentation, input: C07Input, opts: C07Options, level: UploadLevel, lastLevel: boolean): C07Result {
  if (input.composition.mode !== 'RO') throw new Error('C-07: the With Rebalancing variant is not built');
  const { measure } = opts;
  const vm = xmlSafeCopy(input.vm);
  const L = C07_LAYOUT;
  const slots = reviewOnlySnapshotSlots(input.composition);
  const allCards = [...vm.groups.flatMap((g) => g.items), ...vm.qualifiers];
  const cards = new Map(allCards.map((c) => [c.id, c]));
  // W-119b: a card the Observations slide leaves out is not on it (D33): never pointed to as "on the Observations slide"
  const c13LeftOut = input.c13LeftOut ?? new Set<string>();
  const narrative = new Set(vm.groups.flatMap((g) => g.items.map((c) => c.key)).filter((k) => !c13LeftOut.has(k)));
  const leftOut: { ruleId: string; reason: string }[] = [];
  const leftKeys = new Set<string>();
  const textOf = (c: ObservationCard): { text: string; edited: boolean; setAside: SetAside | null } | null => {
    const t = deckTextOf(c);
    // W-104a fix 2: a generated card with no part left to print on C-07 (every part withheld; the composer gives such a
    // card no text, compose.ts, so only a synthetic card reaches here) is left out like a card without text, with the
    // composer's own reason, and never printed as an empty row
    const reason = 'leftOut' in t ? t.leftOut : !t.edited && c07Parts(c).length === 0 ? WORDING_AWAITING_OWNER : null;
    if (reason !== null) { if (!leftKeys.has(c.key)) leftOut.push({ ruleId: c.ruleId, reason }); leftKeys.add(c.key); return null; }
    return t as Exclude<typeof t, { leftOut: string }>;
  };
  const familyOf = (ruleId: string): SnapshotFamily | null => (Object.keys(SNAPSHOT_FAMILIES) as SnapshotFamily[]).find((f) => SNAPSHOT_FAMILIES[f].includes(ruleId)) ?? null;
  const isAttention = (sev: string) => sev === 'attention' || sev === 'action';

  // What is working: the slots' positives (at most 4), each with a text.
  type Work = { card: ObservationCard; text: string; edited: boolean; setAside: SetAside | null };
  const working: Work[] = slots.working.map((x) => cards.get(x.observation.id)).filter((c): c is ObservationCard => !!c)
    .flatMap((c) => { const t = textOf(c); return t ? [{ card: c, ...t }] : []; });
  const workKeys = new Set(working.map((w) => w.card.key));
  const positiveKeys = input.composition.shown.filter((x) => x.text !== null && x.observation.severity === 'positive')
    .map((x) => cards.get(x.observation.id)?.key).filter((k): k is string => !!k && !leftKeys.has(k));

  // What needs attention.
  const attention: Row[] = slots.attention.map((x) => cards.get(x.observation.id)).filter((c): c is ObservationCard => !!c)
    .map((c) => ({ kind: 'card' as const, card: c, text: null, edited: false, setAside: null, family: familyOf(c.ruleId) }));
  const familyRowOf = (fam: SnapshotFamily, firedIds: readonly string[]): Row => {
    const first = firedIds.map((id) => cards.get(id)).find((c): c is ObservationCard => !!c);
    const title = FAMILY_TITLE[fam];
    if (first && workKeys.has(first.key)) return { kind: 'status', family: fam, text: underWorkingRow(title, C07_WORKING) };
    if (first) return { kind: 'card', card: first, text: null, edited: false, setAside: null, family: fam };
    // W-66c N1: a fired observation of the family that is not printed (suppressed, gate failed, wording withheld) is named
    // as fired, with the composer's own reason; never "no rule fired".
    const hidden = input.composition.suppressed.filter((x) => firedIds.includes(x.observation.id) || SNAPSHOT_FAMILIES[fam].includes(x.observation.ruleId));
    if (hidden.length > 0) {
      // W-115a1 (D37 as revised by D109; ticket check 19 amendments 5, 6): no rule id and no composer reason on the deck
      return { kind: 'status', family: fam, text: hiddenRow(title, hidden.length) };
    }
    return { kind: 'status', family: fam, text: familyStatus(fam, input.composition, vm, input.rules, input.equityLookedThrough, input.directDateGap) };
  };
  const familyRows: Row[] = [];
  let kept: Row[] = [];
  for (;;) {
    kept = attention.slice(0, Math.max(0, SNAPSHOT_ATTENTION_MAX - familyRows.length));
    const missing = slots.families.filter((f) => !kept.some((r) => r.family === f.family) && !familyRows.some((r) => r.family === f.family));
    if (missing.length === 0) break;
    for (const f of missing) familyRows.push(familyRowOf(f.family, f.firedIds));
  }
  const withText = (r: Row): Row => {
    if (r.kind !== 'card') return r;
    const t = textOf(r.card);
    return { ...r, text: t?.text ?? null, edited: t?.edited ?? false, setAside: t?.setAside ?? null };
  };
  const rows: Row[] = [...kept, ...familyRows].map(withText);
  const printable = rows.flatMap((r): Row[] => {
    if (r.kind === 'status' || r.text !== null) return [r];
    const fam = r.family;
    if (fam === null || rows.some((x) => x !== r && x.family === fam && (x.kind === 'status' || x.text !== null))) return [];
    // W-115d1b (D150 (M2), ticket item B3): "1 finding", never "fired"
    return [{ kind: 'status', family: fam, text: leftOutRow(FAMILY_TITLE[fam], deckLeftOutReason(leftOut.find((l) => l.ruleId === r.card.ruleId)?.reason ?? 'no text')) }];
  });
  const attentionKeys = input.composition.shown.filter((x) => x.text !== null && isAttention(x.observation.severity))
    .map((x) => cards.get(x.observation.id)?.key).filter((k): k is string => !!k && !leftKeys.has(k));

  // Layout state: the attention rows shown, the working cards shown, the cut heights of the working texts and the cut forms
  // of the attention rows (W-104a).
  let shown = printable;
  let work = working;
  const cutH = new Map<string, number>();
  const cutForm = new Map<string, C07CutForm>();
  const named = new Set<string>();
  /** W-104b: the rows printed with their fund list shortened (ruling 23), by card key. */
  const shortened = new Map<string, Extract<C07CutForm, { kind: 'short' }>>();
  const size = typeSize('dense');
  const dqSize = typeSize('footnote');
  const linesH = (t: string, w: number, sz: number) => measure.lines(t, sz, false, w - 2 * L.pad) * (sz === size ? L.lineHeight : sz * 1.2);
  // W-115a1 (E6; D103; ticket check 19 amendment 8): a card's data-quality line, the deck form read from the composition's
  // observation; empty when the status is OK and the rule has no card note, and then it takes no line and no run
  const obsById = new Map([...input.composition.shown, ...input.composition.qualifiers].map((x) => [x.observation.id, x.observation]));
  const dqText = (c: ObservationCard): string => { const o = obsById.get(c.id); return o ? xmlSafe(deckDataQuality(o, c.statusNotes)) : ''; };
  const dqH = (c: ObservationCard, w: number): number => { const t = dqText(c); return t === '' ? 0 : linesH(t, w, dqSize); };
  const mainText = (r: Row): string => (r.kind === 'status' ? r.text : r.edited ? r.text! : partsText(r.card));
  const c13In = input.observationsInDeck !== false;
  // W-115d1a (A7): where a cut card continues, by kind (never by the note's words, now equal for 'out' and 's3')
  const contKind = (key: string): 'out' | 'c13' | 's3' => (!c13In || c13LeftOut.has(key) ? 'out' : narrative.has(key) ? 'c13' : 's3');
  const contOf = (key: string) => { const k = contKind(key); return k === 'out' ? CONTINUED_NOT_IN_DECK : k === 'c13' ? CONTINUED_C13 : CONTINUED_S3; };
  // W-115d1a (A8, A9; ticket check 27 amendment 3): where the cards a "further ..." line counts can be read, by card key: on the
  // Observations slide iff it is in this deck and holds the card; otherwise not in this deck; a mix gives no where-sentence
  const furtherWhere = (keys: readonly string[]): SwotWhere => (keys.every((k) => contKind(k) === 'c13') ? { slide: C13_TITLE }
    : keys.every((k) => contKind(k) !== 'c13') ? 'not-in-deck' : null);
  type CardRow = Extract<Row, { kind: 'card' }>;
  /** W-104a: the units an attention row is cut by, each ending a sentence: a generated row's labelled parts (c07Parts'
   * order), a part not ending in ".", "!" or "?" joined with the parts after it (c07GeneratedUnits); an edited row's
   * sentences, split only where c07EditedUnits accepts a sentence end. Never a word. */
  const unitsMemo = new Map<string, string[]>();
  const unitsOf = (r: CardRow): string[] => {
    let u = unitsMemo.get(r.card.key);
    if (!u) { u = r.edited ? c07EditedUnits(r.text!) : c07GeneratedUnits(r.card); unitsMemo.set(r.card.key, u); }
    return u;
  };
  // W-104a fix 1, the Moderator's decision D30 under the owner's delegation of 10 Dec 2026: the last-resort row is the
  // family's own title (FAMILY_TITLE, as the status rows print it) and the continuation note, never a rule id or an engine
  // subject. Every row that reaches the cut has a family: a row of a rule outside SNAPSHOT_FAMILIES is never the last of
  // its family (onlyOfFamily), so it gives way before any cut; nameText is null only for such a row, which is never named.
  const nameText = (r: CardRow): string | null => (r.family === null ? null : `${FAMILY_TITLE[r.family]}${contOf(r.card.key)}`);
  // W-104b, the owner's ruling 23 of 10 Dec 2026, "Shorten the list (Recommended)": the fund names of a row that may print
  // its switch-review sentence shortened (c07SwitchFunds; null for any other row, and for an analyst's edited row, which
  // keeps W-104a's cut: TC-7 amendment 1). The row's note is the one contOf gives for THIS deck (W-119b, D33): "on the
  // Observations slide", or "not in this deck" when the deck has no Observations slide or that slide leaves the finding
  // out (the Moderator's decision D12 as re-thought for W-104b under the owner's delegation of 10 Dec 2026; he can overturn
  // it). A row whose note would point to the screen (CONTINUED_S3: a card in no group of section 3) is not shortened.
  const switchMemo = new Map<string, C07SwitchFunds | null>();
  const switchOf = (r: CardRow): C07SwitchFunds | null => {
    if (!switchMemo.has(r.card.key)) {
      const o = r.edited || contKind(r.card.key) === 's3' ? undefined : input.composition.shown.find((x) => x.observation.id === r.card.id)?.observation;
      switchMemo.set(r.card.key, o === undefined ? null : c07SwitchFunds(r.card, o));
    }
    return switchMemo.get(r.card.key)!;
  };
  const formText = (r: CardRow, f: C07CutForm): string => (f.kind === 'whole' ? mainText(r)
    : f.kind === 'parts' ? unitsOf(r).slice(0, f.count).join(' ') + contOf(r.card.key)
      : f.kind === 'short' ? `Diagnosis: ${c07ShortenedSwitchText(switchOf(r)!, f.names)}${contOf(r.card.key)}` : nameText(r) ?? mainText(r));
  const hMemo = new Map<string, number>();
  const formH = (r: CardRow, f: C07CutForm): number => {
    const id = `${r.card.key}|${f.kind}|${f.kind === 'parts' ? f.count : f.kind === 'short' ? f.names : ''}`;
    let h = hMemo.get(id);
    if (h === undefined) { h = linesH(formText(r, f), L.attention.w, size); hMemo.set(id, h); }
    return h;
  };
  /** The forms a row may take, longest first: whole, then its leading parts down to the first (never fewer than one). */
  const formsOf = (r: CardRow): C07CutForm[] => [{ kind: 'whole' }, ...Array.from({ length: Math.max(0, unitsOf(r).length - 1) }, (_x, i): C07CutForm => ({ kind: 'parts', count: unitsOf(r).length - 1 - i }))];
  /** A row's floor (ticket part B): its lowest form short of the name row (first on a tie: more text). */
  const floorOf = (r: CardRow): C07CutForm => formsOf(r).reduce((a, f) => (formH(r, f) < formH(r, a) - 1e-9 ? f : a));
  /** The form of a row under the common cap: the longest that fits it, else the row's floor (TC-7 amendment 2). */
  const formAt = (r: CardRow, cap: number): C07CutForm => (named.has(r.card.key) ? { kind: 'name' } : shortened.get(r.card.key)
    ?? formsOf(r).find((f) => formH(r, f) <= cap + 1e-9) ?? floorOf(r));
  /** A "What is working" text cut at a sentence end (else a word end) so its box is at most `maxH` high, with the
   * continuation line (unchanged by W-104a: it can still end at a word; a follow-up). */
  const cutText = (t: string, key: string, w: number, maxH: number): string => {
    if (linesH(t, w, size) <= maxH + 1e-9) return t;
    const cont = contOf(key);
    const sentences = t.split(/(?<=[.!?])\s+/);
    let acc = '';
    for (const s of sentences) { const next = acc ? `${acc} ${s}` : s; if (linesH(next + cont, w, size) > maxH + 1e-9) break; acc = next; }
    if (acc === '') {
      for (const word of t.split(/\s+/)) { const next = acc ? `${acc} ${word}` : word; if (linesH(next + cont, w, size) > maxH + 1e-9) break; acc = next; }
    }
    return acc + cont;
  };
  const shownText = (key: string, t: string, w: number): string => (cutH.has(key) ? cutText(t, key, w, cutH.get(key)!) : t);
  const rowKey = (r: Row) => (r.kind === 'card' ? r.card.key : `status:${r.family}`);
  const attText = (r: Row): string => (r.kind === 'status' ? r.text : formText(r, cutForm.get(r.card.key) ?? { kind: 'whole' }));
  const rowH = (r: Row): number => linesH(attText(r), L.attention.w, size)
    + (r.kind === 'card' ? dqH(r.card, L.attention.w) : 0) + 2 * L.pad;
  const workH = (x: Work): number => linesH(shownText(x.card.key, x.text, L.working.w), L.working.w, size) + dqH(x.card, L.working.w) + 2 * L.pad;

  // The notes that stay on the slide, from the layout state. A fact text too long for its tile (two lines) goes to the notes,
  // and the tile says so.
  const f = input.facts;
  const tileFits = (t: string) => measure.lines(t, size, false, KPI.w - 2 * KPI.pad) <= 2;
  const factNotes = f.facts.flatMap((x) => (x.text !== undefined && !tileFits(x.text) ? [`${xmlSafe(x.label)}: ${x.text}.`] : []));
  const protectedOf = (): string[] => {
    const printedCards: { card: ObservationCard; setAside: SetAside | null; edited: boolean }[] = [
      ...work.map((x) => ({ card: x.card, setAside: x.setAside, edited: x.edited })),
      ...shown.flatMap((r) => (r.kind === 'card' ? [{ card: r.card, setAside: r.setAside, edited: r.edited }] : [])),
    ];
    const attOut = attentionKeys.filter((k) => !shown.some((r) => r.kind === 'card' && r.card.key === k));
    const posOut = positiveKeys.filter((k) => !work.some((w) => w.card.key === k));
    const extraAtt = attOut.length;
    const extraPos = posOut.length;
    // W-104a: a row printed as its name alone prints no part, so it is not counted as "the other parts are printed"
    // W-115a1 (D106, R1, R2): the deck forms, no rule id and no mark
    const withheld = deckWithheldSentence(new Set(printedCards.filter((x) => !x.edited && hasWithheld(x.card) && !named.has(x.card.key)).map((x) => x.card.key)).size);
    const left = deckLeftOutSentence(leftOut, 'this slide');
    return [
      ...observationLead(opts.scopeLabel, opts.asOnText),
      ...(input.noObservations ? [sentence(xmlSafe(input.noObservations))] : []),
      ...dashSentences(f.facts), ...factNotes, ...statusSentences(f.displays), ...f.notes.map((s) => xmlSafe(s)),
      ...deckSetAsideSentences(printedCards.flatMap((x) => (x.setAside ? [{ kind: x.setAside }] : []))),
      ...(withheld ? [withheld] : []), ...(left ? [left] : []),
      ...(extraPos > 0 ? [furtherSentence(extraPos, 'positive', furtherWhere(posOut))] : []),
      ...(extraAtt > 0 ? [furtherSentence(extraAtt, 'attention', furtherWhere(attOut))] : []),
    ];
  };
  const contentTop = L.labelsY + FLOW_LAYOUT.labelH;
  const footOf = () => placeLevel(protectedOf(), [], level, [], measure, MAX_NOTE_BOX);
  const room = (ft: ReturnType<typeof footOf>) => FLOW_LAYOUT.bottom - noteBoxHeight(ft.box, measure) - contentTop;
  const colH = (hs: number[]) => hs.reduce((a, h) => a + h + L.gap, 0);
  const onlyOfFamily = (r: Row) => r.family !== null && !shown.some((x) => x !== r && x.family === r.family);
  let foot = footOf();
  for (let guard = 0; guard < 500; guard++) {
    const free = room(foot);
    if (free < 0) throw new Error('C-07: the notes that must stay on the slide leave no room for its rows');
    const aH = colH(shown.map(rowH));
    const wH = work.length ? colH(work.map(workH)) : linesH(C07_NO_WORKING, L.working.w, size) + 2 * L.pad;
    if (aH <= free + 1e-9 && wH <= free + 1e-9) break;
    if (aH > free + 1e-9) {
      // First a row that is not the last of its family gives way; then the tallest card text is cut.
      const k = [...shown].reverse().findIndex((r) => !onlyOfFamily(r));
      if (k >= 0) shown = shown.filter((_r, i) => i !== shown.length - 1 - k);
      else {
        // W-66c C-H, W-104a: the over-long card texts are cut to one common cap (each at a unit end, a unit always ending a
        // sentence, with its continuation line), the largest that lets the column fit, but never below a row's own floor (its
        // first unit and the continuation: ticket part B, TC-7 amendment 2), so the other rows give way first. When even the
        // floors do not fit, at the last upload level only (TC-7 amendment 4), rows become their last-resort row (the family's
        // title and the note, D30) one at a time, the largest floor first (tie: the lower row) (TC-7 amendment 3); a PERF-06
        // switch-review row picked so first shortens its fund list (W-104b, the owner's ruling 23). Two rows of
        // one family never reach this point: the lower one has already given way above. Refused only when the status rows, the data-quality lines and those name rows
        // do not fit.
        const cards = shown.filter((r): r is CardRow => r.kind === 'card');
        if (cards.length === 0) throw new Error('C-07: no layout exists: the status rows of the three families and the notes that must stay on the slide do not fit');
        const fixedH = (r: Row) => (r.kind === 'card' ? dqH(r.card, L.attention.w) + 2 * L.pad : rowH(r));
        const total = (cap: number) => shown.reduce((t, r) => t + fixedH(r) + (r.kind === 'card' ? formH(r, formAt(r, cap)) : 0) + L.gap, 0);
        /** The highest common cap at which the column fits with the rows' present forms (0 when none does). */
        const capOf = (): number => {
          let lo = 0;
          let hi = Math.max(...cards.map((r) => formH(r, { kind: 'whole' })));
          for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (total(mid) <= free + 1e-9) lo = mid; else hi = mid; }
          return lo;
        };
        while (total(0) > free + 1e-9) {
          const nameH = (r: CardRow) => formH(r, { kind: 'name' });
          // a row with no family title is never named (see nameText); one whose name row is no shorter than its floor neither
          const open = cards.map((r, i) => ({ r, i, floor: formH(r, floorOf(r)) })).filter((x) => !named.has(x.r.card.key) && !shortened.has(x.r.card.key) && nameText(x.r) !== null && x.floor > nameH(x.r) + 1e-9);
          if (!lastLevel || open.length === 0) throw new Error('C-07: no layout exists: the notes that must stay on the slide, the status rows and the data-quality lines leave too little room for the rows of the three families even with each text cut to its first part');
          const pick = open.reduce((a, x) => (x.floor > a.floor + 1e-9 || (Math.abs(x.floor - a.floor) <= 1e-9 && x.i > a.i) ? x : a));
          // W-104b (the owner's ruling 23): a row picked for its title first takes its switch-review sentence with the most
          // fund names K (1 <= K <= n - 2, so "N other funds" has N >= 2: TC-8 amendment 4), each K's height measured as
          // printed, from the most names down; only when even K = 1 does not fit does it become the title row (D30; TC-8
          // amendment 6). W-104c, D52 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn
          // it; it replaces TC-8 amendment 5's "every other row at its current form"): "a shortened list (the owner's ruling
          // 23) must not cost another finding its sentences. The other rows keep the form they had beside the bare title row
          // before W-104b (whole, where they were whole), and the list takes the room that is left: as many names as fit
          // THERE, then "and N other funds" and the approved tail. Only if not even one name fits in that room do the other
          // rows give way, part by part in the existing order, until one name fits; if it still does not, the title row
          // stays (D30)." So K is first tested at lo0, the common cap the other rows had with this row as the bare title row;
          // if no K fits there, K = 1 is tested with the other rows at their floor; when it fits, the other rows take the
          // highest common cap that still lets one name fit, and K is then the most names that fit beside them at that cap.
          // D57 (the Moderator's, same delegation): no minimum above one name.
          const sw = switchOf(pick.r);
          if (sw !== null) {
            const key = pick.r.card.key;
            named.add(key);
            const lo0 = capOf();
            named.delete(key);
            const fitsAt = (k: number, cap: number): boolean => { shortened.set(key, { kind: 'short', names: k, others: sw.names.length - k }); return total(cap) <= free + 1e-9; };
            let k = sw.names.length - 2;
            while (k >= 1 && !fitsAt(k, lo0)) k--;
            if (k >= 1) continue;
            if (fitsAt(1, 0)) {
              // The other rows gave way only as far as one name needs (cap1); the list then takes what that leaves, so K
              // stays "the largest number for which the row fits" (ruling 23 b) when a cut at a part end frees more room.
              const cap1 = capOf();
              k = sw.names.length - 2;
              while (k > 1 && !fitsAt(k, cap1)) k--;
              if (k === 1) fitsAt(1, cap1);
              continue;
            }
            shortened.delete(key);
          }
          named.add(pick.r.card.key);
        }
        const lo = capOf();
        const before = JSON.stringify([...cutForm]);
        cutForm.clear();
        for (const r of cards) { const fm = formAt(r, lo); if (fm.kind !== 'whole') cutForm.set(r.card.key, fm); }
        if (JSON.stringify([...cutForm]) === before) throw new Error('C-07: no layout exists: the rows do not fit after cutting');
      }
    } else if (work.length > 1) {
      work = work.slice(0, -1);
    } else {
      const x = work[0]!;
      const target = workH(x) - (wH - free) - 2 * L.pad - dqH(x.card, L.working.w);
      if (cutH.get(x.card.key) === target) throw new Error('C-07: the "What is working" card does not fit even when cut');
      cutH.set(x.card.key, Math.max(target, linesH(contOf(x.card.key), L.working.w, size)));
    }
    foot = footOf();
  }

  const slide = chromeSlide(pptx, { title: C07_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const overflowNotes: string[] = [];
  addOverflow(slide, foot.overflow, overflowNotes);
  const reserve = noteBoxHeight(foot.box, measure);
  if (foot.box.length > 0) {
    const h = reserve - C21_LAYOUT.noteBoxGap;
    slide.addText(foot.box.join(' '), {
      ...inchBox({ x: CHROME.footnote.x, y: FLOW_LAYOUT.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
      color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: `${C07_ID} notes`,
    });
  }
  const headline = (input.headlines ?? []).find((t): t is string => !!t && insightHeight(INSIGHT_LABEL, xmlSafe(t), L.banner.w, measure) <= L.banner.h);
  insightBox(slide, L.banner, headline
    ? { label: INSIGHT_LABEL, text: xmlSafe(headline), name: `${C07_ID} verdict` }
    : { label: C07_BANNER_LABEL, text: C07_NO_VERDICT, name: `${C07_ID} verdict` });
  const factsOut: C07Result['facts'] = [];
  f.facts.forEach((x, i) => {
    const row = Math.floor(i / L.tiles.perRow);
    const col = i % L.tiles.perRow;
    const text = x.text !== undefined && tileFits(x.text) ? x.text : x.text !== undefined ? C07_IN_NOTES : null;
    factTile(slide, 13 + col * (KPI.w + L.tiles.colGap), L.tiles.y + row * (KPI.h + L.tiles.rowGap), { display: x.display, text, label: xmlSafe(x.label), name: `${C07_ID} ${x.id}` });
    factsOut.push({ id: x.id, text: text ?? displayText(x.display ?? DASH) });
  });
  sectionLabel(slide, L.working.x, L.labelsY, L.working.w - 13, { text: C07_WORKING, name: `${C07_ID} working label` });
  sectionLabel(slide, L.attention.x, L.labelsY, L.attention.w - 13, { text: C07_ATTENTION, name: `${C07_ID} attention label` });
  const box = (x: number, y: number, w: number, h: number, text: string | PptxTextRun[], name: string, italic = false): void => {
    slide.addText(text, {
      ...inchBox({ x, y, w, h }), fontFace: FONT, fontSize: size, color: colour('textBody'), italic, fill: { color: colour('sand') },
      align: 'left', valign: 'top', margin: [L.pad, L.pad, L.pad, L.pad], objectName: name,
    });
  };
  const dqRuns = (c: ObservationCard): PptxTextRun[] => { const t = dqText(c); return t === '' ? [] : [{ text: t, options: { fontSize: dqSize, italic: true, color: colour('textFootnote') } }]; };
  let y = contentTop;
  if (work.length === 0) box(L.working.x, y, L.working.w, linesH(C07_NO_WORKING, L.working.w, size) + 2 * L.pad, C07_NO_WORKING, `${C07_ID} working none`, true);
  work.forEach((x, i) => {
    const h = workH(x);
    const dq = dqRuns(x.card);
    box(L.working.x, y, L.working.w, h, [{ text: shownText(x.card.key, x.text, L.working.w), ...(dq.length > 0 ? { options: { breakLine: true } } : {}) }, ...dq], `${C07_ID} working ${i + 1}`);
    y += h + L.gap;
  });
  y = contentTop;
  shown.forEach((r, i) => {
    const h = rowH(r);
    const name = `${C07_ID} attention ${i + 1}`;
    if (r.kind === 'status') box(L.attention.x, y, L.attention.w, h, r.text, name, true);
    else {
      const body: PptxTextRun[] = cutForm.has(r.card.key) || r.edited ? [{ text: attText(r) }] : partsRuns(r.card);
      const dq = dqRuns(r.card);
      const last = body[body.length - 1]!;
      if (dq.length > 0) body[body.length - 1] = { ...last, options: { ...(last.options ?? {}), breakLine: true } };
      box(L.attention.x, y, L.attention.w, h, [...body, ...dq], name);
    }
    y += h + L.gap;
  });
  const covered = (Object.keys(SNAPSHOT_FAMILIES) as SnapshotFamily[]).filter((fam) => shown.some((r) => r.family === fam));
  return {
    pages: 1, working: work.map((x) => x.card.key), attention: shown.map(rowKey), covered,
    cut: [...cutForm.keys(), ...cutH.keys()], cutForms: Object.fromEntries(cutForm),
    facts: factsOut, footnotes: [foot.text], boxes: [foot.box], overflowNotes, charts: [],
  };
}

/**
 * W-101 fix 2, the owner's ruling 21 (B) of 10 Dec 2026, 'Accept both (Recommended)': a generated card's labelled parts in
 * the order C-07 prints them: the sentence parts first (Diagnosis, Implication, Action, as the card has them, in section
 * 3's order) and the Evidence part LAST, as C-13 prints a text (diagnosis before evidence). The one exception is the owner's
 * ruling 25 of 10 Dec 2026, 'Figures first for DIV-03 (Recommended)': a DIV-03 row keeps section 3's order (Evidence,
 * Diagnosis, Implication, Action), so it starts with the two funds and their shared figure; keeping the "Evidence:" label
 * there is the Moderator's reading. W-104a: a row too long for the slide is cut at a part end (whole parts, in this order,
 * with the continuation), never inside a part, so a cut drops trailing parts only: for most rules the Evidence first,
 * never a sentence part before it; for DIV-03 its sentences last-first, keeping the names and the figure. The owner's
 * ruling 24 of 10 Dec 2026: a part withheld on the card (its text is WORDING_AWAITING_OWNER, as hasWithheld finds it) is
 * left out of the row, label and all; the slide's note says a part is withheld. The screen card keeps section 3's order
 * (Evidence first) and its placeholder.
 */
function c07Parts(card: ObservationCard): ObservationCard['parts'] {
  const parts = card.parts.filter((p) => p.text !== WORDING_AWAITING_OWNER);
  if (card.ruleId === 'DIV-03') return parts;
  return [...parts.filter((p) => p.label !== 'Evidence'), ...parts.filter((p) => p.label === 'Evidence')];
}
/**
 * W-104a fix 1 (FIX 3 of the reviews): the units a generated row is cut by. A UNIT MUST END A SENTENCE: each labelled part in
 * c07Parts' order is one unit, but a part whose text does not end in ".", "!" or "?" is joined with the part(s) after it into
 * one unit (CON-02's Review Only sentence runs across its Diagnosis and Implication parts: "... of the mutual fund book,
 * Implication: so new money is better directed to other houses."). The words and labels are those of partsText.
 */
export function c07GeneratedUnits(card: ObservationCard): string[] {
  const out: string[] = [];
  let acc = '';
  for (const p of c07Parts(card)) {
    acc = acc ? `${acc} ${p.label}: ${p.text}` : `${p.label}: ${p.text}`;
    if (endsSentence(p.text)) { out.push(acc); acc = ''; }
  }
  if (acc) out.push(acc);
  return out;
}

/** W-104b: the fund names of a PERF-06 finding in its sentence's order, and the values of the approved template's other
 * placeholders as the finding's sentence holds them (c07SwitchFunds). */
export type C07SwitchFunds = { names: readonly string[]; slots: Readonly<Record<string, string>> };

/**
 * W-104b, the owner's ruling 23 of 10 Dec 2026, "Shorten the list (Recommended)" (his option: the slide prints as many names
 * as fit, then "and N other funds lag on all three readings, 1Y, 3Y and 5Y, so they warrant a switch review rather than
 * continued monitoring."; the full list stays on the Observations slide): the fund names of a card whose row may print that
 * sentence shortened, or null unless EVERY check holds (ticket check 8, W-104b amendment 3, as adapted below): rule PERF-06
 * and severity attention (the watch sentence is not shortened: the Moderator's decision D11), no withheld part, the
 * template is the owner's approved one (APPROVED_ADVICE_EXCEPTIONS), at least three funds (so N >= 2), the card's Diagnosis
 * starts with the names joined as the rule joins them (nameList), the rest of it matches the template after {fund_list}
 * with {lag_readings} the approved phrase of the card's own lagging set (PERF_06_SWITCH_READINGS), and the template filled
 * with the names and those values gives the card's Diagnosis back exactly.
 * The names come from the finding's evidence ITEMS, never from the printed sentence (a name may hold ", " or " and "):
 * PERF-06 gives each fund consecutive items whose metric shares "perf.byFund[<key>]" and ends in the tenor's field
 * ("r1y-vs-bm1y"); each item's line starts with the fund's name, a space, that tenor and ": " (perf-06.ts behindLine,
 * inLineLine, aheadOrLevelLine). A fund of an attention finding lags on at least two readings, so it has at least two
 * lines, of different tenors: the name is their common start less the space, checked against every line. The finding's
 * fills are NOT read: no export may read them (the W-64 / W-64b guard, tests div-08-09-follow-up-b); ticket check 8 asked
 * for a new fill in perf-06.ts (amendment 1), a file outside this piece's lane.
 */
export function c07SwitchFunds(card: ObservationCard, o: Pick<Observation, 'ruleId' | 'severity' | 'evidence'>): C07SwitchFunds | null {
  if (card.ruleId !== 'PERF-06' || o.ruleId !== 'PERF-06' || card.severity !== 'attention' || o.severity !== 'attention' || hasWithheld(card)) return null;
  if (!APPROVED_ADVICE_EXCEPTIONS.some((x) => x.ruleId === 'PERF-06' && x.part === 'diagnosis' && x.template === PERF_06_SWITCH_TEXT)) return null;
  const dia = card.parts.find((p) => p.label === 'Diagnosis')?.text;
  const readings = card.subject === null || !card.subject.startsWith('behind on ') ? undefined : PERF_06_SWITCH_READINGS[card.subject.slice('behind on '.length)];
  if (dia === undefined || readings === undefined) return null;
  const tenorOf = new Map<string, string>(PERF_TENORS.map(([t, r, bm]) => [`${r}-vs-${bm}`, t]));
  const groups: { fund: string; lines: { t: string; line: string }[] }[] = [];
  for (const e of o.evidence) {
    const m = /^(perf\.byFund\[.*\])\.([^.\]]+)$/.exec(e.metric);
    const t = m === null ? undefined : tenorOf.get(m[2]!);
    if (m === null || t === undefined || typeof e.value !== 'string') return null;
    const last = groups[groups.length - 1];
    if (last !== undefined && last.fund === m[1]) last.lines.push({ t, line: e.value });
    else if (groups.some((g) => g.fund === m[1])) return null;
    else groups.push({ fund: m[1]!, lines: [{ t, line: e.value }] });
  }
  const names: string[] = [];
  for (const g of groups) {
    if (g.lines.length < 2) return null;
    const first = g.lines[0]!.line;
    let n = first.length;
    for (const { line } of g.lines) { let i = 0; while (i < n && i < line.length && line[i] === first[i]) i++; n = i; }
    const name = first.slice(0, n);
    if (!name.endsWith(' ') || name.length < 2) return null;
    const bare = name.slice(0, -1);
    if (!g.lines.every(({ t, line }) => line.startsWith(`${bare} ${t}: `))) return null;
    names.push(bare);
  }
  const list = xmlSafe(nameList(names));
  if (names.length < 3 || !PERF_06_SWITCH_TEXT.startsWith('{fund_list}') || !dia.startsWith(list)) return null;
  // the rest of the sentence against the template after {fund_list}: each placeholder takes the text up to the next literal
  const pieces = PERF_06_SWITCH_TEXT.slice('{fund_list}'.length).split(/(\{\w+\})/).filter((x) => x !== '');
  const slots: Record<string, string> = {};
  let at = list.length;
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]!;
    const ph = /^\{(\w+)\}$/.exec(piece);
    if (ph === null) { if (!dia.startsWith(piece, at)) return null; at += piece.length; continue; }
    const next = pieces[i + 1];
    const end = next === undefined ? dia.length : dia.indexOf(next, at);
    if (end <= at || /^\{\w+\}$/.test(next ?? '')) return null;
    slots[ph[1]!] = dia.slice(at, end);
    at = end;
  }
  if (at !== dia.length || slots.lag_readings !== readings) return null;
  const back = fillTemplate(PERF_06_SWITCH_TEXT, { ...slots, fund_list: nameList(names) });
  if (!('text' in back) || xmlSafe(back.text) !== dia) return null;
  return { names, slots };
}

/**
 * W-104b (ticket check 8, W-104b amendment 4): the switch-review sentence with its first `k` fund names and "N other funds"
 * in place of the rest, N = n - k, 1 <= k <= n - 2: the SAME approved template filled with the finding's own values,
 * {fund_list} alone replaced (nameList of the k names and "N other funds", so the list reads "A, B and N other funds"), so
 * every word after the list (the verb, the readings of that set, "so they warrant a switch review rather than continued
 * monitoring.") is the owner's sentence for that finding, never retyped here. "N other funds" is the option's own words;
 * with N >= 2 no singular arises. Made safe for the slide (xmlSafe) as the view-model's copy of the card is.
 */
export function c07ShortenedSwitchText(sw: C07SwitchFunds, k: number): string {
  const n = sw.names.length;
  if (!Number.isInteger(k) || k < 1 || k > n - 2) throw new Error(`C-07: a shortened fund list keeps 1 to ${n - 2} names, not ${k}`);
  const t = fillTemplate(PERF_06_SWITCH_TEXT, { ...sw.slots, fund_list: nameList([...sw.names.slice(0, k), `${n - k} other funds`]) });
  if (!('text' in t)) throw new Error('C-07: the switch-review template has an unfilled placeholder');
  return xmlSafe(t.text);
}

/** W-119b (ticket check 12, W-119b amendment 1): the ONE abbreviation-safe splitter of an analyst's edit lives in C-13's
 * shared block (sentenceUnits, SENTENCE_ABBREVIATIONS; C-13 must not import from C-07); re-exported here under the names
 * W-104a gave them. See sentenceUnits for the rule and its accepted residuals. */
export const C07_ABBREVIATIONS: readonly string[] = SENTENCE_ABBREVIATIONS;
export const c07EditedUnits = sentenceUnits;

/** A generated card as its labelled parts, in C-07's order (c07Parts). */
export function partsText(card: ObservationCard): string {
  return c07Parts(card).map((p) => `${p.label}: ${p.text}`).join(' ');
}
function partsRuns(card: ObservationCard): PptxTextRun[] {
  const parts = c07Parts(card);
  return parts.flatMap((p, i) => [
    { text: `${p.label}: `, options: { bold: true } },
    { text: i < parts.length - 1 ? `${p.text} ` : p.text },
  ]);
}

/** C-07 for one scope's run and facts, as a content renderer of the frame builder. */
export function c07Renderer(input: C07Input, scopeLabel: string, asOnText: string | null, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C07_ID) throw new Error(`the C-07 renderer cannot draw ${slide.id}`);
    const r = renderC07(pptx, input, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText });
    return { pages: r.pages, charts: r.charts };
  };
}
