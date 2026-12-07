// Overlap (architecture §14 sheet 9; parity row E-83, E-40; plan M4c, A32): the overlap of the FAMILY scope's funds as one
// table, no merged cells. First the numbered fund list (the matrix's funds, numbered as on screen: index + 1), then every
// pair of the engine once, in its order (a then b): the matrix is the fund list plus the pairs (a pair is symmetric and the
// diagonal is 100 by definition, model/lookthrough.ts OverlapPair). Every number is the engine's field, as it is (the
// overlap is already rounded to two decimals by the engine, E-40).
//
// Band: the observation threshold of D-030 (observations/thresholds.json, the approved table): "overlapping" at 35.00 or
// more, "very high" at 50.00 or more, "below the threshold" under 35.00. It is NOT the screen's colour band
// (views/overlap.ts HEAT_BAND_FROM_PCT, a default awaiting the owner, cut at 10, 25 and 50): one basis per column, and the
// colours are not printed. A pair without a figure has no band.
//
// Note rows: each fund held without a company list (never at 0%), the reason the overlap is unavailable, and index overlap
// (E-131 not built). Scope: the family only (DEFAULT AWAITING THE OWNER, see equity-analytics.ts).

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import type { DayNumber, Value } from '../../../model/value.ts';
import type { LookthroughExport } from './equity-analytics.ts';
import { numCell, strCell, statusOf } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import { STATUS } from '../../../model/status.ts';
import { dayToExcelSerial } from '../../../engine/dates.ts';
import { familyScopeOf, SCOPE_NOTE } from './equity-analytics.ts';
import { OBSERVATION_THRESHOLDS } from '../../../observations/thresholds.ts';
import { overlapUploadItems, UPLOAD_NOTE_ROW, uploadNotes } from '../../upload-marks.ts';
import { LISTED_IN_PART_BELOW_PCT, LISTED_IN_PART_NOTE, OVERLAP_GROSS_NOTE } from '../../../views/overlap.ts';

const HIGH = OBSERVATION_THRESHOLDS.values.overlap_pair_high_pct;
const VERY_HIGH = OBSERVATION_THRESHOLDS.values.overlap_pair_very_high_pct;

export const OVERLAP_HEADERS = {
  row: 'Row', noA: 'Fund A No.', fundA: 'Fund A', noB: 'Fund B No.', fundB: 'Fund B', pct: 'Overlap (%)', common: 'Common Companies',
  band: `Band (D-030 observation threshold: overlapping from ${HIGH.toFixed(2)}%, very high from ${VERY_HIGH.toFixed(2)}%)`,
  cr: 'Crore', companies: 'Companies', listed: 'Named Companies (%)', asOn: 'As On', status: 'Status', note: 'Note',
} as const;
type Col = keyof typeof OVERLAP_HEADERS;
const COLS: readonly Col[] = ['row', 'noA', 'fundA', 'noB', 'fundB', 'pct', 'common', 'band', 'cr', 'companies', 'listed', 'asOn', 'status', 'note'];

/** Index overlap (E-131) is not built: until A27 merges, the sheet says so. */
export const INDEX_OVERLAP_NOT_COMPUTED = 'Index overlap: not computed (E-131 not built).';

const PCT: StyleSpec = { fmt: 'pct', align: 'right' };
const NUM: StyleSpec = { fmt: 'money', align: 'right' };
const INT: StyleSpec = { fmt: 'int', align: 'right' };
const DATE: StyleSpec = { fmt: 'date', align: 'right' };

/** The D-030 band of an overlap figure (a comparison with the approved thresholds; the figure is the engine's). */
export function overlapBand(pct: Value<number>): string | null {
  if (pct.kind !== 'value') return null;
  return pct.v >= VERY_HIGH ? 'very high' : pct.v >= HIGH ? 'overlapping' : 'below the threshold';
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

export function overlapSheet(lt: LookthroughExport, label: (id: string) => string): SheetSpec {
  const rows: Row[] = [];
  const got = familyScopeOf(lt, 'Overlap');
  if ('note' in got) {
    rows.push({ row: strCell('Note'), fundA: strCell(got.note.name), status: strCell(STATUS.NOT_AVAILABLE), note: strCell((got.note.notes ?? []).join(' ')) });
  } else {
    /* W-55b (V-53 F1): the scope this sheet shows, and its standing (a default awaiting the owner) */
    rows.push({ row: strCell('Note'), fundA: strCell(`Scope: ${got.scope.basis.label}`), note: strCell(SCOPE_NOTE) });
    const o = got.scope.overlap;
    /* W-74: the funds read from an uploaded statement: one Note row (the line and section 4's dates sentence), the mark in each
       such fund's Note ("Source: <mark>."), and in the Note of each pair that has one ("Fund <n>: <mark>."). The "Source:" and
       "Fund <n>:" words and these places are a DEFAULT AWAITING THE OWNER (the mark itself is section 4's) */
    const marked = overlapUploadItems(o);
    const upNotes = uploadNotes('overlapSheet', [...marked.values()]);
    if (upNotes.length > 0) rows.push({ row: strCell('Note'), fundA: strCell(UPLOAD_NOTE_ROW), note: strCell(upNotes.join(' ')) });
    const pairMarks = (a: number, b: number): string[] => [a, b].flatMap((i) => { const m = marked.get(i); return m ? [`Fund ${i + 1}: ${m.mark}.`] : []; });
    for (const f of o.funds) {
      const inPart = f.listedPct.kind === 'value' && f.listedPct.v < LISTED_IN_PART_BELOW_PCT;
      rows.push({
        row: strCell('Fund'), noA: numCell(f.index + 1, INT), fundA: strCell(f.label), cr: v(f.cmv, NUM), companies: numCell(f.companies, INT),
        listed: v(f.listedPct, PCT), asOn: date(f.asOn),
        status: join([statusOf(f.cmv), statusOf(f.listedPct)]),
        note: opt([reason(f.cmv), reason(f.listedPct), inPart ? LISTED_IN_PART_NOTE : null, f.asOn.kind === 'value' ? null : 'Its company list records no date.', marked.has(f.index) ? `Source: ${marked.get(f.index)!.mark}.` : null].filter((x) => x !== null).join(' ') || null),
      });
    }
    for (const p of o.pairs) {
      const a = o.funds[p.a];
      const b = o.funds[p.b];
      rows.push({
        row: strCell('Pair'), noA: numCell(p.a + 1, INT), fundA: a ? strCell(a.label) : null, noB: numCell(p.b + 1, INT), fundB: b ? strCell(b.label) : null,
        pct: v(p.pct, PCT), common: numCell(p.commonCompanies, INT), band: (() => { const x = overlapBand(p.pct); return x === null ? null : strCell(x); })(),
        status: join([statusOf(p.pct)]),
        note: strCell([reason(p.pct), OVERLAP_GROSS_NOTE, ...pairMarks(p.a, p.b)].filter((x) => x !== null).join(' ')),
      });
    }
    for (const x of o.notCovered) {
      rows.push({
        row: strCell('Not covered'), fundA: strCell(label(x.holdingId)), cr: v(x.cmv, NUM), status: join([statusOf(x.cmv)]),
        note: strCell(`${x.code}: ${x.reason.endsWith('.') ? x.reason : `${x.reason}.`} Held without a company list: not in the pairs, and not at 0% overlap.`),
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
      { header: H.status, key: 'status', width: 30 },
      { header: H.note, key: 'note', width: 70 },
    ],
    rows: rows.map((r) => COLS.map((c) => r[c] ?? null)),
    freeze: { rows: 1, cols: 0 },
    filter: true,
  };
}
