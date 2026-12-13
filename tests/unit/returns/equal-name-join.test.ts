// covers: E-142 KI-048 OD-4 (the guarded holdings join: an exactly equal name always joins)
// Worker piece W-143c (the Moderator's decision D143, under the owner's delegation of 10 Dec 2026; he can overturn it):
// a holding whose name equals an IRR name (normaliseLabel: case and runs of spaces, nothing else) joins it ahead of every
// other candidate, whatever the name states ("Regular Savings Fund - Direct Plan" states both plan words); every other
// pair is decided exactly as before. Every name is invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { matcherJoin } from '../../../app/src/engine/returns/scope.ts';
import { normaliseLabel } from '../../../app/src/engine/ids.ts';
import { ADV, OWN_ADVERSARIAL, V147A_ADV2, V147B_ADV2, joinCases, reCase, type JoinCase } from './distinct-fund-cases.ts';
import { EQUAL_CASES } from './equal-name-cases.ts';

type Any = any;

function joins(c: JoinCase, order = (i: number) => i): Record<string, string[]> {
  const idx = (n: number) => [...Array(n).keys()].sort((a, b) => order(a) - order(b));
  const H: Any[] = idx(c.hold.length).map((i) => { const [id, name, amc, client] = c.hold[i]!; return { id, instrumentName: name, clientId: client, amcLabel: amc }; });
  const F: Any[] = idx(c.irr.length).map((i) => ({ clientId: c.irr[i]![1], instrumentName: c.irr[i]![0] }));
  const j = matcherJoin(H, F);
  const got: Record<string, string[]> = {};
  for (const [id] of c.hold) got[id] = [];
  for (const [name, client] of c.irr) for (const id of j(client as Any, name)) got[id as string]!.push(name);
  for (const k of Object.keys(got)) got[k]!.sort();
  return got;
}
const asExp = (got: Record<string, string[]>, c: JoinCase): Record<string, string | null> =>
  Object.fromEntries(Object.keys(got).map((k) => [k, got[k]!.length ? c.irr.map(([n]) => n).filter((n) => got[k]!.includes(n)).join(' + ') : null]));

describe('W-143c: an exactly equal name always joins (D143)', () => {
  test('36 adversarial cases designed before the rule: each as expected, none joins a name other than its own or the expected', () => {
    assert.equal(EQUAL_CASES.length, 36);
    for (const c of EQUAL_CASES) assert.deepEqual(asExp(joins(c), c), c.exp, c.id);
  });

  test('the cases that change from the base are exactly those with an equal name stating both plan words (19)', () => {
    const changed = EQUAL_CASES.filter((c) => c.base);
    assert.equal(changed.length, 19);
    for (const c of changed) for (const [h, was] of Object.entries(c.base!)) {
      if (was === c.exp[h]) continue;
      assert.equal(was, null, `${c.id}: only a refusal may turn into a join`);
      const name = c.hold.find(([id]) => id === h)![1];
      for (const n of c.exp[h]!.split(' + ')) assert.equal(normaliseLabel(n), normaliseLabel(name), `${c.id}: the new join is the equal name`);
    }
  });

  test('order: 20 shuffles of holdings and IRR names per case give the same answer', () => {
    let s = 4321;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (const c of EQUAL_CASES) {
      const want = joins(c);
      for (let k = 0; k < 20; k++) { const keys = new Map<number, number>(); assert.deepEqual(joins(c, (i) => { if (!keys.has(i)) keys.set(i, rnd()); return keys.get(i)!; }), want, c.id); }
    }
  });

  test('property: over every name of the reviewers\' case sets and these cases, a holding named N with N in its IRR list joins N and only N', () => {
    const sets: JoinCase[] = [
      ...joinCases(),
      ...ADV.map(([id, hs, irr, exp]) => ({ g: 'adv', id, hold: hs.map(([i, n]) => [i, n, 'Invented Lyra Mutual Fund', 'C1'] as [string, string, string, string]), irr: irr.map((n) => [n, 'C1'] as [string, string]), exp })),
      ...V147B_ADV2.map((r) => reCase(r, 'Invented Vela Mutual Fund')), ...V147A_ADV2.map((r) => reCase(r, 'Zephyr Mutual Fund')),
      ...OWN_ADVERSARIAL.map(([id, held, irrName]) => ({ g: 'own', id, hold: [['h', held, 'Invented Lyra Mutual Fund', 'C1']] as [string, string, string, string][], irr: [[irrName, 'C1']] as [string, string][], exp: {} })),
      ...EQUAL_CASES,
    ];
    let books = 0;
    for (const c of sets) for (const [id, name, amc, client] of c.hold) {
      // the case's own book with N added to the IRR list, and N alone
      for (const irr of [[...c.irr, [name, client] as [string, string]], [[name, client] as [string, string]]]) {
        const got = joins({ ...c, hold: irr.length === 1 ? [[id, name, amc, client]] : c.hold, irr });
        assert.ok(got[id]!.length > 0 && got[id]!.every((n) => normaliseLabel(n) === normaliseLabel(name)), `${c.g} | ${c.id} | ${name}`);
        books++;
      }
    }
    assert.ok(books >= 1500, String(books));
  });
});
