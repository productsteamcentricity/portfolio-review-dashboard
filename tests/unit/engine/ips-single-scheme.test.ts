// covers: U-17 E-51 CR-0024
// CR-0024 (KI-530, D246): the IPS "Single Scheme exposure" row reads a scheme's total in the scope under review, on the new
// dashboard (engine/ips.ts schemeLineKey, ipsSchemeLines, ipsActuals; views/ips-vm.ts) and on the current page (its own
// getIPSData, run headless by tests/parity/legacy-ui.ts on the legacy model of the same file). Hand-worked on a book of
// 10.0 Cr (invented names unless a rule needs a scheme or strategy of the reference data):
//   Client One: ABSL Large Cap Reg(G) 0.9 (distributor Centricity) and 0.4 (distributor Other: a second row of one
//     scheme), 2Point2 PMS 0.7, ABB share 1.0, "Vela Unknown Opportunities Fund" 0.6, 360 ONE Liquid 0.8; total 4.4.
//   Client Two: ABSL Large Cap (G)-Direct Plan 0.5, ABSL Midcap (G) 1.2, 2Point2 PMS 0.6, ABB share 0.5, "Vela Unknown
//     Opportunities Fund" 0.6, "Vela Unknown Opportunities Fund Plan B" 0.9, "Vela Unknown Opportunities Fund - Direct Plan -
//     Growth" 0.3, 360 ONE Dynamic Term 0.7, 360 ONE Flexicap 0.3; total 5.6.
//   Family: ABSL Large Cap = 0.9 + 0.4 + 0.5 = 1.8 of 10.0 = 18.00% (Regular and Direct, two rows, two members: one
//     scheme), above Balanced's 0-10% by +8.00%; the largest single row, ABSL Midcap 1.2 = 12.00%, is smaller.
//   Two schemes of one house: ABSL Midcap stays its own line, 1.2. The PMS strategy held by two members: 0.7 + 0.6 = 1.3.
//   Round 2 (D254): the row is about schemes, so the ABB share (1.0 and 0.5) is on no line (the single-stock row reads it).
//   The unmatched names: the two "Vela Unknown Opportunities Fund" rows and "... - Direct Plan - Growth" normalise alike
//   (plan and option words dropped) and join (0.6 + 0.6 + 0.3 = 1.5); "... Plan B" normalises to another name (0.9).
//   Client One: ABSL Large Cap 0.9 + 0.4 = 1.3 of 4.4 = 29.55% (the ABB share row, 1.0 of 4.4 = 22.73%, is on no line).
//   Client Two: ABSL Midcap 1.2 of 5.6 = 21.43% (the Direct ABSL Large Cap row there is 0.5 only: within the client).

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookBytes, loadLegacyHost } from '../../fixtures/make-books.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { legacyIps } from '../../parity/legacy-ui.ts';
import { legacyReview } from '../../parity/lookthrough-compare.ts';
import { isLoaded } from '../../../app/src/ingest/load-base.ts';
import { matchLoaded } from '../../../app/src/engine/match/resolve-holdings.ts';
import { isIncluded } from '../../../app/src/engine/aggregate/totals.ts';
import { IPS_PROFILES, ipsActuals, ipsSchemeLines, schemeIdOf, schemeLineKeys, type IpsActual, type IpsInput } from '../../../app/src/engine/ips.ts';
/** W-241: the profile by name (CR-0025: three profiles, Balanced is index 1; written for main's five, where it was 2). */
const BALANCED = IPS_PROFILES.indexOf('Balanced');
import { buildIpsVM, fitParticulars, schemeEvidence } from '../../../app/src/views/ips-vm.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { Review } from '../../../app/src/model/review.ts';

const CR = 1e7;
const ONE = 'Vela Client One', TWO = 'Vela Client Two';
const LC = 'Aditya Birla SL Large Cap Fund-Reg(G)', LC_DIRECT = 'Aditya Birla SL Large Cap Fund(G)-Direct Plan';
const MID = 'Aditya Birla SL Midcap Fund(G)', PMS = '2Point2 Capital - Long term Value', SHARE = 'ABB India Ltd.';
const UNK = 'Vela Unknown Opportunities Fund', UNK_B = 'Vela Unknown Opportunities Fund Plan B';
const UNK_D = 'Vela Unknown Opportunities Fund - Direct Plan - Growth';
let folio = 0;
const r = (client: string, name: string, cr: number, o: Record<string, unknown> = {}) =>
  bookRow({ client, name, asset: 'Equity', mv: cr * CR, folio: `SS-${++folio}`, amc: 'Aditya', cat: 'Equity', ...o } as never);
export const SCHEME_BOOK = [
  r(ONE, LC, 0.9),
  r(ONE, LC, 0.4, { dist: 'Other' }),
  r(ONE, PMS, 0.7, { product: 'PMS', amc: '' }),
  r(ONE, SHARE, 1.0, { product: 'Direct Equity', amc: '' }),
  r(ONE, UNK, 0.6, { amc: 'Vela' }),
  r(ONE, '360 ONE Liquid Fund-Reg(G)', 0.8, { asset: 'Debt', amc: '360', cat: 'Liquid' }),
  r(TWO, LC_DIRECT, 0.5),
  r(TWO, MID, 1.2),
  r(TWO, PMS, 0.6, { product: 'PMS', amc: '' }),
  r(TWO, SHARE, 0.5, { product: 'Direct Equity', amc: '' }),
  r(TWO, UNK, 0.6, { amc: 'Vela' }),
  r(TWO, UNK_B, 0.9, { amc: 'Vela' }),
  r(TWO, UNK_D, 0.3, { amc: 'Vela' }),
  r(TWO, '360 ONE Dynamic Term Fund-Reg(G)', 0.7, { asset: 'Debt', amc: '360', cat: 'Dynamic Bond' }),
  r(TWO, '360 ONE Flexicap Fund-Reg(G)', 0.3, { amc: '360', cat: 'Flexi Cap Fund' }),
];

const host = loadLegacyHost();
let review: Review;
let bytes: Uint8Array;
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;

before(() => {
  const w0 = nodeWiring();
  const w = { ...w0, loadBaseFile: (...a: Parameters<typeof w0.loadBaseFile>) => { const l = w0.loadBaseFile(...a); return isLoaded(l) ? matchLoaded(l, committedMatchContext()).loaded : l; } };
  bytes = bookBytes(host.XLSX, SCHEME_BOOK);
  review = reviewOf(w, { id: 'cr0024', bytes }).review;
});

/** The Single Scheme actual of the holdings of a scope (the scope's own total is the basis). */
function actualOf(hs: readonly Holding[]): IpsActual {
  const total = hs.filter(isIncluded).reduce((s, h) => s + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
  const inp = { holdings: hs, totals: { cmv: { kind: 'value', v: total } }, assets: { assets: [] }, liquidity: { lines: [] }, family: null, lookthroughs: null, cost: null } as unknown as IpsInput;
  return ipsActuals(inp).snScheme;
}
const of = (client: string): Holding[] => review.holdings.filter((h) => h.clientLabel === client);

describe('CR-0024: the Single Scheme row reads a scheme\'s total in scope (new dashboard)', () => {
  test('the book reads as hand-worked: 14 holdings, 10.0 Cr', () => {
    assert.equal(review.holdings.length, 15, 'the two rows of one scheme with two distributors stay two holdings');
    assert.ok(near(review.totals.cmv.kind === 'value' ? review.totals.cmv.v : NaN, 10));
  });

  test('Regular and Direct of one scheme are one line (the matched scheme, plan and option words dropped)', () => {
    const reg = review.holdings.find((h) => h.instrumentName === LC)!, dir = review.holdings.find((h) => h.instrumentName === LC_DIRECT)!;
    assert.equal(reg.instrument?.vendorKey, LC);
    assert.ok(dir.instrument?.vendorKey, 'the Direct plan is matched');
    const [kr, kd] = schemeLineKeys([reg, dir]);
    assert.ok(kr !== null && kr === kd, `${kr} ${kd}`);
  });

  test('one scheme on two rows and with two members, above the limit: 18.00%, three holdings added', () => {
    const a = actualOf(review.holdings);
    assert.ok(a.v !== null && near(a.v, 0.18), String(a.v));
    assert.ok(a.v !== null && a.line);
    if (a.v === null || !a.line) return;
    assert.equal(a.line.name, LC, 'named by its largest holding as written');
    assert.deepEqual(a.line.holdings.map((h) => [h.name, h.client, Number(h.cmv.toFixed(6))]), [[LC, ONE, 0.9], [LC, ONE, 0.4], [LC_DIRECT, TWO, 0.5]]);
    const row = buildIpsVM({ ...ipsActuals({ holdings: review.holdings, totals: review.totals, assets: review.assets, liquidity: review.liquidity, family: null, lookthroughs: null, cost: null }) }, BALANCED, 'regular').rows.find((x) => x.key === 'snScheme')!;
    assert.deepEqual([row.particulars, row.actual, row.status, row.state], [`Single Scheme exposure: ${LC} (3 holdings)`, '18.00%', '+8.00%', 'breach']);
    assert.equal(schemeEvidence(a)!.split('. ')[0], `Single Scheme exposure: ${LC}, 18.00% of the book, 3 holdings added together: ${LC} (${ONE}) 9.00%; ${LC} (${ONE}) 4.00%; ${LC_DIRECT} (${TWO}) 5.00%`);
  });

  test('two schemes of one house do not sum; a PMS strategy of two members sums; a share is on no line; unmatched spellings join only when they normalise alike', () => {
    const lines = ipsSchemeLines(review.holdings).map((l) => [l.name, Number(l.cmv.toFixed(6)), l.holdings.length]);
    assert.deepEqual(lines, [
      [LC, 1.8, 3], [PMS, 1.3, 2], [UNK, 1.5, 3], ['360 ONE Liquid Fund-Reg(G)', 0.8, 1], [MID, 1.2, 1],
      [UNK_B, 0.9, 1], ['360 ONE Dynamic Term Fund-Reg(G)', 0.7, 1], ['360 ONE Flexicap Fund-Reg(G)', 0.3, 1],
    ]);
    assert.ok(review.holdings.filter((h) => h.instrumentName === SHARE).every((h) => schemeIdOf(h) === null), 'a directly held share is no scheme');
    const unk = review.holdings.filter((h) => h.instrumentName === UNK || h.instrumentName === UNK_D || h.instrumentName === UNK_B);
    assert.ok(unk.every((h) => !h.instrument?.vendorKey), 'the invented fund is not identified');
    assert.ok(review.holdings.filter((h) => h.instrumentName === PMS).every((h) => h.instrument?.vendorKey === PMS), 'the PMS strategy is its record');
  });

  test('client scope: the total is within that client', () => {
    const one = actualOf(of(ONE)), two = actualOf(of(TWO));
    assert.ok(one.v !== null && near(one.v, 1.3 / 4.4) && one.line?.name === LC && one.line.holdings.length === 2, `client one ${one.v}`);
    assert.equal(pct(one.v!), '29.55%');
    assert.ok(two.v !== null && near(two.v, 1.2 / 5.6) && two.line?.name === MID && two.line.holdings.length === 1, `client two ${two.v}`);
    assert.equal(pct(two.v!), '21.43%');
  });

  test('an empty scope is a dash with its reason, as before', () => {
    const a = actualOf([]);
    assert.deepEqual([a.v, a.why], [null, 'the book has no market value']);
    assert.equal(schemeEvidence(a), null);
  });
});

/** A holding of the book with another name, and its vendor key replaced (undefined: not matched), for the joining rules. */
function as(name: string, from: string, vendorKey: string | undefined, id: string, cr = 0.1): Holding {
  const h = review.holdings.find((x) => x.instrumentName === from)!;
  const instrument = { ...h.instrument!, ...(vendorKey === undefined ? { vendorKey: undefined, resolution: { method: 'none' as const, confidence: 'unmatched' as const } } : { vendorKey }) };
  return { ...h, id: id as Holding['id'], instrumentName: name, instrument, cmv: { kind: 'value', v: cr } as Holding['cmv'] };
}

describe('CR-0024 round 2 (D254): one scheme split by the matcher, never a guess', () => {
  test('a matched holding and an unmatched spelling of the same scheme join (the names normalise alike)', () => {
    const k = schemeLineKeys([as(MID, MID, MID, 'h1'), as('Aditya Birla Sun Life Mid Cap Fund - Regular Plan - Growth', MID, undefined, 'h2')]);
    assert.ok(k[0] !== null && k[0] === k[1], JSON.stringify(k));
  });
  test('an unmatched spelling joins by the written name of a matched holding too', () => {
    const k = schemeLineKeys([as('ABSL Mid Cap Fund Regular Growth', MID, MID, 'h1'), as('ABSL Mid Cap Fund - Direct Plan', MID, undefined, 'h2')]);
    assert.ok(k[0] !== null && k[0] === k[1], JSON.stringify(k));
  });
  test('two unmatched spellings that normalise alike join; two that do not stay apart', () => {
    const k = schemeLineKeys([as('Vela Alpha Fund - Regular Growth', UNK, undefined, 'h1'), as('Vela Alpha Fund (IDCW) Direct', UNK, undefined, 'h2'), as('Vela Alpha Plus Fund', UNK, undefined, 'h3')]);
    assert.ok(k[0] !== null && k[0] === k[1] && k[2] !== k[0], JSON.stringify(k));
  });
  test('a different scheme of the same house stays apart, matched or not; an "ABSL" spelling is not guessed to be "Aditya Birla"', () => {
    const k = schemeLineKeys([as(LC, LC, LC, 'h1'), as(MID, MID, MID, 'h2'), as('Aditya Birla SL Midcap Fund-Reg(G)', LC, undefined, 'h3'), as('ABSL Midcap Fund', MID, undefined, 'h4')]);
    assert.ok(k[0] !== k[1] && k[2] === k[1] && k[3] !== k[1], JSON.stringify(k));
  });
  test('a name two matched schemes share joins neither, and the two are never joined', () => {
    const k = schemeLineKeys([as('Vela Twin Fund', LC, LC, 'h1'), as('Vela Twin Fund', MID, MID, 'h2'), as('Vela Twin Fund Regular', LC, undefined, 'h3')]);
    assert.ok(k[0] !== k[1] && k[2] !== k[0] && k[2] !== k[1], JSON.stringify(k));
  });
  test('a PMS strategy joins only on its exact record or exact name', () => {
    const k = schemeLineKeys([as(PMS, PMS, PMS, 'h1'), as(PMS, PMS, undefined, 'h2'), as('2Point2 Capital Long term Value', PMS, undefined, 'h3')]);
    assert.ok(k[0] === k[1] && k[2] !== k[0], JSON.stringify(k));
  });
  test('which products are schemes: funds yes; shares, bonds, deposits, REITs, InvITs, P2P lending no', () => {
    const p = (product: string, name = 'Vela Pooled Fund') => schemeIdOf({ ...as(name, UNK, undefined, 'p'), productLabel: product, product, instrument: { productClass: 'OTHER', nameKey: '', resolution: { method: 'none', confidence: 'unmatched' } } });
    assert.equal(p('GIFT City Fund')?.cls, 'FUND');
    assert.equal(p('Offshore Fund')?.cls, 'FUND');
    for (const prod of ['Fixed Deposit', 'REITs', 'InvITs', 'P2P Lending', 'Bonds', 'NCD', 'Unlisted Shares']) assert.equal(p(prod), null, prod);
    assert.equal(schemeIdOf(review.holdings.find((h) => h.instrumentName === SHARE)!), null);
  });
});

describe('CR-0024 round 2: a long scheme name stays on one line of a slide', () => {
  const p = { base: 'Single Scheme exposure', name: 'Nippon India Nifty AAA CPSE Bond Plus SDL - Apr 2027 Maturity 60:40 Index Fund(G)-Direct Plan', suffix: ' (3 holdings)' };
  test('the whole text when it fits; else cut after the last whole word that fits, the count kept', () => {
    assert.equal(fitParticulars(p, () => true), `Single Scheme exposure: ${p.name} (3 holdings)`);
    const t = fitParticulars(p, (x) => x.length <= 74);
    assert.equal(t, 'Single Scheme exposure: Nippon India Nifty AAA CPSE Bond... (3 holdings)');
    assert.ok(t.length <= 74);
  });
});

describe('CR-0024: the current page\'s getIPSData reads the same (the patched index.html)', () => {
  test('family: 18.00%, the same line, the same texts', () => {
    const included = review.holdings.filter(isIncluded);
    const { model } = legacyReview(host, bytes, included);
    const L = legacyIps(host, model, null);
    assert.ok(near(L.actuals.snScheme!, 0.18), String(L.actuals.snScheme));
    assert.ok(L.schemeParticulars && L.schemeEvidence, 'the page returns the row\'s texts');
    assert.equal(L.schemeParticulars!('Single Scheme exposure'), `Single Scheme exposure: ${LC} (3 holdings)`);
    assert.equal(L.schemeEvidence!(), schemeEvidence(actualOf(review.holdings)));
  });

  test('each client\'s model: the total within that client', () => {
    for (const [client, want, name] of [[ONE, 1.3 / 4.4, LC], [TWO, 1.2 / 5.6, MID]] as const) {
      const { model } = legacyReview(host, bytes, of(client));
      const L = legacyIps(host, model, null);
      assert.ok(near(L.actuals.snScheme!, want), `${client}: ${L.actuals.snScheme}`);
      assert.ok(L.schemeParticulars!('x').startsWith(`x: ${name}`), client);
      assert.equal(L.schemeEvidence!(), schemeEvidence(actualOf(of(client))), client);
    }
  });
});
