// CR-0069 (W-297; U-71): the capital gains report in the page's state: one upload of section 1, beside the base file and the
// transactions file, through the same stages. It is read only once a base file is accepted (it is read against the review's
// investors); a new base file, an unreadable one and Remove clear it with the family (KI-001), and its results do not hold
// back the downloads. Client data: in this browser's memory only, never stored and never logged. The file's bytes are kept
// beside the loaded record, outside the state, only so that an answer about repeated rows can read the file again.

import type { UploadStage } from '../model/source.ts';
import type { LoadError } from '../model/review.ts';
import { scrubText, type CgRepeatAnswer, type CgReviewContext } from '../ingest/capital-gains.ts';
import type { LoadedCgFile } from '../ingest/load-cg.ts';
import type { UploadError } from './upload-slot.ts';
import type { AppState } from './store.ts';
import { DEFAULT_FAMILY_LABEL } from '../views/labels.ts';
import { canAcceptCg } from '../views/cg-slot.ts';

/** The analyst's answers about repeated rows: by sale event, and one for every sale not answered on its own. */
export type CgRepeats = { byEvent: Readonly<Record<string, CgRepeatAnswer>>; all: CgRepeatAnswer | null };

export type CgState = {
  stage: UploadStage | null;
  fileName: string | null;
  size: number;
  loaded: LoadedCgFile | null;
  error: UploadError | null;
  repeats: CgRepeats;
  /** The financial year section 7 shows (its start year); null: the one the view picks (the review's year first). */
  year: number | null;
  /** Remounts the file input after a pick or Remove, so the same file can be picked again (KI-089). */
  inputKey: number;
};

export type CgAction =
  | { type: 'cg-picked'; fileName: string; bytes: Uint8Array }
  | { type: 'cg-unreadable'; fileName: string; size: number }
  | { type: 'cg-accept' }
  | { type: 'cg-remove' }
  /** The answer for the repeated rows of one sale, or (eventId null) for every sale at once. */
  | { type: 'cg-repeat'; eventId: string | null; answer: CgRepeatAnswer }
  | { type: 'cg-year'; year: number };

/** What the reader is given beside the file. */
export type CgReadOptions = { review: CgReviewContext; repeatAnswers?: { byEvent?: Readonly<Record<string, CgRepeatAnswer>>; all?: CgRepeatAnswer } };
export type CgReader = (bytes: Uint8Array, fileName: string, opts: CgReadOptions) => LoadedCgFile | LoadError;

const NO_REPEATS: CgRepeats = Object.freeze({ byEvent: Object.freeze({}) as Readonly<Record<string, CgRepeatAnswer>>, all: null });

export function emptyCg(inputKey: number): CgState {
  return { stage: null, fileName: null, size: 0, loaded: null, error: null, repeats: NO_REPEATS, year: null, inputKey };
}

/** Such files often carry the investor's PAN in their name: it is removed before the name is kept (design §3). */
const cleanName = (name: string): string => scrubText(name).text;

/** The bytes of each report read, for the time its record lives. */
const bytesOf = new WeakMap<LoadedCgFile, Uint8Array>();

const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** The review as the reader joins the report's names to it: each investor by the file's name and the analyst's. */
export function cgReviewContext(s: AppState): CgReviewContext {
  return {
    clients: (s.review?.clients ?? []).map((c) => ({ id: c.id, label: c.label, displayLabel: c.displayLabel })),
    familyLabel: s.labels.family === DEFAULT_FAMILY_LABEL ? null : s.labels.family,
  };
}

function read(s: AppState, reader: CgReader, bytes: Uint8Array, fileName: string, repeats: CgRepeats): LoadedCgFile | UploadError {
  let out: LoadedCgFile | LoadError;
  try {
    out = reader(bytes, fileName, { review: cgReviewContext(s), repeatAnswers: { byEvent: repeats.byEvent, ...(repeats.all ? { all: repeats.all } : {}) } });
  } catch (err) {
    return { kind: 'review-failed', message: messageOf(err) };
  }
  if ('cg' in out) bytesOf.set(out, bytes);
  return out;
}

/** The report's part of the state after an action; the same object when nothing changes. */
export function cgReduce(s: AppState, a: CgAction, baseAccepted: boolean, reader: CgReader | undefined): CgState {
  const u = s.cg;
  switch (a.type) {
    case 'cg-picked': {
      if (!baseAccepted) return u;
      const fileName = cleanName(a.fileName);
      const picked: CgState = { ...emptyCg(u.inputKey + 1), stage: 'upload', fileName, size: a.bytes.length };
      if (!reader) return { ...picked, error: { kind: 'review-failed', message: 'this build has no reader for a capital gains report' } };
      const out = read(s, reader, a.bytes, fileName, NO_REPEATS);
      return 'cg' in out ? { ...picked, stage: 'validate', loaded: out } : { ...picked, error: out };
    }
    case 'cg-unreadable':
      if (!baseAccepted) return u;
      return { ...emptyCg(u.inputKey + 1), stage: 'upload', fileName: cleanName(a.fileName), size: a.size, error: { kind: 'unreadable', message: 'the browser could not read the file' } };
    case 'cg-accept':
      return canAcceptCg(u, baseAccepted) ? { ...u, stage: 'review' } : u;
    case 'cg-remove':
      return emptyCg(u.inputKey + 1);
    case 'cg-repeat': {
      const bytes = u.loaded ? bytesOf.get(u.loaded) : undefined;
      if (!u.loaded || u.error !== null || !bytes || !reader) return u;
      if (a.eventId !== null && !u.loaded.cg.events.some((e) => e.id === a.eventId)) return u;
      const repeats: CgRepeats = a.eventId === null ? { byEvent: NO_REPEATS.byEvent, all: a.answer } : { ...u.repeats, byEvent: { ...u.repeats.byEvent, [a.eventId]: a.answer } };
      const out = read(s, reader, bytes, u.fileName ?? '', repeats);
      return 'cg' in out ? { ...u, loaded: out, repeats } : { ...u, stage: 'validate', error: out };
    }
    case 'cg-year':
      return u.year === a.year ? u : { ...u, year: a.year };
  }
}

/** The report in use: accepted and not failed; else null (every reader of the report goes through here). */
export function acceptedCg(s: AppState): LoadedCgFile | null {
  return s.cg.stage === 'review' && s.cg.error === null ? s.cg.loaded : null;
}
