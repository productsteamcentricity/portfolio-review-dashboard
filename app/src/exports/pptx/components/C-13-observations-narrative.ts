// C-13 observations-narrative (deck-design-system.md §4 row C-13, §7; rule bank §1.1, §4 item 5, §5; parity row C-13;
// plan piece A35, M5): the observations of ONE scope as section 3 shows them (views/observations-vm.ts observationsVM), as
// bullets under the view-model's driver headings ("What drives portfolio risk?", "What drives portfolio return?" and the
// rule bank's third row "both" with its note), in the composition's order, at most C13_PER_SLIDE bullets a slide, with
// "(1/2)", "(2/2)" when they run over (the chrome adds it). Nothing here composes, re-words or re-formats a sentence: a bullet
// is the composer's full text, or the analyst's edit exactly as section 3 holds it.
//
// The text of a card on a slide (shared by C-07; ticket item 1, the moderator's lessons (c) and (e)):
//   - an analyst edit that is NOT stale (the view-model's own `stale`: the fingerprint changed) and whose lint is clean (the
//     view-model's `edit.lint`, the same lint section 3 shows, and the deck's text lint, D-029) is printed as it is;
//   - a stale edit is never printed: the generated text is, and the slide says "An analyst edit was set aside: evidence
//     changed" naming the rule (default awaiting the owner: owner question (a) generated text with a note, (b) block the deck);
//   - an edit whose lint is not clean is set aside the same way (default awaiting the owner);
//   - a card with no text, or whose generated text fails the deck's text lint, is left out and counted on the slide.
// Every text from the base file or the analyst is made XML-safe once (xmlSafeCopy: control characters dropped; PptxGenJS
// escapes the markup, so "<b>" and a leading "=" print as typed).
//
// Protected notes (lesson (b)): the scope, the as-on date, each set-aside edit, the count left out, the "both" heading's note
// and a withheld part's note stay on the slide (placeNotes); when they need room the bullets page on.
//
// W-119a (the Moderator's decisions D26, D33, D34 under the owner's delegation of 10 Dec 2026, he can overturn them; ticket
// check 12's amendments for W-119a): a GENERATED finding longer than one empty slide no longer refuses the deck. It starts
// on a fresh slide and continues on the following ones, cut only between whole units (c13GeneratedUnits: a sentence, or one
// fund's readings in a list of figure lines); a later piece prints under the driver heading marked "(continued)", without
// bullet mark, rule id or data-quality line. A finding with a sentence (or one line) longer than a slide is left out and
// counted ("its text is longer than one slide"), decided before paging; if every finding is left out the slide prints its
// notes only.
// W-119b (D31, D33, D34 under the same delegation): an analyst's edited text longer than a slide continues too, cut at its
// sentences by the ONE abbreviation-safe splitter (sentenceUnits, here, re-exported by C-07), and only without an accepted
// sentence end within a slide at the last whole word, marked " (continued)". c13LeftOutKeys tells C-07 and C-14 which
// findings this slide leaves out, so they do not point here for them.

import type { ObservationCard, ObservationsVM } from '../../../views/observations-vm.ts';
import { BOTH_HEADING_NOTE } from '../../../views/observations-vm.ts';
import { WORDING_AWAITING_OWNER } from '../../../observations/compose.ts';
import type { PptxPresentation, PptxTextRun } from '../pptxgen-types.ts';
import { chromeSlide, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { FIT, fitBlocks } from '../fit.ts';
import { inchBox } from '../units.ts';
import { lintText } from '../text-lint.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, noteBoxHeight, xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeLevel, placeNotes, sentence } from './C-15-analytics-equity.ts';
import { observationUploadDetails, uploadLevels, type ObservationUpload } from '../../upload-marks.ts';
import type { Composition } from '../../../observations/compose.ts';
import { deckDataQuality, deckLeftOutSentence, deckSetAsideSentences, deckWithheldSentence } from '../deck-reasons.ts';

// ---------------------------------------------------------------------------------------------------------------
// Shared: the text of a card on a slide (C-07, C-13)

export const SET_ASIDE_STALE = 'An analyst edit was set aside: evidence changed';
/** Default awaiting the owner: an edit whose lint is not clean is set aside like a stale one. */
export const SET_ASIDE_LINT = 'An analyst edit was set aside: it does not pass the text lint';
export const SET_ASIDE_TAIL = 'the generated text is printed';

export type SetAside = 'stale' | 'lint';
export type DeckText = { text: string; edited: boolean; setAside: SetAside | null } | { leftOut: string };

const lintClean = (t: string): boolean => lintText([{ text: t, context: 'text' }]).length === 0;

/** The text a slide prints for a card (see the header). The card must already be XML-safe. */
export function deckTextOf(card: ObservationCard): DeckText {
  let setAside: SetAside | null = null;
  if (card.edit) {
    if (card.edit.stale) setAside = 'stale';
    else if (card.edit.lint.length > 0 || !lintClean(card.edit.text) || card.edit.text.trim() === '') setAside = 'lint';
    else return { text: card.edit.text, edited: true, setAside: null };
  }
  if (card.text === null || card.text.trim() === '') return { leftOut: 'no text' };
  if (!lintClean(card.text)) return { leftOut: 'its text does not pass the deck text lint' };
  return { text: card.text, edited: false, setAside };
}

/** A card as a slide names it: its rule and, when the rule fires more than once, its subject (the view-model's). */
export function cardName(card: Pick<ObservationCard, 'ruleId' | 'subject'>): string {
  return card.subject ? `${card.ruleId} (${card.subject})` : card.ruleId;
}

/**
 * W-66b B3: the set-aside sentences of one slide: one a reason, with the exact number of edits set aside on the slide and
 * every card named, in print order (two stale edits on two CON-01 cards read as two).
 */
export function setAsideSentences(list: readonly { kind: SetAside; card: Pick<ObservationCard, 'ruleId' | 'subject'> }[]): string[] {
  const out: string[] = [];
  for (const [kind, lead] of [['stale', 'evidence changed'], ['lint', 'it does not pass the text lint']] as const) {
    const names = list.filter((x) => x.kind === kind).map((x) => cardName(x.card));
    if (names.length === 0) continue;
    const n = names.length === 1 ? '1 analyst edit was set aside' : `${names.length} analyst edits were set aside`;
    out.push(`${n}: ${lead} (${names.join('; ')}); ${SET_ASIDE_TAIL}.`);
  }
  return out;
}

/** W-66b B2: a card's data quality as section 3 prints it ("Data quality: <status>.") and its status notes, in order. */
export function dataQualityText(card: Pick<ObservationCard, 'status' | 'statusNotes'>): string {
  return [`Data quality: ${card.status}.`, ...card.statusNotes.map((n) => sentence(n))].join(' ');
}

/** The sentence counting the cards left out, by reason, naming the rules; null when none. */
export function leftOutSentence(left: readonly { ruleId: string; reason: string }[], where: string): string | null {
  if (left.length === 0) return null;
  const byReason = new Map<string, string[]>();
  for (const l of left) byReason.set(l.reason, [...(byReason.get(l.reason) ?? []), l.ruleId]);
  const parts = [...byReason].map(([r, ids]) => `${ids.length} with ${r} (${ids.join(', ')})`);
  return `${left.length} ${left.length === 1 ? 'observation is' : 'observations are'} left out of ${where}: ${parts.join('; ')}.`;
}

/** Default awaiting the owner: the sentence for a card a part of which is withheld by the no-advice guard. */
export function withheldSentence(ruleIds: readonly string[]): string | null {
  if (ruleIds.length === 0) return null;
  return `A part of ${ruleIds.join(', ')} is withheld (${WORDING_AWAITING_OWNER}); the other parts are printed.`;
}

/** The lead of every observation slide: the scope (XML-safe) and the portfolio's as-on date, as C-11 words it. */
export function observationLead(scopeLabel: string, asOnText: string | null): string[] {
  return [...(scopeLabel === '' ? [] : [sentence(xmlSafe(scopeLabel))]), ...(asOnText ? [`Portfolio as on ${xmlSafe(asOnText)}.`] : [])];
}

export const hasWithheld =(c: ObservationCard): boolean => c.parts.some((p) => p.text === WORDING_AWAITING_OWNER);

/** W-104a fix 1 / W-119a: whether a part's text ends a sentence ("." "!" or "?" at its end). The one predicate of the
 * cut of a generated text, shared by C-07 (c07GeneratedUnits) and C-13 (c13GeneratedUnits). */
export const endsSentence = (t: string): boolean => /[.!?]$/.test(t.trimEnd());

/** Words after which a full stop does not end a sentence (compared without case and without the stop; the Moderator's
 * default, W-104a fixes 1 and 2). "Lakh" is a word, not an abbreviation, and is not listed. Moved here unchanged from C-07
 * by W-119b (ticket check 12, W-119b amendment 1: ONE splitter for C-07 and C-13); C-07 re-exports it as C07_ABBREVIATIONS. */
export const SENTENCE_ABBREVIATIONS: readonly string[] = [
  'rs', 'ltd', 'inc', 'co', 'corp', 'pvt', 'mr', 'mrs', 'ms', 'dr', 'no', 'st', 'vs', 'viz', 'e.g', 'i.e', 'etc', 'approx', 'est', 'sr', 'jr',
  'govt', 'mgmt', 'dept', 'assn', 'bros', 'estd', 'regd', 'fig', 'avg', 'max', 'min', 'amt', 'qty', 'yr', 'yrs', 'mth', 'mths', 'qtr',
  'cr', 'crs', 'lk', 'bn', 'mn', 'pct', 'ref', 'sec', 'vol',
  'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
];
/**
 * The ONE abbreviation-safe sentence splitter of an analyst's edited text (the Moderator's decisions D31 with its addition
 * and D34, under the owner's delegation of 10 Dec 2026; he can overturn them). Written for C-07 by W-104a (fixes 1 and 2),
 * moved here by W-119b so that the Review Snapshot (C-07, re-exported as c07EditedUnits) and the Observations slide (C-13)
 * cut an edit at the same places. A split is made ONLY after ".", "!" or "?" followed by white space and then an upper-case
 * letter. After a full stop there is NO split when the word before it:
 *   - is in SENTENCE_ABBREVIATIONS;
 *   - holds a full stop of its own after a letter ("U.S.", "U.K.", "p.a.", "H.D.F.C.", "e.g.", "i.e."; a decimal such as
 *     "12.5%" is a figure, not an abbreviation);
 *   - is a single letter (an initial, "A. Kumar");
 *   - has letters but no vowel (a, e, i, o, u, y: "Mgmt.", "Pvt.", "Ltd.");
 *   - is three letters or fewer and starts with an upper-case letter ("Sr.", "Co.", "Inc.").
 * A NUMBER BEFORE A FULL STOP MAY END A SENTENCE: "He paid Rs. 25. The next fund ..." is split after "25." (a figure has no
 * letter, so none of the tests above holds; the accepted choice of D31's addition, so "No. 12. Then" splits after "12.").
 * After "!" or "?" (W-119b, the reviews' residual "Yahoo! Finance", "Which? Magazine") there is a split ONLY when the word
 * before the mark starts with a lower-case letter ("is it due? The fund ..."); a word starting with a capital, a digit or a
 * sign gives NO split (a name holding the mark). A full stop followed by a digit or a lower-case word is never a split. In
 * doubt there is no split: a longer unit only makes a row give way sooner or a slide break at a whole word, which is safe.
 * An edit with no accepted split is one unit. The text is split at the white space, so the units joined with one space give
 * the text back (white space runs become one space).
 * What remains: an abbreviation of four or more letters that has a vowel and is in no list (for example "Approxm." or
 * "Mngmnt." written another way) can still be taken for a sentence end in an analyst's own free text (D31's accepted
 * residual); and a real sentence that ends in "!" or "?" after a capitalised word ("Ask Rao? Then ...") is not split there.
 * Generated text is never cut with this splitter (it is cut at whole labelled parts or between funds).
 */
export function sentenceUnits(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (const m of text.matchAll(/([.!?])(\s+)(?=\p{Lu})/gu)) {
    const at = m.index!;
    // the word before the mark, without an opening bracket or quote
    const raw = /[("'\[]*([^\s("'\[]\S*)$/.exec(text.slice(start, at))?.[1] ?? '';
    if (m[1] === '.') {
      const word = raw.toLowerCase();
      const abbreviation = word.length <= 1 || SENTENCE_ABBREVIATIONS.includes(word) || /\p{L}\./u.test(word)
        || (/\p{L}/u.test(word) && !/[aeiouy]/.test(word)) || (raw.length <= 3 && /^\p{Lu}/u.test(raw));
      if (abbreviation) continue;
    } else if (!/^\p{Ll}/u.test(raw)) continue;
    out.push(text.slice(start, at + 1));
    start = at + 1 + m[2]!.length;
  }
  out.push(text.slice(start));
  return out.filter((u) => u !== '');
}

/**
 * W-119a: one unit of the cut of a generated card on the Observations slide. 'sentence': a labelled part (or parts that are
 * one sentence, D32), never split; 'group': the Evidence lines of one fund (ticket check 12 amendment 2; the Moderator's
 * decision D34 under the owner's delegation of 10 Dec 2026, he can overturn it: a list of figure lines breaks only BETWEEN
 * funds), its `lines` the same text cut at its own lines (used only when the fund's block alone is taller than a slide).
 */
export type C13Unit = { text: string; kind: 'sentence' | 'group'; lines: readonly string[] };
const FULL_ORDER = ['Diagnosis', 'Evidence', 'Implication', 'Action'] as const;

/**
 * W-119a (ticket check 12, amendments 2 and 3): the units of a GENERATED card's text, in the order of `card.text`
 * (compose.ts: Diagnosis, Evidence, Implication, Action; a withheld part is not in the text). The Evidence part is one unit a
 * fund group when the card carries `evidenceGroups` (each ends ";" and the last "."); a part not ending a sentence joins
 * the part after it (endsSentence, as C-07). The units joined with one space give `card.text` exactly; when they would not,
 * the card's labelled parts are tried without groups, and then the whole text is one unit (never split at a guessed sentence
 * end: the abbreviation-safe splitter of an analyst's text is piece W-119b's).
 */
export function c13GeneratedUnits(card: Pick<ObservationCard, 'parts' | 'text' | 'evidenceGroups'>): C13Unit[] {
  const text = card.text ?? '';
  const parts = FULL_ORDER.flatMap((l) => card.parts.filter((p) => p.label === l && p.text !== WORDING_AWAITING_OWNER))
    .map((p) => ({ label: p.label, text: p.text.trim() })).filter((p) => p.text !== '');
  const build = (withGroups: boolean): C13Unit[] => {
    const atoms: (C13Unit & { ends: boolean })[] = [];
    const groups = withGroups ? card.evidenceGroups ?? null : null;
    for (const p of parts) {
      if (p.label === 'Evidence' && groups && groups.length > 0 && `${groups.flat().join('; ')}.` === p.text) {
        groups.forEach((g, i) => {
          const end = i < groups.length - 1 ? ';' : '.';
          atoms.push({ text: `${g.join('; ')}${end}`, kind: 'group', lines: g.map((l, j) => (j < g.length - 1 ? `${l};` : `${l}${end}`)), ends: true });
        });
      } else atoms.push({ text: p.text, kind: 'sentence', lines: [], ends: endsSentence(p.text) });
    }
    const units: C13Unit[] = [];
    let acc: C13Unit | null = null;
    for (const a of atoms) {
      acc = acc ? { text: `${acc.text} ${a.text}`, kind: 'sentence', lines: [] } : { text: a.text, kind: a.kind, lines: a.lines };
      if (a.ends) { units.push(acc); acc = null; }
    }
    if (acc) units.push(acc);
    return units;
  };
  for (const withGroups of [true, false]) {
    const units = build(withGroups);
    if (units.length > 0 && units.map((u) => u.text).join(' ') === text) return units;
  }
  return [{ text, kind: 'sentence', lines: [] }];
}

/** W-119a (D33, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the reason a
 * generated finding is left out of the slide when a sentence of it (or one evidence line) is longer than one slide.
 * W-119b (the financial review's N2): worded to fit leftOutSentence's frame "<n> with <reason> (<rule>)", as "no text" does:
 * "1 with its text longer than one slide (PERF-06)" (D33's words, the verb dropped; no new word). */
export const C13_TOO_LONG = 'its text longer than one slide';
/** W-115d1a (the Moderator's decision D151 under the owner's delegation of 10 Dec 2026; he can overturn it; ticket item A10 as
 * amended by ticket check 27 amendment 2): C-13's count of the cards it leaves out ends by saying their full text is not in
 * this deck ("full": a card too long for this slide can print cut on the Review Snapshot, with CONTINUED_NOT_IN_DECK). Added
 * here only, never inside the shared deckLeftOutSentence, which the Review Snapshot also prints. */
export function c13LeftOutSentence(left: readonly { ruleId: string; reason: string }[]): string | null {
  const s = deckLeftOutSentence(left, 'this slide');
  if (s === null) return null;
  return `${s.slice(0, -1)}; ${left.length === 1 ? 'its full text is' : 'their full texts are'} not in this deck.`;
}

/** W-119b: the mark at the end of a slide's piece of an analyst's edit that breaks inside a sentence (D34: no accepted
 * sentence end within a slide, so it breaks at the last whole word); the existing word of C-21 and C-24. */
export const C13_CONTINUED_MARK = ' (continued)';

/**
 * W-119b (the financial review V-116b F1: two long findings under one driver heading have look-alike continuation slides).
 * PROPOSAL FOR THE MODERATOR (the words are confirmed or changed HERE, in one place; returning null everywhere gives W-119a's
 * unlabelled continuation back): a later piece of a GENERATED finding opens with a short label taken word for word from the
 * finding's own generated sentence, then " (continued): ". Only these phrases are taken (the first that matches the
 * Diagnosis, else the Implication; the sentence ends as the rule bank words it, so a fund name cannot be taken for it):
 *   - PERF-06 switch review: "lag on all three readings, 1Y, 3Y and 5Y" / "lag on both the 1Y and 3Y readings" (any two);
 *   - PERF-06 watch: "lag on the 1Y reading only" (any one);
 *   - PERF-07: "The same benchmark" (D43, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can
 *     overturn it; fix round 1 of the financial review's B1): "Lag the same benchmark" was untrue in front of the funds
 *     that BEAT it, which a later piece usually starts with; the sentence's own words "the same benchmark" are true of
 *     both sides.
 * Each label is true of every fund that can follow it: a PERF-06 finding holds only funds lagging on exactly the readings
 * named. The first letter is made upper-case ("Lag on all three readings, 1Y, 3Y and 5Y (continued): F14x ..."); "lags"
 * stays as the sentence has it for one fund. Any other finding, and an analyst's edit, gets no label (null).
 */
export function c13ContinuationLabel(card: Pick<ObservationCard, 'parts'>): string | null {
  const PHRASES: readonly [RegExp, string | null][] = [
    [/\b(lags? on (?:all three readings, 1Y, 3Y and 5Y|both the [135]Y and [135]Y readings|the [135]Y reading only)), so (?:it|they) warrants? (?:a switch review rather than continued monitoring|continued monitoring)\.$/, null],
    [/\blags? the same benchmark that .* beats?(?: comfortably)?[.:]/, 'The same benchmark'],
  ];
  for (const label of ['Diagnosis', 'Implication'] as const) {
    const t = card.parts.find((p) => p.label === label && p.text !== WORDING_AWAITING_OWNER)?.text.trim();
    if (!t) continue;
    for (const [re, fixed] of PHRASES) {
      const m = re.exec(t);
      if (m) return fixed ?? `${m[1]!.charAt(0).toUpperCase()}${m[1]!.slice(1)}`;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// C-13

export const C13_ID = 'C-13';
/** The slide title (the deck plan's "Observations"): a default awaiting the owner. */
export const C13_TITLE = 'Observations';
/** Bullets a slide at most (rule bank §4 item 5: 6 to 8 a slide; the ticket's 8). */
export const C13_PER_SLIDE = 8;
export const C13_LAYOUT = { x: 13, w: 934, bulletIndent: 10, bulletGap: 3, groupGap: 10, textBoxBudget: 10 } as const;
/** CR-0049: the pages are made at body (9 pt); then the text of each page grows to at most this size and the room left stands between
 * its headings, up to `gapMax` points, so that a page uses its height. A heading is `heading` points larger than the text under it. */
export const C13_FIT = { max: 12, gapMax: 40, heading: 2 } as const;
/**
 * The sizes built (decision D9): since CR-0049 the bullets are sized to the page, 9 to 12 pt, so no fixed size is declared.
 * C13_LAYOUT.textBoxBudget (decision D87 (1), the Moderator's under the owner's delegation of 10 Dec 2026; W-115a2): what the
 * component can draw: 3 chrome boxes (title, footnote, preview marker) + 3 drivers (risk, return, both) x (heading + bullets) + 1 notes box = 10.
 */
export const C13_SIZES = { dense: false, roles: {} } as const satisfies SizeDeclaration;
const BULLET = String.fromCharCode(0x2022);

/** `first`: the entry prints with its bullet and data-quality line (a whole finding, or the first piece of a long one);
 * false for a later piece (W-119a). `edited`: the text is the analyst's. */
type Entry = { driver: string; heading: string; note: string | null; card: ObservationCard; text: string; quality: string; setAside: SetAside | null; withheld: boolean; edited: boolean; first: boolean };

export type C13Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null;
  /** W-74b: the scope's holdings read from an uploaded statement and which rules read the look-through (upload-marks.ts). */
  upload?: ObservationUpload;
  /** W-115a1 (E6; ticket check 19 amendment 8): the composition the view-model was built from: each bullet's data-quality line
   * is the deck form read from its observation (deck-reasons.ts deckDataQuality); without it no data-quality line prints. */
  composition?: Pick<Composition, 'shown' | 'qualifiers'>;
  /** W-115d1a (the Moderator's decision D151 (1) under the owner's delegation of 10 Dec 2026; he can overturn it; ticket check
   * 27 amendment 1): protected sentences of the deck printed after the lead (the negative-value sentence in a deck without the
   * Review Snapshot); none by default. */
  extraNotes?: readonly string[];
};
export type C13Result = {
  pages: number;
  /** The card keys printed on each page, in order (lesson (d): each card once). */
  printed: string[][];
  /** W-119a: the number of pieces each printed card is cut into (1: whole; more: it continues on the following pages). */
  pieces: Record<string, number>;
  leftOut: { ruleId: string; reason: string }[];
  overflowNotes: string[];
  footnotes: string[];
  boxes: string[][];
  charts: [];
};

/** Whether the slide exists: at least one narrative card (a qualifier, driver "none", is not in the narrative). */
export function c13Included(vm: ObservationsVM | null | undefined): boolean {
  return !!vm && vm.groups.some((g) => g.items.length > 0);
}

/**
 * W-119b (the Moderator's decision D33 confirmed in Set 11, "the pointer is fixed", under the owner's delegation of 10 Dec
 * 2026; he can overturn it): the keys of the cards this scope's Observations slide LEAVES OUT as longer than one slide
 * (C13_TOO_LONG; a card with no text or failing the deck lint is left out by deckTextOf, which C-07 and C-14 already
 * apply themselves), computed by the very code renderC13 runs before it pages (planC13),
 * on the same inputs, so the Review Snapshot (C-07) and the SWOT slide (C-14) of the same deck never point to the
 * Observations slide for a finding it does not hold. screen-deck.ts computes it once a deck and gives it to both.
 */
export function c13LeftOutKeys(vm: ObservationsVM, scopeLabel: string, asOnText: string | null, measure: Measure, upload?: ObservationUpload, composition?: Pick<Composition, 'shown' | 'qualifiers'>, extraNotes?: readonly string[]): ReadonlySet<string> {
  if (!c13Included(vm)) return new Set();
  return planC13(vm, { logo: null, previewMarker: null, measure, scopeLabel, asOnText, ...(upload ? { upload } : {}), ...(composition ? { composition } : {}), ...(extraNotes && extraNotes.length > 0 ? { extraNotes } : {}) }).leftOutKeys;
}

export function renderC13(pptx: PptxPresentation, source: ObservationsVM, opts: C13Options): C13Result {
  const { leftOut, printable, fitsPage, notesFit, cutOf, editedCut, footOf, bulletH, top, measure, L, size, dqSize } = planC13(source, opts);
  // Pages: at most C13_PER_SLIDE bullets, and only what fits above that page's notes; a heading repeats "(continued)".
  const pages: Entry[][] = [];
  let page: Entry[] = [];
  for (const e of printable) {
    if (!fitsPage([e])) {
      // today's refusal stays only for notes that alone leave no room on a slide (W-119b: an edited text continues too)
      if (!notesFit(e)) throw new Error(`C-13: the observation ${cardName(e.card)} and the notes that must stay with it do not fit an empty slide`);
      const pieces = e.edited ? editedCut(e) : cutOf(e)!;
      // W-119a: a long finding starts on a fresh page; the page of its last piece takes the next findings as usual
      if (page.length > 0) pages.push(page);
      pieces.slice(0, -1).forEach((x) => pages.push([x]));
      page = [pieces[pieces.length - 1]!];
      continue;
    }
    if (page.length > 0 && (page.length >= C13_PER_SLIDE || !fitsPage([...page, e]))) { pages.push(page); page = []; }
    page.push(e);
  }
  if (page.length > 0) pages.push(page);
  // D33 / amendment 5: every narrative card left out: one slide with its notes only (the lead and the left-out sentence)
  if (pages.length === 0) pages.push([]);
  return drawC13(pptx, pages, leftOut, opts, { footOf, bulletH, top, measure, L, size, dqSize });
}

/** W-119b: everything C-13 decides before it pages (the entries, the left-out cards, the measures and the cuts), shared by
 * renderC13 and c13LeftOutKeys so that both take the same decision. */
function planC13(source: ObservationsVM, opts: C13Options) {
  if (!c13Included(source)) throw new Error('C-13: the scope has no fired observation');
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const L = C13_LAYOUT;
  const size = typeSize('body');
  const leftOut: C13Result['leftOut'] = [];
  const leftOutKeys = new Set<string>();
  const entries: Entry[] = [];
  // W-115a1 (the Moderator's decisions D102, D103, D106 under the owner's delegation of 10 Dec 2026, he can overturn them): the
  // slide prints the deck forms (deck-reasons.ts): no status in capitals, no framework note, no rule id, no mark; the workbook
  // keeps the working forms of the helpers above
  const obsById = new Map([...(opts.composition?.shown ?? []), ...(opts.composition?.qualifiers ?? [])].map((x) => [x.observation.id, x.observation]));
  const deckQuality = (c: ObservationCard): string => { const o = obsById.get(c.id); return o ? xmlSafe(deckDataQuality(o, c.statusNotes)) : ''; };
  for (const g of vm.groups) {
    for (const card of g.items) {
      const t = deckTextOf(card);
      if ('leftOut' in t) { leftOut.push({ ruleId: card.ruleId, reason: t.leftOut }); continue; }
      entries.push({ driver: g.driver, heading: g.heading, note: g.note, card, text: t.text, quality: deckQuality(card), setAside: t.setAside, withheld: !t.edited && hasWithheld(card), edited: t.edited, first: true });
    }
  }
  const lead = observationLead(opts.scopeLabel, opts.asOnText);
  // W-119a: `left` grows when a finding is left out as longer than one slide (decided before paging, below)
  let left = c13LeftOutSentence(leftOut);
  const extra = opts.extraNotes ?? [];
  // W-115d1a fix (the Moderator's decision D155 (F3) under the owner's delegation of 10 Dec 2026; he can overturn it): the extra
  // notes print on the FIRST page only (once a deck): the page that opens with the first printable finding (its first piece),
  // or the notes-only page; by card key and piece flag, never by words. Updated when a finding is left out as too long.
  let firstKey: string | undefined = entries[0]?.card.key;
  const firstPage = (es: readonly Entry[]): boolean => es.length === 0 || (es[0]!.first && es[0]!.card.key === firstKey);
  const protectedOf = (es: readonly Entry[]): string[] => {
    // W-115b (D27c, the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the "both"
    // heading's note carries a working mark and is not printed on a deck (compared by equality with the exported constant)
    const notes = [...new Set(es.flatMap((e) => (e.note && e.note !== BOTH_HEADING_NOTE ? [e.note] : [])))];
    const asides = deckSetAsideSentences(es.flatMap((e) => (e.setAside ? [{ kind: e.setAside }] : [])));
    const withheld = deckWithheldSentence(new Set(es.filter((e) => e.withheld).map((e) => e.card.key)).size);
    return [...lead, ...(firstPage(es) ? extra : []), ...notes, ...asides, ...(withheld ? [withheld] : []), ...(left ? [left] : [])];
  };
  // W-74b: the upload line of a page, when an observation printed on it comes from a rule that reads the look-through
  const detailsOf = (es: readonly Entry[]) => observationUploadDetails(opts.upload, es.map((e) => e.card.ruleId));
  // (five names, else the count line, which is required: W-74c; when even it leaves no room the existing paging and refusal decide)
  const footOf = (es: readonly Entry[]) => {
    const levels = uploadLevels(detailsOf(es));
    if (levels.length > 1) levels[0] = { ...levels[0]!, maxBoxH: Number.POSITIVE_INFINITY };
    let f = placeLevel(protectedOf(es), [], levels[0]!, [], measure, MAX_NOTE_BOX);
    for (const next of levels.slice(1)) {
      if (top + heightOf(es) <= FLOW_LAYOUT.bottom - noteBoxHeight(f.box, measure) + 1e-9) break;
      f = placeLevel(protectedOf(es), [], next, [], measure, MAX_NOTE_BOX);
    }
    return f;
  };
  // W-66b F4: the room for the notes is kept per page, from that page's own notes.
  const reserveOf = (es: readonly Entry[]): number => noteBoxHeight(footOf(es).box, measure);
  const top = FLOW_LAYOUT.top;
  const textW = L.w - L.bulletIndent;
  const dqSize = typeSize('footnote');
  // W-66b B2: each bullet carries its card's data quality and status notes under it, as section 3 prints them.
  // W-119a: a later piece of a long finding prints without the bullet mark and without the data-quality line (measured as printed).
  // CR-0049: the quality line prints at its own size; above the paging size it keeps the room of a line of the text, so the box holds its text at any size.
  const qualityAt = (z: number): number => (z > size ? z : dqSize);
  const bulletH = (e: Entry, z: number = size): number => (e.first
    ? measure.lines(`${BULLET} ${e.text}`, z, false, textW) * z * FIT.leading + (e.quality === '' ? 0 : measure.lines(e.quality, qualityAt(z), false, textW) * qualityAt(z) * FIT.leading)
    : measure.lines(e.text, z, false, textW) * z * FIT.leading) + L.bulletGap;
  const heightOf = (es: readonly Entry[]): number => es.reduce((y, e, i) => y + (i === 0 ? FLOW_LAYOUT.labelH : e.driver !== es[i - 1]!.driver ? L.groupGap + FLOW_LAYOUT.labelH : 0) + bulletH(e), 0);
  const fitsPage = (es: readonly Entry[]): boolean => top + heightOf(es) <= FLOW_LAYOUT.bottom - reserveOf(es) + 1e-9;

  // ---- W-119a: a generated finding longer than one empty slide continues on the following slides --------------------------
  // The Moderator's decisions D26, D33 and D34 under the owner's delegation of 10 Dec 2026 (he can overturn them), with
  // ticket check 12's amendments for W-119a: the finding is cut into pieces at its units (c13GeneratedUnits: whole sentences,
  // and between funds in a list of figure lines); a fund's block taller than a slide alone breaks at its own lines; a sentence
  // or a single line longer than a slide sends the finding to the left-out path (C13_TOO_LONG), decided BEFORE paging, so
  // the owner's sentence is never printed in part. Piece 1 prints as a whole finding does (bullet, data-quality line, its
  // set-aside and withheld notes); a later piece prints under its driver heading, which the existing logic marks
  // "(continued)", with no bullet mark, no rule id and no data-quality line. W-119b: a later piece of a generated finding
  // opens with its continuation label when it has one (c13ContinuationLabel, the proposal for the Moderator).
  const labelMemo = new Map<string, string | null>();
  const labelOf = (e: Entry): string | null => {
    if (e.edited) return null;
    if (!labelMemo.has(e.card.key)) labelMemo.set(e.card.key, c13ContinuationLabel(e.card));
    return labelMemo.get(e.card.key)!;
  };
  const pieceOf = (e: Entry, units: readonly string[], first: boolean): Entry => {
    if (first) return { ...e, text: units.join(' ') };
    const label = labelOf(e);
    return { ...e, text: `${label ? `${label} (continued): ` : ''}${units.join(' ')}`, quality: '', setAside: null, withheld: false, first: false };
  };
  /**
   * W-119b (the Moderator's decisions D34 and D31 with its addition, under the owner's delegation of 10 Dec 2026; he can
   * overturn them): an analyst's edited text longer than one empty slide continues on the following slides like a generated
   * finding (fresh slide, the first piece with its bullet and notes, later pieces under the "(continued)" heading). It is cut
   * at its sentences (sentenceUnits, the ONE abbreviation-safe splitter C-07 uses); each piece takes the most whole sentences
   * that fit, measured as printed. Only a sentence that does not fit an empty slide (no accepted sentence end within a slide)
   * breaks at the last whole word that fits, and then that piece ends with " (continued)"; a single word longer than a slide
   * breaks at the last code point that fits. No edited text makes the deck refuse (refusing is worse, D34).
   */
  const editedCut = (e: Entry): Entry[] => {
    const pieces: { text: string; open: boolean }[] = [];
    let cur = '';
    const join = (a: string, b: string) => (a ? `${a} ${b}` : b);
    const fits = (t: string, open: boolean) => fitsPage([pieceOf(e, [open ? `${t}${C13_CONTINUED_MARK}` : t], pieces.length === 0)]);
    const close = (open: boolean) => { pieces.push({ text: cur, open }); cur = ''; };
    /** The most leading items (k >= 1 is not promised: 0 when none fits) whose join after `cur` fits with the mark. */
    const most = (items: readonly string[], sep: string): number => {
      let lo = 0;
      let hi = items.length;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (fits(join(cur, items.slice(0, mid).join(sep)), true)) lo = mid; else hi = mid - 1; }
      return lo;
    };
    for (const s of sentenceUnits(e.text)) {
      if (fits(join(cur, s), false)) { cur = join(cur, s); continue; }
      if (cur !== '' && fits(s, false)) { close(false); cur = s; continue; }
      // no accepted sentence end within a slide: the sentence breaks at the last whole word that fits
      let rest = s.split(/\s+/).filter((w) => w !== '');
      while (rest.length > 0) {
        if (fits(join(cur, rest.join(' ')), false)) { cur = join(cur, rest.join(' ')); break; }
        const k = most(rest.slice(0, -1), ' ');
        if (k > 0) { cur = join(cur, rest.slice(0, k).join(' ')); rest = rest.slice(k); close(true); continue; }
        if (cur !== '') { close(false); continue; }
        // a single word longer than a slide: its last code point that fits
        const chars = [...rest[0]!];
        const c = Math.max(1, most(chars.map((x) => x), ''));
        cur = chars.slice(0, c).join('');
        rest = [chars.slice(c).join(''), ...rest.slice(1)].filter((w) => w !== '');
        close(true);
      }
    }
    if (cur !== '') close(false);
    return pieces.map((p, k) => pieceOf(e, [p.open ? `${p.text}${C13_CONTINUED_MARK}` : p.text], k === 0));
  };
  /** Whether the page's protected notes leave room for its heading at all (else the existing refusal stands). */
  const notesFit = (e: Entry): boolean => top + FLOW_LAYOUT.labelH <= FLOW_LAYOUT.bottom - reserveOf([e]) + 1e-9;
  /** The pieces of a generated finding that does not fit one empty page, or null when a unit (after a fund's block is cut
   * at its own lines) does not fit an empty page alone. */
  const cutOf = (e: Entry): Entry[] | null => {
    type U = { text: string; kind: 'sentence' | 'group' | 'line' };
    const flat: U[] = [];
    const units = c13GeneratedUnits(e.card);
    for (let i = 0; i < units.length; i++) {
      const u = units[i]!;
      const alone = (t: string, at: number) => fitsPage([pieceOf(e, [t], at === 0)]);
      if (alone(u.text, flat.length)) { flat.push({ text: u.text, kind: u.kind }); continue; }
      if (u.kind !== 'group') return null;
      for (const l of u.lines) {
        if (!alone(l, flat.length)) return null;
        flat.push({ text: l, kind: 'line' });
      }
    }
    // greedy: each piece takes whole units while it fits an empty page, measured as printed
    const pieces: U[][] = [];
    let cur: U[] = [];
    for (const u of flat) {
      if (cur.length > 0 && !fitsPage([pieceOf(e, [...cur, u].map((x) => x.text), pieces.length === 0)])) { pieces.push(cur); cur = []; }
      cur.push(u);
    }
    pieces.push(cur);
    // amendment 7: the last piece carries at least one fund group with a closing sentence (move the last group along)
    if (pieces.length > 1) {
      const lastP = pieces[pieces.length - 1]!;
      const prev = pieces[pieces.length - 2]!;
      const moved = prev[prev.length - 1]!;
      if (lastP.every((x) => x.kind === 'sentence') && prev.length > 1 && moved.kind !== 'sentence'
        && fitsPage([pieceOf(e, [moved, ...lastP].map((x) => x.text), false)])) { prev.pop(); lastP.unshift(moved); }
    }
    return pieces.map((p, k) => pieceOf(e, p.map((x) => x.text), k === 0));
  };
  // D33: the findings left out as longer than one slide, decided before paging against an empty page whose notes hold the
  // lead and the left-out sentence (repeated until the set stops growing, as the sentence takes room).
  let printable = entries;
  for (;;) {
    const out = printable.filter((e) => !e.edited && !fitsPage([e]) && notesFit(e) && cutOf(e) === null);
    if (out.length === 0) break;
    for (const e of out) { leftOut.push({ ruleId: e.card.ruleId, reason: C13_TOO_LONG }); leftOutKeys.add(e.card.key); }
    printable = printable.filter((e) => !out.includes(e));
    firstKey = printable[0]?.card.key;
    left = c13LeftOutSentence(leftOut);
  }
  return { leftOut, leftOutKeys, printable, fitsPage, notesFit, cutOf, editedCut, footOf, bulletH, top, measure, L, size, dqSize };
}

type C13Draw = Pick<ReturnType<typeof planC13>, 'footOf' | 'bulletH' | 'top' | 'measure' | 'L' | 'size' | 'dqSize'>;

function drawC13(pptx: PptxPresentation, pages: readonly Entry[][], leftOut: C13Result['leftOut'], opts: C13Options, d: C13Draw): C13Result {
  const { footOf, bulletH, top, measure, L, size, dqSize } = d;
  const overflowNotes: string[] = [];
  const footnotes: string[] = [];
  const boxes: string[][] = [];
  const printed: string[][] = [];
  const seenHeading = new Set<string>();
  pages.forEach((es, p) => {
    const foot = footOf(es);
    const reserve = noteBoxHeight(foot.box, measure);
    const slide = chromeSlide(pptx, { title: C13_TITLE, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    footnotes.push(foot.text);
    boxes.push(foot.box);
    if (foot.box.length > 0) {
      const h = noteBoxHeight(foot.box, measure) - C21_LAYOUT.noteBoxGap;
      if (h + C21_LAYOUT.noteBoxGap > reserve + 1e-9) throw new Error(`C-13: the notes of page ${p + 1} need more room than kept`);
      slide.addText(foot.box.join(' '), {
        ...inchBox({ x: CHROME.footnote.x, y: FLOW_LAYOUT.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
        color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: `${C13_ID} notes`,
      });
    }
    // One text box per heading segment of the page.
    const segments: { driver: string; heading: string; items: Entry[] }[] = [];
    for (const e of es) {
      const last = segments[segments.length - 1];
      if (last && last.driver === e.driver) last.items.push(e); else segments.push({ driver: e.driver, heading: e.heading, items: [e] });
    }
    const fit = fitBlocks({ x: L.x, y: top, w: L.w, h: FLOW_LAYOUT.bottom - reserve - top }, (z) => segments.map((s) => FLOW_LAYOUT.labelH + s.items.reduce((a, e) => a + bulletH(e, z), 0)), { max: C13_FIT.max, min: size }, { min: L.groupGap, max: C13_FIT.gapMax });
    segments.forEach((s, k) => {
      const at = fit.boxes[k]!;
      const continued = seenHeading.has(s.driver);
      seenHeading.add(s.driver);
      sectionLabel(slide, L.x, at.y, L.w - 13, { text: continued ? `${s.heading} (continued)` : s.heading, name: `${C13_ID} ${s.driver} heading`, size: fit.size + C13_FIT.heading });
      const runs: PptxTextRun[] = s.items.flatMap((e, i): PptxTextRun[] => (e.first ? (e.quality === ''
        ? [{ text: `${BULLET} ${e.text}`, options: { ...(i < s.items.length - 1 ? { breakLine: true } : {}) } }]
        : [
          { text: `${BULLET} ${e.text}`, options: { breakLine: true } },
          { text: e.quality, options: { fontSize: dqSize, italic: true, color: colour('textFootnote'), ...(i < s.items.length - 1 ? { breakLine: true } : {}) } },
        ]) : [
        // W-119a: a later piece of a long finding: its text only, a continuation paragraph under the "(continued)" heading
        { text: e.text, options: { ...(i < s.items.length - 1 ? { breakLine: true } : {}) } },
      ]));
      slide.addText(runs, {
        ...inchBox({ x: L.x, y: at.y + FLOW_LAYOUT.labelH, w: L.w, h: at.h - FLOW_LAYOUT.labelH }), fontFace: FONT, fontSize: fit.size, color: colour('textBody'),
        align: 'left', valign: 'top', margin: [L.bulletIndent, 0, 0, 0], objectName: `${C13_ID} ${s.driver} bullets`,
      });
    });
    printed.push(es.map((e) => e.card.key));
  });
  const pieces: Record<string, number> = {};
  for (const k of printed.flat()) pieces[k] = (pieces[k] ?? 0) + 1;
  return { pages: pages.length, printed, pieces, leftOut, overflowNotes, footnotes, boxes, charts: [] };
}

/** C-13 for one scope's view-model, as a content renderer of the frame builder. */
export function c13Renderer(vm: ObservationsVM, scopeLabel: string, asOnText: string | null, measure: Measure, upload?: ObservationUpload, composition?: Pick<Composition, 'shown' | 'qualifiers'>, extraNotes?: readonly string[]): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C13_ID) throw new Error(`the C-13 renderer cannot draw ${slide.id}`);
    const r = renderC13(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, ...(upload ? { upload } : {}), ...(composition ? { composition } : {}), ...(extraNotes && extraNotes.length > 0 ? { extraNotes } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
