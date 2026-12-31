// covers: E-29 KI-006 (contributors and laggards against the legacy contribLag; MOD-04 decision D11)
// The legacy computeReview (index.html 07_engine.js:2092, run through tools/engine-host.js) and the new
// engine/returns/contributions.ts on the same synthetic base books, without an IRR file: the base-file XIRR feeds both
// (with an IRR file the legacy overwrites xirrFrac with the transaction XIRR, which scope.ts takes per D11). Lines,
// allocation, XIRR, contribution and the three lists must agree. The one correction (the all-negative guard) does not
// arise on these books, which have positive lines. CR-0036 (item 6): both pages rank the laggards by XIRR less benchmark XIRR;
// their order, gap and basis, and the counts of the lines not ranked, are compared too. No synthetic scheme is in the
// performance tables, so no line falls back to its 3Y or 1Y excess return here (tests/parity/figure-rules.parity.test.ts).
// CR-0044: the books' gold ETF fund of funds is read like an index fund on both pages, so the rule is fed in as scope.ts does
// and the count of index funds not ranked is compared.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readWorkbook } from '../../app/src/ingest/workbook.ts';
import { parseBaseFile } from '../../app/src/ingest/base-file.ts';
import { computeContributions, isParked } from '../../app/src/engine/returns/contributions.ts';
import { isIndexFund } from '../../app/src/engine/returns/own-index.ts';
import { isIndexHolding } from '../../app/src/engine/returns/index-holding.ts';
import type { Contributions } from '../../app/src/model/returns.ts';
import type { SourceFileId } from '../../app/src/model/ids.ts';
import { normaliseLabel } from '../../app/src/engine/ids.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { loadLegacyHost, syntheticFixtures, overviewVariants, SYNTHETIC_BOOK } from '../fixtures/make-books.ts';
import type { BookRow } from '../fixtures/make-books.ts';

/**
 * The synthetic book with negative lines and a full tie (financial review of 4bfee74): holdings 1 and 2 at -8% and -3%
 * (drags), holdings 3 and 4 with the same market value and XIRR (a tie on contribution, allocation and market value,
 * which the legacy order and ours both leave in row order).
 */
const NEG_BOOK: BookRow[] = SYNTHETIC_BOOK.map((h, i) => (
  i === 0 ? { ...h, xirr: -8 } : i === 1 ? { ...h, xirr: -3 } : i === 2 || i === 3 ? { ...h, mv: 3_000_000, xirr: 9 } : h));

const SRC = 'f'.repeat(64) as SourceFileId;
const xlsx = loadSheetJS();
const host = loadLegacyHost();
type LegacyLine = { name: string; cmv: number; alloc: number; fund: number | null; contrib: number };
type LegacyLaggard = { name: string; cmv: number; alloc: number; fund: number | null; gap: number; basis: string };
type LegacyLag = { contributors: LegacyLine[]; laggards: LegacyLaggard[]; drags: LegacyLine[]; parked: number; trackers: number; notRanked: number };

function legacyContrib(bytes: Uint8Array): LegacyLag {
  const wb = host.XLSX.read(bytes, { type: 'array', cellDates: true });
  const sh = wb.Sheets['Base File'] ? wb.Sheets['Base File'] : wb.Sheets[wb.SheetNames[0]];
  const rows = host.E.parseBaseRows(host.XLSX.utils.sheet_to_json(sh, { header: 1, raw: true }));
  return host.E.computeReview(rows, host.REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' }).contribLag;
}

const close = (a: number, b: number): void => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${a} != ${b}`);
const num = (v: { kind: string; v?: number }): number => (v.kind === 'value' ? v.v! : NaN);
function sameLaggards(legacy: LegacyLag, ours: Contributions, id: string, keyOf: (n: string) => string): void {
  // CR-0072: the new build ranks every line on one basis and says which; here it is the one each line of the live page has
  assert.deepEqual(ours.laggards.map((x) => [x.key, ours.laggardBasis]), legacy.laggards.map((x) => [keyOf(x.name), x.basis]), `${id} laggards`);
  legacy.laggards.forEach((x, i) => {
    const r = ours.laggards[i]!;
    close(num(r.cmv), x.cmv); close(num(r.allocationPct), x.alloc); close(num(r.againstPp), x.gap);
    if (x.fund === null) assert.equal(r.xirr.kind, 'missing'); else close(num(r.xirr), x.fund);
  });
  assert.deepEqual([ours.parked, ours.indexFunds, ours.notRanked], [legacy.parked, legacy.trackers, legacy.notRanked], `${id}: not ranked`);
}

describe('contributions equal the legacy contribLag on the synthetic books (end to end, where the base readers agree)', () => {
  // Books whose base-file reading differs by a classified decision (tests/parity/base-file-ledger.json: OD-3 XIRR units,
  // KI-074 header search) are compared below on the legacy rows themselves instead.
  const LEDGER_DIFFERENT = new Set(['syn-pct-xirr', 'syn-ambiguous-xirr', 'syn-header-row-6', 'syn-note-sheet-first']);
  const books = syntheticFixtures(xlsx).filter((f) => !f.answers && !LEDGER_DIFFERENT.has(f.id));
  test('at least two books compared', () => assert.ok(books.length >= 2, `${books.length}`));
  for (const f of books) {
    test(f.id, () => {
      const legacy = legacyContrib(f.bytes);
      const imp = parseBaseFile(readWorkbook(xlsx, f.bytes), { sourceId: SRC, now: () => '2026-11-25T00:00:00.000Z' });
      const ours = computeContributions(imp.holdings.filter((h) => h.inclusion.status === 'included').map((h) => ({
        holdingId: h.id, lineKey: normaliseLabel(h.instrumentName), label: h.instrumentName, cmvCr: h.cmv, xirrPct: h.xirr, bmXirrPct: h.bmXirr,
        ...(h.contributionRate ? { ratePct: h.contributionRate } : {}), parked: isParked(h.categoryLabel, h.instrumentName), indexFund: isIndexHolding(h),
      })));
      const byKey = new Map(ours.rows.map((r) => [r.key, r]));
      const check = (list: LegacyLine[], keys: string[], name: string): void => {
        assert.deepEqual(keys, list.map((x) => normaliseLabel(x.name)), `${f.id} ${name}`);
        for (const x of list) {
          const r = byKey.get(normaliseLabel(x.name))!;
          close(r.cmv.kind === 'value' ? r.cmv.v : NaN, x.cmv);
          close(r.allocationPct.kind === 'value' ? r.allocationPct.v : NaN, x.alloc);
          if (x.fund === null) assert.equal(r.xirr.kind, 'missing'); else close(num(r.xirr), x.fund);
          // The legacy contrib is alloc (%) x XIRR (fraction): percentage points, as contributionPp.
          close(r.contributionPp.kind === 'value' ? r.contributionPp.v : NaN, x.contrib);
        }
      };
      check(legacy.contributors, ours.contributors, 'contributors');
      sameLaggards(legacy, ours, f.id, normaliseLabel);
      check(legacy.drags, ours.drags, 'drags');
    });
  }
});

describe('contributions equal the legacy contribLag on the legacy rows themselves (every synthetic book)', () => {
  // The same inputs on both sides: the legacy reader's rows (name, cmvCr, xirrFrac), so only the contribution logic is
  // compared, whatever the two base readers decide about XIRR units or header rows.
  for (const f of [...syntheticFixtures(xlsx), ...overviewVariants(xlsx, NEG_BOOK, 'neg').filter((x) => !x.id.endsWith('-hostile'))]) {
    // neg-hostile is left out: the legacy computeReview throws on its prototype labels (KI-151, fixed only in the new app).
    test(f.id, () => {
      const wb = host.XLSX.read(f.bytes, { type: 'array', cellDates: true });
      const sh = wb.Sheets['Base File'] ? wb.Sheets['Base File'] : wb.Sheets[wb.SheetNames[0]];
      const rows = host.E.parseBaseRows(host.XLSX.utils.sheet_to_json(sh, { header: 1, raw: true })) as Array<{ name: string; category?: string; cmvCr: number; xirrFrac: number | null; bmxirrFrac: number | null; contribRate?: number | null }>;
      if (!rows.length) return;
      const legacy = host.E.computeReview(rows, host.REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' }).contribLag;
      const P = { sources: [], method: 'legacy row' };
      const frac = (x: number | null | undefined) => (x == null ? { kind: 'missing' as const, status: 'NOT AVAILABLE IN SUPPLIED DATA' as const, reason: 'n' } : { kind: 'value' as const, v: x * 100, unit: 'pct' as const, prov: P });
      const ours = computeContributions(rows.map((r, i) => ({
        holdingId: `h${i}` as never, lineKey: r.name, label: r.name,
        cmvCr: Number.isFinite(r.cmvCr) ? { kind: 'value' as const, v: r.cmvCr, unit: 'cr' as const, prov: P } : { kind: 'missing' as const, status: 'NOT AVAILABLE IN SUPPLIED DATA' as const, reason: 'n' },
        xirrPct: frac(r.xirrFrac), bmXirrPct: frac(r.bmxirrFrac), ...(r.contribRate == null ? {} : { ratePct: frac(r.contribRate) }), parked: isParked(r.category ?? null, r.name), indexFund: isIndexFund(r.category ?? null, r.name),
      })));
      const byKey = new Map(ours.rows.map((r) => [r.key, r]));
      for (const [name, list, keys] of [['contributors', legacy.contributors, ours.contributors], ['drags', legacy.drags, ours.drags]] as const) {
        assert.deepEqual(keys, (list as LegacyLine[]).map((x) => x.name), `${f.id} ${name}`);
        for (const x of list as LegacyLine[]) {
          const r = byKey.get(x.name)!;
          close(r.allocationPct.kind === 'value' ? r.allocationPct.v : NaN, x.alloc);
          close(r.contributionPp.kind === 'value' ? r.contributionPp.v : NaN, x.contrib);
        }
      }
      sameLaggards(legacy, ours, f.id, (n) => n);
    });
  }
});

describe('the negative-and-tie book exercises drags and ties (financial review of 4bfee74)', () => {
  test('the legacy lists of the book hold a drag and two lines tied on contribution', () => {
    const f = overviewVariants(xlsx, NEG_BOOK, 'neg')[0]!;
    const wb = host.XLSX.read(f.bytes, { type: 'array', cellDates: true });
    const sh = wb.Sheets['Base File'] ? wb.Sheets['Base File'] : wb.Sheets[wb.SheetNames[0]];
    const rows = host.E.parseBaseRows(host.XLSX.utils.sheet_to_json(sh, { header: 1, raw: true }));
    const lag = host.E.computeReview(rows, host.REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' }).contribLag;
    assert.ok(lag.drags.length >= 2, `${lag.drags.length} drags`);
    const all = [...lag.contributors] as LegacyLine[];
    assert.ok(all.some((a, i) => all.some((b, j) => i !== j && a.contrib === b.contrib)), 'a tie among the listed lines');
  });
});
