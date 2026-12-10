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

import type { ObservationCard, ObservationsVM } from '../../../views/observations-vm.ts';
import { WORDING_AWAITING_OWNER } from '../../../observations/compose.ts';
import type { PptxPresentation, PptxTextRun } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import { lintText } from '../text-lint.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, noteBoxHeight, xmlSafeCopy } from './C-21-holdings-sheet.ts';
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeLevel, placeNotes, sentence } from './C-15-analytics-equity.ts';
import { observationUploadDetails, uploadLevels, type ObservationUpload } from '../../upload-marks.ts';

// ---------------------------------------------------------------------------------------------------------------
// Shared: the text of a card on a slide (C-07, C-13)

export const SET_ASIDE_STALE = 'An analyst edit was set aside: evidence changed';
/** Default awaiting the owner: an edit whose lint is not clean is set aside like a stale one. */
export const SET_ASIDE_LINT = 'An analyst edit was set aside: it does not pass the text lint';
export const SET_ASIDE_TAIL = 'the generated text is printed (default awaiting the owner)';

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
  return [sentence(xmlSafe(scopeLabel)), ...(asOnText ? [`Portfolio as on ${xmlSafe(asOnText)}.`] : [])];
}

export const hasWithheld =(c: ObservationCard): boolean => c.parts.some((p) => p.text === WORDING_AWAITING_OWNER);

// ---------------------------------------------------------------------------------------------------------------
// C-13

export const C13_ID = 'C-13';
/** The slide title (the deck plan's "Observations"): a default awaiting the owner. */
export const C13_TITLE = 'Observations';
/** Bullets a slide at most (rule bank §4 item 5: 6 to 8 a slide; the ticket's 8). */
export const C13_PER_SLIDE = 8;
export const C13_LAYOUT = { x: 13, w: 934, bulletIndent: 10, lineHeight: 10.8, dqLineHeight: 9.6, bulletGap: 3, groupGap: 10, textBoxBudget: 5 } as const;
/**
 * The sizes built, declared (decision D9, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can
 * overturn it; no visual change): the bullets of each driver at body (9 pt). C13_LAYOUT.textBoxBudget (decision D10, the
 * same delegation): the largest count in the AC-20 test decks (title, footnote, preview marker, a heading, its bullets).
 */
export const C13_SIZES = {
  dense: false,
  roles: { 'C-13 risk bullets': 'body', 'C-13 return bullets': 'body', 'C-13 both bullets': 'body' },
} as const satisfies import('../chrome.ts').SizeDeclaration;
const BULLET = String.fromCharCode(0x2022);

type Entry = { driver: string; heading: string; note: string | null; card: ObservationCard; text: string; quality: string; setAside: SetAside | null; withheld: boolean };

export type C13Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null;
  /** W-74b: the scope's holdings read from an uploaded statement and which rules read the look-through (upload-marks.ts). */
  upload?: ObservationUpload;
};
export type C13Result = {
  pages: number;
  /** The card keys printed on each page, in order (lesson (d): each card once). */
  printed: string[][];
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

export function renderC13(pptx: PptxPresentation, source: ObservationsVM, opts: C13Options): C13Result {
  if (!c13Included(source)) throw new Error('C-13: the scope has no fired observation');
  const vm = xmlSafeCopy(source);
  const { measure } = opts;
  const L = C13_LAYOUT;
  const size = typeSize('body');
  const leftOut: C13Result['leftOut'] = [];
  const entries: Entry[] = [];
  for (const g of vm.groups) {
    for (const card of g.items) {
      const t = deckTextOf(card);
      if ('leftOut' in t) { leftOut.push({ ruleId: card.ruleId, reason: t.leftOut }); continue; }
      entries.push({ driver: g.driver, heading: g.heading, note: g.note, card, text: t.text, quality: dataQualityText(card), setAside: t.setAside, withheld: !t.edited && hasWithheld(card) });
    }
  }
  if (entries.length === 0) throw new Error(`C-13: no observation of the scope has a text that can be printed (${leftOut.map((l) => l.ruleId).join(', ')})`);
  const lead = observationLead(opts.scopeLabel, opts.asOnText);
  const left = leftOutSentence(leftOut, 'this slide');
  const protectedOf = (es: readonly Entry[]): string[] => {
    const notes = [...new Set(es.flatMap((e) => (e.note ? [e.note] : [])))];
    const asides = setAsideSentences(es.flatMap((e) => (e.setAside ? [{ kind: e.setAside, card: e.card }] : [])));
    const withheld = withheldSentence([...new Set(es.filter((e) => e.withheld).map((e) => e.card.ruleId))]);
    return [...lead, ...notes, ...asides, ...(withheld ? [withheld] : []), ...(left ? [left] : [])];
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
  const bulletH = (e: Entry): number => measure.lines(`${BULLET} ${e.text}`, size, false, textW) * L.lineHeight
    + measure.lines(e.quality, dqSize, false, textW) * L.dqLineHeight + L.bulletGap;
  const heightOf = (es: readonly Entry[]): number => es.reduce((y, e, i) => y + (i === 0 ? FLOW_LAYOUT.labelH : e.driver !== es[i - 1]!.driver ? L.groupGap + FLOW_LAYOUT.labelH : 0) + bulletH(e), 0);
  const fitsPage = (es: readonly Entry[]): boolean => top + heightOf(es) <= FLOW_LAYOUT.bottom - reserveOf(es) + 1e-9;

  // Pages: at most C13_PER_SLIDE bullets, and only what fits above that page's notes; a heading repeats "(continued)".
  const pages: Entry[][] = [];
  let page: Entry[] = [];
  for (const e of entries) {
    if (page.length > 0 && (page.length >= C13_PER_SLIDE || !fitsPage([...page, e]))) { pages.push(page); page = []; }
    if (!fitsPage([e])) throw new Error(`C-13: the observation ${cardName(e.card)} and the notes that must stay with it do not fit an empty slide`);
    page.push(e);
  }
  if (page.length > 0) pages.push(page);

  const overflowNotes: string[] = [];
  const footnotes: string[] = [];
  const boxes: string[][] = [];
  const printed: string[][] = [];
  const seenHeading = new Set<string>();
  pages.forEach((es, p) => {
    const slide = pptx.addSlide();
    const foot = footOf(es);
    const reserve = noteBoxHeight(foot.box, measure);
    addChrome(slide, { title: C13_TITLE, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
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
    let yy = top;
    segments.forEach((s, k) => {
      if (k > 0) yy += L.groupGap;
      const continued = seenHeading.has(s.driver);
      seenHeading.add(s.driver);
      sectionLabel(slide, L.x, yy, L.w - 13, { text: continued ? `${s.heading} (continued)` : s.heading, name: `${C13_ID} ${s.driver} heading` });
      yy += FLOW_LAYOUT.labelH;
      const h = s.items.reduce((a, e) => a + bulletH(e), 0);
      const runs: PptxTextRun[] = s.items.flatMap((e, i) => [
        { text: `${BULLET} ${e.text}`, options: { breakLine: true } },
        { text: e.quality, options: { fontSize: dqSize, italic: true, color: colour('textFootnote'), ...(i < s.items.length - 1 ? { breakLine: true } : {}) } },
      ]);
      slide.addText(runs, {
        ...inchBox({ x: L.x, y: yy, w: L.w, h }), fontFace: FONT, fontSize: size, color: colour('textBody'),
        align: 'left', valign: 'top', margin: [L.bulletIndent, 0, 0, 0], objectName: `${C13_ID} ${s.driver} bullets`,
      });
      yy += h;
    });
    printed.push(es.map((e) => e.card.key));
  });
  return { pages: pages.length, printed, leftOut, overflowNotes, footnotes, boxes, charts: [] };
}

/** C-13 for one scope's view-model, as a content renderer of the frame builder. */
export function c13Renderer(vm: ObservationsVM, scopeLabel: string, asOnText: string | null, measure: Measure, upload?: ObservationUpload): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C13_ID) throw new Error(`the C-13 renderer cannot draw ${slide.id}`);
    const r = renderC13(pptx, vm, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, ...(upload ? { upload } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
