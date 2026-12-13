// covers: E-21 E-12 U-48 AC-19
// W-153: a total whose parts cancel exactly is zero everywhere it is summed (engine/aggregate/sum.ts moneyTotal: the parts
// summed once more, Neumaier-compensated; 0 only when that total is float noise, within 2 EPSILON of the parts' sizes, and
// rounds to 0 paise; never -0; a real remainder, however small, is kept bit for bit). The Moderator's decisions D149 (2),
// D152 (F2, F5), D153 (6), D160 and D162 (which corrects D154 (1)), under the owner's delegation of 10 Dec 2026 (he can
// overturn them), with ticket check 28's binding amendments. Synthetic, invented names only. Hand figures: 10 + 20 - 30
// lakh cancels exactly (float +5.55e-17 Cr): 0; -5 + 3 + 1 + 1 lakh (float -2.78e-17 Cr): 0; 10,00,000.006 +
// 19,99,999.996 - 30,00,000.004 rupees is a real -0.002 rupee: kept, as at the base; +-0.01 and +-0.001 rupee: kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createStore } from '../../app/src/ui/store.ts';
import { NEGATIVE_TOTAL_NOTE, ZERO_TOTAL_NOTE } from '../../app/src/views/notes.ts';
import { CLIENT_NEGATIVE_TOTAL_NOTE } from '../../app/src/views/holdings.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { moneyTotal } from '../../app/src/engine/aggregate/sum.ts';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import * as TF from '../helpers/two-families.ts';
import * as IR from '../fixtures/make-irr-files.ts';
import { families, fullDeckOf } from '../helpers/w115a-families.ts';

const C = 'Dev Nair';
const C2 = 'Esha Pal';
const N = 'Vela Adviser North';
const S = 'Lyra Adviser South';
const AMC = 'Invented Lyra Mutual Fund';
const CTRL = 'Invented Lyra Balanced Advantage Fund - Direct Plan - Growth';
const FX = 'Invented Lyra Flexi Cap Fund - Direct Plan - Growth';
const CR = 'Invented Lyra Credit Fund - Direct Plan - Growth';
const debt = { cat: 'Credit Risk Fund', asset: 'Debt' };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const row = (name: string, mv: number, o: Record<string, unknown> = {}): any => bookRow({ name, asset: 'Equity', mv, invested: 1e6, client: C, dist: N, amc: AMC, cat: 'Flexi Cap Fund', xirr: 11.11, bmxirr: 9, ...o });
function irrOf(list: Array<[string, string, 'A' | 'B']>): Uint8Array {
  const f: unknown[][] = [];
  const b: unknown[][] = [];
  for (const [cl, n, w] of list) {
    f.push(IR.fundRow(cl, n, 'F1', 'Equity', IR.dateCell(2025, 9, 30), 'Purchase', null, 10, -100000, N),
      IR.fundRow(cl, n, 'F1', 'Equity', IR.dateCell(2026, 9, 30), null, 'Closing', null, w === 'A' ? 112000 : 95000, N));
    b.push([cl, n, 'Equity', 'Mutual Funds', IR.dateCell(2025, 9, 30), 'Invented Index TRI', -100000],
      [cl, n, 'Equity', 'Mutual Funds', IR.dateCell(2026, 9, 30), 'Invented Index TRI', w === 'A' ? 110000 : 108000]);
  }
  return IR.toWorkbook(loadSheetJS(), [{ name: 'SI Xirr', rows: [IR.FUND_HEADER, ...f] }, { name: 'SI Bmxirr', rows: [IR.BENCH_HEADER, ...b] }]);
}

type Out = { vm: any; deck: string[]; book: Map<string, string>; deckBytes?: Uint8Array; bookBytes?: Uint8Array; errors: string[] };
const clean = (x: unknown): string => String(x).replace(/\s+/g, ' ').trim();
const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

/** One family through the real store: base file, IRR file, the month's monitors; outputs at the family scope and every scope. */
async function run(base: Uint8Array, irr: Uint8Array): Promise<Map<string, Out>> {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'w144b.xlsx', bytes: base });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  store.dispatch({ type: 'irr-picked', fileName: 'w144b-irr.xlsx', bytes: irr });
  store.dispatch({ type: 'irr-accept' });
  assert.equal(store.get().irr.stage, 'review');
  for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  const out = new Map<string, Out>();
  const JSZip = loadPptxGenJS().JSZip as never;
  const keys = ['family', ...(store.get().lookthrough.result?.scopes ?? []).map((x) => x.basis.key as string).filter((k) => k !== 'family')];
  for (const k of keys) {
    if (k !== 'family') store.dispatch({ type: 'scope-picked', key: k } as never);
    acknowledgeAllCatalogue(store);
    saved.length = 0;
    const errors: string[] = [];
    try { await store.exportFrameDeck({ kind: 'full' }); } catch (e) { errors.push(String((e as Error).message)); }
    try { await store.exportWorkbook(); } catch (e) { errors.push(String((e as Error).message)); }
    const d = saved.find((s) => s.kind === 'pptx');
    const b = saved.find((s) => s.kind === 'xlsx');
    const deck: string[] = [];
    if (d) {
      for (const s of (await slideInventory(d.bytes, JSZip)).slides) {
        const title = clean(s.shapes.find((x: { name: string }) => x.name === 'chrome title')?.text ?? '');
        for (const sh of s.shapes) if (clean(sh.text) !== '') deck.push(`${title} | ${clean(sh.text)}`);
        for (const t of s.tables) for (const r of t.rows) deck.push(`${title} | table: ${r.cells.map((c: { text: string }) => clean(c.text)).join(' | ')}`);
      }
    }
    const book = new Map<string, string>();
    if (b) for (const c of TF.bookText(b.bytes).cells) book.set(c.at, clean(c.v));
    out.set(k, { vm: store.get().irr.vm, deck, book, deckBytes: d?.bytes, bookBytes: b?.bytes, errors });
  }
  return out;
}
const count = (xs: Iterable<string>, needle: string): number => [...xs].reduce((a, x) => a + x.split(needle).length - 1, 0);
const scopeVM = (o: Out, kind: string): any => o.vm.scopes.find((s: any) => s.kind === kind || s.key === kind);
const keyOf = (m: Map<string, Out>, prefix: string, i = 0): string => [...m.keys()].filter((k) => k.startsWith(prefix))[i]!;
const GILT = 'Invented Lyra Gilt Fund - Direct Plan - Growth';
const I2 = (): Uint8Array => irrOf([[C, CTRL, 'A'], [C, FX, 'A']]);
const ABSURD = /\d{1,3}(,\d{2,3}){4,}(\.\d+)?%/;
const texts = (o: Out): string[] => [...o.deck, ...o.book.values(), JSON.stringify(o.vm.scopes)];
/** The lines that carry a total's sentence or status (screen section 4, deck, workbook; the audit log's own hashes left out). */
const totalLines = (o: Out): string[] => [...o.deck, ...[...o.book].filter(([at]) => !at.startsWith('Audit Log!') && !at.startsWith('Read Me')).map(([at, v]) => `${at} = ${v}`),
  ...o.vm.scopes.map((x: any) => JSON.stringify([x.key, x.coverageText, x.lists?.map((l: any) => [l.id, l.emptyText, l.rows.length]), x.lines?.map((l: any) => [l.label, l.allocation?.display?.text, l.contribution?.display?.text, l.roleText])]))]
  .filter((t) => /total market value|NOT APPLICABLE|INSUFFICIENT|Grand Total|refused|below zero|Contributor|Laggard/.test(t));

const RUPEE = ['Invested Value (₹)', 'Market Value (₹)', 'Total Gain/Loss (₹)'];
const CRORE = ['Invested Value (Cr.)', 'Current Market Value (Cr.)', 'Total Gain/Loss (Cr.)'];
/** The base file with its money cells written exactly as given (no rounding to two decimals), in rupees or in Crore. */
function exact(book: unknown[], mv: number[], inv: number[], crore: boolean): Uint8Array {
  const X = loadSheetJS() as any;
  const wb = X.read(baseWith(book as never), { type: 'array' });
  const ws = wb.Sheets['Base File'];
  const head = X.utils.sheet_to_json(ws, { header: 1 })[0] as string[];
  const ci = RUPEE.map((h) => head.indexOf(h));
  if (crore) ci.forEach((c, j) => { ws[X.utils.encode_cell({ r: 0, c })] = { t: 's', v: CRORE[j] }; });
  mv.forEach((v, i) => {
    ws[X.utils.encode_cell({ r: i + 1, c: ci[1] })] = { t: 'n', v };
    ws[X.utils.encode_cell({ r: i + 1, c: ci[0] })] = { t: 'n', v: inv[i] };
    ws[X.utils.encode_cell({ r: i + 1, c: ci[2] })] = { t: 'n', v: v - inv[i]! };
  });
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}

test('moneyTotal (D162): parts that cancel exactly give 0 (never -0); a real remainder, even under a paisa, is kept bit for bit', () => {
  const fs = (xs: number[]): number => xs.reduce((a, x) => a + x, 0);
  const mt = (xs: number[]): number => moneyTotal(fs(xs), xs);
  for (const xs of [[0.1, 0.2, -0.3], [-0.05, 0.03, 0.01, 0.01], [0.3, 0.1, 0.1, -0.5], [0.3, -0.1, -0.2], []]) {
    assert.ok(Object.is(mt(xs), 0), `${xs}: +0`);
  }
  assert.notEqual(fs([0.1, 0.2, -0.3]), 0, 'the float residue the helper removes');
  assert.ok(fs([-0.05, 0.03, 0.01, 0.01]) < 0, 'a residue below zero');
  // +0.01 and -0.01 rupee (1 paisa = 1e-9 Cr): the float sum, bit for bit, keeps its sign
  for (const [xs, sign] of [[[0.1, 0.2, -0.299999999], 1], [[0.1, 0.2, -0.300000001], -1]] as const) {
    assert.equal(mt([...xs]), fs([...xs]));
    assert.equal(Math.sign(mt([...xs])), sign);
  }
  // D162: a real remainder under a paisa is kept: S3 in Crore (true -0.002 rupee), 0.004 + 0.004 rupee, -0.001 rupee
  for (const xs of [[0.1000000006, 0.1999999996, -0.3000000004], [4e-10, 4e-10], [0.1, 0.2, -0.3000000001], [0.1, 0.2, -0.2999999999]]) {
    assert.ok(Object.is(mt(xs), fs(xs)), String(xs));
    assert.notEqual(mt(xs), 0, String(xs));
  }
  // a float sum whose sign disagrees with the compensated (real) total gives the compensated total
  assert.equal(moneyTotal(-1e-18, [1e-9]), 1e-9);
  assert.equal(moneyTotal(1e-18, [-2e-9]), -2e-9);
  // a healthy total is the caller's float sum unchanged
  for (const xs of [[1.2345678912, 2.3456789123, -0.4567891234], [12, 0.01], [-3, 1]]) assert.ok(Object.is(mt(xs), fs(xs)));
});

/** Seeded generator (mulberry32), so every run sees the same books. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 20,000 holdings of up to 50 Cr in units of 10^-dec rupee whose EXACT total is `paise` paise, as Crore doubles. */
function book(r: () => number, dec: number, paise: number): number[] {
  const unit = 10 ** dec;
  const big = 5e8 * unit;
  const units: number[] = [];
  let rest = 0;
  for (let i = 0; i < 10000; i++) {
    const a = Math.floor((r() * 2 - 1) * big);
    const e = Math.floor((r() * 2 - 1) * 1000);
    units.push(a, -a + e);
    rest += e;
  }
  units[units.length - 1]! -= rest - paise * 10 ** (dec - 2); // exact: every figure stays below 2^53
  for (let i = units.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [units[i], units[j]] = [units[j]!, units[i]!]; }
  let check = 0n;
  for (const u of units) check += BigInt(u);
  assert.equal(check, BigInt(paise * 10 ** (dec - 2)), 'the book sums exactly as meant');
  return units.map((u) => u / unit / 1e7);
}
test('moneyTotal on 20,000 holdings at 2, 3 and 6 decimals: wrong 0 times in 300 books summing exactly to 0, +1 and -1 paisa', () => {
  const r = rng(153);
  let books = 0;
  let floatSignWrong = 0;
  for (const dec of [2, 3, 6]) {
    for (let k = 0; k < 100; k++) {
      const paise = [0, 1, -1][k % 3]!;
      const xs = book(r, dec, paise);
      let f = 0;
      for (const x of xs) f += x;
      const got = moneyTotal(f, xs);
      if (paise === 0) assert.ok(Object.is(got, 0), `dec ${dec} book ${k}: ${got}`);
      else {
        assert.equal(Math.sign(got), paise, `dec ${dec} book ${k}`);
        assert.ok(Math.abs(got * 1e9 - paise) < 0.5, `dec ${dec} book ${k}: ${got}`);
      }
      if (Math.sign(f) !== paise) floatSignWrong++;
      books++;
    }
  }
  assert.equal(books, 300);
  if (process.env.W153_PRINT) console.log(JSON.stringify({ books, floatSignWrong }));
});

test('moneyTotal (D162): exact cancellation in the file\'s own decimals is 0 in every trial (3 to 5,000 holdings, rupee, Lakh and Crore, 2 and 3 decimals, three row orders)', () => {
  const r = rng(162);
  const toCr = (v: number, u: string): number => (u === 'crore' ? v : u === 'lakh' ? v / 100 : v / 1e7);
  let trials = 0;
  for (const unit of ['rupee', 'lakh', 'crore']) for (const dec of [2, 3]) for (const n of [3, 4, 5, 30, 300, 5000]) for (let k = 0; k < (n > 300 ? 3 : 10); k++) {
    const per = unit === 'rupee' ? 1 : unit === 'lakh' ? 1e5 : 1e7;
    const big = Math.floor((5e8 / per) * 10 ** dec); // holdings up to 50 Cr
    const u: number[] = [];
    for (let i = 0; i < Math.ceil(n / 3); i++) { const a = Math.floor((r() * 2 - 1) * big); const b = Math.floor((r() * 2 - 1) * big); u.push(a, b, -(a + b)); }
    for (let order = 0; order < 3; order++) {
      for (let i = u.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [u[i], u[j]] = [u[j]!, u[i]!]; }
      const xs = u.map((x) => toCr(x / 10 ** dec, unit));
      let f = 0;
      for (const x of xs) f += x;
      assert.ok(Object.is(moneyTotal(f, xs), 0), `${unit} ${dec} ${n} ${k} ${order}: ${f}`);
      trials++;
    }
  }
  assert.equal(trials, 954);
});

test('Z1, Z1n, Z3n, Z3b and a Crore file at 0.1 + 0.2 - 0.3: every scope reads as Z0 (zero sentence, no "below zero"), both exports go through', async () => {
  const z0 = await run(baseWith([row(CTRL, 1.5e6, { folio: 'Z2' }), row(FX, 1.5e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })]), I2());
  const books: Record<string, Map<string, Out>> = {
    Z1: await run(baseWith([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })]), I2()),
    Z1n: await run(baseWith([row(CTRL, 3e6, { folio: 'Z2' }), row(FX, -1e6, { folio: 'Z5' }), row(CR, -2e6, { folio: 'Z4', ...debt })]), I2()),
    Z3n: await run(baseWith([row(CR, -5e5, { folio: 'Z4', ...debt }), row(CTRL, 3e5, { folio: 'Z2' }), row(FX, 1e5, { folio: 'Z5' }), row(GILT, 1e5, { folio: 'Z1' })]), I2()),
    Z3b: await run(baseWith([row(CTRL, 3e6, { folio: 'Z2' }), row(FX, 1e6, { folio: 'Z5' }), row(GILT, 1e6, { folio: 'Z1' }), row(CR, -5e6, { folio: 'Z4', ...debt })]), I2()),
    CR12z: await run(exact([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, 1e6, { folio: 'Z4', ...debt })], [0.1, 0.2, -0.3], [0.1, 0.2, 0.3], true), I2()),
  };
  for (const [id, m] of Object.entries(books)) {
    assert.deepEqual([...m.keys()].length, [...z0.keys()].length, id);
    for (const [k, o] of m) {
      assert.deepEqual(o.errors, [], `${id} ${k}`);
      assert.equal(count(texts(o), ZERO_TOTAL_NOTE), count(texts(z0.get(k)!), ZERO_TOTAL_NOTE), `${id} ${k}`);
      for (const w of ['below zero', 'add up to']) assert.equal(count(texts(o), w), 0, `${id} ${k}: ${w}`);
      assert.equal(texts(o).filter((t) => ABSURD.test(t)).length, 0, `${id} ${k}`);
    }
    // the four cells of the scoped Portfolio Overview sheets (the client of the family and its adviser)
    const cl = m.get(keyOf(m, 'client:'))!.book;
    const ad = m.get(keyOf(m, 'advisor:'))!.book;
    assert.deepEqual([cl.get('Portfolio Overview!R7C9'), cl.get('Portfolio Overview!R8C9'), ad.get('Portfolio Overview!R4C5'), ad.get('Portfolio Overview!R5C5')],
      ['% CMV: NOT APPLICABLE', ZERO_TOTAL_NOTE, '% CMV: NOT APPLICABLE', ZERO_TOTAL_NOTE], id);
  }
  // Z1 holds the same holdings as Z0 at other values: every sentence and status line is the same, apart from the Holdings table
  for (const [k, o] of books.Z1!) {
    const a = totalLines(o).filter((t) => !t.includes('Instrument Name'));
    const b = totalLines(z0.get(k)!).filter((t) => !t.includes('Instrument Name'));
    assert.deepEqual(a, b, k);
  }
});

test('ZC (a client at 10 + 20 - 30 L inside a positive family) reads exactly as ZE (the client at exactly 0), at every scope', async () => {
  const zc = await run(baseWith([row(CTRL, 5e6, { folio: 'Z2' }), row(FX, 1e6, { folio: 'Z5', client: C2, dist: S }), row(FX, 2e6, { folio: 'Z6', client: C2, dist: S }), row(CR, -3e6, { folio: 'Z4', client: C2, dist: S, ...debt })]), I2());
  const ze = await run(baseWith([row(CTRL, 5e6, { folio: 'Z2' }), row(FX, 1.5e6, { folio: 'Z5', client: C2, dist: S }), row(FX, 1.5e6, { folio: 'Z6', client: C2, dist: S }), row(CR, -3e6, { folio: 'Z4', client: C2, dist: S, ...debt })]), I2());
  assert.deepEqual([...zc.keys()], [...ze.keys()]);
  for (const [k, o] of zc) {
    assert.deepEqual(o.errors, [], k);
    assert.deepEqual(totalLines(o), totalLines(ze.get(k)!), k);
    assert.equal(texts(o).filter((t) => ABSURD.test(t)).length, 0, k);
  }
  for (const m of [zc, ze]) {
    const clKey = [...m.keys()].filter((k) => k.startsWith('client:')).find((k) => m.get(k)!.book.get('Portfolio Overview!R8C9') !== undefined)!;
    const cl = m.get(clKey)!.book;
    const ad = [...m.keys()].filter((k) => k.startsWith('advisor:')).map((k) => m.get(k)!.book).find((b) => b.get('Portfolio Overview!R5C5') !== undefined)!;
    assert.deepEqual([cl.get('Portfolio Overview!R7C9'), cl.get('Portfolio Overview!R8C9'), ad.get('Portfolio Overview!R4C5'), ad.get('Portfolio Overview!R5C5')],
      ['% CMV: NOT APPLICABLE', ZERO_TOTAL_NOTE, '% CMV: NOT APPLICABLE', ZERO_TOTAL_NOTE]);
    // the client's own sheet (family workbook) and the client's Holdings slide carry the zero sentence (a protected note)
    assert.equal(count([...m.get('family')!.book].filter(([at]) => at.startsWith('Esha Pal!')).map(([, v]) => v), ZERO_TOTAL_NOTE), 1);
    assert.equal(count(m.get(clKey)!.deck.filter((x) => x.startsWith('HOLDINGS')), ZERO_TOTAL_NOTE), 1);
  }
});

test('IV (invested 10 + 20 - 30 L): the invested total is 0, so the absolute return is NOT APPLICABLE, never an absurd figure', async () => {
  const m = await run(baseWith([row(CTRL, 1e6, { folio: 'Z2', invested: 1e6 }), row(FX, 1e6, { folio: 'Z5', invested: 2e6 }), row(CR, 1e6, { folio: 'Z4', invested: -3e6, ...debt })]), I2());
  for (const [k, o] of m) {
    assert.deepEqual(o.errors, [], k);
    assert.equal(texts(o).filter((t) => ABSURD.test(t)).length, 0, k);
    assert.equal([...o.book.values()].filter((v) => /^-?[\d.e+-]+$/.test(v) && Math.abs(Number(v)) > 1e12).length, 0, k);
  }
  const b = m.get('family')!.book;
  assert.deepEqual([b.get('Portfolio Overview!R6C2'), b.get('Portfolio Overview!R6C6'), b.get('Portfolio Overview!R6C10'), b.get('Portfolio Overview!R6C12')], ['Grand Total', '0', undefined, 'Absolute Return: NOT APPLICABLE']);
  assert.ok(m.get(keyOf(m, 'client:'))!.deck.some((x) => x.endsWith('table: Grand Total§ |  |  | 0.00 | 30.00 | 30.00 | 100.00% | — | — | —')));
});

// W-153 fix round 2 (the Moderator's decision D162 under the owner's delegation of 10 Dec 2026, which corrects D154 (1)):
// a REAL remainder, however small, is left as at the base. These books carry sub-paise values whose totals are real
// (S3: -0.002 rupee; B16: Debt -0.0021 rupee; B18: gain -0.00123 rupee; +-0.001 rupee; 12 positive books in rupee, Lakh and
// Crore files): every scope prints and exports exactly as at the base fc000ac (hash-equal screen, deck and workbook).
const RUPEE_HEAD = ['Invested Value (₹)', 'Market Value (₹)', 'Total Gain/Loss (₹)'];
const UNIT_HEAD: Record<string, string[]> = { rupee: RUPEE_HEAD, lakh: ['Invested Value (Lakh)', 'Current Market Value (Lakh)', 'Total Gain/Loss (Lakh)'], crore: CRORE };
function inUnit(book: unknown[], mv: number[], inv: number[], unit: 'rupee' | 'lakh' | 'crore'): Uint8Array {
  const X = loadSheetJS() as any;
  const wb = X.read(baseWith(book as never), { type: 'array' });
  const ws = wb.Sheets['Base File'];
  const head = X.utils.sheet_to_json(ws, { header: 1 })[0] as string[];
  const ci = RUPEE.map((h) => head.indexOf(h));
  ci.forEach((c, j) => { ws[X.utils.encode_cell({ r: 0, c })] = { t: 's', v: UNIT_HEAD[unit]![j] }; });
  mv.forEach((v, i) => {
    ws[X.utils.encode_cell({ r: i + 1, c: ci[1] })] = { t: 'n', v };
    ws[X.utils.encode_cell({ r: i + 1, c: ci[0] })] = { t: 'n', v: inv[i] };
    ws[X.utils.encode_cell({ r: i + 1, c: ci[2] })] = { t: 'n', v: v - inv[i]! };
  });
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}
const four = (): unknown[] => [row(CTRL, 1, { folio: 'A1' }), row(FX, 1, { folio: 'A2', client: C2, dist: S }), row(CR, 1, { folio: 'A3', ...debt }), row(GILT, 1, { folio: 'A4', ...debt, client: C2, dist: S })];
const REAL: Record<string, () => Uint8Array> = {
  S3: () => inUnit([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })], [1000000.006, 1999999.996, -3000000.004], [1e6, 1e6, 1e6], 'rupee'),
  B16: () => inUnit([row(CTRL, 1, { folio: 'A1' }), row(CR, 1, { folio: 'A2', ...debt }), row(GILT, 1, { folio: 'A3', ...debt })], [1e6, 5639.2779, -5639.28], [9e5, 5000, -5000], 'rupee'),
  B18: () => inUnit([row(CTRL, 1, { folio: 'A1' }), row(CR, 1, { folio: 'A2', ...debt })], [100002.29877, 500000], [100002.30, 500000], 'rupee'),
  P001: () => inUnit([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })], [1e6, 2e6, -2999999.999], [1e6, 1e6, 1e6], 'rupee'),
  M001: () => inUnit([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })], [1e6, 2e6, -3000000.001], [1e6, 1e6, 1e6], 'rupee'),
  HR1: () => inUnit(four(), [1234567.8912, 765432.1088, 5639.2779, -5639.28], [1e6, 7e5, 5000, -5000], 'rupee'),
  HR2: () => inUnit(four(), [1000000.006, 1999999.996, 12345.6789, 0.001], [9e5, 2e6, 1e4, 0], 'rupee'),
  HR3: () => inUnit(four(), [5e6 + 0.0049, 3e6 - 0.0049, 2e6 + 0.123456, -1e6 - 0.123455], [4e6, 3e6, 2e6, -1e6], 'rupee'),
  HR4: () => inUnit(four(), [98765.43219, 12345.67891, 100.00001, 0.004], [9e4, 1e4, 100, 0], 'rupee'),
  HL1: () => inUnit(four(), [12.3456789, 7.6543211, 0.05639279, -0.0563928], [10, 7, 0.05, -0.05], 'lakh'),
  HL2: () => inUnit(four(), [10.00000006, 19.99999996, 0.1234567, 0.00000001], [9, 20, 0.1, 0], 'lakh'),
  HL3: () => inUnit(four(), [50.0000049, 30 - 0.0000049, 20.00123456, -10.00123455], [40, 30, 20, -10], 'lakh'),
  HL4: () => inUnit(four(), [0.987654321, 0.123456789, 0.0010000001, 0.00000004], [0.9, 0.1, 0.001, 0], 'lakh'),
  HC1: () => inUnit(four(), [0.123456789123, 0.076543210877, 0.000563927790, -0.000563928], [0.1, 0.07, 0.0005, -0.0005], 'crore'),
  HC2: () => inUnit(four(), [0.1000000006, 0.1999999996, 0.001234567891, 0.000000000001], [0.09, 0.2, 0.001, 0], 'crore'),
  HC3: () => inUnit(four(), [0.5000000049, 0.2999999951, 0.200123456789, -0.100123456788], [0.4, 0.3, 0.2, -0.1], 'crore'),
  HC4: () => inUnit(four(), [12.345678901234, 3.456789012345, 0.000000001234, 0.000000000004], [12, 3, 0, 0], 'crore'),
};
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "7ad2e3a84dc3680c3c37903578ba5c70bf2a9b18acd56847b17c651b766e3977", book: "fa6e4da5de90c6ead9ff89fef5e51a06fb7046a0ad0f433dfbf1612663d0119c", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "8a24801b09754b0b3a4b42897187077606b9135e562508ac037bef4cea891fa6", book: "322eebdf4f3c97d88191eac5dd814012785f61c5a30abaf2dd893d182adf77c5", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "0adca81e0bfd2b05412d59574e173389a11023b91f5202904f9eb17bd659af8f", book: "7e553fd333c525e05561b9e3584ca8942fed5fcd3615bd38c7f51e8e98dc4cdd", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "B16 family": { errors: 0, deck: "d21aceb859ec2d2ab9a84ff1c55d8e1c275efba02d08ca29c45f2ec1f740ddf3", book: "8d51974716acf069b0da83d3532b5aad770333bee2edd0fc2acc0f5e7ba07018", vm: "f124774ce6d5f81cf802a29f77cb187ff03aa4fcfb1f14090cf117f05a6ba6a7" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "ce4fece5b058fd8b8ad4313f848f73e58458be285c615c1d8e5d5cff4f877c6d", book: "64d20b80c7b5c14e7b7ec10359d8fe28c957dddf19a31b0cb5c04caff77c743c", vm: "f124774ce6d5f81cf802a29f77cb187ff03aa4fcfb1f14090cf117f05a6ba6a7" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "baa4e3d2cd2c9a0ddf5f82ba0194c18df1e86805e09a6fca7ba131807e99dc70", book: "b19402dabf4e7608fe4359a6d37a0b7683ca2246ccd22faf67a188e4dadf3f1a", vm: "f124774ce6d5f81cf802a29f77cb187ff03aa4fcfb1f14090cf117f05a6ba6a7" },
  "B18 family": { errors: 0, deck: "368d6e81e5c75c8830dfebe01192d6d774a5482dbece7a0c05d383c1742079ce", book: "b8d86aebba2c31e41134baa37494476f8a72a12b63217a91b470514a468782dd", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "adf267e0c2fed4c7a7252a796db5e120503e89d44abee005efa676b7d1401007", book: "74392ab850ee6c716eebd3b90e17ef24e586396e29ff32618909954133a13721", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "29c445ad12f67ce23996dd56cf5bbc2f89d7fd1f494e8e21398ba7949228b5db", book: "c3c79b74e72a1427db455c975d469f9c628821397034192782e2b6c0cad3fa16", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "P001 family": { errors: 0, deck: "5ae7f89e45008db951889eddfc4a50d12bda6e41e31c9e5a46526e7dcbf8d9fa", book: "a38b5d2da5095d431b5f6d02b452b6381a8bedbd879aa0ed6d6d28f35db58869", vm: "7e55a3d0d12c458fda4baa79db45caff38f89173794c19340a23654086805eeb" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "248c9261813ff0a1139f6ab22de6ff762c92194757578ad0c7fdeefa26884efc", book: "0329c0f650da1e3a8fd20170ab4861c178a6a09adcd7777bb463ce06d1817242", vm: "7e55a3d0d12c458fda4baa79db45caff38f89173794c19340a23654086805eeb" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "de349580b0fb5ce04c88b0cdd5fcd1f9de0d91afe45e07dca8c47e94fdf33501", book: "0f9a504249994c55411cd855b593563b73a4d1fe3a4f933a24a5be5b4e8afbde", vm: "7e55a3d0d12c458fda4baa79db45caff38f89173794c19340a23654086805eeb" },
  "M001 family": { errors: 0, deck: "7ad2e3a84dc3680c3c37903578ba5c70bf2a9b18acd56847b17c651b766e3977", book: "3cd245ce950006066de45c0e073eab11537d6cbe32c047ba11ae531431b95792", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "8a24801b09754b0b3a4b42897187077606b9135e562508ac037bef4cea891fa6", book: "b4573224906be4819521fb3a874c4e9e5e5dd378e5915d883d60a5a6a33daf5d", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "0adca81e0bfd2b05412d59574e173389a11023b91f5202904f9eb17bd659af8f", book: "505fae35dc8f3a53b12883ea8496f19774a2ac1dbbe6cbe1131391a498a242f7", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "HR1 family": { errors: 0, deck: "1c3589c06c2ce1c55896a4606206d9c6dba13cc346e174cc5b7694e90ccde57f", book: "71edf6bf29838d8cae8595a021f9c4cd88335199c20a916208787f8f1251546d", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "0029e524fe55e36c7dd7561a9d234a304cd541a13f269dd6ec541b2363088c5e", book: "36d801eeb5961b4c77924cd2c8a8e0e8206273562218941dc2ae0d4ec58f047d", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "dc2511b8330622b86916fbc935b9aa57d870b9da5f0395a7e8583bfda13fa15e", book: "1f0e869e8f537b2a8bad44456ef181cb355c88d3a6265b426157c7e31d5975da", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "76bdd355266132b3f42e46404593141f24718011e1172de5d59d559dc334b4dd", book: "32b4a0029d642e4f1ec2302e99667ca5eb106988652754cd699dd177623f6b9d", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "bcce4676703e4ed471a833bb2a378e8caa1fd8b06d9144b672be2440ef20ab79", book: "1f428e7dab188ee35ec9e75671d910b074f1005dce997df2b20faccb4660f0ea", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR2 family": { errors: 0, deck: "66d3f9dde26504a3185a2b95fbc5c9f911377f9b5d658a963c02533592fa78f7", book: "f2512ee76cc9fd24a91ed1cba94ba48e7ecd41ea963b2aa5e9bbeb9fad279247", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "797781f3a9c056b4020ba1982de63a167c6805d9c0c490be7fef1271e641df58", book: "3b150861d1b00d7a93aaa07720bcbdfcebc41a1577c606648cfb640d403c04f8", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "1f096b7232453130f954bead8b02fc588540aa1c4933089956470958fb6128fa", book: "294b209f9aeeddeaa74b9638f4fef36bef179c8015ad793ecde5dcc0bff34fa8", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "86b24e26fcab4f9ad9e6309cec2099a1f047c129776f1df815790d5122ab2ab7", book: "11ffd7d653d4ddc0b034cecc04c2598ff9d328fe9a2e77b431962731c80ae316", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "05b98e90247f70f71ab7fdbfe895b320711d9dd38da9d7aebc3674452a8384e2", book: "2d17b9c0234c210a20e0b18c75424ae289388d27bdb9f87d0a3b15477f400529", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR3 family": { errors: 0, deck: "834c8e0110b42af83dbe904397d7ca793f44348150ed1dd6d24ef7a62a06e9f9", book: "96992eb6fa4265fcf398633e162063ee6b5b540be82edcb2771e56429c86c79a", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "4b5395c9a00872ca3095b64d7c83d8a5a1c49e3f64bf58a77e0871e6a95751f8", book: "a78e064f1da3c9993a9f794da95e52ee859f084d54e46fb5919f7138702251a4", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "613cecb3241b02c6b3b8bf51fbb6b4369c49076ef905cb28474d5882fbb60c7e", book: "bd5cc91169e3409b777a94f0554aa0afdcdc9fbcf10375d8202176376e322041", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "70990a35e5e8a6f60d55a9d78fa730d2025c206a8abb3d17d0f0b1086c2f9470", book: "b025fc8c89f1e5c0b8a793849858034d88a59b4a276abdc7ad515cee2f3057ab", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "b3fd3961ba382d97802095b94141580fabc1fabad2c918acb0f16c4d6ff28730", book: "2b9ea3e86cdb1edbc534601f4aa38f5e6433ae40ec4960d469a32a878705d53e", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR4 family": { errors: 0, deck: "d628db6cbaa3a635f9643c27862f1cd805d775d29e0cb891002611980d709eec", book: "585542c8ce9ba5d19584289752588bf1a399977c1980e4979f54d8163bf254cd", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "6c8d0227d94160ddcf8749d16e43574437ac435663b65c3e8d0c219a6ed5c6b3", book: "34983dbf625f4ce973ee0abf9c4898e9c183076c7aea023f48ac7426578dde31", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "83e7480acb676f09eae7f2114c37e2fdfb16f04ce507683e0e6d023d274815a7", book: "a12fe0ee0c41b32b6ffe8beb61dca7d21abc4124f0b91683a1f83410d5c086dc", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "75753449745b3e2b98d3aedce0229cad7d4fcff6488413aa0f4d567e43b607f0", book: "aea453baaba2f2cd0d6d787e83feef736382d94b1deb941396647c82c875c4eb", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "ca9ca2c84a74006d7b067dc8a46adef53ec347b013fd190c68694c968fc33227", book: "6e4d60d4844f18a90030f1f3c1adb600b561ecb84077b4afa3d8165158d44833", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HL1 family": { errors: 0, deck: "106ff3bd3d62831aacf50009ac751c7be94bfffc326f5517b323af141d88a391", book: "f499340b8530c894007f95d945bac297f0025f917f3e13db5222b263ddf9d293", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "0029e524fe55e36c7dd7561a9d234a304cd541a13f269dd6ec541b2363088c5e", book: "5b68119016635d0ce627ebeac084b9c1da79d95a0aa5d5a3cb97fe7aa1bfeaac", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "dc2511b8330622b86916fbc935b9aa57d870b9da5f0395a7e8583bfda13fa15e", book: "ffd4816810e3a7ce47cb6036e53d940cc728ba6a02a1be5fb298f04ed8a35660", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "76bdd355266132b3f42e46404593141f24718011e1172de5d59d559dc334b4dd", book: "11281ca4110b0c5ed8710561eb2baa38684eac1d6b322e2f9ed304f2f1b2d8a8", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "bcce4676703e4ed471a833bb2a378e8caa1fd8b06d9144b672be2440ef20ab79", book: "36c67aa31a10066a575ae3b9bfd8d9d7b905b74730e2954ffcd48bd2a8216013", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL2 family": { errors: 0, deck: "20d069d0bb596db43d60cdb116854c2fc12c4c5aa926c0815062eaf1cf877c4c", book: "8d981812d6540a0b4c78bee571feb310d0b649fe7e0491b185c86a182e026d5c", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "797781f3a9c056b4020ba1982de63a167c6805d9c0c490be7fef1271e641df58", book: "714d907a0b6dd9f75d0c984eb46b07e70b7bd12bca8108470ffe96b863e16ab7", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "1f096b7232453130f954bead8b02fc588540aa1c4933089956470958fb6128fa", book: "4846d97718ce5c7e0ffa96e06a7b89f43a7914dfb05b3b444007be2aa382722d", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "86b24e26fcab4f9ad9e6309cec2099a1f047c129776f1df815790d5122ab2ab7", book: "9ede9b48f3e5da1af641baba67fe04c77708426174e1de91adae02330e1797a6", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "05b98e90247f70f71ab7fdbfe895b320711d9dd38da9d7aebc3674452a8384e2", book: "13c437c11752d07d521b0e5e53c4fb0dd0adffa8ea50a651631f6e9852085ff3", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL3 family": { errors: 0, deck: "2323ddd5cdcdeef3b83f12ac1fb5d9e017c2b071086b8a0b9b3357f387d520ec", book: "3988d49d5844327a5f2b962b3d761a0c7c9e30cdd9c39bf0500a4b9afa491e2f", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "205e5603897939142bf73990c275f4dd8296ddbaa4e39ac3ca84e056474c262b", book: "4b1e1212833ca9b1e9d787848abba60a6b450dcb9bc61b330858416d4f3993ae", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "89018ebc3fe8d8dcc8e9ab7f8f283a28299a2e1ee52f51ceeed365b4dc99b748", book: "379a98f9e38a3f22413df4819105392eec6a2b73308bbf61e5f7fcd3d2470af0", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "70990a35e5e8a6f60d55a9d78fa730d2025c206a8abb3d17d0f0b1086c2f9470", book: "1bb085e5850b6060c627acc90370b70f33e9ce7d8fc376aaee81cb7fbce46723", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "49977a98fa72e1aaa5d4e3ffb8d6bb11b98114e22131c2021637e43397e54f8f", book: "0ca6885cbcbd176b23107009209675d465001c072d326df4305d72aa57bb4be1", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL4 family": { errors: 0, deck: "77549c1ae2f2e21f0d407f7f2e08fc28729631d461bd0cfaee1365b4083ad56d", book: "26a9dea5e55f25f7015b22500fb656ef84ff2aa2969a74cdfafd15af9502d117", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "6c8d0227d94160ddcf8749d16e43574437ac435663b65c3e8d0c219a6ed5c6b3", book: "256ae152b3b45c80ed5da79008c84e93fc330d50cb0926fdcde44ef20c7ed870", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "83e7480acb676f09eae7f2114c37e2fdfb16f04ce507683e0e6d023d274815a7", book: "2ddea6c574854de77564f3f99495c31b05da8f03fe8f950cb3f4f315a45f1bd9", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "75753449745b3e2b98d3aedce0229cad7d4fcff6488413aa0f4d567e43b607f0", book: "e64cf1299883125bfe26c1424b6cc84a7f2f8a1be64a76b22919c0db556ec5cf", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "ca9ca2c84a74006d7b067dc8a46adef53ec347b013fd190c68694c968fc33227", book: "a6f951b174d1035b6599e4b5348922e970a3875967bf2affc467121d9371c812", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HC1 family": { errors: 0, deck: "edeba71d9ed68ee31e00d9a08adbf4eb45ebe292c858937c6a51f2f75e4c738e", book: "634295f5aab905ff12828cffa528069fa1e5de518d823a5306d7dfde632e5494", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "f2d97532ca6da461eac465f069383651c6d6ad17d4f3f432b4755f6cae35132e", book: "556082ea4eec817675c3a4483d34384de8bac80cd211f5c58873d05346c0e49d", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "4bbde36c82bd9e57065eaebcb5f894baf2543379c7ed5b42a7b98fde8e7d8dfe", book: "241929f7c237f5e1c7f55ff10df48c6ed017d16eca28357ec312e0e0fffbb2d2", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "a91e8daa010490ad3c732f462094478fd8580253d8b8c5ac6650616779148512", book: "fdadd0c728b71fcc87c984e1ba1d5578f24d176a1506dc0e4e68619cdcb46bfa", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "330f8a3939cab59147e448f6f2721f99b352b1943e0a371e3f46fe4c4173a675", book: "0baefdb002d49b39feee403f00344775ce95c44c4bacdb9a8bc8676fff0f1092", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC2 family": { errors: 0, deck: "41ed66e7264fdecdf0df2436cae43e24c8c0a6cee8c526b9df12741c85c3ca2e", book: "1a3e798b52add83126a96ecb66dc088548694385fa3bdc4e47a565b9ff38d615", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "8c604f6d4b9688e297ec61c11f85e4c205ab14e30d26773017598e92517c5627", book: "5f465d79924164f6e8bfec55caf078c421fd3a638d94f9074481bdaf278da7b8", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "c92ea89404df19f627a53f5b8b7234861678c9914e033798c90ff1254628018b", book: "26bb14a8e42d08c6b31a99ab69a05e2433b40d2f5d2d6af5749f12cb30ad79d8", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "76adbe3f10ce879e758006c424720c1276a071ededee67c05b66b936180a4daa", book: "7a759f71ab2be2b556ae1e91fb18f985b49c4979a488f6046ab58fc9151e9db0", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "146aa1f41e7230b6abac8a93e1fdb535536cd6cb727ce2411eb8b8eb42e110c5", book: "e221d1cb3a41ed7a1e4797a436246eae27d505e2bcd76c59cb8c19ce5149b836", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC3 family": { errors: 0, deck: "234c24e3df83c7709004a4640a16459a0f12ebc57cc9056b884367fad3db4944", book: "e9abe20dc5c8f6f7fcf94ccf18e15768bb249051bc27d01b3dedc7e17bfeb439", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "12d91b0e69b17aca4dd8ddd1aa16b9de2fe23bb55d9806b4867e1c5f58795513", book: "6dbc142a1fa9dc031226121c0b9d2b713512a84c6a684ad7c7bb581b65bb5d73", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "b17b3469b3275473e7d945af041042282dbdf1163d9c08cb56c7a62f8dee29b5", book: "aff49ce7e717c21c3e156df28c616f0df2358e3a9bbcccac7ba658b28ee8fa87", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "8dc6c26009a16d34db5e194825215db82ac03bd019ee499de61f40500fe6401b", book: "ad77f13bc7d8f375963a247021f67360133aeedd6583be39b099ad6e9ad5c4d2", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "e116fadca11705452d5c6c5b91ff8b2974093450d6b926bda8825d283950024f", book: "1e7abeef2d380c7410bfeae0cbb64d63cf3bc8208aadd0ab93eb10715075cc2c", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC4 family": { errors: 0, deck: "454c0d0459e58c4eca89d667ace846ebb9c4f0f70ac1ba53182b18efcf1b4c7f", book: "7c24d23025a5ff05469495fe6f8b406e32d6f8d9f68075cdc77433a7e59d30cf", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "7e906f2b8c851d55809fd421324ba80ac36eafd4cf625b8ec5bbd5a279cf7cee", book: "e5dcd09e6c92b20892aed017d1e5ff7bca5d761e47ba653528303bf1cd4adcaa", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "a2d8d524408af5bb4983bcfb8331c9db91ba00c417b1d2766dfa47720fcecf6c", book: "d979521d14369437b3d44da28b1881459082977ccf065003855483951a27fd97", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "eee332aea62c51404d502b359f58cf7211d77423bd97c2fdaaef2b8b37cadfde", book: "feba99f212935f40ccd6ff7d02869ef70e28742f1663ddcd141a93d202fd99e3", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "9acf1dc936f4db0a1052874492e26c08f3ef4690d76aa38a08bdf3229987dbbc", book: "7afecbdad08db27daf17b65403d7e1fdcc53f20987f665622e3ed5c6c72634bd", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
};
test('real remainders (D162): S3, B16, B18, +-0.001 rupee and 12 sub-paise books print and export exactly as at the base, at every scope', async () => {
  const got: Record<string, { errors: number; deck: string; book: string; vm: string }> = {};
  for (const [id, mk] of Object.entries(REAL)) {
    const m = await run(mk(), I2());
    for (const [k, o] of m) got[`${id} ${k}`] = { errors: o.errors.length, deck: o.deckBytes ? sha(o.deckBytes) : '-', book: o.bookBytes ? sha(o.bookBytes) : '-', vm: createHash('sha256').update(JSON.stringify(o.vm.scopes)).digest('hex') };
  }
  if (process.env.W153_PRINT) console.log(`REAL ${JSON.stringify(got)}`);
  assert.deepEqual(got, PINNED_REAL);
  for (const [k, v] of Object.entries(got)) assert.equal(v.errors, 0, k);
});

test('F2: the adviser sheet\'s Grand Total holds 0 for -33 + 22 + 11 lakh in either row order (the look-through total at the paisa)', async () => {
  for (const book of [[row(CR, -3.3e6, { folio: 'A3', ...debt }), row(CTRL, 2.2e6, { folio: 'A1' }), row(FX, 1.1e6, { folio: 'A2' })],
    [row(FX, 1.1e6, { folio: 'A2' }), row(CTRL, 2.2e6, { folio: 'A1' }), row(CR, -3.3e6, { folio: 'A3', ...debt })]]) {
    const m = await run(baseWith(book), I2());
    const ad = m.get(keyOf(m, 'advisor:'))!.book;
    assert.deepEqual([ad.get('Portfolio Overview!R4C3'), ad.get('Portfolio Overview!R4C5'), ad.get('Portfolio Overview!R5C5')], ['0', '% CMV: NOT APPLICABLE', ZERO_TOTAL_NOTE]);
  }
});

// Books in which no summed total is zero to the paisa: every output byte-identical to the base 168ada7 (W-153 changes nothing).
// Re-pinned after merging the client-wording piece W-115d1a (7b2782c; the Moderator's decisions D148, D151 and D155 under the
// owner's delegation of 10 Dec 2026): every vm hash unchanged; the decks differ only by that piece's sentences (the negative
// fund named on the Review Snapshot, the overlap lines, the upload wording); the workbooks only in their Audit Log lines.
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "4d9e2cc8196ee85135d44f5b8177b182c42607a4e8e84df5ae475b312caa6362", book: "7c183d19c249a61fb9efa33b53280ad25988fc33af4ca31330e46300cbbc7572", vm: "c4de5a3a1d6333af08cd4f7e1fdb6454c5910d873ad8839c3de8ac3cdf1be681" },
  "Zp client:cl_c8532b731408": { deck: "6039206c790a7bfc6e6388765249c5b3bdfc048925dd9c9ebe57c86c62414aac", book: "aced2f5efd13e3c1c42d9cba73e324afaba3af7052d653c22b62864cbd3615ab", vm: "c4de5a3a1d6333af08cd4f7e1fdb6454c5910d873ad8839c3de8ac3cdf1be681" },
  "Zp advisor:ds_e7fb841f7877": { deck: "1123fbfcca90fcbd8860881a9d0c1d42c9367034b5896fb0641e7abd7c134d8a", book: "ae2027de37f6d3a3a35dababd279e6ef1eb0903fbe19dc618d95c8cbc3f6b7f7", vm: "c4de5a3a1d6333af08cd4f7e1fdb6454c5910d873ad8839c3de8ac3cdf1be681" },
  "Zm family": { deck: "7ad2e3a84dc3680c3c37903578ba5c70bf2a9b18acd56847b17c651b766e3977", book: "1961d80f2f4c0da93c05b8fc06c714372db54b228f1419241d9cf3863b2431ff", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "Zm client:cl_c8532b731408": { deck: "8a24801b09754b0b3a4b42897187077606b9135e562508ac037bef4cea891fa6", book: "8c0d5df5010fd78c5520dd3fdf619811138b8ba80b9e4c2f888665a27eb9ab3b", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "Zm advisor:ds_e7fb841f7877": { deck: "0adca81e0bfd2b05412d59574e173389a11023b91f5202904f9eb17bd659af8f", book: "d4c6fafc423e67578c846a0a2cc31f848f388e21205f6c355cb31dea24398b86", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "Z1r family": { deck: "e874178c45012f08f8f6f3276e0e8c81f66a36ee71fd83671a7322e0dbf4d3f8", book: "7d9f7d7ecaf3440347807f99d5c5c3938e14f86b0216422299b5ae41ba24dccf", vm: "fd0a99d3d3210277152533817571cfe44feb3f44759b5cfaa2c4845306b59cda" },
  "Z1r client:cl_c8532b731408": { deck: "5890c2f69eb4299a15850bfc873fdce011035e7bd8999a7a229a76accdda6d02", book: "9db20f0dbb7347ae88c2648b5a60360e01d9cb13b82e1f72a792e1c58c831756", vm: "fd0a99d3d3210277152533817571cfe44feb3f44759b5cfaa2c4845306b59cda" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "09c4fc3288da5c3ee569eae33f6699fad77e0a6ca4ceef2c2959858a6c18cde3", book: "1fe93d4d860b7cfb2d6be1739c491529fd585992cb8bdc1553507293bee749a7", vm: "fd0a99d3d3210277152533817571cfe44feb3f44759b5cfaa2c4845306b59cda" },
  "T3 family": { deck: "72b9580a2c50455d5425d9a4a660d8170f30073dcafab3ce33dee25814a03e0f", book: "279e95ab9dcc605d8783268d02bd44701603dabdd73ddef0ca84813d9ca2a3d3", vm: "3e66a90c301eabf95ed95f4ee9ae3c48778d329b900cb9e63e6c9d66ad81af7c" },
  "T3 client:cl_c8532b731408": { deck: "c3ffdc8e25e59eb6ed63147a5aeff5d0e4b32169a5c8dae4d81e1bd94edd3054", book: "2eacd3ca1d6319058077255860948a55f9e4ea46b44fd753c6ec469ad64dd485", vm: "3e66a90c301eabf95ed95f4ee9ae3c48778d329b900cb9e63e6c9d66ad81af7c" },
  "T3 advisor:ds_e7fb841f7877": { deck: "93f46f7543ee90023c2dee90031320d247e557245a32064b7f8f165042acadbd", book: "91f70e3304f935b3dbaaf01b3c5016938641d580ff270b1a679cf0ef72864172", vm: "3e66a90c301eabf95ed95f4ee9ae3c48778d329b900cb9e63e6c9d66ad81af7c" },
  "CR12 family": { deck: "ce165e0f10e23f27a89a82897854d03ae1dd2b6ac2f30183ece205edc561ef0f", book: "fa990231880866a2ed306541fe78822a0fb624768859f17e4b3c29315874e4ca", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 client:cl_c8532b731408": { deck: "da5057f91ed323f1dfd897e5921a318ef27009cdfff28dad73ed8da627f0ce95", book: "3291612ae4e0cd6c6fe0a141d79675e09767064d771fef06f04ebfac32515f26", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "57ae6de383800c70c6b3fb372a12c191db2ae7146ea4556c8f6e4bb4faf4c10c", book: "cd325aa8eff4e64dac0da433704cb7d38c3083837c5a4c30724653fdedd6a190", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "N6 family": { deck: "db5f150443d12f236a8def2822405240bc297a6919b5f5ba2197b86d901bb922", book: "e8e0553e7cc7ded908b307466e36c1417b02b4970b10537fb27a73136606144d", vm: "60dd4253a2367f0a29ebf29d7b1f763e12527d88d3339cd1f8d91d86cae32e94" },
  "N6 client:cl_c8532b731408": { deck: "30586149d54e4562b2846a10b9f410747f660da39776c0eaf5c22a4dae072f1c", book: "33a2377310f49594b0a2e9cd07fc414a8050005754679805e3d02d836414f219", vm: "60dd4253a2367f0a29ebf29d7b1f763e12527d88d3339cd1f8d91d86cae32e94" },
  "N6 client:cl_033a95d46079": { deck: "354849ef0fec5a230805b015b728fe0cf3761840e02295f722d5b6643d0e07b1", book: "d642b025d4fdd5d196992946c48454f5a43301dc5e742a5549ea81eb12cc0998", vm: "60dd4253a2367f0a29ebf29d7b1f763e12527d88d3339cd1f8d91d86cae32e94" },
  "N6 advisor:ds_e7fb841f7877": { deck: "dcd93087b7baca4743cce3c2a84d66798ebf72275bb9c2c684371f3d904abcb3", book: "afd2198648e33231870d3f521bda0aad1cda31d51950e6fc25b1ea40fb3b3264", vm: "60dd4253a2367f0a29ebf29d7b1f763e12527d88d3339cd1f8d91d86cae32e94" },
  "N7 family": { deck: "a55dcfb4e1300b87e6d184ec9d1d3a3cc2ac5336e4b5cb3589f0ef80cf2cfeb1", book: "c128e8eae01abc0b8fb220d6e598a2ed1a2c07ff02836db0e4ba5048e58032c6", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "N7 client:cl_c8532b731408": { deck: "95e3c2502c8777a54241e035f591e275a3c8abb7aff1dad63e922418cc22df0a", book: "b1926e98c18abc07a464fccc75773a2b05d2385cdc6ce74eaa80ddea19028eab", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "N7 advisor:ds_e7fb841f7877": { deck: "2b27e431357ed9ac82b6da3dae02709a4da8fb568d00739e59dfaa4a7f64f362", book: "5003ae7a6a91d6f16e8b8751c12d874a55daaa6e87791e76f31e27804b3b715d", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
};
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "f50d24e6bb5d4ed6900e6383f01b630f07f68e9761e053315acfeacdbf97e99a",
  "F02-only-pms": "aba7dfa855133d7fd450ec66dc936aab1e71108d93e6ef18614b685b3a5e73d4",
  "F03-only-shares": "4008ad5dfbb1e705411225e7c67f538ce113ebcbeb77d70bdf943a1bea247e1b",
  "F04-one-holding": "0105059a3d183ca53727e4254bd425e71175f6a46418b1bdd76a2e49a974b937",
  "F05-two-matched-overlap": "626529189ff94517e89d4de7372faf97b4de16eb8fd631765abd14bd72145835",
  "F06-no-benchmark": "95c4a496f0b3b5369315f78b587705a0222fd4ef8797a8e14ebe736f60b360d2",
  "F07-stale-monitors": "2bdcd0aaad9effeee292dac923e976654d2a24eefd78fea134bf4807f81c166a",
  "F08-refused-monitor": "2d4fb3e0fac9abf960a89481b2e157b61bd257932f7071fd2bd5241c36009a32",
  "F09-no-monitors": "b301356d12a3842abe186f7f5493a7f864f9c35aaebbca342faf223f40fc9237",
  "F10-aif-mf-house-cap": "3110b02579104e1cc7bea3ee8f4823a5cfd228a2a6b68c9586bc938396a4a88a",
  "F11-synthetic-book-pack-scope": "a58f487c37cc2b728f8548f1810c959a73522e7a00337bd3ce08c0ad6213444d",
  "F12-two-families-zulu": "fa1717cd1226563b95af4f06e570736c60c5646090aa0d133e7fe3dce4a4e674",
  "F13-debt-only-invented": "5fcd85c7fabbb97f87776df86c928af57264ee2463c6e11f8c6738d976dc7296",
  "F14-gold-and-cash": "9043d41cef9b14be9ce764417387358c20c4bc81d741163cf9404a91700225d6",
  "F15-perf06-shares-missing": "b24114451073e9ecb6c7b81d5fa64fb87f731a234c25faaa6c76d9cd342f5b71",
  "F16-shares-partial-lookthrough": "5b2084572b43401c57527d770d768d44a86ddc89ea7214a0415bb174b31ce610",
  "F17-shares-three-sectors": "4101089207a4a4de040ba0a64ebfa39db83257abb6c690c6a0664d90f6a6d711",
  "F18-low-coverage-many-houses": "39b0d16106f89b2d4d4790a0e585fa89b615462bc431d7d7bbd858a753f3a63f",
  "family-a-all-classes": "f45f87d687abf36bf648b82daa297d2ba8f78564b7dd7a6e205ad2274f2b10a5",
  "family-a-fifty": "bbc84fdffda822b6112f3e03ffbcabdd7d9a0b56152cfc906757e0a65c464055",
};
test('protection: healthy books (1 paisa either side, 1 rupee, three decimals, a Crore file at twelve decimals, N6, N7) and the w115a families do not move', async () => {
  const books: Record<string, [Uint8Array, Uint8Array]> = {
    Zp: [baseWith([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -2999999.99, { folio: 'Z4', ...debt })]), I2()],
    Zm: [baseWith([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -3000000.01, { folio: 'Z4', ...debt })]), I2()],
    Z1r: [baseWith([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -3e6 + 1, { folio: 'Z4', ...debt })]), I2()],
    T3: [exact([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, 1e6, { folio: 'Z4', ...debt })], [1234567.891, 2345678.912, -456789.123], [1e6, 2e6, -4e5], false), I2()],
    CR12: [exact([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, 1e6, { folio: 'Z4', ...debt })], [0.123456789012, 0.234567890123, 0.034567890123], [0.1, 0.2, 0.03], true), I2()],
    N6: [baseWith([row(CTRL, 1e6, { folio: 'Z2' }), row(CR, -3e6, { folio: 'Z4', ...debt }), row(FX, 1e6, { folio: 'Z5', client: C2 })]), irrOf([[C, CTRL, 'B'], [C2, FX, 'A']])],
    N7: [baseWith([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 1e6, { folio: 'Z5' }), row(CR, -5e6, { folio: 'Z4', ...debt })]), irrOf([[C, CTRL, 'A'], [C, FX, 'A']])],
  };
  const got: Record<string, { deck: string; book: string; vm: string }> = {};
  for (const [id, [b, i]] of Object.entries(books)) {
    const m = await run(b, i);
    for (const [k, o] of m) {
      assert.deepEqual(o.errors, [], `${id} ${k}`);
      got[`${id} ${k}`] = { deck: sha(o.deckBytes!), book: sha(o.bookBytes!), vm: createHash('sha256').update(JSON.stringify(o.vm.scopes)).digest('hex') };
    }
    if (id === 'Zp') assert.equal(count(texts(m.get('family')!), ZERO_TOTAL_NOTE), 0, '+0.01 rupee is not zero');
    if (id === 'Zm') assert.ok(count(texts(m.get('family')!), NEGATIVE_TOTAL_NOTE) > 0, '-0.01 rupee is below zero');
    if (id === 'Zm') assert.ok(count(texts(m.get(keyOf(m, 'client:'))!), CLIENT_NEGATIVE_TOTAL_NOTE) > 0);
  }
  const fams: Record<string, string> = {};
  for (const f of families()) fams[f.id] = sha((await fullDeckOf(f)).bytes);
  if (process.env.W153_PRINT) console.log(JSON.stringify({ got, fams }));
  assert.deepEqual(got, PINNED);
  assert.deepEqual(fams, PINNED_W115A);
});
