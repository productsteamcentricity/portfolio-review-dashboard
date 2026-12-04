// covers: E-09 E-10 U-11 U-12 KI-077 KI-056 KI-023 NEW-10 NEW-31 M2.3
// Parity of the client statement reader (app/src/ingest/soa-lookthrough.ts) and the direct-bonds reader
// (app/src/ingest/bonds.ts) with the live page's parseSOA and parseAdditionalDebt (E.parsers, 09_parsers.js:255-318), on
// the synthetic files of tests/fixtures/make-client-uploads.ts. Where the live page and the new reader agree the records
// are equal (the live page's caller adds `uploaded: true`; the new reader adds it itself). Every difference below is a
// listed correction, asserted on its own. While the live parsers' slice differs from the basis recorded here, a difference
// is reported, not failed (M2 plan v2 §1 (b)). CI runs this under TZ=Asia/Kolkata and TZ=UTC.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { loadLegacyEngine } from '../helpers/legacy-engine.ts';
import { indexHtmlBlocks } from '../helpers/sheetjs.ts';
import { BONDS_HEADER, SOA_HEADER, alphaRows, bondsFile, holdingCells, soaFile, soaRow, twoRows } from '../fixtures/make-client-uploads.ts';
import { readSoaLookthrough } from '../../app/src/ingest/soa-lookthrough.ts';
import { readBonds } from '../../app/src/ingest/bonds.ts';

/** SHA-256 of the live parsers' slice from `function parseAdditionalDebt` to the SIF Monitor section (basis: main 0cd7ad5). */
const BASIS = '62f6e2ae612294369b7ea428b6fa75643adea909f884d8b53df42dcd2ee1c308';
function legacySlice(): string {
  const body = indexHtmlBlocks().find((b) => /RUNTIME REFERENCE PARSERS/.test(b.slice(0, 900)));
  if (!body) throw new Error('parsers block not found in index.html');
  const a = body.indexOf('function parseAdditionalDebt');
  const b = body.indexOf('/* ---- SIF Monitor performance');
  if (a < 0 || b <= a) throw new Error('client upload parsers not found in the parsers block');
  return crypto.createHash('sha256').update(body.slice(a, b), 'utf8').digest('hex');
}

type Fn = (aoa: unknown[][]) => Record<string, Record<string, unknown>>;
const { E } = loadLegacyEngine() as unknown as { E: { parsers: { parseSOA: Fn; parseAdditionalDebt: Fn } } };
const json = (x: unknown): string => JSON.stringify(x);
const withUpload = (o: Record<string, Record<string, unknown>>): Record<string, Record<string, unknown>> =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...v, uploaded: true }]));
/** key order is not part of the figures */
const sorted = (x: unknown): unknown => JSON.parse(JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v)));

describe('client uploads parity with the live parseSOA and parseAdditionalDebt', () => {
  const strict = legacySlice() === BASIS;
  const check = (t: { diagnostic(s: string): void }, label: string, legacy: unknown, next: unknown): void => {
    if (json(sorted(legacy)) === json(sorted(next))) return;
    if (!strict) { t.diagnostic(`reported, not failed (live parsers changed): ${label}`); return; }
    assert.deepEqual(sorted(next), sorted(legacy), label);
  };
  const soa = (rows: unknown[][], pc?: Set<string>): Record<string, unknown> => { const r = readSoaLookthrough(rows, pc); assert.ok(r.ok); return r.ok ? r.records : {}; };
  const bonds = (rows: unknown[][]): Record<string, unknown> => { const r = readBonds(rows); assert.ok(r.ok); return r.ok ? r.records : {}; };

  test('statement: percent schemes, cash, a file of percent-formatted fractions (same figures)', (t) => {
    const percent = [SOA_HEADER, ...alphaRows(), ...twoRows('Beta AIF Percent', 25, 75)];
    check(t, 'percent', withUpload(E.parsers.parseSOA(percent)), soa(percent));
    const fractions = [SOA_HEADER, ...twoRows('Frac PMS', 0.25, 0.75, 'PMS'), ...twoRows('Frac AIF', 0.4, 0.6, 'AIF')];
    check(t, 'fractions', withUpload(E.parsers.parseSOA(fractions)), soa(fractions, new Set([...holdingCells(fractions, 'Frac PMS'), ...holdingCells(fractions, 'Frac AIF')])));
  });

  test('statement correction NEW-31 / KI-077: "PMS - Discretionary" keeps class PMS (the live page left it without a class); an unreadable class is not returned', () => {
    const rows = [SOA_HEADER, ...alphaRows('Disc PMS', 'PMS - Discretionary'), ...twoRows('Fund Cat', 25, 75, 'Mutual Fund')];
    const live = E.parsers.parseSOA(rows);
    assert.equal(live['Disc PMS']!['pcls'], undefined);
    assert.ok(live['Fund Cat'], 'the live page returned the unclassed scheme (for the MF pool)');
    const mine = soa(rows) as Record<string, { pcls?: string }>;
    assert.equal(mine['Disc PMS']!.pcls, 'PMS');
    assert.equal(mine['Fund Cat'], undefined);
    const { pcls, ...rest } = mine['Disc PMS'] as Record<string, unknown>;
    const { pcls: _p, ...liveRest } = live['Disc PMS'] as Record<string, unknown>;
    assert.equal(pcls, 'PMS');
    assert.deepEqual(sorted(rest), sorted({ ...liveRest, uploaded: true }));
  });

  test('statement correction (ticket A13): the percent/fraction decision is per scheme, not per file, and never guessed from plain numbers', () => {
    const rows = [SOA_HEADER, ...alphaRows(), ...twoRows('Frac AIF', 0.25, 0.75)];
    const live = E.parsers.parseSOA(rows) as Record<string, { weight: number }>;
    assert.equal(live['Frac AIF']!.weight, 1, 'the live page read the fraction scheme as percent because another scheme was percent');
    assert.equal((soa(rows, holdingCells(rows, 'Frac AIF')) as Record<string, { weight: number }>)['Frac AIF']!.weight, 100);
    assert.equal((soa(rows)['Frac AIF'] as { weight: number }).weight, 100, 'without a percent format the same plain 0.25 / 0.75 adds to 100 %, so it is read as fractions (owner ruling 4 Dec 2026)');
    const partial = [SOA_HEADER, ...alphaRows(), ...twoRows('Part AIF', 0.3, 0.3)];
    assert.equal(soa(partial)['Part AIF'], undefined, 'plain 0.3 / 0.3 does not add to about 100 %: refused, not guessed');
  });

  test('statement: a scheme with only some blank category rows is read from the rows that have one; the live page needs an exact PMS/AIF row', () => {
    const rows = [SOA_HEADER, soaRow({ cat: '', scheme: 'Half PMS', company: 'A Ltd.', hold: 50 }), soaRow({ cat: 'PMS', scheme: 'Half PMS', company: 'B Ltd.', hold: 50 })];
    assert.equal((E.parsers.parseSOA(rows)['Half PMS'] as { pcls?: string }).pcls, 'PMS');
    assert.equal((soa(rows)['Half PMS'] as { pcls?: string }).pcls, 'PMS');
  });

  test('bonds: tranches and ratings equal the live page for issuers the live page already wrote cleanly', (t) => {
    const rows = [BONDS_HEADER, ['HDFC Bank NCD 2030', 60, 'CRISIL AAA', 'HDFC Bank Ltd.'], ['HDFC Bank NCD 2030', 40, 'ICRA AA+', 'HDFC Bank Ltd.'], ['Solo NCD', 100, 'AAA', 'Solo Finance Ltd.']];
    check(t, 'bonds', withUpload(E.parsers.parseAdditionalDebt(rows)), bonds(rows));
  });

  test('bonds correction E-10: the issuer goes through parseIssuer (the live page kept the cell as written)', () => {
    const rows = [BONDS_HEADER, ['Delta Finance NCD', 100, 'AAA', 'DELTA FINANCE LTD'], ['7.18% GOI 2033', 100, 'SOV', '']];
    const live = E.parsers.parseAdditionalDebt(rows) as Record<string, { issuer: Record<string, number> }>;
    assert.deepEqual(Object.keys(live['Delta Finance NCD']!.issuer), ['DELTA FINANCE LTD']);
    assert.deepEqual(Object.keys(live['7.18% GOI 2033']!.issuer), ['7.18% GOI 2033']);
    const mine = bonds(rows) as Record<string, { issuer: Record<string, number> }>;
    assert.deepEqual(Object.keys(mine['Delta Finance NCD']!.issuer), ['Delta Finance Ltd']);
    assert.deepEqual(Object.keys(mine['7.18% GOI 2033']!.issuer), ['Government of India']);
  });

  test('bonds correction NEW-10: the vendor Debt Analytics header is misread by the live page as the simple sheet; the new reader reads it as the vendor layout', async () => {
    const { debtFile } = await import('../fixtures/make-analytics.ts');
    const live = E.parsers.parseAdditionalDebt(debtFile());
    const mine = bonds(debtFile());
    assert.notDeepEqual(sorted(live), sorted(mine), 'the live parser, fed the vendor file, returns ratings and issuers read from the wrong columns');
    assert.ok(!('SOV' in (live['Beta Debt Fund'] as { rating: object }).rating), 'the true rating SOV is lost in the live reading');
    assert.ok('SOV' in (mine['Beta Debt Fund'] as { rating: object }).rating);
    assert.deepEqual(Object.keys(mine), ['Beta Debt Fund']);
  });

  test('bonds correction NEW-10 / KI-023: a rating that is not a rating is refused (the live page bucketed it); an agency prefix is kept as written', () => {
    const rows = [BONDS_HEADER, ['Odd', 100, 'Hello World', 'X Ltd.']];
    assert.deepEqual(Object.keys((E.parsers.parseAdditionalDebt(rows)['Odd'] as { rating: object }).rating), ['Hello World']);
    assert.equal(readBonds(rows).ok, false);
    const prefixed = bonds([BONDS_HEADER, ['P', 100, 'CRISIL AAA', 'X Ltd.']]) as Record<string, { rating: Record<string, number> }>;
    assert.deepEqual(Object.keys(prefixed['P']!.rating), ['CRISIL AAA']);
  });

  test('bonds correction: a % Allocation that is 0, below, or text is skipped and counted (the live page turned it into 100)', () => {
    const rows = [BONDS_HEADER, ['Z', 0, 'AAA', 'Z Ltd.'], ['Y', 'abc', 'AAA', 'Y Ltd.'], ['K', 50, 'AAA', 'K Ltd.']];
    assert.deepEqual(Object.keys(E.parsers.parseAdditionalDebt(rows)).sort(), ['K', 'Y', 'Z']);
    assert.deepEqual(Object.keys(bonds(rows)), ['K']);
  });
});
