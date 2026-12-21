// covers: CR-0020 (ticket W239) two or three folios of one scheme, client and distributor are one holding on both dashboards: the adapter's holding facts equal the new reader's, field by field, on every scope
// W-239 (review V-211 finding A): both readers merge the rows of one client, instrument, product and distributor into one
// holding (the current page's parseBaseRows before computeReview; the new dashboard's ingest/base-file.ts), by one arithmetic
// (ingest/merge-folios.ts): the market value summed, the invested value summed only when every folio has one, the
// market-value-weighted XIRR, the earliest purchase date. The books folios and folios-more (tests/parity/both-books.ts
// foliosBook) hold a scheme in two folios and another in three; the CIO pages of both on every scope are compared line by
// line in cio-pages.parity.test.ts. Here: the holding facts and each holding's returns, field by field, against the new
// dashboard's and against answers worked out from the book's own rows; and the adapter given a model whose rows were NOT
// merged (each base-file row read on its own) makes the same facts, so no two rows can share one holding id.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legacyFactsOf, mergeFolios } from '../../app/src/insights/legacy-adapter.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';
import { bookById } from './both-books.ts';
import { liveScopeModel, liveSide, newRun, newStore, type LiveSide } from './cio-both.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
const near = (a: unknown, b: unknown): boolean => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-9);
const plain = (v: Any): unknown => (v && typeof v === 'object' && 'kind' in v ? (v.kind === 'value' ? v.v : `missing`) : v);

/** Every field of every holding fact, and every field of each holding's returns, in the two facts; [] when they agree. */
function holdingDiff(a: PortfolioFacts, b: PortfolioFacts): string[] {
  const out: string[] = [];
  const B = new Map(b.holdings.map((h) => [h.id, h]));
  if (a.holdings.length !== b.holdings.length) out.push(`holdings ${a.holdings.length} and ${b.holdings.length}`);
  for (const h of a.holdings) {
    const n = B.get(h.id);
    if (!n) { out.push(`${h.name}: no holding ${h.id} on the other side`); continue; }
    for (const k of Object.keys(h) as Array<keyof typeof h>) {
      const x = plain(h[k]), y = plain(n[k]);
      if (!near(x, y) && JSON.stringify(x) !== JSON.stringify(y)) out.push(`${h.name} ${String(k)}: ${JSON.stringify(x)} and ${JSON.stringify(y)}`);
    }
    const ra = a.detail!.holdings[h.id]!.returns as Record<string, Any>, rb = b.detail!.holdings[h.id]!.returns as Record<string, Any>;
    for (const k of Object.keys(ra)) if (!near(plain(ra[k]), plain(rb[k]))) out.push(`${h.name} returns.${k}: ${JSON.stringify(plain(ra[k]))} and ${JSON.stringify(plain(rb[k]))}`);
  }
  return out;
}

/** The base file's rows as the page reads them, each row read on its own, so none is merged with another. */
function unmergedRows(live: LiveSide, id: string): Any[] {
  const XLSX = live.g.XLSX, E = live.g.ENGINE;
  const wb = XLSX.read(bookById(id).base, { type: 'array', cellDates: true });
  const aoa: Any[][] = XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true });
  const hi = aoa.findIndex((r) => (r ?? []).some((c: unknown) => /^instrument/i.test(String(c ?? ''))));
  assert.ok(hi >= 0, 'the header row');
  const out: Any[] = [];
  for (let r = hi + 1; r < aoa.length; r++) out.push(...E.parseBaseRows([...aoa.slice(0, hi + 1), aoa[r]]));
  return out;
}

const MIDCAP = 'Aditya Birla SL Midcap Fund(G)', FLEXI = '360 ONE Flexicap Fund-Reg(G)';

for (const id of ['folios', 'folios-more'] as const) {
  test(`W-239, ${id}: one holding per scheme, client and distributor, its facts the new dashboard's on every scope`, async () => {
    const live = await liveSide(id);
    const store = newStore(id);
    const clients = store.get().review!.clients;
    assert.deepEqual(live.model.clients.map((c: Any) => c.name).sort(), clients.map((c) => c.label).sort(), 'the same clients');
    for (const c of [null, ...clients]) {
      const scope = c === null ? 'family' : `client:${c.label}`;
      const nr = newRun(store, c === null ? 'family' : `client:${c.id}`);
      const lf = legacyFactsOf(live.input(liveScopeModel(live, id, c === null ? null : c.label), scope));
      assert.equal(new Set(lf.holdings.map((h) => h.id)).size, lf.holdings.length, `no two holdings share an id on ${id} (${scope})`);
      assert.deepEqual(holdingDiff(lf, nr.facts), [], `the holding facts on ${id} (${scope})`);
      assert.deepEqual(holdingDiff(nr.facts, lf), [], `the holding facts on ${id} (${scope}), the other way`);
    }
    // known answers from the book's own rows (tests/parity/both-books.ts foliosBook), at family scope
    const f = legacyFactsOf(live.input(live.model, 'family'));
    const one = (name: string, client: string): { h: Any; r: Any } => {
      const hs = f.holdings.filter((h) => h.name === name && h.client === client);
      assert.equal(hs.length, 1, `${name} of ${client} is one holding`);
      return { h: hs[0], r: f.detail!.holdings[hs[0]!.id]!.returns };
    };
    const mid = one(MIDCAP, 'Sample Client B');
    assert.ok(near(mid.h.valueCr.v, (6200000 + 3813552.72) / 1e7), `the two folios' value: ${mid.h.valueCr.v}`);
    assert.ok(Math.abs(mid.r.investedCr.v - 0.6) < 1e-9, `the two folios' invested value: ${mid.r.investedCr.v}`);
    const wx = (18.5 * 6200000 + 16.2 * 3813552.72) / (6200000 + 3813552.72);
    assert.ok(Math.abs(mid.r.xirr.v - wx) < 1e-9, `the value-weighted XIRR ${mid.r.xirr.v}, ${wx} by hand`);
    assert.equal(mid.r.purchaseDate.v, '2022-11-21', 'the earliest purchase date');
    const flexi = one(FLEXI, 'Sample Client A');
    assert.equal(flexi.r.investedCr.kind, 'missing', 'one of three folios has no invested value: the holding has none, never a partial sum (KI-007)');
    assert.equal(flexi.r.purchaseDate.v, '2021-12-01', 'the earliest of three purchase dates, though not the first row');
    const wf = (12.4 * 2400000 + 14.9 * 1900000 + 9.3 * 2208714.52) / 6508714.52;
    assert.ok(Math.abs(flexi.r.xirr.v - wf) < 1e-9, `the value-weighted XIRR of three folios ${flexi.r.xirr.v}, ${wf} by hand`);
    // rows that are NOT one holding stay apart: a Direct plan beside its Regular plan, one scheme held by two clients, a
    // segregated portfolio beside its scheme
    one('Aditya Birla SL Large Cap Fund(G)-Direct Plan', 'Sample Client A');
    one('Aditya Birla SL Large Cap Fund-Reg(G)', 'Sample Client A');
    one('Aditya Birla SL Large Cap Fund-Reg(G)', 'Sample Client B');
    if (id === 'folios-more') {
      one('Baroda BNP Paribas Short Term Fund-Reg(G)', 'Sample Client B');
      one('Baroda BNP Paribas Short Term Fund-Segregated Portfolio 1(G)', 'Sample Client B');
    }

    // the adapter given rows the page did not merge: the same holdings and returns as from the merged rows, ids distinct
    const E = live.g.ENGINE, b = bookById(id);
    const raw = unmergedRows(live, id);
    assert.equal(raw.length, live.model.holdings.length + 3, 'three rows more than holdings: the pair and the triple');
    const m = E.computeReview(raw, live.g.REFDATA, { familyName: 'Sample Family', asOnDate: b.asOn.text });
    assert.equal(m.holdings.length, raw.length, 'the model holds every row');
    const u = legacyFactsOf(live.input(m, 'family'));
    assert.equal(new Set(u.holdings.map((h) => h.id)).size, u.holdings.length, 'no two holdings share an id');
    assert.deepEqual(holdingDiff(u, f), [], 'the facts of unmerged rows are those of the merged rows');
    assert.deepEqual(holdingDiff(f, u), [], 'the facts of merged rows are those of the unmerged rows');
  });
}

test('W-239: rows that differ in client, instrument, product or distributor are never merged; one row is left as it is', () => {
  const base = { client: 'A', name: 'X Fund', product: 'Mutual Funds', distributor: 'D', cmvCr: 1, invCr: 0.5, xirrFrac: 0.1, bmxirrFrac: 0.08, purchaseDate: '1 Jan 2024', days: 100 };
  const rows = [base, { ...base, client: 'B' }, { ...base, name: 'X Fund-Direct Plan' }, { ...base, product: 'ETF' }, { ...base, distributor: 'E' }];
  const out = mergeFolios(rows);
  assert.equal(out.length, 5);
  out.forEach((r, i) => assert.equal(r, rows[i], 'the row itself, unchanged'));
  const two = mergeFolios([base, { ...base, cmvCr: 3, invCr: null, xirrFrac: 0.2, purchaseDate: '1 Dec 2023', days: 131 }]);
  assert.equal(two.length, 1);
  assert.equal(two[0].cmvCr, 4);
  assert.equal(two[0].invCr, null, 'one folio without an invested value: none (KI-007)');
  assert.ok(Math.abs(two[0].xirrFrac - (0.1 * 1 + 0.2 * 3) / 4) < 1e-15, 'value-weighted');
  assert.equal(two[0].purchaseDate, '1 Dec 2023', 'the earliest');
  assert.equal(two[0].days, 131, 'the earliest folio\'s days: both count to 10 Apr 2024');
});
