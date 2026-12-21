// Audit Log (architecture §14 sheet 19; §16; D-039 point 11): Seq | Time (UTC) | Kind | Rule | Severity | Status |
// Decision | Count | Summary | Detail | Source SHA-256. Audit entries first, then the validation results by rule id,
// severity, status, decision and count, without their message text (messages can name instruments).

import type { BuildContext } from '../overview-workbook.ts';
import type { CellSpec, SheetSpec } from '../spec.ts';
import { numCell, strCell } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import { cioAuditLine } from './cio-pages.ts';
import { cioStage2AuditLine } from './cio-stage2.ts';
import { cioStage3AuditLine } from './cio-stage3.ts'; // W-232

const opt = (s: string | null | undefined): CellSpec => (s === null || s === undefined || s === '' ? null : strCell(s));

/**
 * An entry's detail as "key=value" pairs in key order. W-106 (KI-436, AC-19 "No NaN or Infinity in any output"): a key
 * whose value is null is left out, never printed as the text "null"; with every key null the cell is blank, as for an
 * empty detail. Default (the Moderator's, ticket check 8 W-106 default 5).
 */
export function detailText(detail: Readonly<Record<string, string | number | boolean | null>>): string {
  return Object.keys(detail).sort().filter((k) => detail[k] !== null).map((k) => `${k}=${String(detail[k])}`).join('; ');
}

export function auditLogSheet(ctx: BuildContext): SheetSpec {
  const rows: CellSpec[][] = [];
  let seq = 0;
  for (const e of ctx.input.audit) {
    rows.push([numCell(++seq), strCell(e.at), strCell(e.kind), null, null, null, null, null, opt(e.summary),
      opt(detailText(e.detail)), opt(e.sourceId)]);
  }
  // CR-0020 (W-205 round 3): the line for the two CIO pages, after the audit entries
  const cio = ctx.input.cioPages ? cioAuditLine(ctx.input.cioPages) : null;
  if (cio) rows.push([numCell(++seq), null, strCell('cio-pages'), null, null, null, null, null, strCell(cio.summary), opt(cio.detail), null]);
  // W-211: the line for the four supporting pages
  const s2 = ctx.input.cioPages?.stage2 !== undefined ? cioStage2AuditLine(ctx.input.cioPages.stage2, ctx.input.cioPages.state, ctx.input.cioPages.scopeLabel) : null;
  if (s2) rows.push([numCell(++seq), null, strCell('cio-stage2'), null, null, null, null, null, strCell(s2.summary), opt(s2.detail), null]);
  // W-232: the line for the four stage-3 pages
  const s3 = ctx.input.cioPages?.stage3 !== undefined ? cioStage3AuditLine(ctx.input.cioPages.stage3, ctx.input.cioPages.state, ctx.input.cioPages.scopeLabel) : null;
  if (s3) rows.push([numCell(++seq), null, strCell('cio-stage3'), null, null, null, null, null, strCell(s3.summary), opt(s3.detail), null]);
  for (const r of ctx.input.results) {
    rows.push([numCell(++seq), null, strCell('validation'), strCell(r.ruleId), strCell(r.severity), strCell(r.status),
      opt(r.decision), r.count === undefined ? null : numCell(r.count), null, strCell(r.id), null]);
  }
  return {
    name: SHEETS.audit,
    columns: [
      { header: 'Seq', key: 'seq', width: 6, style: { fmt: 'int', align: 'right' } },
      { header: 'Time (UTC)', key: 'time', width: 25 },
      { header: 'Kind', key: 'kind', width: 20 },
      { header: 'Rule', key: 'rule', width: 34 },
      { header: 'Severity', key: 'severity', width: 12 },
      { header: 'Status', key: 'status', width: 13 },
      { header: 'Decision', key: 'decision', width: 10 },
      { header: 'Count', key: 'count', width: 8, style: { fmt: 'int', align: 'right' } },
      { header: 'Summary', key: 'summary', width: 60 },
      { header: 'Detail', key: 'detail', width: 60 },
      { header: 'Source SHA-256', key: 'source', width: 68 },
    ],
    rows,
    freeze: { rows: 1, cols: 0 },
    filter: true,
  };
}
