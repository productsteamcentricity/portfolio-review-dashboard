// The books both dashboards are given (W-184). Synthetic only: the fund names are public scheme names of data/refdata, every
// client, folio, distributor, amount, date and return is invented.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { REPO, loadSheetJS } from '../helpers/sheetjs.ts';
import { buildVariants, bookBytes, bookFromSample, loadLegacyHost, type BookRow } from '../fixtures/make-books.ts';
import { BENCH_HEADER, FUND_HEADER, fundRow, serial, toWorkbook, type Cell } from '../fixtures/make-irr-files.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import type { BookInput, PlanRow } from './both-live.ts';

const require = createRequire(import.meta.url);
const bytesOf = (b: Uint8Array): Uint8Array => new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
const day = (text: string, y: number, m: number, d: number) => ({ text, day: ymdToDay(y, m, d)! as number });
const SEP = day('30 Sep 2026', 2026, 9, 30);
const NOV = day('30 Nov 2026', 2026, 11, 30);

/** The plan of the sample family: an Exit to two held funds and a Partial Rebalance to one. */
export const SAMPLE_PLAN: readonly PlanRow[] = [
  { fund: '360 ONE Multi Asset Allocation Fund-Reg(G)', client: 'Sample Client A', action: 'Exit', pct: 100, to: [{ fund: '360 ONE Flexicap Fund-Reg(G)', pct: 60 }, { fund: '360 ONE Dynamic Term Fund-Reg(G)', pct: 40 }] },
  { fund: 'Aditya Birla SL Small Cap Fund(G)', client: 'Sample Client B', action: 'Partial Rebalance', pct: 25, to: [{ fund: '360 ONE Liquid Fund-Reg(G)', pct: 100 }] },
];
const REAL_PLAN: readonly PlanRow[] = [
  { fund: 'HDFC Balanced Advantage Fund(G)', client: 'Sample Client A', action: 'Exit', pct: 100, to: [{ fund: 'HDFC Flexi Cap Fund(G)', pct: 50 }, { fund: 'ICICI Pru Corp Bond Fund(G)', pct: 50 }] },
  { fund: 'Nippon India Small Cap Fund(G)', client: 'Sample Client B', action: 'Partial Rebalance', pct: 40, to: [{ fund: 'Axis Liquid Fund-Reg(G)', pct: 100 }] },
];

/** name, asset, category, product: the fund's own name in data/refdata (checked below), its category as a base file writes it. */
const REAL: ReadonlyArray<readonly [RegExp, string, string, string]> = [
  [/^HDFC Flexi Cap Fund\(G\)$/, 'Equity', 'Flexi Cap Fund', 'MF'], [/^Parag Parikh Flexi Cap Fund-Reg\(G\)$/, 'Equity', 'Flexi Cap Fund', 'MF'],
  [/^ICICI Pru (Large Cap|Bluechip) Fund\(G\)$/, 'Equity', 'Large Cap Fund', 'MF'], [/^SBI Large Cap Fund-Reg\(G\)$/, 'Equity', 'Large Cap Fund', 'MF'],
  [/^HDFC Mid Cap( Opportunities)? Fund(-Reg)?\(G\)$/, 'Equity', 'Mid Cap Fund', 'MF'], [/^Axis Midcap Fund-Reg\(G\)$/, 'Equity', 'Mid Cap Fund', 'MF'],
  [/^Nippon India Small Cap Fund\(G\)$/, 'Equity', 'Small cap Fund', 'MF'], [/^Axis Small Cap Fund-Reg\(G\)$/, 'Equity', 'Small cap Fund', 'MF'],
  [/^Axis Multicap Fund-Reg\(G\)$/, 'Equity', 'Multi Cap Fund', 'MF'], [/^Mirae Asset Large & Midcap Fund-Reg\(G\)$/, 'Equity', 'Large & Mid Cap', 'MF'],
  [/^ICICI Pru Value Fund\(G\)$/, 'Equity', 'Value Fund', 'MF'], [/^SBI Contra Fund-Reg\(G\)$/, 'Equity', 'Contra', 'MF'],
  [/^HDFC ELSS-Tax Saver Fund\(G\)$/, 'Equity', 'Equity Linked Savings Scheme', 'MF'], [/^SBI Focused Fund-Reg\(G\)$/, 'Equity', 'Focused Fund', 'MF'],
  [/^HDFC Infrastructure Fund\(G\)$/, 'Equity', 'Sector', 'MF'], [/^Axis Business Cycles Fund-Reg\(G\)$/, 'Equity', 'Thematic Fund', 'MF'],
  [/^UTI Nifty 50 Index Fund-Reg\(G\)$/, 'Equity', 'Index', 'MF'], [/^ICICI Pru US Bluechip Equity Fund\(G\)$/, 'Equity', 'Global', 'MF'],
  [/^HDFC Balanced Advantage Fund\(G\)$/, 'Hybrid', 'Balanced Advantage', 'MF'], [/^ICICI Pru Multi Asset Allocation Fund\(G\)$|^ICICI Pru Multi-Asset Fund\(G\)$/, 'Hybrid', 'Multi Asset Allocation', 'MF'],
  [/^Kotak Arbitrage Fund\(G\)$/, 'Hybrid', 'Arbitrage Fund', 'MF'], [/^SBI Equity Savings Fund-Reg\(G\)$/, 'Hybrid', 'Equity Savings', 'MF'], [/^Axis Aggressive Hybrid Fund-Reg\(G\)$/, 'Hybrid', 'Aggressive Hybrid Fund', 'MF'],
  [/^Axis Liquid Fund-Reg\(G\)$/, 'Debt', 'Liquid', 'MF'], [/^ICICI Pru Corp Bond Fund\(G\)$/, 'Debt', 'Corporate Bond', 'MF'], [/^SBI Short Term Fund-Reg\(G\)$|^Axis Short Term Fund-Reg\(G\)$/, 'Debt', 'Short Duration', 'MF'],
  [/^Axis Gilt Fund-Reg\(G\)$/, 'Debt', 'Short & Mid Term', 'MF'], [/^Axis Dynamic Term Fund-Reg\(G\)$/, 'Debt', 'Dynamic Bond', 'MF'], [/^SBI Banking and PSU Debt Fund-Reg\(G\)$/, 'Debt', 'Banking and PSU Fund', 'MF'],
  [/^Axis Credit Risk Fund-Reg\(G\)$/, 'Debt', 'Credit Risk Fund', 'MF'],
  [/^HDFC Gold ETF FoF\(G\)$/, 'Commodity', 'Gold', 'MF'], [/^ICICI Pru Silver ETF$/, 'Commodity', 'Silver', 'ETF'], [/^HDFC Gold ETF$/, 'Commodity', 'Gold', 'ETF'], [/^Kotak Nifty 1D Rate Liquid ETF$/, 'Debt', 'Debt', 'ETF'],
  [/^2Point2 Capital - Long term Value$/, 'Equity', 'Mid & Small Cap', 'PMS'], [/^360 One - Multicap PMS$/, 'Equity', 'Multi Cap', 'PMS'],
  [/^Alchemy Leaders of Tomorrow$/, 'Equity', 'Listed AIF', 'AIF'], [/^Carnelian Bharat Amritkaal Fund$/, 'Equity', 'Listed AIF', 'AIF'],
  [/^Altiva Hybrid Long-Short Fund-Reg\(G\)$/, 'Hybrid', 'Hybrid Long-Short Fund', 'SIF'], [/^Infinity Equity Long-Short Fund-Reg\(G\)$/, 'Equity', 'Equity Long Short Fund', 'SIF'],
];
const SHARES = [['ABB India Ltd.', 'Large Cap'], ['Infosys Ltd.', 'Large Cap'], ['HDFC Bank Ltd.', 'Large Cap'], ['The Federal Bank Ltd.', 'Mid Cap']] as const;
const BLOCK: Readonly<Record<string, string>> = { MF: 'MF_PERF', ETF: 'MF_PERF', PMS: 'PMS_PERF', AIF: 'AIF_PERF', SIF: 'SIF_PERF' };
const PRODUCT: Readonly<Record<string, string>> = { MF: 'Mutual Funds', ETF: 'ETF', PMS: 'PMS', AIF: 'AIF', SIF: 'SIF' };
const AMC: ReadonlyArray<readonly [RegExp, string]> = [[/^HDFC/, 'HDFC'], [/^Parag/, 'PPFAS'], [/^ICICI/, 'ICICI Prudential'], [/^SBI/, 'SBI'], [/^Kotak/, 'Kotak Mahindra'], [/^Axis/, 'Axis'], [/^Nippon/, 'Nippon India'], [/^Mirae/, 'Mirae Asset'], [/^UTI/, 'UTI']];

/** The names that data/refdata does not carry (a monthly refresh can rename a scheme): the test reports them. */
export const missingNames: string[] = [];

/** 40 or more real scheme names over every class, with invented money. The base file's XIRRs are not those of the flows. */
export function realNamesBook(): BookRow[] {
  const keys = (n: string): string[] => Object.keys(JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', `${n}.json`), 'utf8')) as object);
  const cache = new Map<string, string[]>();
  const out: BookRow[] = [];
  const push = (name: string, asset: string, cat: string, product: string): void => {
    const i = out.length;
    const invested = (12 + ((i * 37) % 61)) * 100000 + (i * 1237) % 900;
    const growth = 0.92 + ((i * 29) % 83) / 100;
    const y = 2019 + (i * 3) % 8;
    const purchase = [y, 1 + (i * 5) % 9, 3 + (i * 7) % 24] as const;
    const days = ymdToDay(2026, 11, 30)! - ymdToDay(...purchase)!;
    out.push({
      client: ['Sample Client A', 'Sample Client B', 'Sample Client C'][name === 'HDFC Flexi Cap Fund(G)' || name === 'ICICI Pru Corp Bond Fund(G)' || name === 'HDFC Balanced Advantage Fund(G)' ? 0 : name === 'Nippon India Small Cap Fund(G)' || name === 'Axis Liquid Fund-Reg(G)' ? 1 : i % 3]!,
      name, asset, cat, product, folio: `SYN-${4001 + i}`, amc: AMC.find(([re]) => re.test(name))?.[1] ?? (product === 'Direct Equity' ? '' : name.split(' ')[0]!),
      dist: i % 4 === 0 ? 'Other Distributor' : 'Centricity', units: product === 'PMS' || product === 'AIF' ? null : Math.round(invested * growth / (20 + i)) ,
      invested, mv: Math.round(invested * growth), xirr: Math.round(((i * 41) % 2600) - 400) / 100, bmxirr: Math.round(600 + (i * 53) % 900) / 100, days, purchase,
    });
  };
  for (const [re, asset, cat, kind] of REAL) {
    const b = BLOCK[kind]!;
    if (!cache.has(b)) cache.set(b, keys(b));
    const name = cache.get(b)!.find((k) => re.test(k));
    if (name === undefined) { missingNames.push(String(re)); continue; }
    push(name, asset, cat, PRODUCT[kind]!);
  }
  for (const [n, c] of SHARES) push(n, 'Equity', c, 'Direct Equity');
  return out;
}

/** A sweep family: about 45 real names drawn by `seed` from every block of data/refdata, each with its block's own category, and
 * invented money. An Exit and a Partial Rebalance between its first mutual funds. Left out, so that what differs is a question:
 * a hybrid whose stored weights add up to more than 105 (the owner's ruling of 3 Dec 2026, LT-23) and a fund without a base expense
 * ratio (OD-9). Run it with --books sweep-1,sweep-2 and so on. */
export function sweepBook(seed: number): { book: BookRow[]; plan: PlanRow[] } {
  let s = (seed * 2654435761) >>> 0;
  const rnd = (n: number): number => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return s % n; };
  type Rec = { type?: string; sheet?: string; category?: string };
  const block = (n: string): Array<[string, Rec]> => Object.entries(JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', `${n}.json`), 'utf8')) as Record<string, Rec>);
  const draw = (list: Array<[string, Rec]>, n: number): Array<[string, Rec]> => { const pool = [...list]; const out: Array<[string, Rec]> = []; while (out.length < n && pool.length > 0) out.push(pool.splice(rnd(pool.length), 1)[0]!); return out; };
  const read = (n: string): Record<string, any> => JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', `${n}.json`), 'utf8')) as Record<string, any>;
  const hybrid = read('HYBRID_ANALYTICS'), ratios = read('MF_ER_TABLE');
  const plain = ([n]: [string, Rec]): boolean => !(((hybrid[n]?.eq?.weight ?? 0) + (hybrid[n]?.db?.weight ?? 0)) > 105) && ratios[n]?.r != null;
  const assetOf = (r: Rec): string => r.type === 'debt' || /debt/i.test(r.sheet ?? '') ? 'Debt' : r.type === 'hybrid' ? 'Hybrid' : /gold|silver|commod/i.test(r.sheet ?? '') ? 'Commodity' : 'Equity';
  const picks: Array<readonly [string, string, string, string]> = [
    ...draw(block('MF_PERF').filter(plain), 36).map(([n, r]) => [n, assetOf(r), r.sheet ?? '', 'Mutual Funds'] as const),
    ...draw(block('PMS_PERF').filter(([, r]) => (r.category ?? '') !== ''), 4).map(([n, r]) => [n, /debt/i.test(r.category!) ? 'Debt' : 'Equity', r.category!, 'PMS'] as const),
    ...draw(block('AIF_PERF'), 2).map(([n, r]) => [n, /debt/i.test(r.category ?? '') ? 'Debt' : 'Equity', r.category ?? '', 'AIF'] as const),
    ...draw(block('SIF_PERF'), 2).map(([n, r]) => [n, /hybrid|allocator/i.test(r.category ?? '') ? 'Hybrid' : 'Equity', r.category ?? '', 'SIF'] as const),
  ];
  const book = picks.map(([name, asset, cat, product], i): BookRow => {
    const invested = (8 + rnd(90)) * 100000 + rnd(900), growth = 0.8 + rnd(120) / 100;
    const purchase = [2019 + rnd(7), 1 + rnd(12), 1 + rnd(28)] as const;
    return { client: `Sample Client ${'ABC'[i < 4 ? 0 : i % 3]!}`, name, asset, cat, product, folio: `SWP-${seed}-${i}`, amc: name.split(' ')[0]!, dist: i % 4 === 0 ? 'Other Distributor' : 'Centricity',
      units: product === 'PMS' || product === 'AIF' ? null : 1000 + rnd(90000), invested, mv: Math.round(invested * growth), xirr: (rnd(2600) - 400) / 100, bmxirr: (600 + rnd(900)) / 100,
      days: ymdToDay(2026, 11, 30)! - ymdToDay(...purchase)!, purchase };
  });
  const [a, b, c, d] = book.map((h) => h.name);
  return { book, plan: [{ fund: a!, client: 'Sample Client A', action: 'Exit', pct: 100, to: [{ fund: b!, pct: 100 }] }, { fund: c!, client: 'Sample Client A', action: 'Partial Rebalance', pct: 30, to: [{ fund: d!, pct: 100 }] }] };
}

/** The flows of a book: one purchase, the value on the as-on date, and a benchmark that grew 9% a year. */
function flowsOf(book: readonly BookRow[], asOn: readonly [number, number, number]): Uint8Array {
  const z = 'dd-mmm-yyyy';
  const at = (d: readonly [number, number, number]): Cell => ({ v: serial(...d), z });
  const fund: Cell[][] = [FUND_HEADER as Cell[]];
  const bench: Cell[][] = [BENCH_HEADER as Cell[]];
  for (const h of book) {
    const units = h.units ?? 1000;
    const idx = h.asset === 'Debt' ? 'CRISIL Composite Bond Index' : 'Nifty 500 TRI';
    const rows = [fundRow(h.client, h.name, h.folio, h.asset, at(h.purchase), 'Purchase', null, h.invested / units, -h.invested, h.dist),
      fundRow(h.client, h.name, h.folio, h.asset, at(asOn), null, 'Closing', h.mv / units, h.mv, h.dist)];
    for (const r of rows) { r[5] = h.product; fund.push(r); }
    const grown = h.invested * Math.pow(1.09, h.days / 365);
    bench.push([h.client, h.name, h.asset, h.product, at(h.purchase), idx, -h.invested], [h.client, h.name, h.asset, h.product, at(asOn), idx, Math.round(grown)]);
  }
  return toWorkbook(loadSheetJS(), [{ name: 'SI Xirr', rows: fund }, { name: 'SI Bmxirr', rows: bench }]);
}

/** W-239 (review V-211 finding A): the sample family's book with one scheme in two folios and another in three, each folio
 * with its own invested value, market value, XIRR and purchase date (their holding days count to one date), one folio of the
 * three without an invested value, and its earliest folio not first; beside them a Direct plan of a scheme also held in its
 * Regular plan and one scheme held by two clients (the sample's Large Cap). `more` (the book folios-more) adds a scheme and a
 * segregated portfolio of it. No IRR file, so every XIRR is the base file's. Returns the rows and the row indexes whose
 * invested value is blank. */
export function foliosBook(sample: readonly BookRow[], more = false): { book: BookRow[]; blankInvested: number[] } {
  const from = (d: readonly [number, number, number]): number => ymdToDay(...d)!;
  const folio = (h: BookRow, n: number, part: { invested: number; mv: number; xirr: number; bmxirr: number; purchase: readonly [number, number, number] }): BookRow =>
    ({ ...h, folio: `${h.folio}-${n}`, ...part, units: h.units === null ? null : Math.round((h.units * part.mv) / h.mv * 1000) / 1000,
      days: h.days + from(h.purchase) - from(part.purchase) });
  const book: BookRow[] = [];
  for (const h of sample) {
    if (h.name === 'Aditya Birla SL Midcap Fund(G)') {
      book.push(folio(h, 1, { invested: 3500000, mv: 6200000, xirr: 18.5, bmxirr: 15.1, purchase: h.purchase }),
        folio(h, 2, { invested: h.invested - 3500000, mv: h.mv - 6200000, xirr: 16.2, bmxirr: 14.4, purchase: [2023, 6, 12] }));
    } else if (h.name === '360 ONE Flexicap Fund-Reg(G)') {
      book.push(folio(h, 1, { invested: 1500000, mv: 2400000, xirr: 12.4, bmxirr: 11.0, purchase: h.purchase }),
        folio(h, 2, { invested: 1000000, mv: 1900000, xirr: 14.9, bmxirr: 12.2, purchase: [2021, 12, 1] }),
        folio(h, 3, { invested: h.invested - 2500000, mv: h.mv - 4300000, xirr: 9.3, bmxirr: 10.6, purchase: [2024, 1, 10] }));
    } else book.push(h);
  }
  const a = book.find((h) => h.client === 'Sample Client A')!, b = book.find((h) => h.client === 'Sample Client B')!;
  const extra = (h: BookRow, name: string, asset: string, cat: string, amc: string, invested: number, mv: number, xirr: number, n: number): BookRow =>
    ({ ...h, name, asset, cat, amc, folio: `SAMPLE-${9000 + n}`, product: 'Mutual Funds', invested, mv, xirr, bmxirr: 7.1, units: Math.round(mv / 40), purchase: [2024, 4, 2], days: 900 });
  book.push(extra(a, 'Aditya Birla SL Large Cap Fund(G)-Direct Plan', 'Equity', 'Large Cap Fund', 'Aditya Birla Sun Life', 2000000, 2600000, 13.1, 1));
  if (more) book.push(extra(b, 'Baroda BNP Paribas Short Term Fund-Reg(G)', 'Debt', 'Short Duration', 'Baroda BNP Paribas', 3000000, 3400000, 7.4, 2),
    extra(b, 'Baroda BNP Paribas Short Term Fund-Segregated Portfolio 1(G)', 'Debt', 'Short Duration', 'Baroda BNP Paribas', 100000, 20000, -30.2, 3));
  const blankInvested = [book.findIndex((h) => h.name === '360 ONE Flexicap Fund-Reg(G)' && h.folio.endsWith('-3'))];
  return { book, blankInvested };
}

/** The books by id; `sample` only when the sample files are given. */
export function bookById(id: string, sampleDir?: string): Omit<BookInput, 'plan'> & { plan: readonly PlanRow[] } {
  const family = 'Sample Family';
  if (id === 'sample') {
    if (!sampleDir) throw new Error('the sample book needs --sample <folder>');
    const rd = (f: string): Uint8Array => new Uint8Array(fs.readFileSync(path.join(sampleDir, f)));
    return { id, base: rd('Sample_Base_File.xlsx'), irr: rd('Sample_IRR_Transactions.xlsx'), asOn: day('17 Dec 2026', 2026, 12, 17), family, plan: SAMPLE_PLAN };
  }
  if (id === 'real-names') { const b = realNamesBook(); return { id, base: bookBytes(loadSheetJS(), b), irr: flowsOf(b, [2026, 11, 30]), asOn: NOV, family, plan: REAL_PLAN }; }
  const sweep = /^sweep-(\d+)$/.exec(id);
  if (sweep) { const b = sweepBook(Number(sweep[1])); return { id, base: bookBytes(loadSheetJS(), b.book), irr: flowsOf(b.book, [2026, 11, 30]), asOn: NOV, family, plan: b.plan }; }
  const host = loadLegacyHost();
  const msb = require(path.join(REPO, 'tools', 'make-sample-base.js'));
  if (id === 'family-b') { const b = msb.buildFamilyB(host); return { id, base: bytesOf(b.baseBuf), irr: null, asOn: SEP, family, plan: [] }; }
  const a = msb.build(host);
  if (id === 'family-a') return { id, base: bytesOf(a.baseBuf), irr: bytesOf(a.irrBuf), asOn: SEP, family, plan: SAMPLE_PLAN };
  if (id === 'folios' || id === 'folios-more') { const f = foliosBook(bookFromSample(a.book), id === 'folios-more'); return { id, base: bookBytes(host.XLSX as never, f.book, f.blankInvested), irr: null, asOn: SEP, family, plan: [] }; }
  if (id === 'lakh') return { id, base: buildVariants(host.XLSX, bookFromSample(a.book), 'family-a').find((f) => f.id === 'family-a-lakh')!.bytes, irr: null, asOn: SEP, family, plan: SAMPLE_PLAN };
  throw new Error(`no book ${id}`);
}
export const BOOKS = ['family-a', 'family-b', 'sample', 'lakh', 'real-names'] as const;
