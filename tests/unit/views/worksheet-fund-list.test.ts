// covers: U-35 U-36 KI-013 KI-096
// The funds an analyst can add to the manual rebalancing plan (app/src/views/worksheet-fund-list.ts): the ticket's
// hand example on synthetic blocks, the held test per client (a Direct plan and its Regular twin are two entries), a
// later upload read without a reload, a typed name, the list fed to the real engine, and a sweep of the embedded data.
// Synthetic family and fund names only. The choices tested are the Moderator's decisions under the owner's delegation
// of 10 Dec 2026 (he can overturn them), not the owner's rulings: D73 (the sources), D75 and D82 (3) (a held fund keeps
// the existing holding's classification); the ticket check TC-15's amendments B1 to B4.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { ScenarioPlan, ScenarioRowId } from '../../../app/src/model/scenario.ts';
import {
  heldByClient, heldChoice, NOT_CLASSIFIED_REASON, typedChoice, worksheetFundList, type FundListEntry,
} from '../../../app/src/views/worksheet-fund-list.ts';
import { performanceSourcesFrom, packCodesByName, type MonitorUploads } from '../../../app/src/data/performance-sources.ts';
import { lookthroughSourcesFrom } from '../../../app/src/data/lookthrough-sources.ts';
import { readBlock, type BlockText } from '../../../app/src/data/refdata.ts';
import { applyScenario, NOT_CLASSIFIED, REASON } from '../../../app/src/engine/scenario.ts';
import { present } from '../../../app/src/engine/value.ts';
import { FILE_BLOCK_TEXT } from '../../helpers/node-wiring.ts';

// ---------- synthetic blocks (the ticket's hand example) ----------
const RULES = JSON.parse(FILE_BLOCK_TEXT('refdata-PRODUCT_CLASS_RULES')!) as unknown[];
function textOf(blocks: Record<string, unknown>): BlockText {
  const all: Record<string, unknown> = { PRODUCT_CLASS_RULES: RULES, ...blocks };
  return (id) => {
    const name = id.replace(/^refdata-/, '');
    return Object.hasOwn(all, name) ? JSON.stringify(all[name]) : null;
  };
}
const HAND = {
  MF_PERF: {
    'Alpha Flexi Cap Fund-Reg(G)': { type: 'equity', sheet: 'Flexi Cap Fund' },
    'NIFTY 500': { type: 'equity', bm: true },
    'Golf Global FoF-Reg(G)': { type: 'other', sheet: 'FoF Overseas' },
    'Bravo Liquid Fund(G)': { type: 'debt', sheet: 'Liquid Fund' },
  },
  MF_PERF_DIRECT: {
    'Bravo Liquid Fund-Direct(G)': { type: 'debt', sheet: 'Liquid Fund' },
    'NIFTY 500': { type: 'equity', bm: true },
  },
  PMS_PERF: { 'Kilo Capital - Value': { category: 'Multi Cap' } },
  EQUITY_ANALYTICS: { 'Alpha Flexi Cap Fund-Reg(G)': {}, 'Lima Focused Fund-Reg(G)': {}, 'NIFTY 500': {} },
};
const handText = textOf(HAND);
const NO_UPLOADS: MonitorUploads = { blocks: {}, dates: {} };

// ---------- the synthetic family ----------
const SRC = 'a'.repeat(64) as SourceFileId;
const P = { sources: [SRC], method: 'test' };
const A = 'cl_a' as ClientId;
const B = 'cl_b' as ClientId;
const CLIENTS = [{ id: A }, { id: B }];
const hid = (s: string): HoldingId => s as HoldingId;
const CR = 1_000_000_000;
function mk(id: string, name: string, key: string | null, client: ClientId, cr: number, over: Partial<Holding> = {}): Holding {
  return {
    id: hid(id), sourceId: SRC, rows: [], instrumentName: name,
    instrument: key === null ? null : { productClass: 'MF', vendorKey: key, nameKey: name.toLowerCase(), resolution: { method: 'name-match', confidence: 'exact' } },
    clientLabel: `Sample Client ${client.slice(3).toUpperCase()}`, clientId: client, distributorLabel: 'North',
    distributorId: 'di_north' as Holding['distributorId'], accountId: `ac_${client}` as Holding['accountId'],
    productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: 'Base File Category',
    assetLabel: 'Equity', assetClass: 'Equity', amcLabel: 'Sample AMC', liquidity: 'T+3', folios: ['F-1'], folioIds: [],
    purchaseDate: present(20000, 'date', P), units: present(100_000, 'units', P), invested: present(cr * 0.8, 'cr', P),
    cmv: present(cr, 'cr', P), fileGain: present(cr * 0.2, 'cr', P), xirr: present(10, 'pct', P), bmXirr: present(9, 'pct', P),
    holdingDays: present(400, 'days', P), mergeGaps: [], inclusion: { status: 'included' }, ...over,
  };
}
// h1: A holds Alpha (Regular). h2: B holds Bravo's DIRECT plan, which the matcher resolved to the Regular key (TC-15 B3).
// h3: A holds Bravo Regular, EXCLUDED (it makes nothing held). h4: B holds Kilo (PMS). h5: B, a name the matcher left unmatched.
const h1 = mk('h1', 'Alpha Flexi Cap Fund - Regular Plan - Growth', 'Alpha Flexi Cap Fund-Reg(G)', A, 4);
const h2 = mk('h2', 'Bravo Liquid Fund - Direct Plan - Growth', 'Bravo Liquid Fund(G)', B, 2, { assetClass: 'Debt', assetLabel: 'Debt', categoryLabel: 'Liquid (base file)' });
const h3 = mk('h3', 'Bravo Liquid Fund - Growth', 'Bravo Liquid Fund(G)', A, 1, { inclusion: { status: 'excluded', reason: 'zero-value' } as unknown as Holding['inclusion'] });
const h4 = mk('h4', 'Kilo Capital Value PMS', null, B, 3, { instrument: { productClass: 'PMS', vendorKey: 'Kilo Capital - Value', nameKey: 'kilo', resolution: { method: 'name-match', confidence: 'exact' } }, product: 'PMS', productLabel: 'PMS' });
const h5 = mk('h5', 'Unmatched Sample Fund', null, B, 1);
const FAMILY = [h1, h2, h3, h4, h5];

const handList = (holdings: readonly Holding[] = FAMILY, uploads = NO_UPLOADS): FundListEntry[] =>
  worksheetFundList(performanceSourcesFrom(uploads, handText), lookthroughSourcesFrom({}, handText), holdings);
const find = (list: readonly FundListEntry[], key: string): FundListEntry | undefined => list.find((e) => e.choice.key === key);
const view = (e: FundListEntry) => ({
  list: e.choice.list, name: e.choice.name, productClass: e.choice.productClass, assetClass: e.choice.assetClass,
  product: e.choice.product, category: e.choice.category, held: e.heldHoldingIds, notClassified: e.notClassified,
});

describe('the hand example (ticket, with TC-15 B2 and B3)', () => {
  const list = handList();
  test('entries, sorted by name, case ignored; the benchmark row absent from every table', () => {
    assert.deepEqual(list.map((e) => e.choice.key), [
      'Alpha Flexi Cap Fund-Reg(G)', 'Bravo Liquid Fund(G)', 'Bravo Liquid Fund-Direct(G)', 'Golf Global FoF-Reg(G)', 'Kilo Capital - Value', 'Lima Focused Fund-Reg(G)',
    ]);
    assert.equal(find(list, 'NIFTY 500'), undefined);
  });
  test('each entry, entry by entry', () => {
    assert.deepEqual(view(find(list, 'Alpha Flexi Cap Fund-Reg(G)')!), { list: 'MF_PERF', name: 'Alpha Flexi Cap Fund-Reg(G)', productClass: 'MF', assetClass: 'Equity', product: 'Mutual Funds', category: 'Flexi Cap Fund', held: [hid('h1')], notClassified: null });
    assert.deepEqual(view(find(list, 'Golf Global FoF-Reg(G)')!), { list: 'MF_PERF', name: 'Golf Global FoF-Reg(G)', productClass: 'MF', assetClass: null, product: 'Mutual Funds', category: 'FoF Overseas', held: [], notClassified: "the fund list gives the type 'other'" });
    assert.deepEqual(view(find(list, 'Kilo Capital - Value')!), { list: 'PMS_PERF', name: 'Kilo Capital - Value', productClass: 'PMS', assetClass: null, product: 'PMS', category: 'Multi Cap', held: [hid('h4')], notClassified: 'the PMS table gives a category, not an asset class' });
    // B2: a look-through-only name is never a mutual fund by guess; product null, the engine carries "Not classified".
    assert.deepEqual(view(find(list, 'Lima Focused Fund-Reg(G)')!), { list: 'EQUITY_ANALYTICS', name: 'Lima Focused Fund-Reg(G)', productClass: 'OTHER', assetClass: null, product: null, category: null, held: [], notClassified: 'listed only in a look-through table, which gives no asset class or product' });
  });
  test('B3: a Direct plan and its Regular twin are two entries; the Direct-plan holding marks the Direct one only', () => {
    const reg = find(list, 'Bravo Liquid Fund(G)')!;
    const dir = find(list, 'Bravo Liquid Fund-Direct(G)')!;
    assert.equal(dir.choice.list, 'MF_PERF_DIRECT');
    assert.deepEqual([reg.held, reg.heldHoldingIds], [false, []]); // h3 holds the Regular plan but is excluded
    assert.deepEqual([dir.held, dir.heldHoldingIds], [true, [hid('h2')]]);
  });
  test('held per client', () => {
    const alpha = find(list, 'Alpha Flexi Cap Fund-Reg(G)')!;
    assert.deepEqual(alpha.heldBy, [{ clientId: A, holdingIds: [hid('h1')] }]);
    assert.equal(heldByClient(alpha, A), true);
    assert.equal(heldByClient(alpha, B), false);
    assert.deepEqual(find(list, 'Bravo Liquid Fund-Direct(G)')!.heldBy, [{ clientId: B, holdingIds: [hid('h2')] }]);
  });
  test('an excluded holding makes nothing held; the class must agree (a PMS key is not an MF holding)', () => {
    const l = handList([h3, mk('x', 'Kilo as MF', 'Kilo Capital - Value', A, 1)]);
    assert.equal(l.some((e) => e.held), false);
  });
  test('held by AMFI code where the crosswalk gives one', () => {
    const byCode = mk('c1', 'Golf Global FoF Regular Growth', null, A, 1, { instrument: { productClass: 'MF', amfiCode: '900001', nameKey: 'golf', resolution: { method: 'amfi', confidence: 'exact' } } });
    const l = worksheetFundList(performanceSourcesFrom(NO_UPLOADS, handText), null, [byCode], { 'Golf Global FoF-Reg(G)': '900001' });
    assert.deepEqual(find(l, 'Golf Global FoF-Reg(G)')!.heldHoldingIds, [hid('c1')]);
    assert.equal(l.filter((e) => e.held).length, 1);
  });
  test('a Direct-plan holding with no Direct twin marks no entry', () => {
    const lone = mk('d1', 'Alpha Flexi Cap Fund - Direct Plan - Growth', 'Alpha Flexi Cap Fund-Reg(G)', A, 1);
    assert.equal(handList([lone]).some((e) => e.held), false);
  });
  test('first source wins: a key in MF_PERF and an analytics table is the MF_PERF entry, once', () => {
    assert.equal(list.filter((e) => e.choice.key === 'Alpha Flexi Cap Fund-Reg(G)').length, 1);
    assert.equal(find(list, 'Alpha Flexi Cap Fund-Reg(G)')!.choice.list, 'MF_PERF');
  });
  test('deterministic: the same inputs give the same list', () => {
    assert.deepEqual(handList(), handList());
  });
});

describe('Fix after V-135 (D92, the Moderator\'s decision under the owner\'s delegation of 10 Dec 2026; he can overturn it)', () => {
  const MIXED = 'the monitor sheet it is listed on holds funds of more than one asset class';
  const text = textOf({
    MF_PERF: {
      'November Nifty India Defence ETF FOF-Reg(G)': { type: 'debt', sheet: 'Debt Oriented' },
      'Oscar Retirement Fund-Pure Equity Plan-Reg(G)': { type: 'debt', sheet: 'Debt Oriented' },
      'Papa Liquid Fund-Reg(G)': { type: 'debt', sheet: 'Liquid' },
      'Quebec Midcap Fund-Reg(G)': { type: 'equity', sheet: 'Mid Cap Fund' },
      'Romeo New Sheet Fund-Reg(G)': { type: 'equity', sheet: 'A Sheet Not Reviewed' },
      'Sierra No Sheet Fund-Reg(G)': { type: 'hybrid' },
      'Tango Wrong Bucket Fund-Reg(G)': { type: 'debt', sheet: 'Mid Cap Fund' },
      'Bad Null': null, 'Bad Number': 7, 'Bad List': [1], '   ': { type: 'equity', sheet: 'Index' },
    },
    PMS_PERF: { 'Uniform Capital - No Category': {}, 'Victor Capital - Value': { category: 'Multi Cap' } },
  });
  const list = worksheetFundList(performanceSourcesFrom(NO_UPLOADS, text), null, []);
  const of = (k: string) => { const e = find(list, k)!; return [e.choice.assetClass, e.notClassified]; };
  test('(1) an equity fund of funds and a "Pure Equity" retirement plan of "Debt Oriented" are Not classified, never Debt', () => {
    assert.deepEqual(of('November Nifty India Defence ETF FOF-Reg(G)'), [null, MIXED]);
    assert.deepEqual(of('Oscar Retirement Fund-Pure Equity Plan-Reg(G)'), [null, MIXED]);
  });
  test('(1) a plain debt fund of a single-class debt sheet stays Debt; an equity sheet stays Equity', () => {
    assert.deepEqual(of('Papa Liquid Fund-Reg(G)'), ['Debt', null]);
    assert.deepEqual(of('Quebec Midcap Fund-Reg(G)'), ['Equity', null]);
  });
  test('(1) a sheet this list does not name, no sheet, or a sheet of another bucket: cannot be told, so mixed', () => {
    assert.deepEqual(of('Romeo New Sheet Fund-Reg(G)'), [null, MIXED]);
    assert.deepEqual(of('Sierra No Sheet Fund-Reg(G)'), [null, MIXED]);
    assert.deepEqual(of('Tango Wrong Bucket Fund-Reg(G)'), [null, MIXED]);
  });
  test('(3) a PMS record with no category: "the PMS table gives no asset class"', () => {
    assert.deepEqual(of('Uniform Capital - No Category'), [null, 'the PMS table gives no asset class']);
    assert.deepEqual(of('Victor Capital - Value'), [null, 'the PMS table gives a category, not an asset class']);
  });
  test('(4) a malformed vendor row (null, a number, a list, no usable name) is never offered', () => {
    for (const k of ['Bad Null', 'Bad Number', 'Bad List', '   ']) assert.equal(find(list, k), undefined, k);
    assert.equal(list.length, 9);
  });
});

describe('KI-013 and KI-096: a monitor uploaded later is read on the next call, without a reload', () => {
  test('an uploaded MF Monitor replaces MF_PERF: old-only names gone, new ones present, its benchmark rows absent', () => {
    const before = handList();
    assert.equal(find(before, 'Mike Midcap Fund-Reg(G)'), undefined);
    const up: MonitorUploads = { blocks: { MF_PERF: {
      'Alpha Flexi Cap Fund-Reg(G)': { type: 'equity', sheet: 'Flexi Cap Fund' },
      'Mike Midcap Fund-Reg(G)': { type: 'equity', sheet: 'Mid Cap Fund' },
      'NIFTY MIDCAP 150': { type: 'equity', bm: true },
    } as never }, dates: { MF_PERF: '30 Nov 2026' } };
    const after = handList(FAMILY, up);
    assert.deepEqual(view(find(after, 'Mike Midcap Fund-Reg(G)')!), { list: 'MF_PERF', name: 'Mike Midcap Fund-Reg(G)', productClass: 'MF', assetClass: 'Equity', product: 'Mutual Funds', category: 'Mid Cap Fund', held: [], notClassified: null });
    assert.equal(find(after, 'Golf Global FoF-Reg(G)'), undefined);
    assert.equal(find(after, 'NIFTY MIDCAP 150'), undefined);
    // the call before the upload is unchanged (no shared cache)
    assert.equal(find(handList(), 'Mike Midcap Fund-Reg(G)'), undefined);
  });
});

describe('a typed name', () => {
  const list = handList();
  test('empty gives null (the engine says "name the fund")', () => {
    assert.equal(typedChoice('   ', list), null);
    assert.equal(REASON.nameFund, 'name the fund');
  });
  test('a text equal to a listed key is that entry', () => {
    const r = typedChoice('  Kilo  Capital - Value ', list);
    assert.equal(r?.kind, 'listed');
    assert.equal(r?.kind === 'listed' && r.entry.choice.key, 'Kilo Capital - Value');
  });
  test('a near key (case differs) is carried as entered, no data, never matched', () => {
    assert.deepEqual(typedChoice('alpha flexi cap fund-reg(g)', list), { kind: 'typed', choice: { kind: 'typed', name: 'alpha flexi cap fund-reg(g)' }, notClassified: 'typed by the analyst; no data' });
    assert.deepEqual(typedChoice('Zulu  New Fund', list), { kind: 'typed', choice: { kind: 'typed', name: 'Zulu New Fund' }, notClassified: NOT_CLASSIFIED_REASON.typed });
  });
});

describe('the list feeds the real engine (engine/scenario.ts, unchanged)', () => {
  const list = handList();
  const plan = (fund: ReturnType<typeof heldChoice>, client: ClientId, paise: number): ScenarioPlan => ({
    rows: [{ id: 'r1' as ScenarioRowId, action: 'New Addition', fund, client, add: { basis: 'amount', paise }, rationale: '' }],
    keepUnallocatedAsCash: false,
  });
  test('a New Addition of a listed entry: a new holding with what the list brings (hand-worked)', () => {
    // Family value (included): h1 4 + h2 2 + h4 3 + h5 1 = 10 Cr; B adds 0.50 Cr of Golf (not held).
    const golf = find(list, 'Golf Global FoF-Reg(G)')!;
    const out = applyScenario(plan(heldChoice(golf), B, 0.5 * CR), FAMILY, CLIENTS);
    assert.equal(out.kind, 'applied');
    if (out.kind !== 'applied') return;
    assert.deepEqual(out.totals, { portfolio: 10 * CR, portfolioAfter: 10.5 * CR, released: 0, deployed: 0.5 * CR, unallocated: -0.5 * CR, keptAsCash: 0, freshMoney: 0.5 * CR, rowsMovingMoney: 1 });
    const added = out.after[out.after.length - 1]!;
    assert.deepEqual(
      [added.instrumentName, added.clientId, added.product, added.categoryLabel, added.assetClass, added.distributorLabel, added.instrument?.vendorKey, added.cmv.kind === 'value' && added.cmv.v],
      ['Golf Global FoF-Reg(G)', B, 'Mutual Funds', 'FoF Overseas', null, null, 'Golf Global FoF-Reg(G)', 0.5],
    );
    // a look-through-only entry: product "Not classified", never "Mutual Funds"
    const lima = applyScenario(plan(heldChoice(find(list, 'Lima Focused Fund-Reg(G)')!), A, 1 * CR), FAMILY, CLIENTS);
    assert.equal(lima.kind === 'applied' && lima.after[lima.after.length - 1]!.product, NOT_CLASSIFIED);
  });
  test('a New Addition of a held entry: the existing holding\'s classification (D75, D82 (3)); its holder goes to Top-Up', () => {
    const dir = find(list, 'Bravo Liquid Fund-Direct(G)')!;
    const out = applyScenario(plan(heldChoice(dir), A, 1 * CR), FAMILY, CLIENTS);
    assert.equal(out.kind, 'applied');
    if (out.kind !== 'applied') return;
    const added = out.after[out.after.length - 1]!;
    assert.deepEqual(
      [added.instrumentName, added.clientId, added.categoryLabel, added.assetClass, added.distributorLabel, added.cmv.kind === 'value' && added.cmv.v, added.invested.kind === 'value' && added.invested.v],
      ['Bravo Liquid Fund - Direct Plan - Growth', A, 'Liquid (base file)', 'Debt', null, 1, 1],
    );
    assert.deepEqual(out.totals.deployed, 1 * CR);
    const again = applyScenario(plan(heldChoice(dir), B, 1 * CR), FAMILY, CLIENTS);
    assert.deepEqual(again, { kind: 'refused', refusals: [{ rowId: 'r1', row: 1, reason: REASON.alreadyHolds }] });
  });
  test('GAP CLOSED (W-136, D94 (1), the Moderator\'s decision under the owner\'s delegation of 10 Dec 2026): the Regular twin of a held Direct plan, handed as listed', () => {
    // Was EXPECTED GAP (W-131): the engine found a listed fund by vendorKey alone. Now (engine/scenario.ts holdsListedFund)
    // only an INCLUDED holding of the same plan holds it: B (Direct plan h2 on the Regular key) gets a new Regular holding
    // named as the list; A's new holding is named as the list, not as h2; A's EXCLUDED h3 no longer counts as held.
    const reg = find(list, 'Bravo Liquid Fund(G)')!;
    assert.equal(reg.held, false);
    const named = (o: ReturnType<typeof applyScenario>): unknown => (o.kind === 'applied' ? [o.after[o.after.length - 1]!.instrumentName, o.after[o.after.length - 1]!.cmv] : o);
    const forB = applyScenario(plan(heldChoice(reg), B, CR), FAMILY, CLIENTS);
    assert.equal(forB.kind === 'applied' && forB.after[forB.after.length - 1]!.instrumentName, 'Bravo Liquid Fund(G)');
    assert.equal(forB.kind === 'applied' && forB.after.find((h) => h.id === h2.id), h2, 'the Direct holding unchanged');
    const noH3 = FAMILY.filter((h) => h !== h3);
    const forA = applyScenario(plan(heldChoice(reg), A, CR), noH3, CLIENTS);
    assert.equal(forA.kind === 'applied' && forA.after[forA.after.length - 1]!.instrumentName, 'Bravo Liquid Fund(G)');
    const withH3 = applyScenario(plan(heldChoice(reg), A, CR), FAMILY, CLIENTS);
    assert.equal(withH3.kind, 'applied', JSON.stringify(named(withH3)));
    assert.equal(withH3.kind === 'applied' && withH3.after.find((h) => h.id === h3.id), h3, 'the excluded holding stays as it is');
  });
});

describe('the embedded data (data/refdata, the committed blocks)', () => {
  const perf = performanceSourcesFrom(NO_UPLOADS, FILE_BLOCK_TEXT);
  const lt = lookthroughSourcesFrom({}, FILE_BLOCK_TEXT);
  const list = worksheetFundList(perf, lt, []);
  const count = (f: (e: FundListEntry) => boolean): number => list.filter(f).length;
  // Counts of the committed data (MF and SIF 15 Dec, PMS and AIF 30 Nov 2026), each counted from the data files by a separate script: one entry per key
  // in the order MF_PERF, MF_PERF_DIRECT, SIF, PMS, AIF, then the analytics keys not met before, benchmark rows left out.
  // October 2026 gave 4,706 entries (2,116 / 1,739 / 30 / 721 / 12 / 51 / 32 / 5), 51 benchmark rows of 28 keys,
  // type 'other' 392, look-through only 88, "Debt Oriented" 238, not classified 1,481. 30 Nov 2026 gave 4,732 entries
  // (2,136 / 1,750 / 41 / 721 / 12 / 39 / 32 / 1), 49 benchmark rows of 27 keys; since then 15 new Regular and 12 new Direct
  // names, 4 and 3 gone (one of the 3 a benchmark row), 4 PMS and 6 AIF entries more, and one look-through name now listed.
  test('B1: 4,763 entries; 48 benchmark rows (27 distinct keys) never offered', () => {
    assert.equal(list.length, 4763);
    const bm = new Set<string>();
    let rows = 0;
    for (const n of ['MF_PERF', 'MF_PERF_DIRECT'] as const) {
      for (const [k, v] of Object.entries(readBlock(n, FILE_BLOCK_TEXT) ?? {})) if ((v as { bm?: unknown }).bm === true) { rows++; bm.add(k); }
    }
    assert.deepEqual([rows, bm.size], [48, 27]);
    assert.equal(count((e) => bm.has(e.choice.key)), 0);
  });
  test('by source: 2,147 / 1,761 / 41 / 725 / 18 / 39 / 31 / 1', () => {
    const by = (l: string): number => count((e) => e.choice.list === l);
    assert.deepEqual(['MF_PERF', 'MF_PERF_DIRECT', 'SIF_PERF', 'PMS_PERF', 'AIF_PERF', 'EQUITY_ANALYTICS', 'HYBRID_ANALYTICS', 'DEBT_ANALYTICS'].map(by), [2147, 1761, 41, 725, 18, 39, 31, 1]);
  });
  test('never a guess: an asset class only where the record\'s type reads one; every other entry gives its reason', () => {
    assert.equal(count((e) => e.notClassified === null && e.choice.assetClass === null), 0);
    assert.equal(count((e) => e.notClassified !== null && e.choice.assetClass !== null), 0);
    assert.equal(count((e) => ['SIF_PERF', 'PMS_PERF', 'AIF_PERF'].includes(e.choice.list) && e.choice.assetClass !== null), 0);
    for (const e of list) {
      if (e.choice.assetClass === null) continue;
      assert.ok(e.choice.list === 'MF_PERF' || e.choice.list === 'MF_PERF_DIRECT', e.choice.key);
      const rec = (readBlock(e.choice.list, FILE_BLOCK_TEXT) as Record<string, { type?: string }>)[e.choice.key]!;
      assert.equal(e.choice.assetClass.toLowerCase(), String(rec.type).toLowerCase(), e.choice.key);
    }
    // the counts of each kind of "Not classified" (B2: no look-through-only name is a mutual fund)
    const reasons = new Map<string, number>();
    for (const e of list) if (e.notClassified !== null) reasons.set(e.notClassified, (reasons.get(e.notClassified) ?? 0) + 1);
    assert.deepEqual(Object.fromEntries([...reasons].sort()), {
      'listed only in a look-through table, which gives no asset class or product': 71,
      'the AIF table gives a category, not an asset class': 18,
      'the PMS table gives a category, not an asset class': 530,
      'the PMS table gives no asset class': 195,
      'the SIF table gives a category, not an asset class': 41,
      "the fund list gives the type 'other'": 397,
      'the monitor sheet it is listed on holds funds of more than one asset class': 241,
    });
    // D92 (1): no entry of the mixed sheet "Debt Oriented" has an asset class; every classified entry's sheet is single-class
    assert.equal(count((e) => e.choice.category === 'Debt Oriented' && e.choice.assetClass !== null), 0);
    assert.equal(count((e) => e.choice.category === 'Debt Oriented'), 241);
    assert.equal(count((e) => e.choice.assetClass !== null), 4763 - 1493);
    assert.equal(count((e) => ['EQUITY_ANALYTICS', 'HYBRID_ANALYTICS', 'DEBT_ANALYTICS'].includes(e.choice.list) && (e.choice.productClass === 'MF' || e.choice.product !== null)), 0);
  });
  test('with the embedded AMFI codes given, the list is the same 4,763 entries', () => {
    const codes = packCodesByName(FILE_BLOCK_TEXT).codesByName;
    const l = worksheetFundList(perf, lt, [], codes);
    assert.equal(l.length, 4763);
  });
});
