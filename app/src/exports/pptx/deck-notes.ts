// The footnote and the plain words of the allocation and analytics slides of the client-ready deck (CR-0038). A slide of the deck
// carries one footnote of at most two lines and no speaker notes, so its sentences are given in the order they matter and what
// does not fit is left out (the dashboard's own screens carry every note). The deck prints no marker beside a figure and "NA" for a
// figure that is not known, so a note worded for a marker or for a dash is worded here for the slide. Figures are never changed.

import type { Figure } from '../../views/overview-vm.ts';
import type { UploadItem } from '../upload-marks.ts';
import { LT_UPLOAD_MARK } from '../../views/lookthrough.ts';
import { MISSING_MARKER, PARTIAL_MARKER, STALE_MARKER } from '../../config/formats.ts';
import { DECK_EMPTY } from './deck-format.ts';
import { CHROME, FOOTNOTE_LINES, typeSize } from './chrome.ts';
import type { Measure } from './measure.ts';
import { xmlSafe } from './postprocess.ts';

/** A sentence, or its forms from the fullest to the shortest. */
export type FootSentence = string | readonly string[] | null;
export type DeckFootnote = { text: string; dropped: string[] };

/** The footnote: each sentence once, in the order given, in the first of its forms that still fits `lines`; the rest left out. */
export function deckFootnote(sentences: readonly FootSentence[], measure: Measure, lines: number = FOOTNOTE_LINES): DeckFootnote {
  const kept: string[] = [];
  const dropped: string[] = [];
  const fits = (s: string): boolean => measure.lines([...kept, s].join(' '), typeSize('footnote'), false, CHROME.footnote.w) <= lines;
  for (const s of sentences) {
    const forms = (s === null ? [] : typeof s === 'string' ? [s] : s).map((x) => xmlSafe(x.trim())).filter((x) => x !== '');
    if (forms.length === 0 || forms.some((x) => kept.includes(x))) continue;
    const form = forms.find(fits);
    if (form === undefined) dropped.push(forms[0] as string); else kept.push(form);
  }
  return { text: kept.join(' '), dropped };
}

const marked = (): RegExp => new RegExp(` \\((?:${PARTIAL_MARKER}|${STALE_MARKER})\\)`, 'g');

/** A sentence of views/insights.ts as the deck prints it: no marker after a figure, no words on the data's coverage. */
export const plainInsight = (text: string): string => text.replace(marked(), () => '').replace(/ \((?:partial coverage|stale data)(?:, (?:partial coverage|stale data))*\)/g, () => '');

/** A view-model's note as the deck prints it; null for one that only explains a marker the deck does not print. */
export function plainNote(text: string): string | null {
  if (/^[ps] marks /.test(text)) return null;
  const t = text.replace(/^[ps]: /, () => '').replace(/^A dash marks /, () => `${DECK_EMPTY.unknown} marks `).replace(/^Why a dash: /, () => `Why ${DECK_EMPTY.unknown}: `);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Whether a figure rests on data past its date: the deck prints no "s", so the footnote says it. */
export const staleSentence = (figures: readonly Figure[]): string | null => (figures.some((f) => f.display.marker === STALE_MARKER) ? 'Some figures rest on older data.' : null);

/** A figure's text without a marker; "NA" when it is not known. */
export const plainFigure = (f: Figure): string => (f.display.text === MISSING_MARKER || f.display.text === '' ? DECK_EMPTY.unknown : f.display.text);

/** The view-model's unit in a header as the deck prints it: "(Cr.)" and "(L)" become the rupee sign and the unit's name. */
export const headerUnit = (header: string, unitName: string): string => header.replace(/\((?:Cr\.?|L|Lakhs?|Crores?)\)/, () => `(${unitName.replace(' ', () => '\u00A0')})`);

/** The holdings (or funds) read from an uploaded statement, by count, with their date when it is one. */
export function uploadSentence(items: readonly UploadItem[], noun: readonly [string, string]): string | null {
  if (items.length === 0) return null;
  const marks = [...new Set(items.map((x) => x.mark))];
  const date = marks.length === 1 && (marks[0] as string).startsWith(`${LT_UPLOAD_MARK}, `) ? ` (${(marks[0] as string).slice(LT_UPLOAD_MARK.length + 2).replace(/ \(.*\)$/, () => '')})` : '';
  return `${items.length} ${items.length === 1 ? `${noun[0]} is` : `${noun[1]} are`} read from an ${LT_UPLOAD_MARK}${date}.`;
}

/** `(PROPOSED)` after a title: the slide of the portfolio after the proposed changes. */
export const proposedTitle = (title: string): string => `${title} (Proposed)`;

/** A name cut to `width` points with an ellipsis: whole words where that keeps two thirds of the room. */
export function cutToWidth(name: string, width: number, size: number, bold: boolean, measure: Measure): string {
  if (measure.width(name, size, bold) <= width) return name;
  const chars = [...name];
  const dots = '...';
  while (chars.length > 1 && measure.width(chars.join('') + dots, size, bold) > width) chars.pop();
  const cut = chars.join('');
  const space = cut.lastIndexOf(' ');
  return `${(space > cut.length * 0.66 ? cut.slice(0, space) : cut).trimEnd()}${dots}`;
}

/** The dashboard's labels of a fund's record and size, in the plain words of the deck; every other word and figure stands. */
const PLAIN_LABELS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\breads? (?:a )?Persistent underperformer\b/g, 'is behind its peers'],
  [/\breads? (?:a )?Consistent outperformer\b/g, 'is ahead of its peers'],
  [/\b[Tt]he Consistent outperformers\b/g, 'the funds ahead of their peers'],
  [/\b[Tt]he Persistent underperformers\b/g, 'the funds behind their peers'],
  [/\ba Consistent outperformer\b/g, 'ahead of its peers'],
  [/\ba Persistent underperformer\b/g, 'behind its peers'],
  [/\bConsistent outperformers?\b/g, 'ahead of peers'],
  [/\bPersistent underperformers?\b/g, 'behind peers'],
  [/\bOverlapping exposure\b/g, 'overlaps other funds'],
  [/\bsub-?scale floors?\b/gi, 'size floors'],
  [/\bsub-?scale\b/gi, 'small'],
];
export const plainReading = (text: string): string => {
  const t = PLAIN_LABELS.reduce((a, [re, to]) => a.replace(re, () => to), text);
  return t === text ? t : t.charAt(0).toUpperCase() + t.slice(1);
};
