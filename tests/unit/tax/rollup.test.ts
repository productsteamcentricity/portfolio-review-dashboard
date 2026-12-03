// covers: E-155 E-153 E-141 (statement lots per person and financial year: buckets, set-off, exemption, tax, surcharge, cess, alternatives; design capital-gains-upload.md §9.3 steps 2 to 8, §10.2, §10.6, §10.7)
// The person-year roll-up (app/src/engine/tax/rollup.ts) end to end: each statement is written by the cg-statement
// generator's row writer, read back by the workbook reader and parseCapitalGains, realised (realised.ts) and rolled up.
// The known answers come from the `rollup` section of tests/fixtures/cg-known-answers.json (design §13.4 KA-9 to
// KA-13, KA-15, KA-18 to KA-22, copied by hand from the design text, never from the engine), compared to Rs 0.01 on
// unrounded values (LD-42). The rest is the §14 list for tests/unit/tax/rollup.test.ts: long-term losses before
// short-term, the exemption ranking and its tie, the FY 2024-25 note, the slab dash, before surcharge, the regime, the
// caps, cess by year, the anniversary alternative, an unmatched client as its own person, PAN persons (S2b) as separate
// persons, the PD-07 slab default both ways, INSUFFICIENT EVIDENCE, and the ids this file is assigned.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyTaxInputs } from '../../../app/src/engine/tax/realised.ts';
import { NO_PERSON, PERSON_INPUTS_STALE, SLAB_DEFAULT_PCT, rollupPersonYears } from '../../../app/src/engine/tax/rollup.ts';
import type { RollupFamilyYear, RollupOptions, RollupPersonYear } from '../../../app/src/engine/tax/rollup.ts';
import { TAX_RULES_V1 } from '../../../app/src/engine/tax/rules.ts';
import { exemptionUsedFor } from '../../../app/src/engine/tax/harvest.ts';
import { S3_ISSUE_IDS } from '../../../app/src/engine/tax/types.ts';
import type { EstimateLocal, FamilyTaxYearLocal, PersonYearTaxLocal, RealiseResult, RollupResult, TaxIssue, TaxLot } from '../../../app/src/engine/tax/types.ts';
import type { TaxInputs } from '../../../app/src/model/tax.ts';
import type { AuditEntry } from '../../../app/src/model/audit.ts';
import type { ClientId, SourceFileId } from '../../../app/src/model/ids.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { hasPanShape } from '../../../app/src/ingest/capital-gains.ts';
import type { CgImport } from '../../../app/src/ingest/capital-gains.ts';
import { CLIENT_IDS, SRC, parseLots, personYearInputs, realiseAndRoll } from '../../fixtures/make-cg-tax-lots.ts';
import type { KaLot, KaPersonYear } from '../../fixtures/make-cg-tax-lots.ts';
import { accountWithPan, CLIENT_A, CLIENT_B } from '../../fixtures/make-cg-statements.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const KA = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/cg-known-answers.json'), 'utf8'));
const TOL = KA.tolerance as number;

/** Every issue raised in this file (lot engine and roll-up), for the assigned-ids check at the end. */
const RAISED: TaxIssue[] = [];
/** Every roll-up audit entry written in this file (no PAN may appear in one). */
const AUDITS: AuditEntry[] = [];

type Run = { imp: CgImport; res: RealiseResult; roll: RollupResult; g: TaxLot[] };

function run(lots: readonly KaLot[], personYear: readonly KaPersonYear[] = [], o: {
  inputs?: Partial<TaxInputs>; rollup?: RollupOptions; extra?: Parameters<typeof parseLots>[1]; rollupFy?: number;
} = {}): Run {
  const imp = parseLots(lots, o.extra ?? {});
  const inputs: TaxInputs = { ...emptyTaxInputs(), ...o.inputs, personYear: personYearInputs(personYear) };
  if (o.rollupFy === undefined) {
    const { res, roll } = realiseAndRoll(imp, inputs, { rollup: o.rollup });
    RAISED.push(...res.issues, ...roll.issues);
    AUDITS.push(...roll.audit);
    return { imp, res, roll, g: res.gains };
  }
  // KA-19: the lots given to the roll-up as one person-year (the realised lots re-dated in the roll-up input only).
  const { res } = realiseAndRoll(imp, inputs, { rollup: o.rollup });
  const label = res.gains.find((g) => g.financialYear === o.rollupFy)!.financialYearLabel;
  const gains = res.gains.map((g) => ({ ...g, financialYear: o.rollupFy!, financialYearLabel: label }));
  const roll = rollupPersonYears(gains, imp, inputs, { now: () => '2026-11-26T00:00:00.000Z', ...o.rollup });
  RAISED.push(...res.issues, ...roll.issues);
  AUDITS.push(...roll.audit);
  return { imp, res, roll, g: gains };
}

const v = (x: { kind: 'value'; v: number } | { kind: 'missing' } | null | undefined): number | null => (x && x.kind === 'value' ? x.v : null);
function near(actual: number | null, expected: number | null, what: string): void {
  if (expected === null) { assert.equal(actual, null, `${what}: expected missing, got ${actual}`); return; }
  assert.ok(actual !== null, `${what}: expected ${expected}, got missing`);
  assert.ok(Math.abs(actual - expected) <= TOL, `${what}: expected ${expected}, got ${actual}`);
}
const year = (r: RollupResult, fy: number): FamilyTaxYearLocal => {
  const y = r.years.find((x) => x.fy === fy);
  assert.ok(y, `no year ${fy}`);
  return y!;
};
/** The person-year of a review client (by label) or of a person key. */
function py(r: RollupResult, fy: number, who: string): PersonYearTaxLocal {
  const y = year(r, fy);
  const id = CLIENT_IDS[who];
  const p = y.persons.find((x) => (id !== undefined ? x.clientId === id : x.personKey === who));
  assert.ok(p, `no person-year ${who} ${fy}`);
  return p!;
}

function checkEstimate(e: EstimateLocal, x: Record<string, unknown>, w: string): void {
  for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) if (k in x) near(v(e[k]), x[k] as number | null, `${w} ${k}`);
}

function checkPersonYear(p: PersonYearTaxLocal, x: Record<string, unknown>, w: string): void {
  checkEstimate(p.estimate, x, w);
  for (const [k, want] of Object.entries(x)) {
    switch (k) {
      case 'client': case 'fy': case 'tax': case 'surcharge': case 'cess': case 'total': break;
      case 'totalUnrounded': assert.ok(Math.abs(v(p.estimate.total)! - (want as number)) < 0.0001, `${w} total unrounded ${v(p.estimate.total)}`); break;
      case 'partial': assert.equal(p.coverage.partial, want, `${w} partial`); break;
      case 'lotsNotComputed': assert.equal(p.coverage.lotsNotComputed, want, `${w} lots not computed`); break;
      case 'economicGainNotComputed': near(v(p.coverage.economicGainNotComputed), want as number, `${w} economic gain not computed`); break;
      case 'exemptionApplied': near(v(p.exemption.applied), want as number, `${w} exemption applied`); break;
      case 'beforeSurcharge': assert.equal(p.estimate.beforeSurcharge, want, `${w} before surcharge`); break;
      case 'afterSetOffDash': assert.equal(p.afterSetOffDash, want, `${w} after set-off dash`); break;
      case 'slabTaxableLeftOut': near(p.slabTaxableLeftOut, want as number, `${w} slab left out`); break;
      case 'realised': near(v(p.realised), want as number, `${w} realised`); break;
      case 'nonTaxable': near(v(p.nonTaxable), want as number, `${w} non-taxable`); break;
      case 'unabsorbed': {
        const u = want as { st: number; lt: number };
        near(v(p.unabsorbed.st), u.st, `${w} unabsorbed st`);
        near(v(p.unabsorbed.lt), u.lt, `${w} unabsorbed lt`);
        break;
      }
      case 'labels': for (const l of want as string[]) assert.ok(p.labels.includes(l), `${w} label ${l}`); break;
      case 'buckets':
        for (const b of want as Array<Record<string, unknown>>) {
          const got = p.buckets.find((x) => x.ruleId === b.ruleId);
          assert.ok(got, `${w} bucket ${b.ruleId}`);
          for (const [f, z] of Object.entries(b)) {
            if (f === 'ruleId') continue;
            if (f === 'rate') assert.equal(got!.rate, z, `${w} bucket ${b.ruleId} rate`);
            // contracts-4 (C4-1) and round 5 S-2: gain, setOff and taxable are Values; the other bucket fields are plain.
            else if (f === 'gain' || f === 'setOff' || f === 'taxable') near(v(got![f]), z as number, `${w} bucket ${b.ruleId} ${f}`);
            else near((got as unknown as Record<string, number | null>)[f]!, z as number, `${w} bucket ${b.ruleId} ${f}`);
          }
        }
        break;
      case 'alternatives':
        for (const [a, z] of Object.entries(want as Record<string, Record<string, unknown>>)) {
          const contract = p.alternatives[a as keyof PersonYearTaxLocal['alternatives']];
          if ('tax' in z) near(v(contract), z.tax as number, `${w} alternative ${a} (contract)`);
          const detail = p.alternativesDetail[a as 'anniversaryLongTerm'] as (EstimateLocal & { leg?: string }) | null;
          assert.ok(detail, `${w} alternative ${a}`);
          checkEstimate(detail!, z, `${w} alternative ${a}`);
          if ('leg' in z) assert.equal(detail!.leg, z.leg, `${w} alternative ${a} leg`);
        }
        break;
      case 'oldLawLegs': {
        const legs = want as { indexed20: number; actual10: number };
        assert.ok(p.alternativesDetail.oldLawLegs, `${w} old-law legs`);
        near(v(p.alternativesDetail.oldLawLegs!.indexed20.tax), legs.indexed20, `${w} every NE-LT-1 lot on the 20% leg`);
        near(v(p.alternativesDetail.oldLawLegs!.actual10.tax), legs.actual10, `${w} every NE-LT-1 lot on the 10% leg`);
        break;
      }
      default: throw new Error(`${w}: unknown expectation ${k}`);
    }
  }
}

function checkLots(g: readonly TaxLot[], want: Array<Record<string, unknown>>, w: string): void {
  for (const e of want) {
    const lot = g[e.lot as number]!;
    for (const [k, x] of Object.entries(e)) {
      if (k === 'lot') continue;
      if (k === 'ruleId') assert.equal(lot.ruleId, x, `${w} lot ${e.lot} rule`);
      else if (k === 'taxableGain' || k === 'costForTax' || k === 'realised') near(v(lot[k]), x as number | null, `${w} lot ${e.lot} ${k}`);
      else if (k === 'flags') for (const f of x as string[]) assert.ok(lot.flags.includes(f), `${w} lot ${e.lot} flag ${f}`);
      else if (k === 'legs') {
        const le = x as Record<string, unknown>;
        assert.equal(lot.legDetail?.chosen, le.chosen, `${w} lot ${e.lot} chosen leg`);
        for (const leg of ['indexed20', 'actual10'] as const) {
          const z = le[leg] as Record<string, number> | undefined;
          if (z) for (const f of Object.keys(z)) near(lot.legDetail![leg][f as 'gain'], z[f]!, `${w} lot ${e.lot} ${leg}.${f}`);
        }
      } else throw new Error(`${w}: unknown lot expectation ${k}`);
    }
  }
}

type KaCase = {
  id: string; ref: string; lots: KaLot[]; inputs: Partial<TaxInputs>; personYear: KaPersonYear[]; rollupFy?: number;
  expect: { lots?: Array<Record<string, unknown>>; personYears?: Array<Record<string, unknown>>; family?: Record<string, unknown>; realisedAllYears?: number };
  variants?: Array<{ id: string; lots?: KaLot[]; lotsOver?: Array<Partial<KaLot> | null>; personYear?: KaPersonYear[]; expect: KaCase['expect'] }>;
};

function checkCase(id: string, r: Run, e: KaCase['expect']): void {
  if (e.lots) checkLots(r.g, e.lots, id);
  for (const p of e.personYears ?? []) checkPersonYear(py(r.roll, p.fy as number, p.client as string), p, `${id} ${p.client} FY ${p.fy}`);
  if (e.family) {
    const y = year(r.roll, e.family.fy as number);
    assert.equal(y.familyPersons.length, e.family.persons, `${id} family persons`);
    checkEstimate(y.familySum.estimate as EstimateLocal, e.family, `${id} family`);
    assert.equal(y.familySum.coverage.partial, e.family.partial, `${id} family partial`);
    assert.equal(y.familySum.label, 'sum of separate computations');
    assert.ok(!('exemption' in y.familySum), `${id} the family sum has no exemption`);
  }
  if (e.realisedAllYears !== undefined) near(r.roll.years.reduce((s, y) => s + (v(y.familySum.realised) ?? 0), 0), e.realisedAllYears, `${id} realised over all years`);
}

describe('the person-year known answers (cg-known-answers.json rollup: KA-9 to KA-13, KA-15, KA-18 to KA-22)', () => {
  const cases = KA.rollup as KaCase[];
  test('the file holds every roll-up known answer of §14', () => {
    assert.deepEqual(cases.map((c) => c.id), ['KA-9', 'KA-10', 'KA-11', 'KA-12', 'KA-13', 'KA-15', 'KA-18', 'KA-19', 'KA-20', 'KA-21', 'KA-22']);
    for (const c of cases) assert.match(c.ref, /^capital-gains-upload\.md:\d+-\d+$/, c.id);
  });
  for (const c of cases) {
    test(`${c.id} (${c.ref})`, () => {
      checkCase(c.id, run(c.lots, c.personYear, { inputs: c.inputs, rollupFy: c.rollupFy }), c.expect);
    });
    for (const vr of c.variants ?? []) {
      test(`${vr.id} (${c.ref})`, () => {
        const lots = vr.lots ?? c.lots.map((l, i) => ({ ...l, ...(vr.lotsOver?.[i] ?? {}) }));
        checkCase(vr.id, run(lots, vr.personYear ?? c.personYear, { inputs: c.inputs, rollupFy: c.rollupFy }), vr.expect);
      });
    }
  }
});

// ---------------------------------------------------------------------------------------------------------------
// The §14 list

const ka = (id: string): KaCase => (KA.rollup as KaCase[]).find((c) => c.id === id)!;
const A_ = (fy: number, x: Partial<KaPersonYear> = {}): KaPersonYear => ({ client: CLIENT_A, fy, slabPct: null, surchargePct: 0, regime: null, ...x });
const EQ = { scheme: 'Sample Large Cap Fund - Regular Plan - Growth', asset: 'Equity', category: 'Large Cap Funds' } as const;
const DEBT = { scheme: 'Sample Corporate Bond Fund - Regular Plan - Growth', asset: 'Debt', category: 'Corporate Bond Funds' } as const;
const SPEC = { scheme: 'Sample Short Duration Fund - Regular Plan - Growth', asset: 'Debt', category: 'Short Duration Funds' } as const;

describe('set-off (§9.3 step 3, TR-10)', () => {
  test('long-term losses are set off before short-term losses (KA-18): the 20% gain takes the long-term loss', () => {
    const c = ka('KA-18');
    const p = py(run(c.lots, c.personYear).roll, 2023, CLIENT_A);
    const b = (id: string) => p.buckets.find((x) => x.ruleId === id)!;
    near(v(b('NE-LT-3').setOff), 50000, 'NE-LT-3 set off');
    near(v(b('EQ-ST-2').setOff), 50000, 'EQ-ST-2 set off');
    near(b('EQ-ST-2').loss, 50000, 'the short-term loss in its pool');
    near(b('EQ-LT-3').loss, 50000, 'the long-term loss in its pool');
    assert.deepEqual([v(p.unabsorbed.st), v(p.unabsorbed.lt)], [0, 0]);
  });
  test('a long-term loss never reaches a short-term gain; left over, it is reported by term, not carried', () => {
    const r = run([
      { ...EQ, buy: [2021, 6, 1], sell: [2025, 6, 2], units: 100, buyNav: 200, sellNav: 100 },
      { ...EQ, scheme: 'Sample Mid Cap Fund - Regular Plan - Growth', buy: [2025, 1, 2], sell: [2025, 6, 2], units: 100, buyNav: 100, sellNav: 150 },
    ], [A_(2025)]);
    const p = py(r.roll, 2025, CLIENT_A);
    near(v(p.unabsorbed.lt), 10000, 'long-term loss left');
    near(v(p.unabsorbed.st), 0, 'no short-term loss left');
    near(v(p.estimate.tax), 5000 * 0.2, 'the short-term gain fully taxed at 20%');
  });
  test('the exemption ranking: s.112A gains inside the unused exemption rank at 0% and come last (KA-13)', () => {
    const c = ka('KA-13');
    const p = py(run(c.lots, c.personYear).roll, 2024, CLIENT_A);
    near(v(p.buckets.find((b) => b.ruleId === 'EQ-LT-7')!.setOff), 0, 'the equity gain inside the exemption untouched');
    near(v(p.exemption.applied), 100000, 'the exemption covers the equity gain');
    near(v(p.estimate.tax), 0, 'tax');
  });
  test('the tie: at equal rates the loss goes to the non-exempt gain first (12.5% s.112A above the exemption against 12.5% NE-LT-4)', () => {
    const r = run([
      { ...EQ, buy: [2022, 6, 1], sell: [2025, 9, 2], units: 1000, buyNav: 100, sellNav: 400 },
      { ...DEBT, buy: [2021, 6, 1], sell: [2025, 9, 2], units: 5000, buyNav: 10, sellNav: 20 },
      { ...EQ, scheme: 'Sample Mid Cap Fund - Regular Plan - Growth', buy: [2022, 6, 1], sell: [2025, 9, 2], units: 500, buyNav: 200, sellNav: 100 },
    ], [A_(2025)]);
    const p = py(r.roll, 2025, CLIENT_A);
    near(v(p.buckets.find((b) => b.ruleId === 'NE-LT-4')!.setOff), 50000, 'the non-exempt gain takes the loss');
    near(v(p.buckets.find((b) => b.ruleId === 'EQ-LT-7')!.setOff), 0, 'the s.112A gain keeps its gain');
    near(v(p.estimate.tax), (300000 - 125000) * 0.125, 'tax');
  });
  test('EQ-LT-1 losses are ignored (the exempt line): KA-14 lots 1 and 2', () => {
    const r = run([
      { ...EQ, buy: [2017, 1, 2], sell: [2018, 3, 15], units: 1000, buyNav: 30, sellNav: 36 },
      { ...EQ, buy: [2017, 1, 2], sell: [2018, 3, 15], units: 1000, buyNav: 30, sellNav: 25 },
      { ...EQ, scheme: 'Sample Mid Cap Fund - Regular Plan - Growth', buy: [2017, 10, 2], sell: [2018, 3, 15], units: 100, buyNav: 100, sellNav: 110 },
    ], [A_(2017)]);
    const p = py(r.roll, 2017, CLIENT_A);
    near(v(p.exempt), 1000, 'the exempt line, signed');
    near(p.exemptLossIgnored, 5000, 'the exempt loss ignored');
    near(v(p.estimate.tax), 1000 * 0.15, 'the short-term gain keeps its tax');
    assert.equal(p.buckets.some((b) => b.ruleId === 'EQ-LT-1'), false);
    assert.equal(p.exemption.limit.kind, 'missing');
    assert.equal(p.exemption.limit.kind === 'missing' && p.exemption.limit.status, STATUS.NOT_APPLICABLE);
  });
});

describe('the exemption and the slab rate (§9.3 steps 2, 4 and 5)', () => {
  test('FY 2024-25: the 12.5% gains first, the other order in a note, both labelled "order not set by the Act" (KA-9)', () => {
    const c = ka('KA-9');
    const p = py(run(c.lots, c.personYear).roll, 2024, CLIENT_A);
    const b = (id: string) => p.buckets.find((x) => x.ruleId === id)!;
    near(b('EQ-LT-7').exemption, 90000, 'the 12.5% gains first');
    near(b('EQ-LT-5').exemption, 35000, 'the rest to the 10% gains');
    assert.equal(b('EQ-LT-7').rate, 12.5);
    assert.equal(b('EQ-LT-5').rate, 10);
    assert.ok(p.labels.includes('order not set by the Act'));
    near(v(p.alternatives.fy2425OtherOrder), 5625, 'other order');
  });
  test('the other order is not shown outside FY 2024-25, nor with gains at one rate only', () => {
    const c = ka('KA-10');
    assert.equal(py(run(c.lots, c.personYear).roll, 2025, CLIENT_A).alternatives.fy2425OtherOrder, null);
    const one = run([ka('KA-9').lots[1]!], [A_(2024)]);
    assert.equal(py(one.roll, 2024, CLIENT_A).alternatives.fy2425OtherOrder, null);
  });
  test('slab rate not set with a short-term loss meeting slab gains: the dash (KA-12)', () => {
    const c = ka('KA-12');
    const p = py(run(c.lots, [A_(2023)]).roll, 2023, CLIENT_A);
    assert.equal(p.afterSetOffDash, 'slab rate not set');
    for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) {
      assert.equal(p.estimate[k].kind, 'missing', k);
      assert.equal(p.estimate[k].kind === 'missing' && p.estimate[k].reason, 'slab rate not set');
    }
    assert.ok(p.labels.includes('slab rate not set'));
  });
  test('slab rate not set without a loss: the slab bucket left out, the total PARTIAL (KA-21 b)', () => {
    const vr = ka('KA-21').variants![0]!;
    const p = py(run(vr.lots!, vr.personYear!).roll, 2025, CLIENT_A);
    assert.equal(p.coverage.partial, true);
    assert.ok(p.estimate.tax.kind === 'value' && (p.estimate.tax.coverage ?? 1) < 1, 'the tax carries coverage below 1');
    assert.equal(p.buckets.find((b) => b.ruleId === 'NE-50AA-2')!.tax, null);
  });
  test('PD-07: slabDefaultPct null (the named default) leaves the slab unset; 30 applies it, with an audit entry', () => {
    assert.equal(SLAB_DEFAULT_PCT, null);
    const vr = ka('KA-21').variants![0]!;
    const unset = run(vr.lots!, vr.personYear!);
    assert.equal(py(unset.roll, 2025, CLIENT_A).slab.source, 'not set');
    const set = run(vr.lots!, vr.personYear!, { rollup: { slabDefaultPct: 30 } });
    const p = py(set.roll, 2025, CLIENT_A);
    assert.deepEqual(p.slab, { pct: 30, source: 'default' });
    near(v(p.estimate.tax), 3125 + 4800, 'tax with the default slab');
    assert.equal(p.coverage.partial, false);
    assert.ok(set.roll.audit.some((a) => a.summary.includes('PD-07')));
    // An analyst's entry wins over the default.
    const entered = run(vr.lots!, [A_(2025, { slabPct: 10 })], { rollup: { slabDefaultPct: 30 } });
    assert.deepEqual(py(entered.roll, 2025, CLIENT_A).slab, { pct: 10, source: 'analyst' });
    near(v(py(entered.roll, 2025, CLIENT_A).estimate.tax), 3125 + 1600, 'tax at the entered slab');
  });
});

describe('surcharge and cess (§9.3 step 6, §10.7, TR-12)', () => {
  const lots = ka('KA-11').lots;
  test('surcharge not entered: every total before surcharge (rate not set), cess on tax alone', () => {
    const p = py(run(lots, [A_(2025, { slabPct: 30, surchargePct: null })]).roll, 2025, CLIENT_A);
    assert.equal(p.estimate.beforeSurcharge, true);
    assert.equal(p.estimate.surchargeLabel, 'before surcharge (rate not set)');
    assert.equal(p.estimate.surcharge.kind, 'missing');
    near(v(p.estimate.cess), 7925 * 0.04, 'cess on tax alone');
    near(v(p.estimate.total), 7925 * 1.04, 'total before surcharge');
  });
  test('from FY 2023-24, regime not entered and an entry above 25%: the entry held, before surcharge (regime not set)', () => {
    const r = run(lots, [A_(2025, { slabPct: 30, surchargePct: 37 })]);
    const p = py(r.roll, 2025, CLIENT_A);
    assert.equal(p.estimate.surchargeLabel, 'before surcharge (regime not set)');
    assert.equal(p.surchargeApplied, null);
    assert.ok(r.roll.audit.some((a) => a.detail.surchargeHeld === true));
  });
  test('the old regime applies 37% to slab gains and caps capped categories at 15%', () => {
    const p = py(run(lots, [A_(2025, { slabPct: 30, surchargePct: 37, regime: 'old' })]).roll, 2025, CLIENT_A);
    assert.equal(p.surchargeApplied, 37);
    near(v(p.estimate.surcharge), 3125 * 0.15 + 4800 * 0.37, 'surcharge');
  });
  test('a new-regime entry is limited to 25%', () => {
    const r = run(lots, [A_(2025, { slabPct: 30, surchargePct: 37, regime: 'new' })]);
    const p = py(r.roll, 2025, CLIENT_A);
    assert.equal(p.surchargeApplied, 25);
    near(v(p.estimate.surcharge), 1668.75, 'surcharge as KA-11');
    assert.ok(p.labels.includes("the surcharge entry is limited to the year's maximum"));
    assert.ok(r.roll.audit.some((a) => a.detail.surchargeLimited === true));
  });
  test('the maximum by year: before FY 2023-24 the regime plays no part; a nil year asks nothing', () => {
    const fy19 = run([{ ...DEBT, buy: [2015, 6, 1], sell: [2019, 8, 1], units: 1000, buyNav: 10, sellNav: 15 }], [A_(2019, { surchargePct: 37 })]);
    const p19 = py(fy19.roll, 2019, CLIENT_A);
    assert.equal(p19.surchargeApplied, 37, 'FY 2019-20: 37% allowed');
    // s.112 gains are not capped before FY 2022-23.
    near(v(p19.estimate.surcharge)!, v(p19.estimate.tax)! * 0.37, 's.112 uncapped in FY 2019-20');
    const fy22 = run([{ ...DEBT, buy: [2018, 6, 1], sell: [2022, 8, 1], units: 1000, buyNav: 10, sellNav: 15 }], [A_(2022, { surchargePct: 37 })]);
    const p22 = py(fy22.roll, 2022, CLIENT_A);
    near(v(p22.estimate.surcharge)!, v(p22.estimate.tax)! * 0.15, 's.112 capped at 15% from FY 2022-23');
    const fy16 = run([{ ...EQ, buy: [2016, 1, 4], sell: [2016, 6, 1], units: 100, buyNav: 100, sellNav: 120 }], [A_(2016, { surchargePct: 25 })]);
    assert.equal(py(fy16.roll, 2016, CLIENT_A).surchargeApplied, 15, 'FY 2016-17: limited to 15%');
    const nil = run([{ ...EQ, buy: [2012, 1, 4], sell: [2012, 6, 1], units: 100, buyNav: 100, sellNav: 120 }], [A_(2012, { surchargePct: null })]);
    const pn = py(nil.roll, 2012, CLIENT_A);
    assert.equal(pn.estimate.beforeSurcharge, false, 'a nil year is never before surcharge');
    near(v(pn.estimate.surcharge), 0, 'surcharge 0 in a nil year');
  });
  test('cess by year: 2% (FY 2005-06), 3% (FY 2012-13), 4% (FY 2022-23)', () => {
    const c2 = py(run([{ ...EQ, buy: [2005, 5, 2], sell: [2005, 12, 1], units: 1000, buyNav: 20, sellNav: 25 }], [A_(2005)]).roll, 2005, CLIENT_A);
    near(v(c2.estimate.tax), 500, 'KA-14 tax');
    near(v(c2.estimate.cess), 10, 'KA-14 cess 2%');
    near(v(c2.estimate.total), 510, 'KA-14 total');
    const c3 = py(run([{ ...DEBT, buy: [2005, 8, 1], sell: [2012, 9, 3], units: 1000, buyNav: 10, sellNav: 25 }], [A_(2012, { surchargePct: null })]).roll, 2012, CLIENT_A);
    near(v(c3.estimate.cess), 45, 'KA-3a cess 3%');
    near(v(c3.estimate.total), 1545, 'KA-3a total');
    const c4 = py(run([{ ...DEBT, buy: [2018, 6, 11], sell: [2022, 8, 16], units: 1500, buyNav: 20, sellNav: 26, over: { acqPrice: 23.6429, ltcg: 3535.65 } }], [A_(2022)]).roll, 2022, CLIENT_A);
    near(v(c4.estimate.tax), 707.14, 'KA-4 tax');
    near(v(c4.estimate.cess), 28.29, 'KA-4 cess 4%');
  });
});

describe('the alternatives and the statement split (§9.3 steps 7 and 8)', () => {
  test('the anniversary alternative: the tax if the anniversary lots were long term (KA-7 lot 0; KA-5 iii)', () => {
    const r = run([{ ...EQ, buy: [2024, 9, 17], sell: [2025, 9, 17], units: 1000, buyNav: 50, sellNav: 60, over: { ltcg: 10000, stcg: 0 } }], [A_(2025)]);
    const p = py(r.roll, 2025, CLIENT_A);
    near(v(p.estimate.tax), 2000, 'EQ-ST-3 as the app holds it');
    near(v(p.alternatives.anniversaryLongTerm), 0, 'long term, inside the exemption');
    assert.equal(p.statementDiffers.term, 1);
    assert.equal(p.statementSplit.lotsDiffering, 1);
    near(v(p.statementSplit.lt), 10000, "the statement's LTCG beside");
    const s = run([{ ...SPEC, buy: [2023, 3, 31], sell: [2025, 3, 31], units: 1000, buyNav: 100, sellNav: 116 }], [A_(2024, { slabPct: 30 })]);
    const ps = py(s.roll, 2024, CLIENT_A);
    near(v(ps.estimate.tax), 4800, 'NE-ST-3 at slab 30%');
    near(v(ps.alternatives.anniversaryLongTerm), 2000, 'NE-LT-4 12.5% as the alternative');
    assert.ok(s.res.issues.some((i) => i.ruleId === 'capital-gains.anniversary-sale'));
  });
  test('no anniversary lot, no NE-LT-1 lot: the alternatives are null', () => {
    const c = ka('KA-10');
    const p = py(run(c.lots, c.personYear).roll, 2025, CLIENT_A);
    assert.deepEqual(p.alternatives, { anniversaryLongTerm: null, fy2425OtherOrder: null, oldLawYearTotal: null });
  });
  // Round 7c: KA-20's lot B (a loss on both figures) is not computed by the owner's ruling of 3 Dec 2026; the per-lot
  // figure was 685.71 and the year's total 0 before (expected values changed by the ruling).
  test('NE-LT-1 per lot with the year-total figure beside (KA-19, KA-20, KA-22) and old-law-choice raised', () => {
    const c = ka('KA-20');
    const r = run(c.lots, c.personYear);
    const p = py(r.roll, 2012, CLIENT_A);
    near(v(p.estimate.tax), 1500, 'per lot (lot A only, PARTIAL)');
    assert.equal(p.coverage.partial, true);
    near(v(p.alternatives.oldLawYearTotal), 1500, "the year's total");
    assert.ok(r.res.issues.some((i) => i.ruleId === 'capital-gains.old-law-choice'));
    assert.ok(r.res.issues.some((i) => i.ruleId === 'capital-gains.old-law-lower-undefined'));
  });
  // Round 7c, the owner's ruling of 3 Dec 2026 on NE-LT-1: per lot both figures, the dashboard picks the lower, the lots
  // are added after, set-off after that. Hand-worked, FY 2013-14 (index 939; surcharge and cess as the table gives):
  //   Lot A: cost 1,00,000 bought FY 2010-11 (711), sold for 1,40,000. Indexed cost 1,32,067.51, gain 7,932.49, tax at
  //   20% 1,586.50; unindexed gain 40,000, tax at 10% 4,000. The lower: the indexed figure.
  //   Lot B: cost 1,00,000 bought FY 2012-13 (852), sold for 1,50,000. Indexed cost 1,10,211.27, gain 39,788.73, tax
  //   7,957.75; unindexed gain 50,000, tax 5,000. The lower: the unindexed figure.
  //   Added: 7,932.49 at 20% and 50,000 at 10%: tax 1,586.50 + 5,000 = 6,586.50.
  //   With a short-term loss of 30,000 the same year (an equity lot), set off after the choice by the table's order
  //   (highest rate first): the 20% gain 7,932.49 is wiped, 22,067.51 reduces the 10% gain to 27,932.49: tax 2,793.25.
  describe('round 7c: the owner\'s NE-LT-1 ruling, per lot then added then set off', () => {
    const A: KaLot = { ...DEBT, buy: [2010, 6, 1], sell: [2013, 6, 3], units: 1000, buyNav: 100, sellNav: 140 } as KaLot;
    const B: KaLot = { ...DEBT, buy: [2012, 6, 1], sell: [2013, 6, 3], units: 1000, buyNav: 100, sellNav: 150 } as KaLot;
    const PY: KaPersonYear[] = [A_(2013)];
    test('each lot keeps both figures and the lower is picked per lot', () => {
      const r = run([A, B], PY);
      const [a, b] = [r.g[0]!, r.g[1]!];
      assert.deepEqual([a.ruleId, a.legDetail!.chosen, b.ruleId, b.legDetail!.chosen], ['NE-LT-1', 'indexed20', 'NE-LT-1', 'actual10']);
      near(a.legDetail!.indexed20.gain, 7932.49, 'A indexed gain'); near(a.legDetail!.indexed20.tax, 1586.50, 'A indexed tax');
      near(a.legDetail!.actual10.gain, 40000, 'A unindexed gain'); near(a.legDetail!.actual10.tax, 4000, 'A unindexed tax');
      near(b.legDetail!.indexed20.gain, 39788.73, 'B indexed gain'); near(b.legDetail!.indexed20.tax, 7957.75, 'B indexed tax');
      near(b.legDetail!.actual10.gain, 50000, 'B unindexed gain'); near(b.legDetail!.actual10.tax, 5000, 'B unindexed tax');
      near(v(a.taxableGain), 7932.49, 'A taxable'); near(v(b.taxableGain), 50000, 'B taxable');
      assert.deepEqual([a.legs!.chosen, b.legs!.chosen], ['indexed20', 'actual10'], 'the contract says which was picked');
      const p = py(r.roll, 2013, CLIENT_A);
      near(v(p.estimate.tax), 6586.50, 'added after the per-lot choice');
      assert.equal(p.coverage.partial, false);
    });
    test('a short-term loss of the year is set off after the choice, highest rate first: tax 2,793.25', () => {
      const loss: KaLot = { ...EQ, buy: [2013, 4, 1], sell: [2013, 9, 2], units: 1000, buyNav: 100, sellNav: 70 } as KaLot;
      const r = run([A, B, loss], PY);
      const p = py(r.roll, 2013, CLIENT_A);
      near(v(r.g[2]!.taxableGain), -30000, 'the short-term loss');
      near(v(p.estimate.tax), 2793.25, 'after set-off');
    });
  });
});

describe('persons (§9.3, TR-15; PD-16 item 3)', () => {
  test('a client not in the review is its own person, outside the family sum; the roll-up part of clients-unmatched', () => {
    const lots: KaLot[] = [
      { ...EQ, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 2000, buyNav: 100, sellNav: 175 },
      { ...EQ, client: 'Other Client Z', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 240 },
    ];
    const r = run(lots, [A_(2025)]);
    const y = year(r.roll, 2025);
    assert.equal(y.persons.length, 2);
    const z = y.persons.find((p) => !p.inReview)!;
    assert.equal(z.clientId, null);
    assert.equal(z.personLabel.includes('Other Client Z'), true);
    near(v(z.estimate.tax), 1875, 'computed separately: its own exemption');
    assert.deepEqual(y.familyPersons, [py(r.roll, 2025, CLIENT_A).personKey]);
    near(v(y.familySum.estimate.tax), 3125, 'the family sum leaves the unmatched person out');
    const reader = r.imp.issues.find((i) => i.ruleId === 'capital-gains.clients-unmatched');
    assert.equal(reader?.severity, 'Warning');
    const mine = r.roll.issues.find((i) => i.ruleId === 'capital-gains.clients-unmatched');
    assert.ok(mine, 'the roll-up part is raised beside the reader\'s result');
    assert.equal(mine!.severity, 'Warning');
    assert.equal(mine!.count, 1);
    assert.match(mine!.message, /never added to the family sum/);
  });
  test('a statement of another family: High, every person outside the family sum', () => {
    const r = run([{ ...EQ, client: 'Other Client X', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 10, buyNav: 100, sellNav: 175 }], []);
    const y = year(r.roll, 2025);
    assert.deepEqual(y.familyPersons, []);
    assert.equal(y.familySum.estimate.tax.kind, 'missing');
    assert.equal(r.roll.issues.find((i) => i.ruleId === 'capital-gains.clients-unmatched')?.severity, 'High');
  });
  test('without a review the roll-up raises nothing (the reader raises nothing either)', () => {
    const r = run([{ ...EQ, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 10, buyNav: 100, sellNav: 175 }], [], { extra: { review: undefined } });
    assert.deepEqual(r.roll.issues, []);
    assert.deepEqual(year(r.roll, 2025).familyPersons, []);
  });
  test('a lot with no client label and no PAN is the person "no-person", never in the family sum', () => {
    const r = run([
      { ...EQ, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 10, buyNav: 100, sellNav: 175 },
      { ...EQ, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 20, buyNav: 100, sellNav: 175, over: { client: null, account: null } },
    ], [A_(2025)]);
    const y = year(r.roll, 2025);
    const none = y.persons.find((p) => p.personKey === NO_PERSON);
    assert.ok(none, 'the no-person person');
    assert.equal(none!.inReview, false);
    assert.equal(none!.personLabel, 'no client label');
    assert.equal(y.familyPersons.includes(NO_PERSON), false);
  });
  test('PAN persons (S2b): one PAN under two labels is one person; one label under two PANs is two persons', () => {
    const base = { ...EQ, buy: [2021, 4, 5] as const, sell: [2025, 8, 11] as const, buyNav: 100, sellNav: 175 };
    const lots: KaLot[] = [
      { ...base, units: 1000 },
      { ...base, client: 'S Client A', accountName: accountWithPan('S Client A', 1), units: 1000 },
      { ...base, client: CLIENT_B, units: 1000 },
      { ...base, client: CLIENT_B, accountName: accountWithPan(CLIENT_B, 5), units: 1000 },
    ];
    const imp0 = parseLots(lots);
    assert.deepEqual(imp0.lots.map((l) => l.personNo), [1, 1, 2, 3]);
    const r = run(lots, [
      { personKey: 'person:1', fy: 2025, slabPct: null, surchargePct: 0, regime: null },
      { client: CLIENT_B, fy: 2025, slabPct: null, surchargePct: 0, regime: null },
    ]);
    const y = year(r.roll, 2025);
    assert.deepEqual(y.persons.map((p) => p.personKey), ['person:1', 'person:2', 'person:3']);
    const p1 = y.persons[0]!;
    assert.equal(p1.clientId, CLIENT_IDS[CLIENT_A]);
    assert.equal(p1.inReview, true);
    assert.equal(p1.personLabel, 'Sample Client A, S Client A (Person 1)');
    near(v(p1.estimate.tax), (150000 - 125000) * 0.125, 'one person, one exemption over both labels');
    assert.equal(p1.estimate.beforeSurcharge, false, 'the entry by person key applies');
    // Sample Client B under two PANs: two persons, both of the review, each with its own exemption; an entry by the
    // client id is ambiguous (two persons share it) and is not applied.
    for (const p of y.persons.slice(1)) {
      assert.equal(p.clientId, CLIENT_IDS[CLIENT_B]);
      near(v(p.estimate.tax), (75000 - 75000) * 0.125, 'within its own exemption');
      assert.equal(p.estimate.surchargeLabel, 'before surcharge (rate not set)');
    }
    assert.deepEqual(y.familyPersons, ['person:1', 'person:2', 'person:3']);
    const mine = r.roll.issues.find((i) => i.ruleId === 'capital-gains.clients-unmatched');
    assert.ok(mine, 'the joined lot is named');
    assert.match(mine!.message, /shares a PAN with a client of the review/);
  });
});

describe('repeats (§6): INSUFFICIENT EVIDENCE until answered; extra rows excluded as "once" not counted', () => {
  const lot: KaLot = { ...EQ, folio: '91500777', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 2000, buyNav: 100, sellNav: 175 };
  const other: KaLot = { ...EQ, folio: '91500778', buy: [2021, 4, 5], sell: [2024, 8, 12], units: 10, buyNav: 100, sellNav: 175 };
  test('unanswered: the year is INSUFFICIENT EVIDENCE, the other year is not', () => {
    const r = run([lot, lot, other], [A_(2025), A_(2024)]);
    const p = py(r.roll, 2025, CLIENT_A);
    assert.equal(p.insufficientEvidence, true);
    assert.equal(year(r.roll, 2025).insufficientEvidence, true);
    for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) assert.equal(p.estimate[k].kind === 'missing' && p.estimate[k].status, STATUS.INSUFFICIENT_EVIDENCE, k);
    assert.equal(year(r.roll, 2025).familySum.estimate.tax.kind === 'missing' && year(r.roll, 2025).familySum.estimate.tax.status, STATUS.INSUFFICIENT_EVIDENCE);
    assert.equal(py(r.roll, 2024, CLIENT_A).insufficientEvidence, false);
  });
  test('answered "once": the extra row is not counted; "as stated": both are', () => {
    const once = run([lot, lot], [A_(2025)], { extra: { repeatAnswers: { all: 'once' } } });
    const p = py(once.roll, 2025, CLIENT_A);
    assert.equal(p.insufficientEvidence, false);
    assert.equal(p.lots.length, 1);
    near(v(p.estimate.tax), 3125, 'one lot');
    const stated = run([lot, lot], [A_(2025)], { extra: { repeatAnswers: { all: 'as-stated' } } });
    near(v(py(stated.roll, 2025, CLIENT_A).estimate.tax), (300000 - 125000) * 0.125, 'both lots');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The financial-domain review of the tax engine, round 1 (should-fix S-1 to S-6): the reviewer's failing inputs and
// hand-worked figures (synthetic data only).

describe('financial review round 1: analyst inputs applied, missing figures never read as 0 (S-1 to S-6)', () => {
  const EQ2 = { scheme: 'Sample Flexi Cap Fund - Regular Plan - Growth', asset: 'Equity', category: 'Flexi Cap Funds' } as const;
  const isMissing = (x: { kind: string; status?: string; reason?: string }, status: string, reason: string | RegExp, w: string): void => {
    assert.equal(x.kind, 'missing', `${w}: expected missing`);
    assert.equal(x.status, status, `${w}: status`);
    if (typeof reason === 'string') assert.equal(x.reason, reason, `${w}: reason`);
    else assert.match(x.reason!, reason, `${w}: reason`);
  };
  // S-1: one PAN under two review labels, each with an EQ-LT-7 gain of Rs 2,00,000 sold 11 Aug 2025.
  const twoLabels: KaLot[] = [
    { ...EQ, accountName: accountWithPan(CLIENT_A, 1), buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 300 },
    { ...EQ2, client: CLIENT_B, accountName: accountWithPan(CLIENT_B, 1), buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 300 },
  ];
  const entry = (client: string, surchargePct: number | null): KaPersonYear => ({ client, fy: 2025, slabPct: null, surchargePct, regime: 'new' });

  test('S-1: label entries that agree are applied to the PAN person, recorded with the labels (Rs 39,325.00)', () => {
    const r = run(twoLabels, [entry(CLIENT_A, 10), entry(CLIENT_B, 10)]);
    const p = year(r.roll, 2025).persons[0]!;
    assert.equal(p.personKey, 'person:1');
    // By hand: (4,00,000 - 1,25,000) x 12.5% = 34,375.00; surcharge 10% 3,437.50; cess 4% 1,512.50; total 39,325.00.
    checkEstimate(p.estimate, { tax: 34375, surcharge: 3437.5, cess: 1512.5, total: 39325 }, 'S-1 agree');
    assert.equal(p.estimate.beforeSurcharge, false);
    assert.deepEqual(p.inputSource, { by: 'label', clientIds: [CLIENT_IDS[CLIENT_A], CLIENT_IDS[CLIENT_B]], labels: [CLIENT_A, CLIENT_B] });
    assert.deepEqual(r.roll.refusals, []);
    const a = r.roll.audit.find((x) => x.detail.person === 'person:1');
    assert.equal(a?.detail.enteredUnder, `client label: ${CLIENT_A}, ${CLIENT_B}`);
  });
  test('S-1: one label entry alone is applied the same way', () => {
    const r = run(twoLabels, [entry(CLIENT_B, 10)]);
    const p = year(r.roll, 2025).persons[0]!;
    near(v(p.estimate.total), 39325, 'S-1 one entry total');
    assert.deepEqual(p.inputSource, { by: 'label', clientIds: [CLIENT_IDS[CLIENT_B]], labels: [CLIENT_B] });
  });
  test('S-1: label entries that disagree are refused, naming Person n and the labels, never the PAN; none applies', () => {
    const r = run(twoLabels, [entry(CLIENT_A, 10), entry(CLIENT_B, 15)]);
    const p = year(r.roll, 2025).persons[0]!;
    // As if not entered: 34,375.00 before surcharge (rate not set), cess 1,375.00, total 35,750.00.
    checkEstimate(p.estimate, { tax: 34375, cess: 1375, total: 35750 }, 'S-1 disagree');
    assert.equal(p.estimate.surchargeLabel, 'before surcharge (rate not set)');
    assert.equal(p.inputSource, null);
    assert.equal(r.roll.refusals.length, 1);
    const f = r.roll.refusals[0]!;
    assert.equal(f.input, 'person-year');
    assert.equal(f.ref, 'person:1|2025');
    assert.match(f.reason, /Person 1/);
    assert.ok(f.reason.includes(`"${CLIENT_A}"`) && f.reason.includes(`"${CLIENT_B}"`), f.reason);
    assert.match(f.reason, /enter them once under Person 1/);
    assert.equal(hasPanShape(f.reason), false);
    assert.doesNotMatch(f.reason, new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`));
    assert.equal(r.roll.audit.some((x) => x.detail.person === 'person:1'), false, 'no audit entry for an entry not applied');
  });

  test('S-2: under the slab dash the after-set-off figures are missing (NOT AVAILABLE, slab rate not set), never 0 (KA-12)', () => {
    const c = ka('KA-12');
    const r = run(c.lots, [A_(2023)]);
    const p = py(r.roll, 2023, CLIENT_A);
    assert.equal(p.afterSetOffDash, 'slab rate not set');
    const NA = STATUS.NOT_AVAILABLE;
    isMissing(p.exemption.applied, NA, 'slab rate not set', 'exemption applied');
    isMissing(p.unabsorbed.st, NA, 'slab rate not set', 'unabsorbed st');
    isMissing(p.unabsorbed.lt, NA, 'slab rate not set', 'unabsorbed lt');
    assert.equal(p.buckets.length, 2);
    for (const b of p.buckets) {
      for (const k of ['setOff', 'taxable'] as const) isMissing(b[k], NA, 'slab rate not set', `${b.ruleId} ${k}`);
      for (const k of ['exemption', 'tax', 'surcharge'] as const) isMissing(b.values[k], NA, 'slab rate not set', `${b.ruleId} ${k}`);
    }
    near(v(p.realised), 30000 - 50000 + 80000, 'realised is before set-off and stays a figure');
    // Round 5 S-2: so is each bucket's gain (otherwise present).
    near(p.buckets.reduce((s, b) => s + (v(b.gain) ?? Number.NaN), 0), 30000 + 80000, 'the bucket gains stay figures');
    isMissing(year(r.roll, 2023).familySum.unabsorbed.st, NA, 'slab rate not set', 'family unabsorbed st');
    // With the slab rate set, the same Values are figures (KA-12 at 30%), the tax equal to the bucket's plain tax.
    const s = py(run(c.lots, [A_(2023, { slabPct: 30 })]).roll, 2023, CLIENT_A);
    assert.equal(s.afterSetOffDash, null);
    for (const b of s.buckets) {
      assert.equal(b.taxable.kind, 'value', `${b.ruleId} taxable`);
      assert.equal(b.setOff.kind, 'value', `${b.ruleId} set-off`);
      near(v(b.values.tax), b.tax, `${b.ruleId} tax`);
    }
    assert.equal(s.unabsorbed.st.kind, 'value', 'unabsorbed st with the slab set');
  });

  test('S-3: in a year with an unanswered repeat, realised, exemption applied and every tax figure are INSUFFICIENT EVIDENCE', () => {
    const lot: KaLot = { ...EQ, folio: '91500777', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 2000, buyNav: 100, sellNav: 175 };
    const ann: KaLot = { ...EQ2, folio: '91500779', buy: [2024, 9, 17], sell: [2025, 9, 17], units: 1000, buyNav: 50, sellNav: 60 };
    const other: KaLot = { ...EQ, folio: '91500778', buy: [2021, 4, 5], sell: [2024, 8, 12], units: 10, buyNav: 100, sellNav: 175 };
    const r = run([lot, lot, ann, other], [A_(2025), A_(2024)]);
    const p = py(r.roll, 2025, CLIENT_A);
    assert.equal(p.insufficientEvidence, true);
    const IE = STATUS.INSUFFICIENT_EVIDENCE;
    const why = /unanswered repeated-rows question/;
    isMissing(p.realised, IE, why, 'realised');
    isMissing(p.exemption.applied, IE, why, 'exemption applied');
    isMissing(p.unabsorbed.st, IE, why, 'unabsorbed st');
    isMissing(p.unabsorbed.lt, IE, why, 'unabsorbed lt');
    for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) isMissing(p.estimate[k], IE, why, `estimate ${k}`);
    for (const b of p.buckets) {
      for (const k of ['setOff', 'taxable'] as const) isMissing(b[k], IE, why, `${b.ruleId} ${k}`);
      for (const k of ['exemption', 'tax', 'surcharge'] as const) isMissing(b.values[k], IE, why, `${b.ruleId} ${k}`);
    }
    isMissing(p.alternatives.anniversaryLongTerm!, IE, why, 'anniversary alternative');
    for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) isMissing(p.alternativesDetail.anniversaryLongTerm![k], IE, why, `anniversary detail ${k}`);
    isMissing(year(r.roll, 2025).familySum.realised, IE, why, 'family realised');
    // The other year is untouched: realised 10 x (175 - 100) = 750.00.
    const o = py(r.roll, 2024, CLIENT_A);
    assert.equal(o.insufficientEvidence, false);
    near(v(o.realised), 750, 'the other year realised');
    near(v(o.exemption.applied), 750, 'the other year exemption applied');
  });

  test('S-5: a person-year assessee mark entered under the person key "person:n" flags the PAN person\'s lots', () => {
    const lots: KaLot[] = [
      { ...EQ, accountName: accountWithPan(CLIENT_A, 1), buy: [2021, 4, 5], sell: [2025, 8, 11], units: 100, buyNav: 100, sellNav: 175 },
      { ...EQ2, client: 'S Client A', accountName: accountWithPan('S Client A', 1), buy: [2021, 4, 5], sell: [2025, 8, 11], units: 100, buyNav: 100, sellNav: 175 },
    ];
    const r = run(lots, [{ personKey: 'person:1', fy: 2025, slabPct: null, surchargePct: 0, regime: null, assesseeMark: 'minor' }]);
    for (const g of r.g) assert.ok(g.flags.includes('assessee-flagged'), `lot ${g.lotIndex} flagged`);
    assert.equal(r.res.issues.find((i) => i.ruleId === 'capital-gains.assessee-flagged')?.count, 2);
    // Under a review label of a person with two review labels: the person's lots are flagged too (a flag only).
    const two = run(twoLabels, [{ client: CLIENT_B, fy: 2025, slabPct: null, surchargePct: 0, regime: null, assesseeMark: 'huf' }]);
    for (const g of two.g) assert.ok(g.flags.includes('assessee-flagged'), `two labels: lot ${g.lotIndex} flagged`);
    // The person key decides first: an entry under it without a mark, beside a marked label entry, flags nothing.
    const first = run(twoLabels, [
      { personKey: 'person:1', fy: 2025, slabPct: null, surchargePct: 0, regime: null, assesseeMark: null },
      { client: CLIENT_B, fy: 2025, slabPct: null, surchargePct: 0, regime: null, assesseeMark: 'huf' },
    ]);
    for (const g of first.g) assert.equal(g.flags.includes('assessee-flagged'), false, `person key first: lot ${g.lotIndex}`);
  });

  test('S-6: an anniversary-day lot marked gift, under a grandfathered long-term row, has the dash as its alternative', () => {
    // Bought 1 Jun 2017, 100 units at Rs 100, 31 Jan 2018 price Rs 120, sold on the anniversary 1 Jun 2018 at Rs 150:
    // EQ-ST-2 short term; EQ-LT-2 needs the s.55(2)(b) input for a gift (TR-11), so no Rs 3,000.00 figure.
    const lot: KaLot = { ...EQ, buy: [2017, 6, 1], sell: [2018, 6, 1], units: 100, buyNav: 100, sellNav: 150, over: { acqDate: [2018, 1, 31], acqPrice: 120 } };
    const lotIndex = parseLots([lot]).lots[0]!.index;
    const r = run([lot], [A_(2018)], { inputs: { lotMarks: [{ lotIndex, giftOrInheritance: true }] } });
    const g = r.g[0]!;
    assert.equal(g.ruleId, 'EQ-ST-2');
    isMissing(g.anniversaryLongTerm!.taxableGain, STATUS.NOT_AVAILABLE, /cost-input-missing/, 'the contract field holds the dash (C4-1)');
    assert.equal(g.anniversaryLongTermDetail?.ruleId, 'EQ-LT-2');
    assert.equal(g.anniversaryLongTermDetail?.costForTax, null);
    isMissing(g.anniversaryLongTermDetail!.taxableGain, STATUS.NOT_AVAILABLE, /cost-input-missing/, 'the long-term gain');
    const p = py(r.roll, 2018, CLIENT_A);
    isMissing(p.alternatives.anniversaryLongTerm!, STATUS.NOT_AVAILABLE, /cost-input-missing/, 'the person-year alternative');
    // Without the mark: the grandfathered figure, cost max(10,000, min(12,000, 15,000)) = 12,000, gain 3,000.00.
    const u = run([lot], [A_(2018)]);
    assert.equal(u.g[0]!.anniversaryLongTerm?.ruleId, 'EQ-LT-2');
    near(v(u.g[0]!.anniversaryLongTerm!.taxableGain), 3000, 'unmarked long-term gain');
    assert.notEqual(v(py(u.roll, 2018, CLIENT_A).alternatives.anniversaryLongTerm), null, 'unmarked: a figure');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Gate B of the tax engine, round 1 (ARC-03, f65cda6): B1 (financial F-1), B2 (financial F-2) and the three surviving
// mutants of B3 (T3, T8, T9). The reviewer's probes and hand-worked figures (synthetic data only).

describe('Gate B round 1: unknown gains never read as 0 (B1), the anniversary dash (B2), the mutants T3, T8, T9 (B3)', () => {
  const NA = STATUS.NOT_AVAILABLE;
  const MC = { scheme: 'Sample Mid Cap Fund - Regular Plan - Growth', asset: 'Equity', category: 'Mid Cap Funds' } as const;
  const FX = { scheme: 'Sample Flexi Cap Fund - Regular Plan - Growth', asset: 'Equity', category: 'Flexi Cap Funds' } as const;
  const isMissing = (x: { kind: string; status?: string; reason?: string } | null | undefined, status: string, reason: string | RegExp, w: string): void => {
    assert.ok(x, `${w}: expected a missing value, got null`);
    assert.equal(x!.kind, 'missing', `${w}: expected missing`);
    assert.equal(x!.status, status, `${w}: status`);
    if (typeof reason === 'string') assert.equal(x!.reason, reason, `${w}: reason`);
    else assert.match(x!.reason!, reason, `${w}: reason`);
  };
  /** The person-year with the realised coverage Values (RollupPersonYear, rollup.ts). */
  const pyR = (r: Run, fy: number, who: string): RollupPersonYear => py(r.roll, fy, who) as unknown as RollupPersonYear;
  const famR = (r: Run, fy: number): RollupFamilyYear => year(r.roll, fy) as unknown as RollupFamilyYear;

  // B1, the reviewer's probe: an EQ-LT-7 lot with a realised gain of 2,000 x (175 - 100) = Rs 1,50,000 and a lot whose
  // Invested Value is blank (its economic gain unknown).
  const known: KaLot = { ...EQ, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 2000, buyNav: 100, sellNav: 175 };
  const blankCost: KaLot = { ...MC, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 300, over: { invested: null, buyPrice: null, realised: null } };
  const blankSale: KaLot = { ...MC, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 300, over: { sell: null, sellPrice: null, realised: null } };

  test('B1: a lot with a blank Invested Value makes the realised total PARTIAL with the count, the gain left out missing, not 0', () => {
    const r = run([known, blankCost], [A_(2025)]);
    assert.equal(r.g[1]!.realised.kind, 'missing', 'the probe lot has an unknown economic gain');
    assert.equal(r.g[1]!.notComputedDetail, 'cost-missing');
    const p = pyR(r, 2025, CLIENT_A);
    // The realised total: Rs 1,50,000.00 over the known lot, PARTIAL (coverage below 1), the count named.
    assert.equal(p.realised.kind, 'value');
    near(v(p.realised), 150000, 'realised over the known lot');
    assert.ok(p.realised.kind === 'value' && (p.realised.coverage ?? 1) < 1, 'realised is PARTIAL');
    assert.match(p.realised.kind === 'value' ? p.realised.prov.method : '', /PARTIAL: 1 lot has an unknown economic gain/);
    assert.equal(p.values.lotsGainUnknown, 1, 'the count of lots with an unknown gain');
    // The economic gain left out of the tax: missing, never 0.
    isMissing(p.coverage.economicGainNotComputed, NA, /1 lot has an unknown economic gain/, 'economic gain not computed');
    assert.equal(p.coverage.partial, true);
    assert.equal(p.coverage.lotsNotComputed, 1);
    // The family sum follows: PARTIAL realised, the gain left out missing, the count carried.
    const f = famR(r, 2025);
    assert.ok(f.familySum.realised.kind === 'value' && (f.familySum.realised.coverage ?? 1) < 1, 'family realised PARTIAL');
    near(v(f.familySum.realised), 150000, 'family realised over the known lot');
    isMissing(f.familySum.coverage.economicGainNotComputed, NA, /unknown economic gain/, 'family economic gain not computed');
    assert.equal(f.familySumValues.lotsGainUnknown, 1);
    assert.equal(f.familySum.coverage.partial, true);
  });

  test('B1: a blank Sell Amount likewise; every lot unknown makes the realised total missing; all known stays complete', () => {
    const r = run([known, blankSale], [A_(2025)]);
    assert.equal(r.g[1]!.notComputed, 'amount-missing');
    const p = pyR(r, 2025, CLIENT_A);
    assert.ok(p.realised.kind === 'value' && (p.realised.coverage ?? 1) < 1, 'realised is PARTIAL');
    assert.equal(p.values.lotsGainUnknown, 1);
    isMissing(p.coverage.economicGainNotComputed, NA, /unknown economic gain/, 'economic gain not computed');
    // Only the unknown lot: the realised total itself is missing, with the count.
    const only = pyR(run([blankSale], [A_(2025)]), 2025, CLIENT_A);
    isMissing(only.realised, NA, /^1 lot has an unknown economic gain/, 'realised of unknown lots only');
    // A lot left out with a known gain (tax class not set, KA-21): the gain left out is a figure, the realised complete.
    const c = ka('KA-21');
    const k = pyR(run(c.lots, c.personYear, { inputs: c.inputs }), 2025, CLIENT_A);
    assert.equal(k.values.lotsGainUnknown, 0);
    near(v(k.coverage.economicGainNotComputed), 20000, 'KA-21: economic gain Rs 20,000.00 left out, known');
    assert.equal(k.realised.kind === 'value' && k.realised.coverage, undefined, 'realised complete');
  });

  test('B2: an anniversary lot whose long-term rule is to be confirmed (EQ-FOF-2) makes the alternative the dash, never its short-term figure', () => {
    // The reviewer's probe, FY 2018-19, slab 30%: a 90/90 FoF lot (EQ-FOF-1) with a short-term loss of Rs 1,000.00; a
    // 90/90 FoF lot sold on its anniversary (EQ-FOF-1 short term, gain Rs 5,000.00; long term EQ-FOF-2, to be
    // confirmed); an equity lot sold on its anniversary (EQ-ST-2 short term, gain Rs 2,000.00; long term EQ-LT-3).
    // The tax: (5,000 - 1,000) x 30% + 2,000 x 15% = Rs 1,500.00. Before the fix the alternative read Rs 1,200.00 (the
    // FoF lot kept at its slab figure, the equity lot inside the exemption).
    const fof = 'Sample Equity ETF Fund of Funds - Regular Plan - Growth';
    const lots: KaLot[] = [
      { scheme: fof, asset: 'Equity', category: 'FoFs Domestic', buy: [2018, 5, 2], sell: [2019, 2, 1], units: 1000, buyNav: 10, sellNav: 9 },
      { scheme: fof, asset: 'Equity', category: 'FoFs Domestic', buy: [2018, 1, 10], sell: [2019, 1, 10], units: 1000, buyNav: 10, sellNav: 15 },
      { ...EQ, buy: [2018, 3, 1], sell: [2019, 3, 1], units: 1000, buyNav: 10, sellNav: 12 },
    ];
    const r = run(lots, [A_(2018, { slabPct: 30 })], { inputs: { scheme: [{ schemeKey: fof.toLowerCase(), fy: null, etfFof9090: true }] } as Partial<TaxInputs> });
    const g = r.g[1]!;
    assert.equal(g.ruleId, 'EQ-FOF-1');
    isMissing(g.anniversaryLongTerm?.taxableGain, NA, /rule to be confirmed/, 'the contract field holds the dash (C4-1)');
    assert.equal(g.anniversaryLongTermDetail?.ruleId, 'EQ-FOF-2');
    isMissing(g.anniversaryLongTermDetail?.taxableGain, NA, /rule to be confirmed/, 'the FoF lot\'s long-term gain');
    assert.equal(r.g[2]!.anniversaryLongTermDetail?.ruleId, 'EQ-LT-3');
    const p = py(r.roll, 2018, CLIENT_A);
    near(v(p.estimate.tax), 1500, 'the tax as the app holds it');
    isMissing(p.alternatives.anniversaryLongTerm, NA, /rule to be confirmed/, 'the person-year alternative');
    for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) isMissing(p.alternativesDetail.anniversaryLongTerm![k], NA, /rule to be confirmed/, `alternative ${k}`);
    isMissing(year(r.roll, 2018).familySum.alternatives.anniversaryLongTerm, NA, /rule to be confirmed/, 'the family alternative');
  });

  test('B3 T3: the exemption applies after set-off, never to the gain before it (Rs 3,00,000 s.112A gains, Rs 2,50,000 short-term loss)', () => {
    // FY 2025-26, exemption Rs 1,25,000. By hand (§9.3 steps 3 and 4, TR-10): the EQ-LT-7 gain of Rs 3,00,000 splits
    // into Rs 1,75,000 above the unused exemption (ranked at 12.5%) and Rs 1,25,000 inside it (ranked at 0%, last).
    // The short-term loss of Rs 2,50,000 (EQ-ST-3) takes the Rs 1,75,000 first, then Rs 75,000 of the part inside:
    // set-off Rs 2,50,000, gain left Rs 50,000. The exemption, after set-off: min(50,000, 1,25,000) = Rs 50,000.
    // Taxable 3,00,000 - 2,50,000 - 50,000 = Rs 0; tax Rs 0; nothing unabsorbed. (Applied before set-off, the exemption
    // would be Rs 1,25,000 and the taxable a negative Rs 75,000.)
    const r = run([
      { ...EQ, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 400 },
      { ...FX, buy: [2025, 1, 2], sell: [2025, 8, 11], units: 1000, buyNav: 400, sellNav: 150 },
    ], [A_(2025)]);
    const p = py(r.roll, 2025, CLIENT_A);
    const b = p.buckets.find((x) => x.ruleId === 'EQ-LT-7')!;
    assert.ok(b, 'the EQ-LT-7 bucket');
    near(v(b.gain), 300000, 'gain');
    near(v(b.setOff), 250000, 'set-off');
    near(b.exemption, 50000, 'the exemption after set-off');
    near(v(b.taxable), 0, 'taxable, never negative');
    near(b.tax, 0, 'bucket tax');
    near(v(p.exemption.applied), 50000, 'exemption applied');
    near(v(p.exemption.applied), 50000, 'exemption applied (Value)');
    assert.deepEqual([v(p.unabsorbed.st), v(p.unabsorbed.lt)], [0, 0]);
    checkEstimate(p.estimate, { tax: 0, surcharge: 0, cess: 0, total: 0 }, 'T3');
  });

  test('B3 T8: a year whose exemption is to be confirmed (FY 2027-28) leaves the exemption and the tax missing, not computed', () => {
    const r = run([{ ...EQ, buy: [2024, 4, 5], sell: [2027, 8, 11], units: 1000, buyNav: 100, sellNav: 300 }], [A_(2027)]);
    const p = py(r.roll, 2027, CLIENT_A);
    const open = 'the annual exemption of the year is to be confirmed';
    isMissing(p.exemption.limit, NA, open, 'exemption limit');
    isMissing(p.exemption.applied, NA, open, 'exemption applied');
    // The exemption block decides first, ahead of the surcharge and cess of the year (also to be confirmed).
    for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) isMissing(p.estimate[k], NA, open, `estimate ${k}`);
    for (const bk of p.buckets) {
      isMissing(bk.values.exemption, NA, open, `${bk.ruleId} exemption`);
      isMissing(bk.taxable, NA, open, `${bk.ruleId} taxable`);
    }
  });

  test('B3 T9: a year whose surcharge maximum is to be confirmed makes every tax figure missing, never before surcharge or 0', () => {
    const why = 'the surcharge of the year is to be confirmed';
    // FY 2027-28 without exemption-group gains (a short-term equity gain): the surcharge block decides, ahead of cess.
    const r = run([{ ...EQ, buy: [2027, 1, 4], sell: [2027, 8, 11], units: 1000, buyNav: 100, sellNav: 120 }], [A_(2027)]);
    const p = py(r.roll, 2027, CLIENT_A);
    assert.equal(p.surchargeApplied, null);
    for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) isMissing(p.estimate[k], NA, why, `FY 2027-28 ${k}`);
    assert.equal(p.estimate.beforeSurcharge, false, 'missing, not before surcharge');
    // Only the surcharge to be confirmed: a copy of table v1 without its FY 2026-27 surcharge band (cess and the
    // exemption of the year are set). Rs 20,000 short-term equity gain (EQ-ST-4, 20%) would be Rs 4,000.00 of tax; the year's
    // tax stays missing rather than computed with a surcharge of 0.
    const table = { ...TAX_RULES_V1, surcharge: { ...TAX_RULES_V1.surcharge, years: TAX_RULES_V1.surcharge.years.filter((y) => y.fyFrom !== 2026), onwardFrom: 2026 } };
    const t = run([{ ...EQ, buy: [2026, 1, 5], sell: [2026, 8, 11], units: 1000, buyNav: 100, sellNav: 120 }], [A_(2026)], { rollup: { table } });
    const q = py(t.roll, 2026, CLIENT_A);
    assert.equal(q.buckets[0]?.ruleId, 'EQ-ST-4');
    near(q.buckets[0]!.tax, 4000, 'the bucket tax is computed');
    for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) isMissing(q.estimate[k], NA, why, `surcharge open ${k}`);
    assert.equal(q.estimate.beforeSurcharge, false);
    // With the table's band (the control), the same year is a figure: 4,000 + cess 4% = Rs 4,160.00.
    near(v(py(run([{ ...EQ, buy: [2026, 1, 5], sell: [2026, 8, 11], units: 1000, buyNav: 100, sellNav: 120 }], [A_(2026)]).roll, 2026, CLIENT_A).estimate.total), 4160, 'control');
  });
});

describe('the contract shapes and the messages', () => {
  test('Bucket.rate is a percent number or slab; rulesVersion from the table; the family sum has no exemption', () => {
    const c = ka('KA-12');
    const r = run(c.lots, c.personYear);
    const p = py(r.roll, 2023, CLIENT_A);
    assert.deepEqual(p.buckets.map((b) => [b.ruleId, b.rate]), [['EQ-ST-2', 15], ['NE-50AA-1', 'slab']]);
    assert.equal(year(r.roll, 2023).rulesVersion, TAX_RULES_V1.version);
    assert.equal(Object.keys(year(r.roll, 2023).familySum).includes('exemption'), false);
    assert.ok(p.labels.includes('resident individual assumed'));
  });
  test('the roll-up messages carry no PAN, folio, amount or dash; the audit entries no PAN', () => {
    const all = [...RAISED.filter((i) => S3_ISSUE_IDS.includes(i.ruleId.replace('capital-gains.', '')))];
    assert.ok(all.length > 0);
    // The en dash, the em dash and the rupee sign by code point (no such character in this file, D-029).
    const forbidden = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x20b9)}]|Rs|9150\\d{4}`);
    for (const i of all) {
      assert.equal(hasPanShape(i.message), false);
      assert.doesNotMatch(i.message, forbidden);
    }
    assert.ok(AUDITS.length > 0);
    for (const a of AUDITS) assert.equal(hasPanShape(JSON.stringify(a)), false);
  });
});

describe('the ids this file is assigned (design §14 coverage table: tax/rollup)', () => {
  test('clients-unmatched (the roll-up part), anniversary-sale and old-law-choice were raised here', () => {
    const seen = new Set(RAISED.map((i) => i.ruleId.replace('capital-gains.', '')));
    for (const id of ['clients-unmatched', 'anniversary-sale', 'old-law-choice', ...S3_ISSUE_IDS]) assert.ok(seen.has(id), id);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// contracts-4 C4-2 (CHAT-012's review of 28 Nov 2026, delta 1): the person key "person:n" is numbered by first appearance
// within one statement file and bound to that file's id; an entry for another file is never applied to anyone.

describe('contracts-4 C4-2: the tax person key is bound to the statement file', () => {
  const OTHER = 'e'.repeat(64) as SourceFileId;
  const EQ3 = { scheme: 'Sample Flexi Cap Fund - Regular Plan - Growth', asset: 'Equity', category: 'Flexi Cap Funds' } as const;
  // Two PAN persons, each an EQ-LT-7 gain of Rs 2,00,000 sold 11 Aug 2025: A under PAN 1, B under PAN 2.
  const a: KaLot = { ...EQ, accountName: accountWithPan(CLIENT_A, 1), buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 300 };
  const b: KaLot = { ...EQ3, client: CLIENT_B, accountName: accountWithPan(CLIENT_B, 2), buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 300 };
  // The analyst's surcharge entry for person:2 of the first file (SRC, parseLots' default id).
  const forPerson2: KaPersonYear = { personKey: 'person:2', fy: 2025, slabPct: null, surchargePct: 10, regime: 'new' };
  const NOT_SET = 'before surcharge (rate not set)';
  const forbidden = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x20b9)}]|Rs|9150\\d{4}`);
  const stale = (r: RollupResult): TaxIssue | undefined => r.issues.find((i) => i.ruleId === PERSON_INPUTS_STALE);

  test('the same file read twice gives the same keys, labels and source, and the entry applies to its person', () => {
    const r1 = run([a, b], [forPerson2]);
    const r2 = run([a, b], [forPerson2]);
    const keys = (r: Run): unknown[] => year(r.roll, 2025).persons.map((p) => [p.personKey, p.personLabel, p.personSource]);
    assert.deepEqual(keys(r1), [['person:1', `${CLIENT_A} (Person 1)`, SRC], ['person:2', `${CLIENT_B} (Person 2)`, SRC]]);
    assert.deepEqual(keys(r2), keys(r1));
    for (const r of [r1, r2]) {
      const [p1, p2] = year(r.roll, 2025).persons;
      // By hand: (2,00,000 - 1,25,000) x 12.5% = 9,375.00; the entry's 10% surcharge 937.50 on person:2 only.
      assert.deepEqual(p2!.inputSource, { by: 'person' });
      near(v(p2!.estimate.surcharge), 937.5, 'person:2 surcharge');
      assert.equal(p1!.inputSource, null);
      assert.equal(p1!.estimate.surchargeLabel, NOT_SET);
      assert.equal(stale(r.roll), undefined);
    }
  });

  test('the same rows reordered, read as a new file: no saved entry applies, and the Warning counts it', () => {
    const r = run([b, a], [forPerson2], { extra: { sourceId: OTHER } });
    const y = year(r.roll, 2025);
    assert.deepEqual(y.persons.map((p) => [p.personKey, p.personLabel, p.personSource]),
      [['person:1', `${CLIENT_B} (Person 1)`, OTHER], ['person:2', `${CLIENT_A} (Person 2)`, OTHER]]);
    for (const p of y.persons) {
      assert.equal(p.inputSource, null, p.personKey);
      assert.equal(p.estimate.surchargeLabel, NOT_SET, p.personKey);
      near(v(p.estimate.tax), 9375, `${p.personKey} tax, before surcharge`);
    }
    const w = stale(r.roll);
    assert.ok(w, 'tax.person-inputs-stale');
    assert.deepEqual([w!.severity, w!.count, w!.scope], ['Warning', 1, { kind: 'file', sourceId: OTHER }]);
    assert.equal(hasPanShape(w!.message), false);
    assert.doesNotMatch(w!.message, forbidden);
    assert.deepEqual(r.roll.refusals, []);
    // Entered again for the new file, the entry applies to that file's person.
    const again = run([b, a], [{ ...forPerson2, personKey: 'person:1', personSource: OTHER }], { extra: { sourceId: OTHER } });
    const p1 = year(again.roll, 2025).persons[0]!;
    assert.equal(p1.personLabel, `${CLIENT_B} (Person 1)`);
    assert.deepEqual(p1.inputSource, { by: 'person' });
    near(v(p1.estimate.surcharge), 937.5, 'the new entry applies');
    assert.equal(stale(again.roll), undefined);
  });

  test('an entry for person:2 never reaches person:1 (or the new person:2) after a reorder', () => {
    // The saved entry also carries "person:2" in clientId, the way entries were keyed before contracts-4: a reorder
    // must not attach it to whichever person now has that number.
    const saved: TaxInputs['personYear'][number] = {
      clientId: 'person:2' as ClientId, personKey: 'person:2', personSource: SRC, fy: 2025, slabPct: null, surchargePct: 10,
      regime: 'new', assesseeMark: null,
    };
    const imp = parseLots([b, a], { sourceId: OTHER });
    const { roll } = realiseAndRoll(imp, { ...emptyTaxInputs(), personYear: [saved] });
    for (const p of year(roll, 2025).persons) {
      assert.equal(p.inputSource, null, p.personKey);
      assert.equal(p.estimate.surchargeLabel, NOT_SET, p.personKey);
    }
    assert.equal(stale(roll)?.count, 1);
  });

  test('a malformed entry (a "person:n" key with no source file) is never applied and is counted as stale', () => {
    // CHAT-012's mutant at Gate B of contracts-4: an exact match on personKey alone would attach this entry to
    // whichever person now has number 2. No statement file owns a "person:n" key without a source, so it is refused.
    const malformed: TaxInputs['personYear'][number] = {
      clientId: null, personKey: 'person:2', personSource: null, fy: 2025, slabPct: null, surchargePct: 10,
      regime: 'new', assesseeMark: null,
    };
    const imp = parseLots([a, b], { sourceId: SRC });
    const { roll } = realiseAndRoll(imp, { ...emptyTaxInputs(), personYear: [malformed] });
    for (const p of year(roll, 2025).persons) {
      assert.equal(p.inputSource, null, p.personKey);
      assert.equal(p.estimate.surchargeLabel, NOT_SET, p.personKey);
    }
    assert.equal(stale(roll)?.count, 1);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Round 5 S-1 (CHAT-012's Gate B of contracts-4, Q-49): a person-year tax that no lot reaches (coverage 0) is NOT
// AVAILABLE with the reason, never a present 0; coverage strictly between 0 and 1 stays PARTIAL.

describe('round 5 S-1: no lot in the tax (coverage 0) gives NOT AVAILABLE, never Rs 0', () => {
  const NA = STATUS.NOT_AVAILABLE;
  // KA-21 (b)'s Specified debt lot: bought 1 Apr 2023, sold 15 Apr 2025, gain 1,000 x (116 - 100) = Rs 16,000, slab rate.
  const debt: KaLot = { scheme: 'Sample Short Duration Fund - Regular Plan - Growth', asset: 'Debt', category: 'Short Duration Funds', buy: [2023, 4, 1], sell: [2025, 4, 15], units: 1000, buyNav: 100, sellNav: 116 };
  // KA-21 (a)'s domestic fund of funds labelled Equity without the 90/90 flag: tax-class-not-set, gain Rs 20,000.
  const fof: KaLot = { scheme: 'Sample Equity Fund of Funds - Regular Plan - Growth', asset: 'Equity', category: 'FoFs Domestic', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 120 };
  const allMissing = (e: EstimateLocal, reason: RegExp, w: string): void => {
    for (const k of ['tax', 'surcharge', 'cess', 'total'] as const) {
      const x = e[k];
      assert.equal(x.kind, 'missing', `${w} ${k}: expected NOT AVAILABLE, got ${JSON.stringify(x)}`);
      assert.equal(x.kind === 'missing' && x.status, NA, `${w} ${k} status`);
      assert.match(x.kind === 'missing' ? x.reason : '', reason, `${w} ${k} reason`);
    }
    assert.equal(e.beforeSurcharge, false, `${w} beforeSurcharge`);
    assert.equal(e.surchargeLabel, null, `${w} surchargeLabel`);
  };

  test('CHAT-012\'s case: a single slab-rate lot with no slab rate (before: tax, cess and total Rs 0 at coverage 0)', () => {
    const r = run([debt], [A_(2025)]);
    const p = py(r.roll, 2025, CLIENT_A);
    assert.equal(p.coverage.partial, true);
    assert.equal(p.slabTaxableLeftOut, 16000);
    allMissing(p.estimate, /^no lot of this person-year has a computed tax \(1 lot in a slab bucket, slab rate not set\), so the tax is not available$/, 'person-year');
    // The family sum of nothing computed follows (before: Rs 0 at coverage 0).
    allMissing({ ...year(r.roll, 2025).familySum.estimate, surchargeLabel: null }, /slab rate not set/, 'family');
    assert.ok(p.labels.includes('slab rate not set: the slab buckets are left out'));
  });
  test('the same lot fully covered (slab rate 30%) is unchanged: 16,000 x 30% = 4,800.00, cess 192.00, total 4,992.00', () => {
    const p = py(run([debt], [A_(2025, { slabPct: 30 })]).roll, 2025, CLIENT_A);
    assert.equal(p.coverage.partial, false);
    near(v(p.estimate.tax), 4800, 'tax');
    near(v(p.estimate.cess), 192, 'cess');
    near(v(p.estimate.total), 4992, 'total');
    assert.equal(p.estimate.tax.kind === 'value' && p.estimate.tax.coverage, undefined, 'complete');
  });
  test('every lot not computed (tax-class-not-set) gives NOT AVAILABLE; with a slab lot beside, both counted', () => {
    const p = py(run([fof], [A_(2025)]).roll, 2025, CLIENT_A);
    assert.equal(p.coverage.lotsNotComputed, 1);
    allMissing(p.estimate, /^no lot of this person-year has a computed tax \(1 lot not computed\), so the tax is not available$/, 'not computed');
    const q = py(run([fof, debt], [A_(2025)]).roll, 2025, CLIENT_A);
    allMissing(q.estimate, /\(1 lot not computed; 1 lot in a slab bucket, slab rate not set\)/, 'both');
  });
  test('coverage strictly between 0 and 1 stays PARTIAL as built (KA-21 b: Rs 3,250.00 total over the rated lot)', () => {
    const vr = ka('KA-21').variants![0]!;
    const p = py(run(vr.lots!, vr.personYear!).roll, 2025, CLIENT_A);
    near(v(p.estimate.total), 3250, 'KA-21 (b) total');
    assert.ok(p.estimate.total.kind === 'value' && (p.estimate.total.coverage ?? 1) > 0 && (p.estimate.total.coverage ?? 1) < 1, 'PARTIAL');
  });
  test('an alternative carries its own coverage: the slab lot left out of it is counted (1 of 2 lots, 0.5)', () => {
    // An equity lot sold on its anniversary (gain 20,000 x 10 = Rs 2,00,000) beside the slab lot with no slab rate. As long
    // term: (2,00,000 - 1,25,000) x 12.5% = Rs 9,375.00, over one of the two lots.
    const ann: KaLot = { scheme: 'Sample Flexi Cap Fund - Regular Plan - Growth', asset: 'Equity', category: 'Flexi Cap Funds', buy: [2024, 9, 17], sell: [2025, 9, 17], units: 20000, buyNav: 50, sellNav: 60 };
    const alt = py(run([ann, debt], [A_(2025)]).roll, 2025, CLIENT_A).alternativesDetail.anniversaryLongTerm!;
    near(v(alt.tax), 9375, 'the alternative tax');
    for (const k of ['tax', 'total'] as const) {
      const x = alt[k];
      assert.ok(x.kind === 'value' && Math.abs((x.coverage ?? 1) - 0.5) < 1e-9, `${k} coverage 0.5: ${JSON.stringify(x)}`);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Round 5 S-2 (CHAT-012's Gate B of contracts-4; its agreed delta): in a year with an unanswered repeated-rows question no
// figure of one reading is shown: each bucket's gain, the exempt and the non-taxable lines are missing (INSUFFICIENT
// EVIDENCE) and every plain figure beside them is null; in any other year they are present and unchanged.

describe('round 5 S-2: no bucket gain, exempt or non-taxable figure in a year with an unanswered repeated-rows question', () => {
  const isIE = (x: { kind: string; status?: string; reason?: string }, w: string): void => {
    assert.equal(x.kind, 'missing', `${w}: expected INSUFFICIENT EVIDENCE, got ${JSON.stringify(x)}`);
    assert.equal(x.status, STATUS.INSUFFICIENT_EVIDENCE, `${w} status`);
    assert.match(x.reason ?? '', /unanswered repeated-rows question/, `${w} reason`);
  };
  /** Every figure of the person-year's buckets and lines that shows one reading: missing, and the plain ones null. */
  const noneShown = (p: PersonYearTaxLocal, w: string): void => {
    assert.equal(p.insufficientEvidence, true, w);
    isIE(p.exempt, `${w} exempt`);
    isIE(p.nonTaxable, `${w} non-taxable`);
    assert.equal(p.exemptLossIgnored, null, `${w} exempt loss ignored`);
    assert.equal(p.slabTaxableLeftOut, null, `${w} slab taxable left out`);
    for (const b of p.buckets) {
      isIE(b.gain, `${w} ${b.ruleId} gain`);
      for (const k of ['loss', 'exemption', 'tax', 'surcharge'] as const) assert.equal(b[k], null, `${w} ${b.ruleId} plain ${k}`);
    }
  };
  const once = { extra: { repeatAnswers: { all: 'once' as const } } };
  const stated = { extra: { repeatAnswers: { all: 'as-stated' as const } } };
  const bought: KaLot = { ...EQ, folio: '91500781', buy: [2025, 4, 7], sell: [2025, 8, 11], units: 20, buyNav: 10, sellNav: 17 };

  test('CHAT-012\'s case: 280 as stated, 140 counted once; unanswered, no bucket gain is present', () => {
    const p = py(run([bought, bought], [A_(2025)]).roll, 2025, CLIENT_A);
    assert.equal(p.buckets.length, 1);
    noneShown(p, 'unanswered');
    // Answered, each reading is a figure: 20 x (17 - 10) = 140 a row, EQ-ST-4 at 20%.
    for (const [answer, gain] of [[stated, 280], [once, 140]] as const) {
      const q = py(run([bought, bought], [A_(2025)], answer).roll, 2025, CLIENT_A);
      assert.equal(q.insufficientEvidence, false);
      near(v(q.buckets[0]!.gain), gain, `${gain}: gain`);
      near(v(q.realised), gain, `${gain}: realised`);
      near(q.buckets[0]!.tax, gain * 0.2, `${gain}: bucket tax`);
      near(q.buckets[0]!.loss, 0, `${gain}: loss`);
      near(v(q.exempt), 0, `${gain}: exempt`);
      near(v(q.nonTaxable), 0, `${gain}: non-taxable`);
    }
  });

  test('the plain figures too: losses, the exemption share, the slab taxable left out, the exempt loss ignored', () => {
    // FY 2025-26: a repeated long-term gain of 2,000 x 75 = 1,50,000 a row (the exemption 1,25,000), beside it a short-term
    // loss of 10 x 10 = 100, or a Specified debt lot of 16,000 with no slab rate.
    const gain: KaLot = { ...EQ, folio: '91500782', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 2000, buyNav: 100, sellNav: 175 };
    const loss: KaLot = { ...EQ, folio: '91500783', buy: [2025, 4, 7], sell: [2025, 8, 11], units: 10, buyNav: 100, sellNav: 90 };
    const debt: KaLot = { scheme: 'Sample Short Duration Fund - Regular Plan - Growth', asset: 'Debt', category: 'Short Duration Funds', buy: [2023, 4, 1], sell: [2025, 4, 15], units: 1000, buyNav: 100, sellNav: 116 };
    noneShown(py(run([gain, gain, loss], [A_(2025)]).roll, 2025, CLIENT_A), 'loss and exemption');
    noneShown(py(run([gain, gain, debt], [A_(2025)]).roll, 2025, CLIENT_A), 'slab left out');
    const a = py(run([gain, gain, loss], [A_(2025)], stated).roll, 2025, CLIENT_A);
    near(a.buckets.reduce((s, b) => s + b.loss!, 0), 100, 'answered: the loss');
    near(a.buckets.reduce((s, b) => s + b.exemption!, 0), 125000, 'answered: the exemption share');
    near(py(run([gain, gain, debt], [A_(2025)], stated).roll, 2025, CLIENT_A).slabTaxableLeftOut, 16000, 'answered: the slab taxable left out');
    // FY 2017-18, EQ-LT-1: a repeated exempt loss of 1,000 x 5 = 5,000 a row.
    const exLoss: KaLot = { ...EQ, folio: '91500784', buy: [2017, 1, 2], sell: [2018, 3, 15], units: 1000, buyNav: 30, sellNav: 25 };
    noneShown(py(run([exLoss, exLoss], [A_(2017)]).roll, 2017, CLIENT_A), 'exempt loss');
    const x = py(run([exLoss, exLoss], [A_(2017)], once).roll, 2017, CLIENT_A);
    near(x.exemptLossIgnored, 5000, 'answered: the exempt loss ignored');
    near(v(x.exempt), -5000, 'answered: the exempt line, signed');
  });

  test('a repeated exempt lot and a repeated non-taxable transfer: the lines and the family sum missing, present once answered', () => {
    // EQ-LT-1 (s.10(38)): 1,000 x (36 - 30) = 6,000 a row. The scheme merger of KA-8's first lot: 2,000 x (22 - 15) = 14,000 a row.
    const exempt: KaLot = { ...EQ, folio: '91500785', buy: [2017, 1, 2], sell: [2018, 3, 15], units: 1000, buyNav: 30, sellNav: 36 };
    const merged: KaLot = { ...(KA.cases.find((c: { id: string }) => c.id === 'KA-8').lots[0] as KaLot), folio: '91500786' };
    for (const [lot, fy, k, one] of [[exempt, 2017, 'exempt', 6000], [merged, 2023, 'nonTaxable', 14000]] as const) {
      const r = run([lot, lot], [A_(fy)]);
      noneShown(py(r.roll, fy, CLIENT_A), k);
      const f = year(r.roll, fy).familySum;
      isIE(f.exempt, `${k}: family exempt`);
      isIE(f.nonTaxable, `${k}: family non-taxable`);
      for (const [answer, n] of [[stated, 2], [once, 1]] as const) {
        const a = run([lot, lot], [A_(fy)], answer);
        near(v(py(a.roll, fy, CLIENT_A)[k]), one * n, `${k} counted ${n}`);
        near(v(year(a.roll, fy).familySum[k]), one * n, `${k} counted ${n}: family`);
      }
    }
  });

  test('the other year of the same file keeps its figures; with no client of the review the family lines stay as they were', () => {
    const other: KaLot = { ...EQ, folio: '91500787', buy: [2021, 4, 5], sell: [2024, 8, 12], units: 10, buyNav: 100, sellNav: 175 };
    const r = run([bought, bought, other], [A_(2025), A_(2024)]);
    const o = py(r.roll, 2024, CLIENT_A);
    near(v(o.buckets[0]!.gain), 750, 'the other year gain');
    near(o.buckets[0]!.exemption, 750, 'the other year exemption share');
    for (const k of ['exempt', 'nonTaxable'] as const) {
      near(v(o[k]), 0, `the other year ${k}`);
      near(v(year(r.roll, 2024).familySum[k]), 0, `the other year family ${k}`);
    }
    // Only a client not in the review: the family sum has no person. An unanswered question is the year's.
    const out: KaLot = { ...bought, client: 'Sample Client Z' };
    const u = year(run([out, out]).roll, 2025);
    const one = year(run([out]).roll, 2025);
    assert.deepEqual([u.familyPersons, one.familyPersons], [[], []]);
    for (const k of ['exempt', 'nonTaxable'] as const) {
      isIE(u.familySum[k], `no family person, unanswered: ${k}`);
      near(v(one.familySum[k]), 0, `no family person: ${k} as before`);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Round 5 N-5 (CHAT-012's Gate B of contracts-4): a client-id entry that carries a statement file id (even the current
// one) matches no person (only a "person:n" key belongs to a file); it was ignored without a Warning, and is now counted
// in tax.person-inputs-stale.

describe('round 5 N-5: a client-id entry carrying the current file id is counted in the stale Warning', () => {
  // Sample Client A without a PAN (its tax person is its client id): an equity gain of Rs 2,00,000 sold 11 Aug 2025.
  const lot: KaLot = { ...EQ, accountName: `${CLIENT_A} - Held Away`, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 300 };
  const entry = (personSource: SourceFileId | null): TaxInputs['personYear'][number] => ({
    clientId: CLIENT_IDS[CLIENT_A]!, personKey: CLIENT_IDS[CLIENT_A]!, personSource, fy: 2025, slabPct: null, surchargePct: 10,
    regime: 'new', assesseeMark: null,
  });
  const staleCount = (r: RollupResult): number | undefined => r.issues.find((i) => i.ruleId === PERSON_INPUTS_STALE)?.count;
  test('bound to the current file id: applied to no person, and the Warning counts it (before: ignored, no Warning)', () => {
    const imp = parseLots([lot], { sourceId: SRC });
    const { roll } = realiseAndRoll(imp, { ...emptyTaxInputs(), personYear: [entry(SRC)] });
    const p = py(roll, 2025, CLIENT_A);
    assert.equal(p.personKey, CLIENT_IDS[CLIENT_A]);
    assert.equal(p.personSource, null);
    assert.equal(p.inputSource, null);
    assert.equal(p.estimate.surchargeLabel, 'before surcharge (rate not set)');
    assert.equal(staleCount(roll), 1);
  });
  test('the well-formed client-id entry (no file id) applies as before, with no Warning: 9,375.00 tax, 937.50 surcharge', () => {
    const imp = parseLots([lot], { sourceId: SRC });
    const { roll } = realiseAndRoll(imp, { ...emptyTaxInputs(), personYear: [entry(null)] });
    const p = py(roll, 2025, CLIENT_A);
    assert.equal(p.inputSource?.by, 'person');
    near(v(p.estimate.tax), 9375, 'tax');
    near(v(p.estimate.surcharge), 937.5, 'surcharge');
    assert.equal(staleCount(roll), undefined);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Round 6 issue 1 (F-1 of the round 5 Gate B's older issues): the set-off and the exemption are worked over the
// computed lots only, so a lot not computed makes `exemption.applied` and `unabsorbed` PARTIAL, never complete.

describe('round 6 issue 1: a lot not computed makes the exemption applied and the unabsorbed losses PARTIAL', () => {
  const NA = STATUS.NOT_AVAILABLE;
  // FY 2025-26, EQ-LT-7: 1,000 x (130 - 100) = Rs 30,000, inside the exemption of Rs 1,25,000. KA-21 (a)'s domestic fund
  // of funds labelled Equity without the 90/90 flag: tax-class-not-set, economic gain 1,000 x (120 - 100) = Rs 20,000.
  const eq: KaLot = { ...EQ, buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 130 };
  const fof: KaLot = { scheme: 'Sample Equity Fund of Funds - Regular Plan - Growth', asset: 'Equity', category: 'FoFs Domestic', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 120 };
  const partialOf = (x: PersonYearTaxLocal['exemption']['applied']): number | undefined => (x.kind === 'value' ? x.coverage : undefined);

  test('the reviewer\'s case: Rs 30,000 applied with a lot not computed is PARTIAL at 1 of 2 lots (before: complete)', () => {
    const p = py(run([eq, fof], [A_(2025)]).roll, 2025, CLIENT_A);
    assert.equal(p.coverage.lotsNotComputed, 1);
    near(v(p.exemption.applied), 30000, 'applied over the computed lot: min(30,000, 1,25,000)');
    assert.equal(partialOf(p.exemption.applied), 0.5, 'PARTIAL, coverage 1 - 1/2');
    assert.match(p.exemption.applied.kind === 'value' ? p.exemption.applied.prov.method : '', /PARTIAL: 1 lot of this person-year not computed/);
    for (const k of ['st', 'lt'] as const) {
      near(v(p.unabsorbed[k]), 0, `unabsorbed ${k}`);
      assert.equal(partialOf(p.unabsorbed[k]), 0.5, `unabsorbed ${k} PARTIAL`);
    }
    // Unchanged: the computed lot alone is complete (no coverage mark).
    const c = py(run([eq], [A_(2025)]).roll, 2025, CLIENT_A);
    near(v(c.exemption.applied), 30000, 'alone');
    assert.equal(partialOf(c.exemption.applied), undefined, 'alone: complete');
    assert.equal(partialOf(c.unabsorbed.lt), undefined, 'alone: unabsorbed complete');
  });

  test('every lot not computed: NOT AVAILABLE with the count, never Rs 0 at coverage 0', () => {
    const p = py(run([fof], [A_(2025)]).roll, 2025, CLIENT_A);
    for (const [x, w] of [[p.exemption.applied, 'applied'], [p.unabsorbed.st, 'unabsorbed st'], [p.unabsorbed.lt, 'unabsorbed lt']] as const) {
      assert.ok(x.kind === 'missing' && x.status === NA
        && x.reason === 'no lot of this person-year is computed (1 lot of this person-year not computed, left out of the set-off and the exemption)', `${w}: ${JSON.stringify(x)}`);
    }
  });

  test('the harvest reads the PARTIAL figure as not known (Q-52): the exemption is not applied (before: Rs 30,000 used)', () => {
    const r = run([eq, fof], [A_(2025)]);
    const ctx = { asOn: 0 as never, statement: { years: r.roll.years } };
    const u = exemptionUsedFor(CLIENT_IDS[CLIENT_A]!, 2025, ctx);
    assert.deepEqual(u, { used: null, source: null, reason: "the statement's exemption used is PARTIAL (a lot of the person-year is not computed), so the exemption already used is not known (Q-52)" });
    const k = exemptionUsedFor(CLIENT_IDS[CLIENT_A]!, 2025, { asOn: 0 as never, statement: { years: run([eq], [A_(2025)]).roll.years } });
    assert.deepEqual(k, { used: 30000, source: 'statement', reason: null }, 'complete: read as before');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Round 6 issue 2 (F-2 of the round 5 Gate B's older issues): the non-taxable and exempt lines were a present figure
// (0, or the known part unmarked) when a non-taxable transfer's gain was unknown or an exempt-rule lot not computed.

describe('round 6 issue 2: an unknown part of the non-taxable or exempt line is PARTIAL or NOT AVAILABLE, never 0', () => {
  const NA = STATUS.NOT_AVAILABLE;
  // FY 2023-24, KA-8's scheme merger (non-taxable by date): 2,000 x (22 - 15) = Rs 14,000 to the non-taxable line; the
  // same merger on another folio with a blank Invested Value (its gain unknown).
  const ka8 = KA.cases.find((c: { id: string }) => c.id === 'KA-8').lots[0] as KaLot;
  const merged: KaLot = { ...ka8, folio: '91500791' };
  const mergedBlank: KaLot = { ...ka8, folio: '91500792', over: { ...ka8.over, invested: null, buyPrice: null, realised: null } };
  // FY 2017-18, EQ-LT-1 (s.10(38)): 1,000 x (36 - 30) = Rs 6,000 to the exempt line; the same with a blank Sell Amount.
  const exempt: KaLot = { ...EQ, folio: '91500793', buy: [2017, 1, 2], sell: [2018, 3, 15], units: 1000, buyNav: 30, sellNav: 36 };
  const exemptBlank: KaLot = { ...exempt, folio: '91500794', over: { sell: null, sellPrice: null, realised: null } };
  const cov = (x: PersonYearTaxLocal['exempt']): number | undefined => (x.kind === 'value' ? x.coverage : undefined);

  for (const [k, fy, lot, blank, one, what] of [
    ['nonTaxable', 2023, merged, mergedBlank, 14000, 'non-taxable transfers'],
    ['exempt', 2017, exempt, exemptBlank, 6000, 'exempt line'],
  ] as const) {
    test(`${k}: Rs ${one} known beside a lot of unknown part is PARTIAL at 1 of 2 (before: complete); alone NOT AVAILABLE (before: Rs 0)`, () => {
      const r = run([lot, blank], [A_(fy)]);
      assert.equal(r.g[1]!.realised.kind, 'missing', 'the probe lot has an unknown gain');
      const p = py(r.roll, fy, CLIENT_A);
      near(v(p[k]), one, `${k} over the known lot`);
      assert.equal(cov(p[k]), 0.5, `${k} PARTIAL`);
      assert.match(p[k].kind === 'value' ? p[k].prov.method : '', new RegExp(`PARTIAL: 1 lot of the ${what} with an unknown gain or not computed, left out`));
      const f = year(r.roll, fy).familySum[k];
      near(v(f), one, `family ${k}`);
      assert.equal(cov(f), 0.5, `family ${k} PARTIAL`);
      const only = run([blank], [A_(fy)]);
      const q = py(only.roll, fy, CLIENT_A)[k];
      assert.ok(q.kind === 'missing' && q.status === NA && q.reason === `1 lot of the ${what} with an unknown gain or not computed`, `${k} alone: ${JSON.stringify(q)}`);
      const fq = year(only.roll, fy).familySum[k];
      assert.ok(fq.kind === 'missing' && fq.status === NA, `family ${k} alone: ${JSON.stringify(fq)}`);
      // Unchanged: the known lot alone is complete.
      const c = py(run([lot], [A_(fy)]).roll, fy, CLIENT_A)[k];
      near(v(c), one, `${k} alone known`);
      assert.equal(cov(c), undefined, `${k} alone known: complete`);
    });
  }

  test('the lot itself: a non-taxable transfer of unknown gain carries nonTaxable null, never 0', () => {
    const r = run([merged, mergedBlank], [A_(2023)]);
    assert.equal(r.g[0]!.lotClass, 'non-taxable-transfer');
    assert.equal(r.g[1]!.lotClass, 'non-taxable-transfer');
    near(r.g[0]!.nonTaxable, 14000, 'known');
    assert.equal(r.g[1]!.nonTaxable, null, 'unknown');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Round 7a: F-3 and F-5 of the round 5 financial review, S-2 and N-1 of the round 6 review.

describe('round 7a F-3: the statement split is INSUFFICIENT EVIDENCE in a year with an unanswered repeated-rows question', () => {
  // Case B of the round 5 financial review: a repeated equity long gain, 2,000 x (175 - 100) = Rs 1,50,000 a row, the
  // statement's LTCG cell 1,50,000 and STCG 0 on each row. Unanswered: before, lt read Rs 3,00,000 present (one reading);
  // now missing INSUFFICIENT EVIDENCE, person and family. Answered: as stated 2 x 1,50,000 = 3,00,000; once 1,50,000.
  const rep: KaLot = { ...EQ, folio: '91500801', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 2000, buyNav: 100, sellNav: 175, over: { ltcg: 150000, stcg: 0 } };
  const isIE = (x: { kind: string; status?: string }, w: string): void => {
    assert.equal(x.kind, 'missing', `${w}: ${JSON.stringify(x)}`);
    assert.equal(x.status, STATUS.INSUFFICIENT_EVIDENCE, `${w} status`);
  };
  test('unanswered: lt and st missing, person and family (before: lt Rs 3,00,000 present)', () => {
    const r = run([rep, rep], [A_(2025)]);
    const p = py(r.roll, 2025, CLIENT_A);
    assert.equal(p.insufficientEvidence, true);
    isIE(p.statementSplit.lt, 'person lt'); isIE(p.statementSplit.st, 'person st');
    const f = year(r.roll, 2025).familySum.statementSplit;
    isIE(f.lt, 'family lt'); isIE(f.st, 'family st');
  });
  test('answered: as stated Rs 3,00,000, once Rs 1,50,000 (person and family); st Rs 0', () => {
    for (const [all, lt] of [['as-stated', 300000], ['once', 150000]] as const) {
      const r = run([rep, rep], [A_(2025)], { extra: { repeatAnswers: { all } } });
      near(v(py(r.roll, 2025, CLIENT_A).statementSplit.lt), lt, `${all}: person lt`);
      near(v(py(r.roll, 2025, CLIENT_A).statementSplit.st), 0, `${all}: person st`);
      near(v(year(r.roll, 2025).familySum.statementSplit.lt), lt, `${all}: family lt`);
    }
  });
});

describe('round 7a F-5: no taxable gain in the tax while a gain is left out gives NOT AVAILABLE, never Rs 0 at coverage 0.5', () => {
  const NA = STATUS.NOT_AVAILABLE;
  // Case A4: KA-21 (b)'s Specified debt lot, deemed short term, slab rate, 1,000 x (116 - 100) = Rs 16,000, with no slab
  // rate; beside it an equity long-term loss 1,000 x (96 - 100) = -Rs 4,000 (a long-term loss cannot meet a short-term
  // gain). Before: tax, cess and total Rs 0 at coverage 1 - 1/2 = 0.5. Now NOT AVAILABLE.
  const debt: KaLot = { ...SPEC, buy: [2023, 4, 1], sell: [2025, 4, 15], units: 1000, buyNav: 100, sellNav: 116 };
  const loss: KaLot = { ...EQ, folio: '91500802', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 96 };
  const naAll = (e: EstimateLocal, w: string): void => {
    for (const k of ['tax', 'cess', 'total'] as const) {
      const x = e[k];
      assert.ok(x.kind === 'missing' && x.status === NA && /^no taxable gain of this person-year is in the tax \(1 lot in a slab bucket, slab rate not set; the lots in the tax hold no taxable gain\), so the tax is not available$/.test(x.reason), `${w} ${k}: ${JSON.stringify(x)}`);
    }
  };
  test('a slab gain left out beside a long-term loss (before: Rs 0 at 0.5)', () => {
    const r = run([debt, loss], [A_(2025)]);
    const p = py(r.roll, 2025, CLIENT_A);
    assert.equal(p.slabTaxableLeftOut, 16000);
    naAll(p.estimate, 'A4');
    assert.equal(year(r.roll, 2025).familySum.estimate.tax.kind, 'missing', 'family follows');
    // The loss is still a known figure: unabsorbed long-term loss Rs 4,000, complete.
    near(v(p.unabsorbed.lt), 4000, 'unabsorbed lt');
  });
  test('a slab gain left out beside an exempt s.10(38) lot, FY 2017-18 (before: Rs 0 at 0.5)', () => {
    // Debt (other non-equity) short term: 1,000 x (116 - 100) = Rs 16,000 at the slab rate; EQ-LT-1: 1,000 x (36 - 30) = Rs 6,000.
    const d17: KaLot = { ...DEBT, buy: [2016, 6, 1], sell: [2017, 12, 1], units: 1000, buyNav: 100, sellNav: 116 };
    const ex17: KaLot = { ...EQ, folio: '91500803', buy: [2016, 4, 4], sell: [2017, 12, 1], units: 1000, buyNav: 30, sellNav: 36 };
    const p = py(run([d17, ex17], [A_(2017)]).roll, 2017, CLIENT_A);
    near(v(p.exempt), 6000, 'exempt line');
    assert.equal(p.slabTaxableLeftOut, 16000);
    naAll(p.estimate, 'exempt beside');
  });
  test('unchanged: a gain at a rate in the tax keeps PARTIAL (KA-21 b, Rs 3,250 total); the slab rate set gives 16,000 x 30% = 4,800', () => {
    const vr = ka('KA-21').variants![0]!;
    const p = py(run(vr.lots!, vr.personYear!).roll, 2025, CLIENT_A);
    near(v(p.estimate.total), 3250, 'KA-21 (b) total');
    assert.ok(p.estimate.total.kind === 'value' && (p.estimate.total.coverage ?? 1) < 1, 'PARTIAL');
    const q = py(run([debt, loss], [A_(2025, { slabPct: 30 })]).roll, 2025, CLIENT_A);
    near(v(q.estimate.tax), 4800, 'slab set: complete');
    assert.equal(q.estimate.tax.kind === 'value' && q.estimate.tax.coverage, undefined, 'complete');
  });
  // Round 7b FU-1 (the round 7a review): the test reads the taxable amount after set-off and the exemption, not the gross
  // gain. FY 2025-26: the slab debt lot Rs 16,000 with no slab rate beside an equity long-term gain 1,000 x (150 - 100) =
  // Rs 50,000, wholly inside the annual exemption (applied 50,000, taxable 0). Before: tax and total Rs 0 PARTIAL 0.5.
  test('FU-1: a slab gain left out beside an equity long-term gain the exemption covers in full is NOT AVAILABLE', () => {
    const lt: KaLot = { ...EQ, folio: '91500804', buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 150 };
    const r = run([debt, lt], [A_(2025)]);
    const p = py(r.roll, 2025, CLIENT_A);
    assert.equal(p.slabTaxableLeftOut, 16000);
    near(v(p.exemption.applied), 50000, 'exemption applied');
    naAll(p.estimate, 'FU-1');
    assert.equal(year(r.roll, 2025).familySum.estimate.tax.kind, 'missing', 'family follows');
    // Unchanged: a gain above the exemption stays in the tax: 1,000 x (300 - 100) = 2,00,000, taxable 75,000 at the
    // long-term rate of the table, so the tax is a value and PARTIAL (the slab lot left out).
    const big: KaLot = { ...lt, sellNav: 300 };
    const q = py(run([debt, big], [A_(2025)]).roll, 2025, CLIENT_A);
    assert.ok(q.estimate.tax.kind === 'value' && (q.estimate.tax.coverage ?? 1) < 1, `PARTIAL: ${JSON.stringify(q.estimate.tax)}`);
  });
});

describe('round 7a S-2 and N-1: the exempt line with a lot of unknown rule; an exempt lot not computed does not mark the set-off', () => {
  const NA = STATUS.NOT_AVAILABLE;
  // The reviewer's input, FY 2017-18: E1 an equity fund, 500 x (50 - 40) = Rs 5,000 under EQ-LT-1; beside it a domestic
  // fund of funds labelled Equity with no 90/90 flag (tax-class-not-set), 500 x (60 - 40) = Rs 10,000, held 20 months.
  // EQ-LT-1 takes sales 2004-10-01 to 2018-03-31 held over 12 months (data/owner/tax-rules.json), so the fund of funds
  // may be exempt: the line is Rs 5,000 PARTIAL at 1 of 2 (the true figure Rs 5,000 or Rs 15,000). Before: Rs 5,000 complete.
  const FOF = { scheme: 'Sample Equity Fund of Funds - Regular Plan - Growth', asset: 'Equity', category: 'FoFs Domestic' } as const;
  const e1: KaLot = { ...EQ, folio: '91500804', buy: [2016, 4, 4], sell: [2017, 12, 1], units: 500, buyNav: 40, sellNav: 50 };
  const fof: KaLot = { ...FOF, folio: '91500805', buy: [2016, 4, 4], sell: [2017, 12, 1], units: 500, buyNav: 40, sellNav: 60 };
  const cov = (x: PersonYearTaxLocal['exempt']): number | undefined => (x.kind === 'value' ? x.coverage : undefined);
  test('S-2: Rs 5,000 PARTIAL at 0.5 beside the fund of funds (before: complete); alone NOT AVAILABLE (before: Rs 0)', () => {
    const r = run([e1, fof], [A_(2017)]);
    assert.equal(r.g[1]!.notComputed, 'tax-class-not-set', 'the probe lot');
    const p = py(r.roll, 2017, CLIENT_A);
    near(v(p.exempt), 5000, 'exempt over E1');
    assert.equal(cov(p.exempt), 0.5);
    assert.match(p.exempt.kind === 'value' ? p.exempt.prov.method : '', /1 lot of the exempt line with an unknown gain or not computed \(1 of them of unknown rule, sold inside the sale window of an exempt rule\)/);
    assert.equal(cov(year(r.roll, 2017).familySum.exempt), 0.5, 'family PARTIAL');
    const q = py(run([fof], [A_(2017)]).roll, 2017, CLIENT_A).exempt;
    assert.ok(q.kind === 'missing' && q.status === NA, JSON.stringify(q));
  });
  test('no over-marking: sold after 31 Mar 2018 (FY 2018-19), or held 6 months, the fund of funds leaves the line as it was', () => {
    // FY 2018-19 has no exempt-rate row: the exempt line is a complete Rs 0, as on the base.
    const late = py(run([{ ...fof, buy: [2016, 4, 4], sell: [2018, 6, 1] }], [A_(2018)]).roll, 2018, CLIENT_A).exempt;
    assert.ok(late.kind === 'value' && late.v === 0 && late.coverage === undefined, JSON.stringify(late));
    // Held 1 Jun 2017 to 1 Dec 2017, not past the 12-month anniversary: it cannot be under EQ-LT-1. E1 stays complete.
    const short = py(run([e1, { ...fof, buy: [2017, 6, 1] }], [A_(2017)]).roll, 2017, CLIENT_A).exempt;
    near(v(short), 5000, 'short-held beside E1');
    assert.equal(cov(short), undefined, 'complete');
    // E1 alone: complete, as before.
    assert.equal(cov(py(run([e1], [A_(2017)]).roll, 2017, CLIENT_A).exempt), undefined);
  });
  test('N-1: an exempt-rule lot not computed leaves the exemption applied and the unabsorbed losses complete (before: PARTIAL 0.5)', () => {
    // E1 (Rs 5,000, exempt) and the same exempt lot with a blank Sell Amount. FY 2017-18 has no threshold: applied Rs 0,
    // unabsorbed Rs 0 and Rs 0, complete; the exempt line itself stays PARTIAL (round 6).
    const blank: KaLot = { ...e1, folio: '91500806', over: { sell: null, sellPrice: null, realised: null } };
    const p = py(run([e1, blank], [A_(2017)]).roll, 2017, CLIENT_A);
    assert.equal(p.coverage.lotsNotComputed, 1);
    for (const [x, w] of [[p.exemption.applied, 'applied'], [p.unabsorbed.st, 'unabsorbed st'], [p.unabsorbed.lt, 'unabsorbed lt']] as const) {
      assert.ok(x.kind === 'value' && x.v === 0 && x.coverage === undefined, `${w}: ${JSON.stringify(x)}`);
    }
    assert.equal(cov(p.exempt), 0.5, 'the exempt line is still PARTIAL');
    // A lot of another rule not computed still marks them (round 6 unchanged): the fund of funds beside E1.
    const q = py(run([e1, fof], [A_(2017)]).roll, 2017, CLIENT_A);
    assert.ok(q.exemption.applied.kind === 'value' && q.exemption.applied.coverage === 0.5, JSON.stringify(q.exemption.applied));
  });
});
