// covers: E-34 CIO-B7 D-029 insights stage 3 page 3 tables, a share of the equity with no base
// W-236 (item 3): the sectors table of the look-through page took the share of the equity of its "Sector not given" line and
// of its total row over the equity base with no check, so a book with no equity looked through (a base of zero) put a
// not-a-number in the page data. The page data now carries the cell as "not read" with its reason, and the screen, the slide
// and the sheet print the dash with that reason's code and the reason in words. On a synthetic book (fixture LT) whose
// look-through is given an equity base of zero; the same book with its own base keeps its numbers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookLT } from '../../fixtures/stage3-books.ts';
import { runStage3Insights } from '../../../app/src/insights/stage3/run.ts';
import { lookThroughEvidence, NO_EQUITY_BASE } from '../../../app/src/insights/pages-stage3-tables.ts';
import type { LookThroughData } from '../../../app/src/insights/stage3/lookthrough.ts';
import type { EvidenceTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import { cioStage3Of, cioStage3PageVM, s3DeckPage, type CioStage3 } from '../../../app/src/views/cio-stage3-vm.ts';
import type { CioStage2 } from '../../../app/src/views/cio-stage2-vm.ts';
import { NO_CIO } from '../../../app/src/views/cio-pages-vm.ts';
import { cioStage3Sheet } from '../../../app/src/exports/xlsx/sheets/cio-stage3.ts';

const f = bookLT();
const lt = runStage3Insights(f, {}).lookThrough as LookThroughData;
const zero: LookThroughData = { ...lt, equityBase: { ...lt.equityBase, cr: 0 }, sectorNotGivenCr: Math.max(lt.sectorNotGivenCr, 0.25) };
const sectorsOf = (x: LookThroughData): EvidenceTable => lookThroughEvidence(x, new Map()).tables.find((t) => t.id === 'lookthrough.sectors')!;
const finite = (t: EvidenceTable): boolean => t.rows.every((r) => Object.values(r.cells).every((c) => !('n' in c) || Number.isFinite(c.n)));

test('with an equity base of zero, the share of the equity of the total and of "Sector not given" is not read, with its reason', () => {
  const t = sectorsOf(zero);
  assert.ok(finite(t), 'no not-a-number in the page data');
  for (const kind of ['total', 'line'] as const) {
    const c = t.rows.find((r) => r.kind === kind)!.cells.equity!;
    assert.ok('gap' in c && c.gap === NO_EQUITY_BASE && typeof c.code === 'string', `${kind}: ${JSON.stringify(c)}`);
    assert.ok((t.reasons ?? []).some((x) => x.code === (c as { code: string }).code && x.text === NO_EQUITY_BASE));
  }
});

test('with its own equity base, the same rows keep their numbers', () => {
  assert.ok(lt.equityBase.cr > 0);
  const t = sectorsOf(lt);
  const c = t.rows.find((r) => r.kind === 'total')!.cells.equity!;
  assert.ok('n' in c && Number.isFinite(c.n), JSON.stringify(c));
});

test('the screen, the slide and the sheet print the dash with the reason\'s code and the reason in words', () => {
  const b0 = cioStage3Of({ facts: f, scopeKey: f.scopeKey, asOf: f.asOf } as unknown as CioStage2, () => ({}), 'w236')!;
  const ev = lookThroughEvidence(zero, new Map());
  const b: CioStage3 = { ...b0, pages: b0.pages.map((p) => (p.id === 'lookthrough' ? { ...p, evidence: { tables: ev.tables, charts: ev.charts } } : p)) };
  const vm = cioStage3PageVM(b, 'lookthrough');
  const tv = vm.tables.find((t) => t.id === 'lookthrough.sectors')!;
  const j = tv.keys.indexOf('equity');
  const cell = tv.rows.find((r) => r.kind === 'total')!.cells[j]!;
  const note = tv.notes.find((x) => x.code === cell.code);
  assert.equal(cell.text, '—');
  // W-238 (F6): the reason alone; "Not read" is the heading of the reasons, said once
  assert.match(note?.text ?? '', /^No equity is looked through, so a share of the equity has no base$/);
  // the slide carries the same table (every line ticked)
  const ticks: Record<string, boolean> = {};
  for (const it of vm.sections.flatMap((s) => s.items)) ticks[it.key] = true;
  const deck = s3DeckPage(cioStage3PageVM(b, 'lookthrough', { ...NO_CIO, ticks }), () => true);
  const dt = deck?.tables.find((t) => t.id === 'lookthrough.sectors');
  assert.ok(dt, 'the slide carries the sectors table');
  assert.ok(dt.notes.some((x) => x.text === note!.text) && dt.rows.some((r) => r.cells.some((c) => c.code === cell.code)));
  // the sheet: the cell prints its code, the reason its own row
  const rows = cioStage3Sheet(b, NO_CIO, 'lookthrough', 'Family').rows;
  const flat = rows.map((r) => r.map((c) => (c && typeof c === 'object' && 'v' in c ? String((c as { v: unknown }).v) : '')).join('|'));
  assert.ok(flat.some((r) => r.startsWith('Reason|') && r.includes(`[${cell.code}] ${NO_EQUITY_BASE}`)), flat.filter((r) => /^Reason/.test(r)).join('\n'));
  assert.ok(flat.some((r) => r.startsWith('Total|') && r.includes('All sectors given') && r.includes(`|[${cell.code}]|`)));
  assert.ok(!flat.some((r) => /NaN/.test(r)));
});
