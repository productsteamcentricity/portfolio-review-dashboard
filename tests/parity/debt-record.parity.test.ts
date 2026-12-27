// covers: KI-585
// CR-0046 (KI-585): a debt fund's look-through record is found by the same rule on both dashboards: every record name of the debt block
// and every official AMFI name, in the spellings below, and the single-issuer row of the three books whose fund had no record on the
// new dashboard.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { recordOfFund } from '../../app/src/engine/lookthrough/provider.ts';
import { ownSchemeIndex, ownSchemeRecord } from '../../app/src/engine/match/own-scheme.ts';
import { nameKey } from '../../app/src/engine/match/normalize.ts';
import { rekeyBlock } from '../../app/src/engine/match/rekey.ts';
import { committedLookthroughContext } from '../helpers/lookthrough.ts';
import { limitScopes } from '../helpers/cio-issuer-limit.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
const host = loadLegacyHost() as Any;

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
