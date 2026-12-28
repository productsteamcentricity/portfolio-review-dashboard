// covers: KI-585
// CR-0046 (KI-585): a debt fund's look-through record is found by the same rule on both dashboards: every record name of the debt block
// and every official AMFI name, in the spellings below, and the single-issuer row of the three books whose fund had no record on the
// new dashboard. ONE difference is meant (D347), and it is listed name by name (NOTED): a scheme whose official name carries a bracketed
// note on how many segregated portfolios it has reads the segregated portfolio's record on the current page (KI-533, open), and on the new
// dashboard its own record, or none where the file has none.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { lookthroughOf, recordOfFund } from '../../app/src/engine/lookthrough/provider.ts';
import { namesSegregated, ownSchemeIndex, ownSchemeRecord } from '../../app/src/engine/match/own-scheme.ts';
import { nameKey } from '../../app/src/engine/match/normalize.ts';
import { rekeyBlock } from '../../app/src/engine/match/rekey.ts';
import { bookRow, committedLookthroughContext, holdingsOf } from '../helpers/lookthrough.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { limitScopes } from '../helpers/cio-issuer-limit.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
const host = loadLegacyHost() as Any;

/** Every official debt name of AMFI's list (NAVs to 30 Nov 2026) with such a note, 56 names of six schemes, but for the three that name a
 * segregated portfolio themselves ("SG 1"). page: the record the current page reads; own: the scheme's own record, null where none is on file. */
const NOTED: ReadonlyArray<{ scheme: string; amc: string; page: string; own: string | null; plans: readonly string[] }> = [
  { scheme: 'Nippon India Credit Risk Fund (Existing Number of Segregated Portfolios - 1)', amc: 'Nippon India',
    page: 'Nippon India Credit Risk Fund-Segregated Portfolio 2-(G)', own: 'Nippon India Credit Risk Fund(G)',
    plans: ['Direct Plan - Growth Option', 'Direct Plan - IDCW Option', 'Direct Plan - QUARTERLY IDCW Option', 'Regular Plan - Growth Option', 'Regular Plan - Growth option', 'Regular Plan - IDCW Option', 'Regular Plan - Institutional Plan-Growth Option', 'Regular Plan - QUARTERLY IDCW Option'] },
  { scheme: 'Baroda BNP Paribas Short Term Fund (the scheme has 2 segregated portfolios)', amc: 'Baroda BNP Paribas',
    page: 'Baroda BNP Paribas Short Term Fund-Segregated Portfolio 2(G)', own: 'Baroda BNP Paribas Short Term Fund-Reg(G)',
    plans: ['Direct Growth', 'Direct Monthly IDCW Payout and Re-investment', 'Direct Plan - Direct Daily IDCW Reinvestment', 'Direct Plan - Direct Monthly IDCW Payout and Re-investment', 'Direct Plan - Direct Quarterly IDCW Payout and Re-Investment', 'Direct Plan - Direct Quarterly IDCW Payout and Re-investment', 'Direct Plan - Growth Option', 'Direct Plan - Monthly IDCW Option', 'Direct Plan - Quarterly IDCW Option', 'Direct Weekly Reinvestment', 'Regular Daily IDCW Reinvestment', 'Regular Monthly IDCW Payout and Re-investment', 'Regular Plan - Defunct Daily IDCW Reinvestment', 'Regular Plan - Defunct Growth', 'Regular Plan - Defunct Monthly IDCW Payout', 'Regular Plan - Defunct Weekly IDCW Reinvestment', 'Regular Plan - Growth Option', 'Regular Plan - Monthly IDCW Option', 'Regular Plan - Quarterly IDCW Option', 'Regular Plan - Regular Monthly IDCW Payout', 'Regular Plan - Regular Quarterly IDCW Payout', 'Regular Plan - Regular Quarterly IDCW Payout and Re-investment', 'Regular Plan - Regular Weekly IDCW Reinvestment'] },
  { scheme: 'Nippon India Medium Term Fund (Existing Number of Segregated Portfolios - 1)', amc: 'Nippon India',
    page: 'Nippon India Medium Term Fund-Segregated Portfolio 2-(G)', own: 'Nippon India Medium Term Fund(G)',
    plans: ['Direct Plan - Bonus Option', 'Direct Plan - Growth Option', 'Direct Plan - IDCW Option', 'Direct Plan - QUARTERLY IDCW Option', 'Regular Plan - Bonus Option', 'Regular Plan - Growth Option', 'Regular Plan - IDCW Option', 'Regular Plan - QUARTERLY IDCW Option'] },
  { scheme: 'Franklin India Credit Risk Fund (No. of segregated portfolios-3)', amc: 'Franklin Templeton',
    page: 'Franklin India Credit Risk Fund-Segregated Portfolio 3-(G)', own: null,
    plans: ['Direct Plan - Growth', 'Direct Plan - IDCW', 'Regular Plan - Growth', 'Regular Plan - IDCW'] },
  { scheme: 'Franklin India Dynamic Accrual Fund (No. of segregated portfolios- 3)', amc: 'Franklin Templeton',
    page: 'Franklin India Dynamic Accrual Fund-Segregated Portfolio 3-(G)', own: null,
    plans: ['Direct Plan - Growth', 'Direct Plan - IDCW', 'Regular Plan - Growth', 'Regular Plan - IDCW'] },
  { scheme: 'Franklin India Short-Term Income Plan (no. of segregated portfolios- 3)', amc: 'Franklin Templeton',
    page: 'Franklin India Short Term Income Plan-Segregated Portfolio 3-Ret(G)', own: null,
    plans: ['Direct Plan - Retail Plan Growth', 'Direct Plan - Retail Plan Monthly IDCW', 'Direct Plan - Retail Plan Quarterly IDCW', 'Direct Plan - Retail Plan Weekly IDCW', 'Regular Plan - Institutional Plan Growth', 'Regular Plan - Retail Plan Growth', 'Regular Plan - Retail Plan Monthly IDCW', 'Regular Plan - Retail Plan Quarterly IDCW', 'Regular Plan - Retail Plan Weekly IDCW'] },
];

describe('KI-585: the record of a debt fund, by one rule on both dashboards', () => {
  const REF = host.REF, E = host.E, OWN = (globalThis as Any).OWN_LOOKTHROUGH;
  const perf = Object.keys(REF.MF_PERF);
  const records = Object.keys(REF.DEBT_ANALYTICS).filter((k) => !['PMS', 'AIF'].includes(REF.DEBT_ANALYTICS[k]?.pcls));
  const joined = new Map([...rekeyBlock(records, perf).byUniverseKey].map(([k, r]) => [k, r.blockKey]));
  const byName = new Map<string, string[]>();
  for (const k of records) byName.set(nameKey(k), [...(byName.get(nameKey(k)) ?? []), k]);
  const ix = ownSchemeIndex(records, perf, (k) => recordOfFund(k, { joined, byName }));
  const pix = OWN.index(records, perf), c1 = {}, c2 = {};
  const page = (n: string): string | null => OWN.key(pix, n, E.matchInstrument(n, '', records, c1), E.matchInstrument(n, '', perf, c2));
  const differ = (names: Iterable<string>): string[] => [...names].filter((n) => ownSchemeRecord(n, '', ix) !== page(n)).map((n) => `${n}: ${ownSchemeRecord(n, '', ix)}, page ${page(n)}`);

  test('every record name of the debt block, as written and in five other spellings', () => {
    const names = new Set(records.flatMap((k) => [k, k.replace(/-Reg\(G\)$|\(G\)$/, '-Ret(G)'), k.replace(/-(?:Reg|Direct Plan)?\(G\)$|\(G\)(?:-Direct Plan)?$/, ' - Direct Plan - Growth'), k.toUpperCase(), k.replace(/ Fund\b/, ''), k.replace(/\bInterest Rates?\b/, 'Rate')]));
    assert.ok(names.size > 1500, String(names.size));
    assert.deepEqual(differ(names), []);
  });
  test('every official AMFI name of the committed list', () => {
    const at = path.join(path.dirname(fileURLToPath(import.meta.url)), 'amfi-names.json');
    const names = (JSON.parse(fs.readFileSync(at, 'utf8')) as { pairs: Array<{ amfiName: string }> }).pairs.map((p) => p.amfiName);
    assert.ok(names.length > 500);
    assert.deepEqual(differ(names), []);
  });
  test('the one difference that is meant: a segregated portfolio\'s record only for a name that names one, through both dashboards whole', () => {
    const X = loadSheetJS(), ctx = committedLookthroughContext();
    const all = NOTED.flatMap((s) => s.plans.map((p) => ({ name: `${s.scheme} - ${p}`, amc: s.amc, page: s.page, own: s.own })));
    // beside them: the same schemes' segregated portfolios by their own names
    const kept = ['Nippon India Credit Risk Fund - Segregated Portfolio 2 - Direct Plan - Growth Option', 'UTI Credit Risk Fund (Segregated - 06032020) - Regular Plan - Growth'];
    assert.equal(all.length, 56);
    const bytes = bookBytes(X, [...all, ...kept.map((name) => ({ name, amc: name.startsWith('UTI') ? 'UTI' : 'Nippon India' }))].map((x, j) => bookRow({ name: x.name, asset: 'Debt', mv: 1000000, amc: x.amc, folio: `S${j}`, cat: '' })));
    const neu = new Map(holdingsOf(bytes, X).map((h) => [h.instrumentName, lookthroughOf(h, ctx).sourceKey ?? null]));
    const wb = host.XLSX.read(Buffer.from(bytes), { type: 'buffer', cellDates: true });
    const m = E.computeReview(E.parseBaseRows(host.XLSX.utils.sheet_to_json(wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true })), REF, { familyName: 'Synthetic', asOnDate: '30 Nov 2026' });
    const old = new Map<string, string | null>(m.holdings.map((h: Any) => [h.name, h.dbKey ?? null]));
    assert.deepEqual(all.map((x) => [x.name, old.get(x.name), neu.get(x.name)]), all.map((x) => [x.name, x.page, x.own]));
    for (const k of kept) { assert.ok(old.get(k), k); assert.ok(namesSegregated(old.get(k)!), k); assert.equal(neu.get(k), old.get(k), k); }
  });
  test('a note on the number of segregated portfolios is not a name of one, closed or cut off; AMFI\'s short form is', () => {
    for (const n of ['Zeta Credit Risk Fund (Existing Number of Segregated Portfolios - 1) - Growth', 'Zeta Credit Risk Fund (No. of segregated portfolios-3)', 'Zeta Credit Risk Fund (the scheme has 1 segregated portfolio)', 'Zeta Credit Risk Fund (Existing Number of Segregated Portfol', 'Zeta Credit Risk Fund (Existing Number of Segregated Portfolios - 1', 'Zeta Credit Risk Fund(G)']) assert.equal(namesSegregated(n), false, n);
    for (const n of ['Zeta Credit Risk Fund-Segregated Portfolio 2-(G)', 'Zeta Credit Risk Fund (Segregated - 06032020)', 'Zeta Credit Risk Fund (Segregated Portfolio No. 2)', 'Zeta Credit Risk Fund (the scheme has 2 segregated portfolios) - SG 1 Regular Growth', 'Zeta Credit Risk Fund (No. of segregated portfolios- 3) - Segregated Portfolio 3']) assert.equal(namesSegregated(n), true, n);
  });
  test('the committed context finds the fund that had no record, and leaves another class of scheme without one', () => {
    const own = committedLookthroughContext().pools.DEBT_ANALYTICS.own;
    assert.equal(ownSchemeRecord('Aditya Birla SL Floating Rate Fund-Ret(G)', '', own), 'Aditya Birla SL Floating Interest Rates Fund(G)');
    assert.equal(ownSchemeRecord('Zeta Office Fund-Reg(G)', '', own), null);
  });
  for (const id of ['two-irr', 'two-base', 'two-partial']) {
    test(`${id}: the IPS single-issuer row and the issuer rows are the same at every scope`, async () => {
      const all = await limitScopes(id);
      let read = 0;
      for (const n of all.filter((x) => x.side === 'new')) {
        const p = all.find((x) => x.side === 'page' && x.scope === n.scope)!;
        const rows = (x: Any): Array<[string, number]> => (x.facts.detail.debt.kind === 'value' ? x.facts.detail.debt.v.issuers : []).map((i: Any) => [i.label, i.pct]);
        assert.ok(p, n.scope);
        assert.equal(p.actual === null, n.actual === null, n.scope);
        if (p.actual !== null) assert.ok(Math.abs(p.actual - n.actual!) < 1e-6, `${n.scope}: page ${p.actual}, new dashboard ${n.actual}`);
        const a = new Map(rows(p)), b = new Map(rows(n));
        assert.deepEqual([...b.keys()].sort(), [...a.keys()].sort(), n.scope);
        for (const [k, v] of b) { read++; assert.ok(Math.abs(a.get(k)! - v) < 1e-6, `${n.scope}: ${k} page ${a.get(k)}, new dashboard ${v}`); }
      }
      assert.ok(read > 50, `${read} issuer rows compared`);
    });
  }
});
