// covers: U-35 DA-12
// The units behind a plan's amounts (engine/plan-units.ts; CR-0063, the owner's rule of 30 Dec 2026: the tax and the
// rebalancing are worked on the number of units; D487: whole units for what trades on an exchange). Every holding here is
// invented, with figures a reader can follow by hand: the first is 1,234.567 units worth Rs 6,17,283.50, so one unit is worth Rs 500.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  amountOfUnits, roundUnits, rupeesWhy, UNIT_DECIMALS, UNIT_STEP, unitsBought, unitsOfAmount, unitsOnFile, unitStep, valuePerUnit, wholeUnitsIn, type UnitHolding,
} from '../../../app/src/engine/plan-units.ts';
import { paiseOfCrore } from '../../../app/src/engine/scenario.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';

const PROV = { sources: [], method: 'a test holding' };
const RUPEE = 100; // paise
/** A holding of `units` worth `rupees`. */
const holding = (units: number | null, rupees: number | null, gap = false): UnitHolding => ({
  units: units === null ? missing(STATUS.NOT_AVAILABLE, 'no units on file', PROV) : present(units, 'units', PROV),
  cmv: rupees === null ? missing(STATUS.NOT_AVAILABLE, 'no market value', PROV) : present(rupees / 1e7, 'cr', PROV),
  mergeGaps: gap ? ['units'] : [],
});
const near = (a: number | null, b: number, tol: number, what: string): void => assert.ok(a !== null && Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

const H = holding(1234.567, 617283.5);

describe('the value of one unit', () => {
  test('the market value over the units on file, in paise, unrounded', () => {
    assert.equal(unitsOnFile(H), 1234.567);
    near(valuePerUnit(H), 500 * RUPEE, 1e-6, 'Rs 500 a unit');
    // not rounded to a paisa: Rs 1,00,000 over 3 units
    near(valuePerUnit(holding(3, 100000)), 10000000 / 3, 1e-6, 'a third of a crore of paise');
  });
  test('none where the file gives no units, leaves a gap in them, or gives no market value above zero', () => {
    for (const [what, h] of [
      ['no units on file', holding(null, 617283.5)], ['a gap in the units of merged rows', holding(1234.567, 617283.5, true)], ['a gap, the total missing', holding(null, 617283.5, true)],
      ['units of zero', holding(0, 617283.5)], ['units below zero', holding(-5, 617283.5)], ['no market value', holding(1234.567, null)], ['a market value of zero', holding(1234.567, 0)],
    ] as const) {
      assert.deepEqual([valuePerUnit(h), unitsOfAmount(h, 100 * RUPEE), unitsBought(h, 100 * RUPEE), amountOfUnits(h, 1)], [null, null, null, null], what);
    }
    assert.equal(unitsOnFile(holding(1234.567, null)), 1234.567, 'the units are on file though the value is not');
  });
  test('D487: and none where 0.001 unit is worth more than Rs 100, as if the file gave no units; the reason is told apart', () => {
    const service = holding(1, 2_500_000); // a portfolio service given as 1 unit
    assert.deepEqual([rupeesWhy(service), unitsOnFile(service), valuePerUnit(service), unitsOfAmount(service, 100 * RUPEE), unitsBought(service, 100 * RUPEE), amountOfUnits(service, 1)],
      ['large-unit', null, null, null, null, null]);
    const edge = holding(12, 1_200_000); // Rs 1,00,000 a unit: 0.001 of it is Rs 100, no more
    assert.deepEqual([rupeesWhy(edge), unitsOfAmount(edge, 150_000 * RUPEE)], [null, 1.5]);
    assert.equal(rupeesWhy(holding(12, 1_200_012)), 'large-unit', 'a rupee more a unit');
    assert.deepEqual([rupeesWhy(H), rupeesWhy(holding(null, 5)), rupeesWhy(holding(4, 5, true)), rupeesWhy(holding(4, null)), rupeesWhy(holding(null, null))],
      [null, 'no-units', 'no-units', 'no-value', 'no-units']);
  });
});

describe('D487: what trades on an exchange goes in whole units (which holdings: exchange-traded.test.ts)', () => {
  const share = (units: number | null, rupees: number | null): UnitHolding =>
    ({ ...holding(units, rupees), instrument: { productClass: 'EQUITY', nameKey: 'synthetic traders', resolution: { method: 'none', confidence: 'unmatched' } } });
  const S = share(40, 50_000); // Rs 1,250 a share
  test('a part sale is the nearest whole unit, and its money the units\'', () => {
    assert.deepEqual([unitStep(S), unitStep(H)], [1, UNIT_STEP]);
    for (const [rupees, units] of [[20_600, 16], [20_624.99, 16], [20_625, 17], [624.99, 0], [625, 1], [49_375, 40], [49_374.99, 39]] as const) {
      assert.equal(unitsOfAmount(S, Math.round(rupees * RUPEE)), units, `Rs ${rupees} at Rs 1,250`);
      assert.equal(amountOfUnits(S, units), units * 1250 * RUPEE);
    }
  });
  test('never above the whole units held; the whole holding is every unit on file, a fraction with it', () => {
    const part = share(10.4, 1040); // a fraction on file, Rs 100 a unit
    assert.deepEqual([unitsOfAmount(part, 103_999), unitsOfAmount(part, 104_000), unitsOfAmount(part, 999_999)], [10, 10.4, 10.4]);
    assert.deepEqual([amountOfUnits(part, 10), amountOfUnits(part, 10.4)], [100_000, 104_000]);
    assert.deepEqual([unitsOfAmount(share(0.6, 60), 5_900), unitsOfAmount(share(0.6, 60), 6_000)], [0, 0.6], 'less than one unit held: a part of it is not sold');
    assert.deepEqual([wholeUnitsIn(9.9999999), wholeUnitsIn(9.99), wholeUnitsIn(0.3)], [10, 9, 0], 'a sum of units may stand a hair below its whole number');
  });
  test('a purchase buys the whole units it pays for, never one more', () => {
    for (const [rupees, units] of [[20_600, 16], [21_249.99, 16], [21_250, 17], [1249.99, 0], [1250, 1]] as const) assert.equal(unitsBought(S, Math.round(rupees * RUPEE)), units, `Rs ${rupees}`);
    assert.deepEqual([unitsBought(H, 100000 * RUPEE), unitsBought(H, 100000 * RUPEE + 30), unitsBought(H, 0), unitsBought(H, Number.NaN)], [200, 200.001, 0, null], 'a mutual fund: to the nearest 0.001 unit');
    assert.deepEqual([unitsBought(H, 100000 * RUPEE - 100, 1), unitsBought(S, 20_500 * RUPEE, 0.001)], [199, 16.4], 'in the step a reader of several holdings of one fund gives');
  });
  test('one unit may be worth lakhs: a share or a bond is still sold whole, never worked in rupees', () => {
    const bond = share(10, 13_00_000); // Rs 1,30,000 each
    assert.deepEqual([rupeesWhy(bond), unitsOnFile(bond), unitsOfAmount(bond, 10_00_000 * RUPEE), unitsBought(bond, 10_00_000 * RUPEE)], [null, 10, 8, 7]);
  });
  test('a reader that works several holdings as one gives the step itself', () => {
    assert.deepEqual([unitsOfAmount(H, 100_260 * RUPEE), unitsOfAmount(H, 100_260 * RUPEE, 1), unitsOfAmount(S, 20_600 * RUPEE, UNIT_STEP)], [200.52, 201, 16.48]);
  });
});

describe('the units an amount stands for', () => {
  test('to the nearest 0.001 unit', () => {
    assert.deepEqual([UNIT_DECIMALS, UNIT_STEP], [3, 0.001]);
    assert.equal(unitsOfAmount(H, 100000 * RUPEE), 200, 'Rs 1,00,000 at Rs 500 a unit');
    assert.equal(unitsOfAmount(H, 100000 * RUPEE + 10), 200, 'ten paise more is 0.0002 unit: still 200.000');
    assert.equal(unitsOfAmount(H, 100000 * RUPEE + 30), 200.001, 'thirty paise more is 0.0006 unit: 200.001');
    assert.equal(unitsOfAmount(H, 100000 * RUPEE - 30), 199.999, 'thirty paise less: 199.999');
    assert.equal(unitsOfAmount(H, 12), 0, 'twelve paise is 0.00024 unit: no unit');
    assert.equal(roundUnits(12.34567), 12.346);
  });
  test('the whole holding is every unit on file, with every decimal the file gives; never more than held', () => {
    assert.equal(unitsOfAmount(H, 61728350), 1234.567, 'the whole value');
    assert.equal(unitsOfAmount(H, 99999999999), 1234.567, 'more than the whole value');
    const four = holding(100.1234, 10012.34); // Rs 100 a unit
    assert.equal(unitsOfAmount(four, 1001234), 100.1234, 'four decimals on file: every one of them');
    assert.equal(unitsOfAmount(four, 1001233), 100.123, 'a paisa short of the whole: three decimals again');
    // rounding up would pass what is held: Rs 60 of 0.0007 unit worth Rs 70
    assert.equal(unitsOfAmount(holding(0.0007, 70), 60 * RUPEE), 0.0007);
  });
  test('nothing, or less, is no unit', () => {
    assert.deepEqual([unitsOfAmount(H, 0), unitsOfAmount(H, -500), unitsOfAmount(H, Number.NaN)], [0, 0, null]);
  });
});

describe('what a number of units is worth', () => {
  test('in whole paise', () => {
    assert.equal(amountOfUnits(H, 200), 100000 * RUPEE);
    assert.equal(amountOfUnits(H, 0.001), 50, 'a thousandth of a unit of Rs 500 is fifty paise');
    assert.equal(amountOfUnits(holding(3, 100000), 1), 3333333, 'Rs 33,333.33 and a third of a paisa: whole paise');
    assert.deepEqual([amountOfUnits(H, 0), amountOfUnits(H, -1), amountOfUnits(H, Number.NaN)], [0, 0, null]);
  });
  test('every unit on file is the whole holding, to the paisa the plan carries', () => {
    for (const [units, rupees] of [[1234.567, 617283.5], [100.1234, 10012.34], [3, 100000], [987.654, 123456.789], [0.0007, 70], [320000, 16000000]] as const) {
      const h = holding(units, rupees);
      assert.equal(amountOfUnits(h, units), paiseOfCrore(rupees / 1e7), `${units} units`);
      assert.equal(amountOfUnits(h, units * 2), paiseOfCrore(rupees / 1e7), 'more than held is the whole');
      assert.equal(unitsOfAmount(h, paiseOfCrore(rupees / 1e7)), units, 'and back');
    }
  });
});

describe('an amount and its units stay within half a step of each other', () => {
  test('on a holding of awkward figures: 987.654 units worth Rs 1,23,456.789', () => {
    const h = holding(987.654, 123456.789), per = valuePerUnit(h)!;
    near(per, 12345678.9 / 987.654, 1e-6, 'about Rs 125 a unit');
    for (const paise of [1, 49, 6250, 123457, 1000000, 4567891, 9876543, 12345677]) {
      const units = unitsOfAmount(h, paise)!;
      assert.equal(units, roundUnits(units), `${paise} paise: three decimals`);
      assert.ok(units <= 987.654, 'never more than held');
      assert.ok(Math.abs(units * per - paise) <= (UNIT_STEP / 2) * per + 1e-6, `${paise} paise: ${units} units, within the value of half a thousandth of a unit`);
      // and the amount of those units is that value to the paisa
      near(amountOfUnits(h, units), units * per, 0.5 + 1e-6, 'whole paise');
    }
  });
});
