// covers: E-141 E-155 U-60
// Loading a capital-gains statement (app/src/ingest/load-cg.ts, round 5 N-4; contracts-4 C4-2, CHAT-012's Gate B of
// contracts-4 condition N-4): the statement's file id is the SHA-256 of its bytes, so the same bytes give the same id,
// and a re-exported statement (the same rows, other bytes) or a reordered one is a new file id. Through the tax roll-up,
// a saved person-year entry bound to the old id is not applied to the new file and is counted in
// tax.person-inputs-stale. Synthetic statements from the fixture builders; the PANs are assembled from parts (panToken).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CG_FILE_LIMITS, isLoadedCg, loadCgFile } from '../../../app/src/ingest/load-cg.ts';
import { BASE_FILE_LIMITS } from '../../../app/src/ingest/load-base.ts';
import { CG_PARSER_VERSION } from '../../../app/src/ingest/capital-gains.ts';
import { emptyTaxInputs } from '../../../app/src/engine/tax/realised.ts';
import { PERSON_INPUTS_STALE } from '../../../app/src/engine/tax/rollup.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { SourceFileId } from '../../../app/src/model/ids.ts';
import type { TaxInputs } from '../../../app/src/model/tax.ts';
import type { RollupResult } from '../../../app/src/engine/tax/types.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { NOW, REVIEW, realiseAndRoll, statementBytes, toLotSpec } from '../../fixtures/make-cg-tax-lots.ts';
import type { KaLot } from '../../fixtures/make-cg-tax-lots.ts';
import { CLIENT_A, CLIENT_B, accountWithPan } from '../../fixtures/make-cg-statements.ts';

const xlsx = loadSheetJS();
const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

// Two PAN persons, each an equity gain of Rs 2,00,000 sold 11 Aug 2025: A under PAN 1, B under PAN 2.
const EQ = { scheme: 'Sample Large Cap Fund - Regular Plan - Growth', asset: 'Equity', category: 'Large Cap Funds' } as const;
const EQ3 = { scheme: 'Sample Flexi Cap Fund - Regular Plan - Growth', asset: 'Equity', category: 'Flexi Cap Funds' } as const;
const a: KaLot = { ...EQ, accountName: accountWithPan(CLIENT_A, 1), buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 300 };
const b: KaLot = { ...EQ3, client: CLIENT_B, accountName: accountWithPan(CLIENT_B, 2), buy: [2021, 4, 5], sell: [2025, 8, 11], units: 1000, buyNav: 100, sellNav: 300 };
const bytesOf = (lots: readonly KaLot[]): Uint8Array => statementBytes(lots.map((l, i) => toLotSpec(l, i)), xlsx);
/** The same workbook opened and saved again with other writer options: the same rows, other bytes. */
function reExport(bytes: Uint8Array): Uint8Array {
  const wb = xlsx.read(bytes, { type: 'array', cellNF: true });
  const out = xlsx.write(wb, { type: 'array', bookType: 'xlsx', compression: true });
  return out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
}
function load(bytes: Uint8Array): NonNullable<Extract<ReturnType<typeof loadCgFile>, { cg: unknown }>> {
  const r = loadCgFile(bytes, 'Sample statement.xlsx', xlsx, { now: NOW, review: REVIEW });
  assert.ok(isLoadedCg(r), JSON.stringify(r));
  return r;
}
const rowsOf = (r: ReturnType<typeof load>): unknown[] => r.cg.lots.map((l) => [l.schemeLabel, l.accountLabel, l.saleDate, l.statement.ltcg]);
const stale = (r: RollupResult): number | undefined => r.issues.find((i) => i.ruleId === PERSON_INPUTS_STALE)?.count;

describe('loadCgFile: the statement file id is its content hash (N-4)', () => {
  test('the limits are the base file\'s; the same bytes give the same id, the SHA-256; the source register record', () => {
    assert.equal(CG_FILE_LIMITS, BASE_FILE_LIMITS);
    const bytes = bytesOf([a, b]);
    const r1 = load(bytes);
    const r2 = load(bytes.slice());
    assert.equal(r1.source.id, sha(bytes));
    assert.equal(r1.cg.sourceId, r1.source.id);
    assert.equal(r2.source.id, r1.source.id);
    assert.equal(r2.cg.sourceId, r1.cg.sourceId);
    assert.deepEqual({ ...r1.source, asOn: null }, {
      id: sha(bytes), fileName: 'Sample statement.xlsx', role: 'capital-gains', class: 'N', asOn: null,
      parserVersion: CG_PARSER_VERSION, stage: 'validate', bytes: bytes.length,
    });
    assert.deepEqual(r1.source.asOn, { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'the data date of a capital-gains statement is not read' });
    assert.equal(r1.cg.lots.length, 2);
    assert.equal(r1.cg.audit[0]!.at, NOW());
  });
  test('a re-exported statement (the same rows, other bytes) and a reordered one each get a new id', () => {
    const bytes = bytesOf([a, b]);
    const again = reExport(bytes);
    assert.notEqual(sha(again), sha(bytes), 'the re-export has other bytes');
    const r = load(bytes);
    const re = load(again);
    assert.deepEqual(rowsOf(re), rowsOf(r), 'the same rows');
    assert.notEqual(re.source.id, r.source.id);
    assert.equal(re.cg.sourceId, sha(again));
    const reordered = load(bytesOf([b, a]));
    assert.notEqual(reordered.source.id, r.source.id);
    assert.notEqual(reordered.source.id, re.source.id);
  });
  test('a file above the upload limit gives a LoadError, never an import', () => {
    const r = loadCgFile(new Uint8Array(CG_FILE_LIMITS.maxBytes! + 1), 'big.xlsx', xlsx, { now: NOW });
    assert.ok(!isLoadedCg(r));
    assert.equal(r.kind, 'too-large');
  });
});

describe('through the tax roll-up: a saved entry bound to the old file id is not applied to the new file (C4-2)', () => {
  // The analyst's surcharge entry for person:2 (Sample Client B) of the first file.
  const entryFor = (source: SourceFileId): TaxInputs['personYear'][number] => ({
    clientId: null, personKey: 'person:2', personSource: source, fy: 2025, slabPct: null, surchargePct: 10, regime: 'new', assesseeMark: null,
  });
  test('the same bytes: the entry applies to its person (by hand: (2,00,000 - 1,25,000) x 12.5% = 9,375.00, surcharge 937.50)', () => {
    const first = load(bytesOf([a, b]));
    const inputs: TaxInputs = { ...emptyTaxInputs(), personYear: [entryFor(first.source.id)] };
    const { roll } = realiseAndRoll(load(bytesOf([a, b])).cg, inputs);
    const p2 = roll.years.find((y) => y.fy === 2025)!.persons.find((p) => p.personKey === 'person:2')!;
    assert.deepEqual(p2.inputSource, { by: 'person' });
    assert.ok(p2.estimate.surcharge.kind === 'value' && Math.abs(p2.estimate.surcharge.v - 937.5) <= 0.01, JSON.stringify(p2.estimate.surcharge));
    assert.equal(stale(roll), undefined);
  });
  for (const [what, make] of [
    ['a re-exported statement', (x: Uint8Array): Uint8Array => reExport(x)],
    ['a reordered statement', (): Uint8Array => bytesOf([b, a])],
  ] as const) {
    test(`${what}: the entry is applied to no person and tax.person-inputs-stale counts it`, () => {
      const bytes = bytesOf([a, b]);
      const first = load(bytes);
      const next = load(make(bytes));
      const inputs: TaxInputs = { ...emptyTaxInputs(), personYear: [entryFor(first.source.id)] };
      const { roll } = realiseAndRoll(next.cg, inputs);
      for (const p of roll.years.find((y) => y.fy === 2025)!.persons) {
        assert.equal(p.inputSource, null, p.personKey);
        assert.equal(p.estimate.surchargeLabel, 'before surcharge (rate not set)', p.personKey);
      }
      assert.equal(stale(roll), 1);
    });
  }
});
