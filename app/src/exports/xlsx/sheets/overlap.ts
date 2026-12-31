// Overlap (architecture §14 sheet 9; parity row E-83, E-40; plan M4c, A32): the overlap of the FAMILY scope's funds as one
// table, no merged cells. First the numbered fund list (the matrix's funds, numbered as on screen: index + 1), then every
// pair of the engine once, in its order (a then b): the matrix is the fund list plus the pairs (a pair is symmetric and the
// diagonal is 100 by definition, model/lookthrough.ts OverlapPair). Every number is the engine's field, as it is (the
// overlap is already rounded to two decimals by the engine, E-40).
//
// Band (W-85): the screen's colour band, cut at 15%, 35% and 50% (the owner's ruling of 7 Dec 2026, "15 / 35 / 50
// everywhere", KI-401), judged by the screen's own function (views/overlap.ts overlapHeatBandOf, on the figure as printed) and
// printed in the screen legend's words ("Under 15%", "15% to under 35%", "35% to under 50%", "50% or more"; using those words
// here, and giving a pair with no company in common "Under 15%" with 0 in Common Companies, is a DEFAULT AWAITING THE OWNER,
// W-85 question 2). The colours are not printed. A pair without a figure has no band. DIV-03's own thresholds
// (observations/thresholds.json) are not read here and are unchanged.
//
// Note rows: each fund held without a company list (never at 0%), each arbitrage fund held (CR-0076: "Left out", in no overlap by rule), the reason the overlap is unavailable, index overlap
// (E-131 not built) and, when a fund of the sheet is hybrid, the measure sentence and the list naming them (KI-402; one Note row after the
// upload row, a DEFAULT AWAITING THE OWNER, W-85 question 5).
//
// W-118b2 (D19, D24 (a), D36: the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn them): the
// scope picked on the page (scopeOf: its funds and pairs, nothing of the scope dropped) and section 4's overlap choice. With the
// choice as the page starts it (every fund ticked, threshold 0) the sheet is as before. With another choice every fund and pair
// stays, a fund row says in "Ticked" whether it is ticked, a pair row says in "Both ticked, at or above the threshold" (D46) whether
// it is one of the pairs the screen counts at or above the threshold (membership in selectOverlap's pairs, the selection C-17 draws: engine/overlap.ts tickedFunds; no second
// comparison with the threshold here), and one Note row gives the screen's count sentence (overlapCountSentence of the view-model
// built as slide C-17 builds it), or R_C17_SELECTION when fewer than two funds are ticked.

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import type { DayNumber, Value } from '../../../model/value.ts';
import type { LookthroughExport } from './equity-analytics.ts';
import { numCell, strCell, statusOf } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import { STATUS } from '../../../model/status.ts';
import { dayToExcelSerial } from '../../../engine/dates.ts';
import { FAMILY_SCOPE_KEY, scopeNoteOf, scopeOf } from './equity-analytics.ts';
import { selectOverlap, tickedFunds } from '../../../engine/overlap.ts';
import { R_C17_SELECTION } from '../../../views/deck-picker-vm.ts';
import { overlapUploadItems, UPLOAD_NOTE_ROW, uploadNotes } from '../../upload-marks.ts';
import {
  buildOverlapVM, HEAT_LEGEND, heatBandLabel, hybridFundsNote, overlapCountSentence, OVERLAP_ARBITRAGE_NOTE, OVERLAP_SCOPE_NOTE, LISTED_IN_PART_BELOW_PCT, LISTED_IN_PART_NOTE, OVERLAP_MEASURE_NOTE, overlapHeatBandOf,
} from '../../../views/overlap.ts';

/** The four band labels of the screen legend, as printed there. */
const BAND_WORDS = HEAT_LEGEND.filter((e) => e.band !== 'self' && e.band !== 'none').map((e) => e.label).join(', ');
/** The Note row's label of the hybrid funds' row (the measure sentence and the list naming them; a default awaiting the owner). */
export const HYBRID_NOTE_ROW = 'Hybrid funds';

export const OVERLAP_HEADERS = {
  row: 'Row', noA: 'Fund A No.', fundA: 'Fund A', noB: 'Fund B No.', fundB: 'Fund B', pct: 'Overlap (%)', common: 'Common Companies',
  band: `Band (the screen's colour bands: ${BAND_WORDS})`,
  cr: 'Crore', companies: 'Companies', listed: 'Named Companies (%)', asOn: 'As On', status: 'Status', note: 'Note',
  // W-118b2, D36: the two columns of an overlap choice other than the page's first one
  // D46 (fix 1, the Moderator's wording under the owner's delegation of 10 Dec 2026, he can overturn it): the pair flag's heading
  ticked: 'Ticked', inMatrix: 'Both ticked, at or above the threshold',
} as const;
type Col = keyof typeof OVERLAP_HEADERS;
const COLS: readonly Col[] = ['row', 'noA', 'fundA', 'noB', 'fundB', 'pct', 'common', 'band', 'cr', 'companies', 'listed', 'asOn', 'status', 'note'];
/** W-118b2: the columns with an overlap choice: the two flags before Status. */
const CHOICE_COLS: readonly Col[] = ['row', 'noA', 'fundA', 'noB', 'fundB', 'pct', 'common', 'band', 'cr', 'companies', 'listed', 'asOn', 'ticked', 'inMatrix', 'status', 'note'];

/** W-118b2: section 4's overlap choice (the store's OverlapChoice without its chips, which no export reads). */
export type OverlapChoiceExport = { selected: number[] | null; thresholdPct: number };
/** The choice as the page starts it: the funds compared ticked (engine/overlap.ts comparedFunds), threshold 0 (the store's NO_OVERLAP). */
export function isFirstOverlapChoice(c: OverlapChoiceExport | undefined): boolean {
  return c === undefined || (c.selected === null && c.thresholdPct === 0);
}
const YES_NO = (b: boolean): CellSpec => strCell(b ? 'Yes' : 'No');

/** Index overlap (E-131) is not built: until A27 merges, the sheet says so. */
export const INDEX_OVERLAP_NOT_COMPUTED = 'Index overlap: not computed (E-131 not built).';

const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const NUM: StyleSpec = { fmt: 'money', align: 'right' };
const INT: StyleSpec = { fmt: 'int', align: 'right' };
const DATE: StyleSpec = { fmt: 'date', align: 'right' };

/** The colour band of an overlap figure in the screen legend's words (views/overlap.ts overlapHeatBandOf, the figure as printed);
 * null, no Band printed, for a missing figure or one that is not a finite number. */
export function overlapBand(pct: Value<number>): string | null {
  if (pct.kind !== 'value' || !Number.isFinite(pct.v)) return null;
  return heatBandLabel(overlapHeatBandOf(pct.v));
}

type Row = Partial<Record<Col, CellSpec>>;
const v = (x: Value<number>, style: StyleSpec): CellSpec => (x.kind === 'value' ? numCell(x.v, style) : null);
const reason = (x: Value<number>): string | null => (x.kind === 'missing' ? `${x.reason.charAt(0).toUpperCase()}${x.reason.slice(1)}.` : null);
const opt = (s: string | null): CellSpec => (s ? strCell(s) : null);
const date = (d: Value<DayNumber>): CellSpec => (d.kind === 'value' ? numCell(dayToExcelSerial(d.v), DATE) : null);
/** The statuses of a row, each once. */
const join = (xs: ReadonlyArray<string | null>): CellSpec => {
  const s = [...new Set(xs.filter((x): x is string => x !== null && x !== ''))];
  return s.length ? strCell(s.join('; ')) : null;
};

export function overlapSheet(lt: LookthroughExport, label: (id: string) => string, scopeKey: string = FAMILY_SCOPE_KEY, choice?: OverlapChoiceExport): SheetSpec {
  const rows: Row[] = [];
  const got = scopeOf(lt, scopeKey, 'Overlap');
  const withChoice = !isFirstOverlapChoice(choice) && 'scope' in got;
  if ('note' in got) {
    rows.push({ row: strCell('Note'), fundA: strCell(got.note.name), status: strCell(STATUS.NOT_AVAILABLE), note: strCell((got.note.notes ?? []).join(' ')) });
  } else {
    /* W-55b (V-53 F1): the scope this sheet shows, and its standing (a default awaiting the owner) */
    rows.push({ row: strCell('Note'), fundA: strCell(`Scope: ${got.scope.basis.label}`), note: strCell(scopeNoteOf(got.scope)) });
    /* W-118b2 fix 1 (financial review F5): at a client or adviser scope the screen's own sentence on what a scope does to the overlap */
    if (got.scope.basis.scope.kind !== 'family') rows.push({ row: strCell('Note'), fundA: strCell(`Scope: ${got.scope.basis.label}`), note: strCell(OVERLAP_SCOPE_NOTE) });
    const o = got.scope.overlap;
    /* W-74: the funds read from an uploaded statement: one Note row (the line and section 4's dates sentence), the mark in each
       such fund's Note ("Source: <mark>."), and in the Note of each pair that has one ("Fund <n>: <mark>."). The "Source:" and
       "Fund <n>:" words and these places are a DEFAULT AWAITING THE OWNER (the mark itself is section 4's) */
    const marked = overlapUploadItems(o);
    const upNotes = uploadNotes('overlapSheet', [...marked.values()]);
    if (upNotes.length > 0) rows.push({ row: strCell('Note'), fundA: strCell(UPLOAD_NOTE_ROW), note: strCell(upNotes.join(' ')) });
    /* W-85, W-98 (KI-402): the measure sentence and the list naming every hybrid fund of this sheet's list (the sheet lists every fund, not the ticked
       ones), after the upload row so the scope and upload rows keep their places; as on the screen, only where there is a
       pair to show (two or more funds) */
    const hybridNote = o.funds.length < 2 ? null : hybridFundsNote(o.funds.filter((f) => f.hybrid === true).map((f) => ({ number: f.index + 1, label: f.label })));
    if (hybridNote !== null) rows.push({ row: strCell('Note'), fundA: strCell(HYBRID_NOTE_ROW), note: strCell(`${OVERLAP_MEASURE_NOTE} ${hybridNote}`) });
    /* W-118b2: the selection slide C-17 draws (screen-deck.ts), and the screen's count sentence of it */
    const picked = withChoice ? tickedFunds(got.scope.overlap, choice!.selected) : [];
    const selection = withChoice ? selectOverlap(o, { selected: picked, thresholdPct: choice!.thresholdPct }) : null;
    const listed = new Set((selection?.pairs ?? []).map((p) => `${p.a}|${p.b}`));
    if (withChoice && o.unavailable === null && o.funds.length >= 2) {
      const count = picked.length < 2 ? `${R_C17_SELECTION}.` : `${overlapCountSentence(buildOverlapVM({ result: o, selection: selection!, holdings: [] }))}.`;
      rows.push({ row: strCell('Note'), fundA: strCell(OVERLAP_HEADERS.inMatrix), note: strCell(count) });
    }
    const pairMarks = (a: number, b: number): string[] => [a, b].flatMap((i) => { const m = marked.get(i); return m ? [`Fund ${i + 1}: ${m.mark}.`] : []; });
    for (const f of o.funds) {
      const inPart = f.listedPct.kind === 'value' && f.listedPct.v < LISTED_IN_PART_BELOW_PCT;
      rows.push({
        row: strCell('Fund'), noA: numCell(f.index + 1, INT), fundA: strCell(f.label), cr: v(f.cmv, NUM), companies: numCell(f.companies, INT),
        listed: v(f.listedPct, PCT), asOn: date(f.asOn), ...(withChoice ? { ticked: YES_NO(picked.includes(f.index)) } : {}),
        status: join([statusOf(f.cmv), statusOf(f.listedPct)]),
        note: opt([reason(f.cmv), reason(f.listedPct), inPart ? LISTED_IN_PART_NOTE : null, f.asOn.kind === 'value' ? null : 'Its company list records no date.', marked.has(f.index) ? `Source: ${marked.get(f.index)!.mark}.` : null].filter((x) => x !== null).join(' ') || null),
      });
    }
    for (const p of o.pairs) {
      const a = o.funds[p.a];
      const b = o.funds[p.b];
      rows.push({
        row: strCell('Pair'), noA: numCell(p.a + 1, INT), fundA: a ? strCell(a.label) : null, noB: numCell(p.b + 1, INT), fundB: b ? strCell(b.label) : null,
        pct: v(p.pct, PCT), common: numCell(p.commonCompanies, INT), ...(withChoice ? { inMatrix: YES_NO(listed.has(`${p.a}|${p.b}`)) } : {}), band: (() => { const x = overlapBand(p.pct); return x === null ? null : strCell(x); })(),
        status: join([statusOf(p.pct)]),
        note: strCell([reason(p.pct), OVERLAP_MEASURE_NOTE, ...pairMarks(p.a, p.b)].filter((x) => x !== null).join(' ')),
      });
    }
    for (const x of o.notCovered) {
      const arbitrage = x.code === 'arbitrage-fund';
      rows.push({
        row: strCell(arbitrage ? 'Left out' : 'Not covered'), fundA: strCell(label(x.holdingId)), cr: v(x.cmv, NUM), status: join([statusOf(x.cmv)]),
        note: strCell(arbitrage ? `${OVERLAP_ARBITRAGE_NOTE} Not in the pairs, and not at 0% overlap.`
          : `${x.code}: ${x.reason.endsWith('.') ? x.reason : `${x.reason}.`} Held without a company list: not in the pairs, and not at 0% overlap.`),
      });
    }
    if (o.unavailable) rows.push({ row: strCell('Note'), fundA: strCell('Overlap: no pair'), status: strCell(o.unavailable.status), note: strCell(reason(o.unavailable)!) });
    rows.push({ row: strCell('Note'), fundA: strCell('Index overlap'), status: strCell(STATUS.NOT_AVAILABLE), note: strCell(INDEX_OVERLAP_NOT_COMPUTED) });
  }
  const H = OVERLAP_HEADERS;
  return {
    name: SHEETS.overlap,
    columns: [
      { header: H.row, key: 'row', width: 12 },
      { header: H.noA, key: 'noA', width: 8, style: INT },
      { header: H.fundA, key: 'fundA', width: 44 },
      { header: H.noB, key: 'noB', width: 8, style: INT },
      { header: H.fundB, key: 'fundB', width: 44 },
      { header: H.pct, key: 'pct', width: 10, style: PCT },
      { header: H.common, key: 'common', width: 10, style: INT },
      { header: H.band, key: 'band', width: 22 },
      { header: H.cr, key: 'cr', width: 12, style: NUM },
      { header: H.companies, key: 'companies', width: 10, style: INT },
      { header: H.listed, key: 'listed', width: 11, style: PCT },
      { header: H.asOn, key: 'asOn', width: 12, style: DATE },
      ...(withChoice ? [{ header: H.ticked, key: 'ticked', width: 9 }, { header: H.inMatrix, key: 'inMatrix', width: 14 }] : []),
      { header: H.status, key: 'status', width: 30 },
      { header: H.note, key: 'note', width: 70 },
    ],
    rows: rows.map((r) => (withChoice ? CHOICE_COLS : COLS).map((c) => r[c] ?? null)),
    freeze: { rows: 1, cols: 0 },
    filter: true,
  };
}
