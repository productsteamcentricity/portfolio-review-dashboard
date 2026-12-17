// covers: E-10 U-12 W-188 D215
// W-188 (D215): parity of the direct-bonds look-through with the live page. The live page merges the uploaded bonds file
// into DEBT_ANALYTICS (11_app_ui.js, parseAdditionalDebt of 09_parsers.js) and a holding routed to the debt analytics reads
// the record of its name (07_engine.js "attach matches"; the analytics pass counts the record's ratings and issuers on the
// whole value). One synthetic book, one synthetic bonds file, the committed reference data on both sides.
//
// One difference of route, pinned below: the live page's own product rules (LP-16, PRODUCT_CLASS_RULES) send a holding whose
// product says Bonds, NCD or Debenture to no analytics pool at all, so on the live page today the file reaches only a bond
// whose product the rules read as a fund. The live side is therefore given the same book with the bonds' product "Direct
// debt" (which the live page routes to the debt analytics by name); the new build is given them as "Bonds", "NCD" and
// "Debentures", the rule of D215. Every debt figure must then be equal.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import { bookBytes, loadLegacyHost } from '../fixtures/make-books.ts';
import { bookRow, committedLookthroughSources, committedRatingMap, holdingsOf } from '../helpers/lookthrough.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';
import { BONDS_HEADER } from '../fixtures/make-client-uploads.ts';
import { near, pairRows, type LegacyModel, type LegacyRow } from './lookthrough-compare.ts';
import { readBonds } from '../../app/src/ingest/bonds.ts';
import { withClientUploads } from '../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext, lookthroughOf } from '../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../app/src/engine/lookthrough/block.ts';
import { computeDebt } from '../../app/src/engine/lookthrough/debt.ts';
import type { LookthroughSeries } from '../../app/src/model/lookthrough.ts';

const CR = 1e7;
/** Issuers written as parseIssuer leaves them, so the two readers give the same labels (E-10 is the reader's own parity). */
const FILE = [BONDS_HEADER,
  ['Golf Finance NCD 2030', 100, 'AAA', 'Golf Finance Ltd.'],
  ['Hotel Bank Bond 2031', 60, 'AAA', 'Hotel Bank Ltd.'], ['Hotel Bank Bond 2031', 40, 'AA+', 'Hotel Bank Ltd.'],
  ['India Corp NCD 2029', null, 'AA', 'Golf Finance Ltd.'],
  ['Kilo Corp NCD 2032', 60, 'AAA', 'Kilo Corp Ltd.'], ['Kilo Corp NCD 2032', 30, 'AA', 'Kilo Corp Ltd.'],
  ['Not Held NCD 2035', 100, 'AAA', 'November Ltd.'],
];
const BONDS: Array<[string, number, string]> = [
  ['Golf Finance NCD 2030', 2, 'NCD'], ['Hotel Bank Bond 2031', 1, 'Bonds'], ['India Corp NCD 2029', 1, 'Debentures'], ['Kilo Corp NCD 2032', 1, 'NCD'],
];
let folio = 0;
const book = (bondProduct: (p: string) => string): BookRow[] => BONDS.map(([name, cr, p]) => bookRow({ name, asset: 'Debt', product: bondProduct(p), mv: cr * CR, folio: `P${++folio}` }));

describe('W-188 direct bonds: the debt look-through equals the live page on one book with the same bonds file', () => {
  const host = loadLegacyHost();
  type Fn = (aoa: unknown[][]) => Record<string, unknown>;
  const liveRef = { ...host.REF, DEBT_ANALYTICS: { ...host.REF.DEBT_ANALYTICS, ...(host.E.parsers.parseAdditionalDebt as Fn)(FILE) } };
  const live = (bytes: Uint8Array, names: readonly string[]): { rows: LegacyRow[]; model: LegacyModel } => {
    const wb = host.XLSX.read(bytes, { type: 'array', cellDates: true });
    const rows = host.E.parseBaseRows(host.XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true })) as LegacyRow[];
    const model = host.E.computeReview(rows.filter((r) => names.includes(r.name)), liveRef, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' }) as LegacyModel;
    return { rows, model };
  };
  const names = BONDS.map((b) => b[0]);

  test('the live page routes the bonds of product "Direct debt" to the file; the new build routes the bonds of a bond product', () => {
    const liveBytes = bookBytes(host.XLSX, book(() => 'Direct debt'));
    const { rows, model } = live(liveBytes, names);
    for (const n of names) assert.equal(rows.find((r) => r.name === n)!.dbKey, n, n);
    const r = readBonds(FILE);
    assert.ok(r.ok);
    if (!r.ok) return;
    const m = withClientUploads(committedLookthroughSources(), null, { records: r.records, report: r.report });
    const ctx = buildLookthroughContext(m.sources, committedMatchContext());
    const hs = holdingsOf(bookBytes(host.XLSX, book((p) => p)), host.XLSX).filter((h) => h.inclusion.status === 'included');
    assert.equal(pairRows(hs, rows.filter((x) => names.includes(x.name))).length, 4, 'the same four holdings on both sides');
    const lts = new Map(hs.map((h) => [h.id, lookthroughOf(h, ctx)] as const));
    for (const h of hs) assert.deepEqual([lts.get(h.id)!.provider, lts.get(h.id)!.sourceKey], ['bonds-upload', h.instrumentName]);
    const d = computeDebt(itemsOf(hs, lts), committedRatingMap(), ctx.sources.MF_PERF);
    const D = model.debtAnalytics;
    assert.ok(near(D.exposureCr, 5) && d.exposure.kind === 'value' && near(d.exposure.v, D.exposureCr), 'debt exposure 5 Cr on both sides');
    const series = (legacy: ReadonlyArray<{ k: string; pct: number }>, s: LookthroughSeries, what: string): void => {
      const now = new Map(s.lines.filter((l) => l.kind === 'component').map((l) => [l.label, l.pct.kind === 'value' ? l.pct.v : NaN]));
      assert.equal(now.size, legacy.length, `${what}: the same number of lines`);
      for (const x of legacy) assert.ok(near(x.pct, now.get(x.k) ?? NaN, 1e-9), `${what} ${x.k}: live ${x.pct}, new ${now.get(x.k)}`);
    };
    series(D.issuers, d.issuers, 'issuer');
    series(D.ratings, d.ratingGroups, 'rating group');
    // the hand-worked answer: Golf Finance 2 + 1 = 3 of 5 = 60%
    assert.ok(near(D.issuers.find((x) => x.k === 'Golf Finance Ltd.')!.pct, 60, 1e-9));
    assert.deepEqual(D.funds.map((f) => f.exp).sort(), d.contributors.map((c) => (c.cr.kind === 'value' ? c.cr.v : NaN)).sort());
  });

  test('pinned: on the live page a holding whose product says Bonds, NCD or Debenture gets nothing from the file (LP-16 class)', () => {
    const { rows, model } = live(bookBytes(host.XLSX, book((p) => p)), names);
    for (const n of names) assert.ok(!rows.find((r) => r.name === n)!.dbKey, n);
    assert.equal(model.debtAnalytics.exposureCr, 0);
  });
});
