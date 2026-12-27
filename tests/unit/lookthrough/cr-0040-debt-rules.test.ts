// covers: A-21 KI-129 KI-576
// CR-0040 on the new dashboard, known answers worked by hand on made-up schemes: the credit rating mix, the issuer rows with the
// bonds held directly, and one company as one stock. tests/parity/debt-issuers.parity.test.ts holds the same rules equal to the
// current page.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDebt, NOT_ISSUERS, NOT_RATINGS, REST_ISSUERS } from '../../../app/src/engine/lookthrough/debt.ts';
import { computeEquity } from '../../../app/src/engine/lookthrough/equity.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { bondIssuer, notAnIssuer } from '../../../app/src/engine/lookthrough/issuer-lines.ts';
import { companyIdentity, partlyPaidOf } from '../../../app/src/engine/lookthrough/company.ts';
import { lookthroughOf, type LookthroughContext } from '../../../app/src/engine/lookthrough/provider.ts';
import { present } from '../../../app/src/engine/value.ts';
import type { LookthroughSeries } from '../../../app/src/model/lookthrough.ts';
import { bookHoldings, bookRow, committedLookthroughContext, committedRatingMap } from '../../helpers/lookthrough.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

const xlsx = loadSheetJS();
const CR = 1e7;
const base = committedLookthroughContext();
const debtKey = Object.keys(base.sources.DEBT_ANALYTICS!)[0]!, equityKey = Object.keys(base.sources.EQUITY_ANALYTICS!)[0]!;
/** The committed reference with one debt scheme and one equity scheme given made-up records. */
const ctx = (debt: unknown, equity: unknown = base.sources.EQUITY_ANALYTICS![equityKey]): LookthroughContext => ({ ...base, sources: { ...base.sources,
  DEBT_ANALYTICS: { ...base.sources.DEBT_ANALYTICS, [debtKey]: debt }, EQUITY_ANALYTICS: { ...base.sources.EQUITY_ANALYTICS, [equityKey]: equity } } as LookthroughContext['sources'] });
const items = (rows: Array<[name: string, asset: string, product: string, cr: number]>, c: LookthroughContext) => {
  const hs = bookHoldings(xlsx, rows.map(([name, asset, product, cr], i) => bookRow({ name, asset, product, mv: cr * CR, folio: `F${i}` })));
  return itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, c)] as const)));
};
const pct = (s: LookthroughSeries): Record<string, number> => Object.fromEntries(s.lines.map((l) => [l.label, l.pct.kind === 'value' ? Math.round(l.pct.v * 1e6) / 1e6 : NaN]));
const v = (x: { kind: string }): number => (x as unknown as { v: number }).v;

const RECORD = { sector: { Finance: 100 }, rating: { AAA: 50, 'AA+': 10, Derivatives: 25, 'Mutual Fund Units': 10, 'ADR/GDR': 5 },
  issuer: { 'Omega Finance Ltd.': 40, 'Tri-Party Repo (TREPS)': 30, 'Treasury Bills': 10, 'Nippon India Silver ETF': 5, 'Government of India': 10 } };

describe('CR-0040 item 1: the credit rating mix', () => {
  const d = computeDebt(items([[debtKey, 'Debt', 'Mutual Fund', 10]], ctx(RECORD)), committedRatingMap(), base.sources.MF_PERF);
  test('the labels the map places outside the credit ratings are one line, "Non-credit items", in the ratings and in the groups', () => {
    assert.deepEqual(pct(d.ratings), { AAA: 50, 'AA+': 10, 'Non-credit items': 40 });
    assert.equal(d.ratings.lines.find((l) => l.label === NOT_RATINGS)!.kind, 'not-itemised', 'no credit rating, so no component');
    assert.deepEqual(pct(d.ratingGroups), { 'AAA/A1+': 50, 'AA+': 10, [NOT_RATINGS]: 40 });
  });
  test('V-234 F6: a line that would print as 0.00 joins "Other ratings under 2%"; the full detail keeps it, and the whole adds to 100', () => {
    const s = computeDebt(items([[debtKey, 'Debt', 'Mutual Fund', 10]], ctx({ ...RECORD, rating: { AAA: 98.996, 'AA+': 1, Derivatives: 0.004 } })), committedRatingMap(), base.sources.MF_PERF).ratings;
    assert.deepEqual(s.shown.map((l) => [l.label, Math.round(v(l.pct) * 1e6) / 1e6]), [['AAA', 98.996], ['Other ratings under 2%', 1.004]]);
    assert.deepEqual(pct(s), { AAA: 98.996, 'AA+': 1, [NOT_RATINGS]: 0.004 });
  });
});

describe('CR-0040 item 5: the lines that are no issuer', () => {
  test('stand beside the issuers with their share, and the whole adds to 100', () => {
    const d = computeDebt(items([[debtKey, 'Debt', 'Mutual Fund', 10]], ctx(RECORD)), committedRatingMap(), base.sources.MF_PERF);
    assert.deepEqual(d.issuers.lines.map((l) => [l.label, l.kind, v(l.pct)]), [['Omega Finance Ltd.', 'component', 40], ['Government of India', 'component', 10],
      [NOT_ISSUERS, 'not-itemised', 45], [REST_ISSUERS, 'not-itemised', 5]]);
    assert.deepEqual(d.notIssuers.lines.filter((l) => l.kind === 'component').map((l) => [l.label, v(l.pct)]), [['Tri-Party Repo (TREPS)', 30], ['Treasury Bills', 10], ['Nippon India Silver ETF', 5]]);
  });
  test('each line by the rating map\'s label it stands for; an issuer, a trust, a REIT and the Government of India stay', () => {
    const at = (s: string) => notAnIssuer(s)?.mapLabel ?? null;
    assert.deepEqual(['Net Current Asset', 'Reverse Repo', 'Clearing Corporation of India Ltd.', 'Call Money', 'Treasury Bills', 'Gold 995', 'Silver Mini', 'Other Derivaties', 'HDFC Nifty 50 ETF', 'Any Liquid Fund(G)-Direct Plan'].map(at),
      ['Cash & Equivalent', 'Cash & Equivalent', 'Cash & Equivalent', 'Cash & Equivalent', 'SOV', 'Gold', 'Silver', 'Derivatives', 'Mutual Fund Units', 'Mutual Fund Units']);
    for (const s of ['Government of India', 'HDFC Bank Ltd.', 'GoldMan Sachs (India) Finance Pvt Ltd', 'Embassy Office Parks REIT', 'Corporate Debt Market Development Fund', 'Tamil Nadu SDL', 'India Universal Trust AL2']) assert.equal(at(s), null, s);
  });
});

describe('CR-0040 item 4: a bond held directly enters the issuer rows', () => {
  test('its issuer is read from its name', () => {
    for (const [name, issuer] of [['Omega Finance NCD 2029', 'Omega Finance'], ['8.80% Omega Finance NCD 2029', 'Omega Finance'], ['Omega Finance Limited 8.37% NCD 2028', 'Omega Finance Limited'],
      ['Sigma Bank 7.79% Perp Bond', 'Sigma Bank'], ['7.13% GOI 2033', 'Government of India'], ['7.12% Maharashtra SDL 2034', 'Maharashtra SDL'], ['Omega Finance Ltd. Secured Redeemable Non-Convertible Debentures 2031', 'Omega Finance Ltd.'], ['NCD 2029', 'NCD 2029']] as const) assert.equal(bondIssuer(name), issuer, name);
  });
  test('known answer: 10 Cr in a scheme with 40% of it in Omega Finance and a 6 Cr bond of the same issuer: 10 of 16 Cr', () => {
    const d = computeDebt(items([[debtKey, 'Debt', 'Mutual Fund', 10], ['9.10% Omega Finance NCD 2029', 'Debt', 'Bonds', 6]], ctx(RECORD)), committedRatingMap(), base.sources.MF_PERF);
    const omega = d.issuers.lines[0]!;
    assert.deepEqual([omega.label, v(omega.cr), v(omega.pct)], ['Omega Finance Ltd.', 10, 62.5]);
    assert.deepEqual([v(d.exposure), v(d.issuerBase.exposure), v(d.issuerBase.directBonds.cr)], [10, 16, 6]);
    assert.equal(pct(d.ratings).AAA, 50, 'no rating is on file for the bond: the rating mix keeps its base');
    assert.ok(Math.abs(d.issuers.lines.reduce((t, l) => t + v(l.pct), 0) - 100) < 1e-9);
  });
  test('two bonds of one new issuer are one row; a bond alone has a row without any debt fund', () => {
    const d = computeDebt(items([['Kappa Power NCD 2029', 'Debt', 'NCD', 1], ['Kappa Power Ltd. NCD 2031', 'Debt', 'Bonds', 3]], ctx(RECORD)), committedRatingMap(), base.sources.MF_PERF);
    assert.deepEqual(pct(d.issuers), { 'Kappa Power': 100 });
  });
});

describe('CR-0040 item 6: a company\'s ordinary and partly paid shares are one stock', () => {
  test('the company of a partly paid line; any other line is none', () => {
    for (const [s, want] of [['Omega Steel Ltd. - (Partly Paid up Equity Shares (Rights Issue))', 'Omega Steel Ltd.'], ['Omega Steel Ltd- Partly Paid-up Equity Shares (Rights Issue).', 'Omega Steel Ltd.'], ['Omega Steel Ltd. - (OMEGASTLPP)', 'Omega Steel Ltd.'], ['Omega Steel Limited Partly Paid-up Equity Shares', 'Omega Steel Limited'],
      ['Uniparts India Ltd.', null], ['Tata Motors Ltd. - DVR Ordinary', null], ['Copart Inc', null], ['Partly Paid Shares', null]] as const) assert.equal(partlyPaidOf(s), want, s);
    assert.equal(companyIdentity('Bharti Airtel Ltd. - (Partly Paid up Equity Shares (Rights Issue))', base.stocks).key, companyIdentity('Bharti Airtel Ltd.', base.stocks).key);
  });
  test('one position and one company in a fund that holds both, at the sum of the two weights', () => {
    const rec = { mcap: { 'Large Cap': 100 }, sector: { Telecom: 100 }, stocks: [['Bharti Airtel Ltd.', 60, 'Large Cap'], ['Infosys Ltd.', 30, 'Large Cap'], ['Bharti Airtel Ltd. - (Partly Paid up Equity Shares (Rights Issue))', 10, 'Large Cap']] };
    const e = computeEquity(items([[equityKey, 'Equity', 'Mutual Fund', 10]], ctx(RECORD, rec)), present(10, 'cr', { sources: [], method: 'test' }));
    assert.deepEqual(pct(e.companies), { 'Bharti Airtel Ltd.': 70, 'Infosys Ltd.': 30 });
    assert.deepEqual([v(e.positions.unique), v(e.positions.total)], [2, 2]);
  });
});
