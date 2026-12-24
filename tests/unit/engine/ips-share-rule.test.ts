// covers: KI-550 CR-0033 U-17 E-51
// KI-550 (CR-0033, D274, D280; the owner's ruling "Only above is a breach"): an IPS share row is judged on the share at four
// decimals of a percentage point: beyond either edge of its band is outside, on the edge inside, a sum of weights on the edge
// included. Its figure and distance print at two decimals; for a share outside its band whose distance would then print as nil,
// or whose figure would not print beyond the edge, both at four. The current page's own functions (window.getIPSData ipsShareTexts,
// fmtActual, getDeviation) are run beside the shared ones on every case, and the CIO pages' helper for an upper limit agrees.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IPS_ROWS, ipsDeviation, parseIpsRange, roundShare4 } from '../../../app/src/engine/ips.ts';
import { ipsActualText, ipsStatusText } from '../../../app/src/views/ips-vm.ts';
import { aboveIpsMax } from '../../../app/src/insights/exposure.ts';
import { sharePctBeside } from '../../../app/src/insights/language/format.ts';
import { slice } from '../../parity/legacy-ui.ts';

type Live = { fmtActual(v: number | null, unit: string, band?: string): string; getDeviation(v: number | null, band: string, unit: string): string };
// eslint-disable-next-line no-new-func -- the current page's own code, run as it stands
const live = new Function(`${slice('    function parseIpsRangeNew(str){', '    return {profs:PROFS,rows:IPS_ROWS,actuals:ACTUALS')}\nreturn {fmtActual:fmtActual,getDeviation:getDeviation};`)() as Live;
const liveStatus = (v: number, band: string): string => { const d = live.getDeviation(v, band, 'pct'); return d === 'Nil' ? 'Within' : d; };
/** Both dashboards' two texts of a share given in percent; they must be the same. */
function row(pct: number, band: string): [string, string] {
  const v = pct / 100;
  const n: [string, string] = [ipsActualText(v, 'pct', band), ipsStatusText(v, band, 'pct')!];
  assert.deepEqual([live.fmtActual(v, 'pct', band), liveStatus(v, band)], n, `the two dashboards at ${pct} against ${band}`);
  assert.equal(ipsDeviation(v, band, 'pct') === 0, n[1] === 'Within');
  return n;
}

test('KI-550: the verdict, the figure and the distance around both edges of a band', () => {
  const cases: ReadonlyArray<readonly [number, string, string, string]> = [
    [60, '40-60%', '60.00%', 'Within'], [60.00004, '40-60%', '60.00%', 'Within'], [60.0001, '40-60%', '60.0001%', '+0.0001%'],
    [60.004, '40-60%', '60.0040%', '+0.0040%'], [60.006, '40-60%', '60.01%', '+0.01%'], [50, '40-60%', '50.00%', 'Within'], [75, '40-60%', '75.00%', '+15.00%'],
    [40, '40-60%', '40.00%', 'Within'], [39.99996, '40-60%', '40.00%', 'Within'], [39.9999, '40-60%', '39.9999%', '-0.0001%'],
    [39.996, '40-60%', '39.9960%', '-0.0040%'], [39.994, '40-60%', '39.99%', '-0.01%'], [12, '40-60%', '12.00%', '-28.00%'],
    // a band with one edge that can be crossed, a nil band and a full one
    [0, '0-10%', '0.00%', 'Within'], [10.004, '0-10%', '10.0040%', '+0.0040%'], [0, '0%', '0.00%', 'Within'], [0.00004, '0%', '0.00%', 'Within'],
    [0.0001, '0%', '0.0001%', '+0.0001%'], [0.02, '0%', '0.02%', '+0.02%'], [100, '80-100%', '100.00%', 'Within'], [79.996, '80-100%', '79.9960%', '-0.0040%'],
    // below zero (a book with a short line)
    [-0.004, '0-10%', '-0.0040%', '-0.0040%'], [-3, '0-10%', '-3.00%', '-3.00%'], [-0.00004, '0%', '-0.00%', 'Within'],
    // an analyst's own band with decimals
    [12.5, '7.25-12.5%', '12.50%', 'Within'], [12.504, '7.25-12.5%', '12.5040%', '+0.0040%'], [7.246, '7.25-12.5%', '7.2460%', '-0.0040%'],
  ];
  for (const [pct, band, actual, status] of cases) assert.deepEqual(row(pct, band), [actual, status], `${pct} against ${band}`);
});

test('KI-550: on every band a profile carries, an edge met as a sum of weights is on it, and no outside row prints a nil distance or the edge', () => {
  const bands = [...new Set(IPS_ROWS.filter((r) => r[5] === 'pct').flatMap((r) => [...r[3]]))];
  let seed = 550, hair = 0;
  const rnd = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const band of bands) {
    const { min, max } = parseIpsRange(band)!;
    for (const edge of [min, max]) {
      for (let k = 0; k < 200; k++) {
        const w = Array.from({ length: 2 + Math.floor(rnd() * 40) }, () => rnd());
        const t = w.reduce((a, b) => a + b, 0);
        const share = w.reduce((a, x) => a + (x / t) * (edge / 100), 0);
        if (share * 100 !== edge) hair++;
        assert.deepEqual(row(share * 100, band)[1], 'Within', `${share * 100} against ${band}`);
      }
      for (let j = -600; j <= 600; j++) {
        const pct = edge + j * 0.00001;
        const [actual, status] = row(pct, band);
        assert.equal(aboveIpsMax(pct, max), status.startsWith('+'), `the CIO pages' helper at ${pct} against ${band}`);
        if (status === 'Within') continue;
        assert.ok(Number(status.slice(0, -1)) !== 0, `${pct} against ${band}: ${status}`);
        assert.ok(status.startsWith('+') ? Number(actual.slice(0, -1)) > max : Number(actual.slice(0, -1)) < min, `${pct} against ${band}: ${actual}`);
      }
    }
  }
  assert.ok(hair > 1000, `the case is exercised: ${hair} shares a hair off their edge in binary arithmetic`);
});

test('KI-550: the rounding, half away from zero at four decimals', () => {
  assert.deepEqual([60.00005, -60.00005, 0.00005, 0.1 + 0.2, 0, 35.00004].map(roundShare4), [60.0001, -60.0001, 0.0001, 0.3, 0, 35]);
});

test('KI-550: a share printed on the CIO pages beside an edge stands on the verdict\'s side of it', () => {
  assert.deepEqual([25, 25.00004, 25.0001, 25.004, 25.006, 24.996].map((x) => sharePctBeside(x, 25)), ['25.0%', '25.0%', '25.0001%', '25.0040%', '25.01%', '25.0%']);
  assert.deepEqual([40, 39.99996, 39.9999, 39.996, 39.994, 38].map((x) => sharePctBeside(x, { limit: 40, below: true })), ['40.0%', '40.0%', '39.9999%', '39.9960%', '39.99%', '38.0%']);
});
