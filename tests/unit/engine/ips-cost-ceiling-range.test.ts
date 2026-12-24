// covers: KI-555 KI-546 U-17
// KI-555 (CR-0029): the IPS cost row is judged at four decimals of a basis point against every ceiling the new dashboard
// accepts (1 to 1000 bps, the analyst's own included): on the ceiling is inside, 0.0001 bps or more above it is a breach, and a
// weighted cost of ratios all on the ceiling is on it. Against a ceiling of up to 200 bps (every profile's is 50
// to 110) the rounding is, for every cost, the one CR-0029 set, which is the current page's.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ipsDeviation, roundBp4 } from '../../../app/src/engine/ips.ts';
import { IPS_LIMIT_CEILING } from '../../../app/src/engine/ips-profiles.ts';
import { ipsActualText, ipsStatusText } from '../../../app/src/views/ips-vm.ts';

const { bpsMin, bpsMax } = IPS_LIMIT_CEILING;
const CEILINGS = Array.from({ length: bpsMax - bpsMin + 1 }, (_, i) => bpsMin + i);
const band = (c: number): string => `Max ${c} bps`;
const judge = (bps: number, c: number): number => ipsDeviation(bps / 10000, band(c), 'bps')!;

test('KI-555: a cost on the ceiling is inside and 0.0001 bps or more above it is a breach, at every ceiling from 1 to 1000 bps', () => {
  assert.deepEqual(CEILINGS.filter((c) => judge(c, c) !== 0), [], 'on the ceiling');
  for (const d of [0.0001, 0.0002, 0.001, 0.2, 1]) assert.deepEqual(CEILINGS.filter((c) => !(judge(c + d, c) > 0)), [], `${d} above`);
  for (const c of [500, 750, 1000]) {
    assert.deepEqual([ipsActualText(c / 10000, 'bps', band(c)), ipsStatusText(c / 10000, band(c), 'bps')], [`${c} bps`, 'Within']);
    assert.deepEqual([ipsActualText((c + 0.0001) / 10000, 'bps', band(c)), ipsStatusText((c + 0.0001) / 10000, band(c), 'bps')], [`${c}.0001 bps`, '+0.0001 bps']);
  }
});

test('KI-555: a weighted cost of ratios all on the ceiling is inside, at every ceiling from 1 to 1000 bps', () => {
  let seed = 555, hair = 0;
  const rnd = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const c of CEILINGS) for (let k = 0; k < 20; k++) {
    const cmv = Array.from({ length: 2 + Math.floor(rnd() * 60) }, () => rnd() * 2000);
    const total = cmv.reduce((a, b) => a + b, 0);
    const cost = cmv.reduce((a, x) => a + (x / total) * (c / 10000), 0);
    if (cost * 10000 > c) hair++;
    assert.equal(ipsDeviation(cost, band(c), 'bps'), 0, `${cmv.length} funds at ${c} bps: ${cost * 10000}`);
  }
  assert.ok(hair > 1000, `the case is exercised: ${hair} costs a hair above their ceiling in binary arithmetic`);
});

/** CR-0029's rounding, which the current page's IPS tab applies (getIPSData ipsRoundTo at four decimals). */
const asSet = (x: number): number => { const y = Math.abs(x) * 10000; return (Math.sign(x) * Math.round(y + 1e-7 * Math.max(1, y))) / 10000; };

test('KI-555: against a ceiling of up to 200 bps every cost from 0 to 1000 bps rounds as CR-0029 set it', () => {
  let seed = 556;
  const rnd = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const c of [1, 50, 60, 75, 90, 110, 200]) {
    for (let j = -2000; j <= 2000; j++) { const x = c + j * 1e-7; assert.ok(Object.is(roundBp4(x, c), asSet(x)), `${x} at ${c}`); }
    for (let i = 0; i < 50000; i++) { const x = rnd() * 1000; assert.ok(Object.is(roundBp4(x, c), asSet(x)), `${x} at ${c}`); }
  }
});

test('KI-555: a cost far above a profile ceiling prints its distance as the current page does', () => {
  for (const [bps, distance] of [[230.2250292, '+155.23 bps'], [247.7550292, '+172.76 bps'], [200.02493, '+125.03 bps']] as const) {
    assert.equal(ipsStatusText(bps / 10000, band(75), 'bps'), distance);
    assert.equal(ipsActualText(bps / 10000, 'bps', band(75)), `${bps.toFixed(0)} bps`);
  }
});
