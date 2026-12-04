// The MF Screener data pack slot of section 1, its status line in the review bar and the absence sentence (M10, D-026,
// architecture §6.9). Pure: the slot's state (the page store keeps it, ui/store.ts) in, the words out. The new app has no
// sidebar (tabs across the top, D-037), so the §6.9 "sidebar" line is the review bar's status line.
//
// Nothing here is a score, rank or other pack figure (D-026): only the pack's cycle, kind, flags, month-ends, file
// counts, warnings and reasons, as the reader and the store give them (services/screener-intake.ts).
//
// Defaults awaiting the owner (each is marked so on screen):
//   - the words for a pack whose SHA-256 has not been compared with the published MANIFEST.json yet (the store keeps
//     `validated: 'not-checked'` until that manifest exists, M11);
//   - STALE DATA is not computed: §6.9 needs "the reference vintage" and Q-21 counts Screener cycles, and the code defines
//     neither for the pack, so the line shows the cycle date only and says the check is not available.

import type { IntakeResult } from '../services/screener-intake.ts';
import type { StoreState, StoredPackMeta } from '../services/screener-store.ts';
import type { SourceFile } from '../model/source.ts';
import type { SourceFileId } from '../model/ids.ts';
import type { UploadStage } from '../model/source.ts';
import { SCREENER_PACK_PARSER } from '../services/screener-intake.ts';
import { formatDay, parseDayText } from '../engine/dates.ts';
import { missing, present } from '../engine/value.ts';
import { STATUS } from '../model/status.ts';

/** The pack being read, with the reader's progress (files done of the total, and the file being read). */
export type ScreenerReading = { fileName: string; size: number; done: number; total: number; file: string };

/** The slot's state in the page store. It is not family data: a new base file, Remove and a failed review keep it. */
export type ScreenerState = {
  reading: ScreenerReading | null;
  /** The outcome of the last pick that was read. */
  last: IntakeResult | null;
  /** A pick or a Remove the page could not complete (the browser could not read the file; its storage failed). */
  failure: { fileName: string | null; message: string } | null;
  /** A file picked while another was being read: refused, by name. */
  busy: string | null;
  /** A file that was refused while another was read, after that read has ended: the notice stays (past tense) until the next
   * pick or Remove. `busy` is cleared when the read ends. */
  skipped: string | null;
  /** What this browser's store holds; null until it has been read. */
  stored: StoreState | null;
  /** Remounts the file input after a pick, so the same file can be picked again (KI-089). */
  inputKey: number;
};

export const NO_SCREENER: ScreenerState = Object.freeze({ reading: null, last: null, failure: null, busy: null, skipped: null, stored: null, inputKey: 0 });

/** The §6.9 absence sentence. */
export const ABSENCE_SENTENCE = 'MF Screener data pack not loaded: scores, ranks and Screener ratios are not shown';
/** Where the pack is loaded, named after the sentence. */
export const ABSENCE_SLOT = 'Load it in the "MF Screener data pack" slot of section 1, Uploads and inputs.';

/** Marks a wording or rule the documents do not give. */
export const DEFAULT_AWAITING_OWNER = '(default awaiting the owner)';

/** The words for `validated: 'not-checked'`: a default awaiting the owner. */
export const NOT_CHECKED_TEXT = `not checked against the published manifest yet ${DEFAULT_AWAITING_OWNER}`;

/** Why STALE DATA is not shown (Q-21; architecture §6.9). */
export const STALE_NOT_AVAILABLE =
  `STALE DATA: not available. The reference vintage it compares with and the way Q-21 counts Screener cycles are not defined in the code yet, so only the cycle date is shown ${DEFAULT_AWAITING_OWNER}.`;

/** "15 Oct 2026" for "2026-10-15"; the text as given when it is not a date. */
export function cycleText(cycle: string): string {
  const d = parseDayText(cycle);
  return d === null ? cycle : formatDay(d);
}

const listText = (xs: readonly string[]): string => (xs.length ? xs.map(cycleText).join(', ') : 'none');
const kindText = (k: 'monthly' | 'backfill'): string => (k === 'monthly' ? 'Monthly pack' : 'Holdings backfill pack');

const VALIDATED_TEXT: Readonly<Record<StoredPackMeta['validated'], string>> = {
  'in-published-manifest': 'validated pack',
  'not-in-published-manifest': 'not in the published manifest',
  'not-checked': NOT_CHECKED_TEXT,
};

export type StatusTone = 'ok' | 'warn' | 'crit' | 'idle';

/** The review bar's line (§6.9 "Sidebar"): the stored pack's cycle date and its status, or "not loaded". */
export type ScreenerStatusLine = { text: string; status: string | null; tone: StatusTone };

export function screenerStatusLine(s: ScreenerState): ScreenerStatusLine {
  if (s.stored === null) {
    return s.failure ? { text: 'MF Screener data: not loaded', status: null, tone: 'idle' } : { text: 'MF Screener data: reading this browser\'s storage', status: null, tone: 'idle' };
  }
  const c = s.stored.current;
  if (!c) return { text: 'MF Screener data: not loaded', status: null, tone: 'idle' };
  return {
    text: `MF Screener data: cycle ${cycleText(c.cycle)}`,
    status: VALIDATED_TEXT[c.validated],
    tone: c.validated === 'in-published-manifest' ? 'ok' : 'warn',
  };
}

/** The absence sentence, naming the slot, when no current pack is stored; null when one is (every screen that needs the
 * pack shows it: section 1's slot and section 5). */
export function screenerAbsence(s: ScreenerState): string | null {
  if (s.stored?.current) return null;
  return `${ABSENCE_SENTENCE}. ${ABSENCE_SLOT}`;
}

export type Line = { label: string; text: string };

export type ScreenerSlotVM = {
  /** The slot's class: dashed when empty, solid tan when a pack is stored, solid red after a refusal or a failure. */
  cls: string;
  chip: string;
  tone: StatusTone;
  /** The stage strip: Upload while reading starts, Validate while read or refused there, Review once stored. */
  stage: UploadStage | null;
  progress: string | null;
  /** A second file picked while this read runs (present tense). */
  busy: string | null;
  /** A second file picked while an earlier read ran, which has ended since (past tense). */
  skipped: string | null;
  /** The last pick's result, when stored or already loaded. */
  result: { heading: string; lines: Line[]; warnings: string[] } | null;
  refusal: { heading: string; reason: string; file: string | null; details: string[]; kept: string } | null;
  failure: string | null;
  /** The current pack this browser holds. */
  stored: Line[] | null;
  history: string | null;
  problems: string[];
  stale: string | null;
  canRemove: boolean;
  removeReason: string;
  absence: string | null;
};

function overviewLines(p: NonNullable<IntakeResult['pack']>): Line[] {
  const lines: Line[] = [
    { label: 'Cycle', text: cycleText(p.cycle) },
    { label: 'Kind', text: kindText(p.kind) },
    { label: 'Provisional', text: p.provisional ? 'Yes: the pack says it is provisional or carries its own failed validation' : 'No' },
    { label: 'Month-ends of fund holdings', text: listText(p.holdingsMonthEnds) },
  ];
  if (p.kind === 'backfill') lines.push({ label: 'Earlier cycles carried', text: listText(p.backfillCycles) });
  lines.push({ label: 'Files', text: String(p.files) });
  return lines;
}

function storedLines(m: StoredPackMeta): Line[] {
  return [
    { label: 'Cycle', text: cycleText(m.cycle) },
    { label: 'Kind', text: kindText(m.kind) },
    { label: 'Provisional', text: m.provisional ? 'Yes' : 'No' },
    { label: 'File', text: m.fileName },
    { label: 'Month-ends of fund holdings', text: listText(m.holdingsMonthEnds) },
    { label: 'Files kept in this browser', text: String(m.files.length) },
    { label: 'Published manifest', text: VALIDATED_TEXT[m.validated] },
  ];
}

export function screenerSlotView(s: ScreenerState): ScreenerSlotVM {
  const current = s.stored?.current ?? null;
  const last = s.last;
  const refused = last && last.status === 'refused' ? last : null;
  const accepted = last && last.status !== 'refused' ? last : null;

  let chip: string;
  let tone: StatusTone;
  let stage: UploadStage | null;
  if (s.reading) {
    chip = 'Reading';
    tone = 'idle';
    stage = 'validate';
  } else if (s.failure) {
    chip = 'Not read';
    tone = 'crit';
    stage = 'upload';
  } else if (refused) {
    chip = current ? 'Refused: the stored pack is kept' : 'Refused';
    tone = 'crit';
    stage = refused.stage === 'read' ? 'validate' : 'preview';
  } else if (current) {
    chip = current.provisional ? 'Stored, provisional' : 'Stored';
    tone = current.provisional ? 'warn' : 'ok';
    stage = 'review';
  } else if (s.stored === null) {
    chip = 'Checking this browser';
    tone = 'idle';
    stage = null;
  } else {
    chip = 'Not loaded';
    tone = 'idle';
    stage = null;
  }

  const r = s.reading;
  const progress = r
    ? r.total > 0
      ? `Reading ${r.fileName}: ${r.done} of ${r.total} files checked${r.file ? ` (${r.file})` : ''}.`
      : `Reading ${r.fileName}.`
    : null;

  const result = accepted
    ? {
        heading: accepted.status === 'stored'
          ? 'Stored in this browser.'
          : 'Already loaded: this pack (the same SHA-256) is stored; nothing changed.',
        lines: [
          ...overviewLines(accepted.pack),
          { label: 'Replaced', text: accepted.replaced ? `the pack of cycle ${cycleText(accepted.replaced)} (its month-end holdings are kept as history)` : 'nothing' },
          { label: 'Month-ends skipped', text: accepted.skippedMonthEnds.length ? `${listText(accepted.skippedMonthEnds)} (already stored from a newer cycle, which is kept)` : 'none' },
        ],
        warnings: [...accepted.pack.warnings],
      }
    : null;

  const refusal = refused
    ? {
        heading: refused.stage === 'read' ? 'Refused at Validate: the pack breaks its contract.' : 'Refused: the pack was read but not stored.',
        // the store's reasons name cycles as ISO dates; the slot's other lines use the house form
        reason: refused.stage === 'store' ? refused.reason.replace(/\b\d{4}-\d{2}-\d{2}\b/g, cycleText) : refused.reason,
        file: refused.file,
        details: [...refused.details],
        kept: current ? `Nothing was stored; the pack of cycle ${cycleText(current.cycle)} is kept.` : 'Nothing was stored.',
      }
    : null;

  const history = s.stored && s.stored.history.length
    ? `Month-end holdings kept as history from ${s.stored.history.length} earlier ${s.stored.history.length === 1 ? 'pack' : 'packs'} (cycles ${s.stored.history.map((h) => cycleText(h.cycle)).join(', ')}).`
    : null;

  const canRemove = current !== null && s.reading === null;
  return {
    cls: `upload-slot${s.failure || refused ? ' is-error' : current ? ' is-loaded' : ''}`,
    chip,
    tone,
    stage,
    progress,
    busy: s.busy ? `${s.busy} was not read: another pack is being read. Pick it again when that one is done.` : null,
    skipped: s.skipped ? `${s.skipped} was not read: another pack was being read at the time. It can be picked again.` : null,
    result,
    refusal,
    failure: s.failure ? `${s.failure.fileName ? `${s.failure.fileName}: ` : ''}${s.failure.message}` : null,
    stored: current ? storedLines(current) : null,
    history,
    problems: s.stored ? [...s.stored.problems] : [],
    stale: current ? STALE_NOT_AVAILABLE : null,
    canRemove,
    removeReason: current === null ? 'No pack is stored.' : s.reading ? 'A pack is being read.' : 'Removes the current pack from this browser; the month-end holdings kept as history stay.',
    absence: screenerAbsence(s),
  };
}

/**
 * The source register record of the stored pack (role screener-pack, class N, stage Review), or null when none is stored.
 * The record of the last intake is used when it is this pack; after a reload the record is rebuilt from what the store
 * kept, and `bytes` is then the total of the files kept in this browser (the zip's own size is not stored).
 */
export function screenerSource(s: ScreenerState): SourceFile | null {
  const c = s.stored?.current;
  if (!c) return null;
  const last = s.last;
  if (last && last.status !== 'refused' && last.source.id === c.sha256) return { ...last.source, stage: 'review' };
  const d = parseDayText(c.cycle);
  return {
    id: c.sha256 as SourceFileId,
    fileName: c.fileName,
    role: 'screener-pack',
    class: 'N',
    asOn: d === null ? missing(STATUS.NOT_AVAILABLE, `the pack's cycle "${c.cycle}" is not a date`) : present(d, 'date', { sources: [], method: 'the pack manifest cycle_date' }),
    parserVersion: SCREENER_PACK_PARSER,
    stage: 'review',
    bytes: c.files.reduce((t, f) => t + f.bytes, 0),
  };
}
