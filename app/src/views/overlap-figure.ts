// What the overlap and fund-house view-models share: one Figure from an engine value, and the notes a screen collects.
// No arithmetic here either: the number is the engine's, passed on unrounded (architecture §6.1 rule 3).

import type { Value } from '../model/value.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { MissingStatus } from '../model/status.ts';
import { PARTIAL_NOTE, STALE_NOTE } from './note-mark.ts';
import { STATUS } from '../model/status.ts';
import type { Figure, Note } from './overview-vm.ts';
import { STATUS_PHRASE, displayCount, displayMoney, displayPct, scaleMoney } from './format.ts';
import { statusNoteId } from './notes.ts';

export type FigureKind = 'money' | 'pct' | 'count';

/** The notes a view-model refers to: fixed sentences by id, and one sentence per status a figure shows. Output in first-use order. */
export class NoteBook {
  private readonly texts = new Map<string, string>();

  /** Registers a note once; the id is returned for a figure's `notes`. */
  add(id: string, text: string): string {
    if (!this.texts.has(id)) this.texts.set(id, text);
    return id;
  }

  /** The note of a missing, stale or partial status (the overview's wording), registered on first use. */
  status(status: MissingStatus): string {
    const text = status === STATUS.PARTIAL ? PARTIAL_NOTE
      : status === STATUS.STALE ? STALE_NOTE
        : `A dash marks a figure that is missing: ${STATUS_PHRASE[status]}.`;
    return this.add(statusNoteId(status), text);
  }

  list(): Note[] {
    return [...this.texts].map(([id, text]) => ({ id, text }));
  }
}

/** One figure: the engine's value, the same in the display unit, its one display, and the notes that display needs. */
export function makeFigure(book: NoteBook, unit: DisplayUnit, key: string, x: Value<number>, kind: FigureKind, extraNotes: readonly string[] = []): Figure {
  const display = kind === 'money' ? displayMoney(x, unit) : kind === 'pct' ? displayPct(x) : displayCount(x);
  const notes: string[] = [];
  if (display.footnoteStatus !== null) notes.push(book.status(display.footnoteStatus));
  for (const id of extraNotes) if (!notes.includes(id)) notes.push(id);
  return { key, value: x, shown: kind === 'money' ? scaleMoney(x, unit) : x, display, notes };
}
