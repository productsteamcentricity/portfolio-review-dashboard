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
// W-154 re-pin (the Moderator's decisions D178 and D185 under the owner's delegation of 10 Dec 2026; he can overturn
// them): B16, P001, HR1, HR3, HL1, HL3, HC1 and HC3 name, in their D11 note, a holding without flows that has no
// contribution. Diffed unhashed (screen view-model, workbook cells, slide text and slide notes) against the base 7c4e30c,
// the accepted differences only: (1) the note's clause ("so any contribution they have uses the base file's XIRR" where
// some contribute, none where none does) with its `contribution` / `noContribution` key, and the Audit Log's own byte and
// hash lines; (2) D184: on the Contributors slide of the six H family scopes the shortened note names one holding fewer
// ("and 1 other holding", the count right) and the scope label returns to the face from the slide notes.
// W-160 (D186 (2), D187): the workbook of every scope with a line whose own market value is below zero moves: column K
// (Invested Coverage) of that line is blank with "Invested Coverage: NOT APPLICABLE" in its status, the K formulas leave
// _manifest, and Read Me and Controls gains the existing note "A dash marks a figure that is missing: not applicable.".
// Diffed unhashed against the base 1a18cbb at every scope: nothing else differs; decks and vm unchanged.
// W-163 (D189, D191): re-pinned after an unhashed dump of base e0de82f and the head: decided slide words only; the workbooks
// only through their Audit Log lines on the deck. NOT re-pinned: the family decks of HR1, HR3, HL1, HL3, HC1 and HC3, where the
// longer D11 note sends the scope label "Family." from the Contributors face to its notes page (D184's state); a Moderator's
// decision, reported in W-163's Gate A.
// W-163 (D192): the six family decks HR1, HR3, HL1, HL3, HC1 and HC3 move: the longer note "portfolio file" sends the scope label
// "Family." from the Contributors (C-24) face to that slide's notes page (D114's mechanism, accepted by D192). Diffed unhashed against the
// base e0de82f: nothing else differs but the decided words; the workbooks (hash) are unchanged.
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "5a25f563822e2fc73711fbb3d8dd7581e0a445baa983bb56c413e0c4d333fb53", book: "75530955bf64a515c9cbe327db12f7606397792a7e0dbb78178e3ec9a7b2bae6", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "3d147a750dcf5dcae175a48a3d1627123ee0d494a825e770c6f30091cd3d105a", book: "c4d2d861f0c6d80e41ccdff9894303367fb34888e9c97f045f63ca9e4ec384af", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "3ba8f493c8eba95b56880928c31842ee382698036cf56e8d1719d3f1f06ea5e5", book: "d574bae9e44dac834659d858ade78b99268a6bbbb60da614a92008e16375e5e5", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "B16 family": { errors: 0, deck: "094f484f7daaa39c5fd6081282aaf12bcf026d83f54f44c0eeec9e158a3c0eac", book: "45d72230ca184063a48d0ee8d2262d202f4bc15a67d2edfc29884e8601ad2684", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "a214d68975ade7ca70d2f04300fccc40f96f5982bda4c77b63a15256611511ce", book: "132d9a72f8f025914f3bae44396c40a8108139e80842c73bc33c14c97d86e378", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "17590c375bd98ab4cfa38e44a197dfa77ab54bbb35af532f3e5385e4479f57ab", book: "9af30af03d9b9aa8ad7b146c91b3576cacc1221901cf0b566effd95185cc3eb4", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B18 family": { errors: 0, deck: "4a351e4b6d9e356c3499c49323da40b3ecfd57ceb64e4b6f6a6d084078facc5f", book: "f7a553798c3768ca05c8cd1b6a2709954ae1d93c93aa08788adb89aff371f637", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "093cb79b724d737479161103d95ea6f1bbea59a84a2c31da59e27e0ebcd27de9", book: "2460b9ece468bec8f3e3242e69253e602b57c110c2b5cc609abb807923f24b36", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "d1b654a142206d25068d2ed1e50485a07979cb1153c282e2aa02eceaebd51e1f", book: "515792948ac8770b7021adfa2a897a45b0b4ba2fd4a256c79959886afaf4c2e9", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "P001 family": { errors: 0, deck: "7fe571d9dae152e45b7f8b37ba79bb5b4908a949ae0ca9b5649df1cf9016abbf", book: "2962ffb3749c6240c97a618b3ccc3ac95b23b060262b98fb87943f12da603074", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "67428b7e673f082b61908b7ef4921aa4f572c1be4c26265898a9c00f1fe80661", book: "020274a3a9327f180917156c03065233cfc165801f4df3bfc45d701b5533e50e", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "20290ce9f6a54a63f5e8db7534bea17b7678be01591f5849b103ca2aa28a8e69", book: "00fc02ac04a667a31f701f8f61a72d46739c81362de7028f18d815d04b6a29c9", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "M001 family": { errors: 0, deck: "5a25f563822e2fc73711fbb3d8dd7581e0a445baa983bb56c413e0c4d333fb53", book: "a5e424d19d39d5bc102f0efe16651e66b70bf58bf9f27b58a1ba60113ed40690", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "3d147a750dcf5dcae175a48a3d1627123ee0d494a825e770c6f30091cd3d105a", book: "ad60b3b589351e7e8e57b80e6536a3dd47eeafb0095426306c7b1e124edc3048", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "3ba8f493c8eba95b56880928c31842ee382698036cf56e8d1719d3f1f06ea5e5", book: "00b3336911992cfdf6d4ff9e0ddd0e5dafffbf06bd38679dd1ed0a5ea44ae8fa", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "HR1 family": { errors: 0, deck: "f9565f88879b7896e15b2a092bff0cf7398a5d560141747f39dfeb3be9dabc47", book: "f2a67531eb37e321d96c1ec36d8fbe6c187a1e2162c1e215c8286d23b18d4bb8", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "21072945ec3711c755ec89addf687f61710b56aa041ccf301757bd6129858e75", book: "94efdd32ebafc3a1802e9e87c08e8435fd2a1e53dc85bf6e3193c7990abc5184", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "3b2edaec1015c192aff1f65c032f7b69fd26ad8f7595b7250b928953c0ea8ed6", book: "2dfb91c65f080c754a246f646b81de61f1123dfdec3cb6383dad06a696148763", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "bb05c4e6a808082a8b4732a15f4e526440eb82494401b3b5f8c4671ab9974748", book: "2848cc1c14dfe63dc4f5c2205dcbe107972f213f9c9e88b64e7b882d89360758", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "98f51ec58b81e5d0bf71f4ccf9e0c1d8550c20b1e762ad1f574dfd5c192970dd", book: "b7af82c206b6f22a38b2e036542747f5a42090244cde63eb6d28b2773946fbe8", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR2 family": { errors: 0, deck: "495ff8f7998c6739ba9abbd7a084fcd4431efc7b0a54de76213405d6c87d6d80", book: "df3626ab0d8a81dcc0f3a57f91160ce488262ecff62833ae9aec8b06394ceb04", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "4de7546f8891e73afb617fe74b281d1ee55ca8247cb45d44e01e93949683bf87", book: "bb0f0911bd505b749d4a4ebfefad5f73fe4aed749a2a8468e85e9a5bea42d95e", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "a3adb5c7d38eb202b99f1f3613831918ef767c15f8f1011ed766a48e4e4068d9", book: "d1f36de43080c92c3f90f802d62feba9d0746a49d35b6094bf8b4cd1453e886d", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "d3419ffbbdfd48b694c54bd2b1ace40a057a73d262e24d8df4317798a81343ae", book: "57753cd548446304b7406ec0ba357307c6659c7dafe0ad4e2cfe6113126ba552", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "dceb446338e2cabd8d62254d788b7ec61133f3d22c04f7972094a2fe1bd92a0a", book: "6248f6b7f58191cd940b544b7a05ee51c90c2243fd75f2e6530814b3f2c81a5f", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR3 family": { errors: 0, deck: "18aa1d1c21949095fa37204a02455aaac3c0d9f19e9b3fe0fea5652d6df5f6a6", book: "5cd9ca159947a51b0695b2622c764f859d361ee5ff3b4dd81d94d1889e4716d9", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "e125f78255e8887e0d37433f43a55f5f24c9bc1591be1688d98492fd5b83d8f1", book: "a7aa013209fb48059fdb9fa7d35d27e105f06115486e2dc48456442a0d77a655", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "4a35f806e636b743fe9d610a25feefbd572a41eabf4612ac2baff6e617d93f0c", book: "499233cb87ca13b77182e84eb5e593dd04ab463438a659c33b386b6378425119", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "30d2d6e1eef0f1b5405696ab95c9b666adb0348b12a94192a7c3107d7c308440", book: "bb9a79ff36972ee52a8a5d4e333186af1696bbec1159d555227a24a97a7c3717", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d047a580646f2cd8c1b332c5b7a4315b94068bee2a9f960ad9fd15725fac7f20", book: "9cb3ddf977b683d16536683f5080eb972d445545f406e1a87a85ad6d193440a9", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR4 family": { errors: 0, deck: "e17c78b52765f98e0da96c960b94a1e200a7b63e7b92c4de5ca3222bb17cd0f2", book: "e49d593b4f04bc810f3e161bd411a2dc45a01bbba7ce0675a5f1e6d81557de8e", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "80bf105ec6cc44e40151224a6bf67035fe46031f72a8e3d2831138b3db62f2d9", book: "3dd6add1894928f7ce90c0377a3a98dc630cd5bd72a5b118b5fb4d0797e998a5", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "4c3a0b3da31df4709850b290b75931c9709af6d0cf339a8fe39e94d3d1478015", book: "e71321b4d28e25f483eaf77444a717b062320906d5419230a607a514cd707f3a", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "cdc611eada4c5203f474251ac3d2c099fddc9b38b699e2e08022d3ace067b530", book: "87f75c277926703a86a51ae16fd6e44951a47aeb25baf50eb3a1e29b26d6a604", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "78a03f0e88722ec15e4cf9a94e078cb12b60bfc537bc907200ae4b215528954d", book: "ee26e4fb154c642d360cafd7747c52b2f2ab58356c028cd83f4ac3726afbeef2", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HL1 family": { errors: 0, deck: "7bec01e8c0f50b2cff22f3ab5a857654abf96eeb7024f64f49612da8eeee8309", book: "419c404921a315c424825345675a4cbe1df5b3983c34e578a6069bb65f9061d2", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "21072945ec3711c755ec89addf687f61710b56aa041ccf301757bd6129858e75", book: "604359759d3aced52cf1565712ad2a9e5e2490df8ea0c76d72896639fa3c5107", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "3b2edaec1015c192aff1f65c032f7b69fd26ad8f7595b7250b928953c0ea8ed6", book: "44031a858ef371fd285fdf13a08724d0643990d83e62ac926ffc34d60fa15115", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "bb05c4e6a808082a8b4732a15f4e526440eb82494401b3b5f8c4671ab9974748", book: "72e4f2df0c0bf5136d464b4562f563b4c6c3fb07473f8bf55d1495d5da9f8bf7", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "98f51ec58b81e5d0bf71f4ccf9e0c1d8550c20b1e762ad1f574dfd5c192970dd", book: "b5a9b771dcdca1fb481c24f1caa05efc4932f0b81bcad47041258dc9e86867f4", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL2 family": { errors: 0, deck: "6e442edcef0d74931e4bf7d85c96b6eaddbf8dbb9c7f2c43aca4c77ca98ef06c", book: "6b0d4eede12dd26a8ba0a8e117ba1de04bddd444bac0bf1af722b0cd1b951fa1", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "4de7546f8891e73afb617fe74b281d1ee55ca8247cb45d44e01e93949683bf87", book: "1fe4bc02bf2bb59b4bbd8be778b7145ffaa0ef685a3e6adecf77c6006fdde91f", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "a3adb5c7d38eb202b99f1f3613831918ef767c15f8f1011ed766a48e4e4068d9", book: "b0249c24e487f4ee32fb9be6a0d54100d0b4f353b0b8245489fa1c5e791478b4", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "d3419ffbbdfd48b694c54bd2b1ace40a057a73d262e24d8df4317798a81343ae", book: "81cfc79f6e7067681b124298dbb6da666e4acd6d8d91f030fbe157f5c832bddf", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "dceb446338e2cabd8d62254d788b7ec61133f3d22c04f7972094a2fe1bd92a0a", book: "a4f83296d45fe579a665b301e618b7f4a319ed1a545e04648869de9166b83bdf", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL3 family": { errors: 0, deck: "79cea1495386b563aaa125d546ff787f7e4edbabf5c325f1d3bbbf8ebcd1cc6e", book: "a2d3176c11b5411bfa50bd461d204e45e892143a61e99b452540027490af7337", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "f8b851e3c06daa8a462c64c4eabc135b6c918548a3e1105080efc99c63dd9324", book: "41228f63d0946e8e6943adce2380515bbb84b085935d67809bb246f6a146301f", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "387640ff6eb38ff0df0fb0dc9c6f450ae9bf1804427abf0a93c5d0e9b122996a", book: "8e0e46c95eadbb4ce23b0a8beca1da807c2d3701ad5a5bc8d147f2ebd3570bac", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "30d2d6e1eef0f1b5405696ab95c9b666adb0348b12a94192a7c3107d7c308440", book: "e52049ee0d91185ad22a6df235f69af0e0b3b3eebb7ce0c0088897bdb7ed8146", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "153d619e0d8c8fdbfa093a604c56c3037f884c4de09bddbff0f2dfa301da54b7", book: "71a78e701d36f84bc0ae85fa5f1897d207ea8b40085a99b40a8c3d7644a6dbff", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL4 family": { errors: 0, deck: "601b237a3461c35bee70dd48911f2981eca213c62612b2c4b6a51c6bd6c92fc6", book: "6824aeb3233cbf8715fdf39dbc531f8abed9b1f3188922056045a269dd78e171", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "80bf105ec6cc44e40151224a6bf67035fe46031f72a8e3d2831138b3db62f2d9", book: "576542b76fb43e64ae0ccab3778af04cd3ccc1abbd9038aca19884f85791117b", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "4c3a0b3da31df4709850b290b75931c9709af6d0cf339a8fe39e94d3d1478015", book: "cc1fd1ad426fa600b13dcb3798ec7d7478ffcc858e624b6ba57e482a59bf4000", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "cdc611eada4c5203f474251ac3d2c099fddc9b38b699e2e08022d3ace067b530", book: "36b48d534dd772661ac1a2ea715edccf184c8f7538e6921b436e0101d4b5c1a2", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "78a03f0e88722ec15e4cf9a94e078cb12b60bfc537bc907200ae4b215528954d", book: "bd8b48584ed58191c6fba31efc3dc8dd142f7a9941fd1954a3f982cbc45cd16f", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HC1 family": { errors: 0, deck: "8441513bd36bacba96a1a8820aba83031a3fe4b41e9fb11e6dd7ad389f7cd729", book: "bf25a73f6aa9ffc71bfd8f514e2993d2a18aa3734179914a9266949dba1ad465", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "085ad677e4f7182a1f7712414d2d236d74f50f4cc813614fee069980d9dfbf3c", book: "296a54eb9dc76c301b243c9b64b5a28417f08add6c0a34956153b065133f77e5", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "23134293715decc307f67f86d81aab8c241408a5c0a661c0726a97cb7ee88c41", book: "b2fc612f0515d801f2517399b72a4dee72efc7fd8ca384186933539c7cc8d666", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "8f111062243f096e49adf0ab7a7c525e608efd897b67627b8b39ee3d182972bf", book: "60310492e9106f1b519c30d0e3cc96d487643f1b9d6217fcbae0b8405b769068", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "0af0b02e7237183c6257b6d498bb7e39e7908ba63393564a3e8f486dc129c84d", book: "2ce82cccdd0a2052b0c4157d731fa5c8bc8931323b77f3cb8eaf132a52497a90", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC2 family": { errors: 0, deck: "75f0e1a377195fa716ff8f954ddfcd6221e56c54771e6a970152fedfa08206b2", book: "88f7113c771366096396c99c9ae0101c0f8655e0b937424406483b9185b9fa6d", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "ee30ef7b158241df228ddcc2df3c16936f7b1e80ee6654455045f8b507fe714a", book: "4b1fbc5c45ada5c4a8f3821851edaf3f0ffa70e9e402eb638cb198277f11b82f", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "b43d21e8ac6fba5f03a6683b7a8c2842240da804cdd5116b7d91efc64278024c", book: "3b1b22c3ebef1141e5c9d65ca0dfc8a6ba5ccfa5edeb2ec3ec93fd33807288f0", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "c76fd3a482f3107bef86f2b4f3a8b6268c04fbba432ce7705636b52c3a575596", book: "8e9fcf1fbfef6efe1156eb162cfab980613de9d8dde8c70bfd1ff034ce0ecb61", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "1d7d3843fcad5ae72706bb710b21cc9016948ceacd98565aa347a12417b41aba", book: "bc4f08b926a5c2be2c46bad398db0f43190fd1b5a8189341401e66f5304f2a0c", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC3 family": { errors: 0, deck: "0bafc5b9acae7060ce565a0f36b0ba606fc4686a0f3d34f44d49ebce320b8523", book: "12121d0c9793bfd5fbc426c9671539f6c6c044f8558986f846d8bab11cd0b833", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "61a731bb3d79f22a51be176bcc7986d35d252f199a71a85ab826322d40285069", book: "e59f7e61ff98460a56485a9fc8d5fe7b8dbff40aec5f62fb38f23166a482ce76", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "0d82b58f278ad67ac05ec9039c1ebf6e26e1ccb205e07dfbeb125c473d3cba5d", book: "7f1cd76bfd74f4160260fa976f343ce7f1a066e95cc2dc19acbbc3fd66f15b12", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "e3eb6bf1bc534f81435bb1f3529c8a640c9233db406468df77d1669513a78f7b", book: "718f0c173939a60e57c9c4b16a1e3e1a8901cd27fc48ffa9f17f558a2ad7cd54", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "fd7fd96858f5fdf98c570fd0e49be47112966f5e4df9187f341d80298f07ed42", book: "15b402a085b525249aff30bc36ce9a2b6b023e6d0565c67c3554f90c2434dac0", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC4 family": { errors: 0, deck: "fc4e7742eaabf4a327ddad4801affb1befaed0a172712901d9e7123748d9df46", book: "3cfdbe8a1201e74665fef624333b6b65a5574df0ca4bf7e40a10a844f9ac6c78", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "cf2a21d7b08fbc3dc21360af6abe8dada53b07ef4b6045b0b94f10d3a460bdd6", book: "7290dd38d3e143011f9815bf88c8193217ff6db7cdd0873a84496ce9a1dd5a77", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "ae0cfedc5547ada458ab08a84bad2475bd5c8f513732e4e4a11d0c757028ff25", book: "0baa402f8dfd7da5f66b671c5b1dfa769904e5fa7ef40115d1b4ab11d6b462e5", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "36d18380362fa92487d096f985a4a37c4f6c324ec3ae1e385e1a4fa66505a948", book: "50a22668c54340431f33ac3b18eb4ad4ad40e8fb15644bc241f43dbe8e678af0", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "80bd4c05ce4f82c9c5e050b414a840d52687a6ea5d6e46c90f7f7665292b7742", book: "45c088f7bae7c3b595055d5216fce65377a2e0e671d6e69b0b9345483cee27ec", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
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
// W-154 re-pin (the Moderator's decision D178 under the owner's delegation of 10 Dec 2026; he can overturn it): Zp, Z1r
// and T3 hold a Credit holding without flows that is left out of the contributions (value not above 0) in a positive scope,
// so its D11 note loses "so its contribution uses the base file's XIRR (D11)" on every scope (vm: that text and
// `noContribution: true`; deck: the same note without "(D11)"; book: the Fund IRR note cells and the Audit Log line). Diffed
// unhashed against the base 7c4e30c: nothing else differs. Every other pin here is unchanged.
// W-160 (D186 (2), D187): the workbook of every scope with a line whose own market value is below zero moves: column K
// (Invested Coverage) of that line is blank with "Invested Coverage: NOT APPLICABLE" in its status, the K formulas leave
// _manifest, and Read Me and Controls gains the existing note "A dash marks a figure that is missing: not applicable.".
// Diffed unhashed against the base 1a18cbb at every scope: nothing else differs; decks and vm unchanged.
// W-163 (the Moderator's decisions D189 and D191 under the owner's delegation of 10 Dec 2026; he can overturn them): re-pinned
// after an unhashed dump of base e0de82f and the head (slides, notes pages, workbook cells): the decks move by the decided
// slide words only (sentences move between the footnote and the on-slide notes box; no page, row or name list moves), the
// workbooks only through their Audit Log lines on the deck (its bytes and SHA-256).
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "ffc2a805881f387471d668c58a7a00949b7aacc5965f71b618f081c554098bb2", book: "d202e38531bf75712e2bdd05d1960897fc8193394d067374e8e7a0b1afe4dbf0", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp client:cl_c8532b731408": { deck: "37ad04d9580cbf7e5d5af917fcf1529f517a86f8b4183a1d74dda1ee7b74a7d8", book: "3d9020db54afee080604a5457c19f13153dd85c8355c30b58a9f3a3983bc8454", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp advisor:ds_e7fb841f7877": { deck: "a19d4438489b9255575e68aab43021786fb4d365d8c4bcadf9beda331cd91c2e", book: "43463354a16cc4adcfa4933e6d80b0cb2de0001175456bac3f7bb2746b817304", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zm family": { deck: "5a25f563822e2fc73711fbb3d8dd7581e0a445baa983bb56c413e0c4d333fb53", book: "7424f75ff9690a47d78f1daf0c8dcfb2f1816f2aceffb8074076b5f13ebdcef1", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm client:cl_c8532b731408": { deck: "3d147a750dcf5dcae175a48a3d1627123ee0d494a825e770c6f30091cd3d105a", book: "ac67e80097c993904820bede8a46cd2f8b1172fb55b4b8066997386c1464721e", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm advisor:ds_e7fb841f7877": { deck: "3ba8f493c8eba95b56880928c31842ee382698036cf56e8d1719d3f1f06ea5e5", book: "9aa86f66bc0add231c39a7daada4638fc1f26a59982e1ba9d9362dc97151a59f", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Z1r family": { deck: "ce074cc1ff92a8130a182318c3bc5c080fafb93f7888d8eb13c1d55934bbc3ff", book: "13aedf23f68ea390364208fb0efa043dc23588ce15d9418e817dba0b2f83f1f1", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r client:cl_c8532b731408": { deck: "66419a4b6dcebea33469e97cede18943d9e3740f2f597e8ad103f873be8bc4ae", book: "aed039727218bf77fd87f7ccce5cc402d0c519df76d2e15a3008634fd0e007b5", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "cdba6ff333b4563b0f910e4ed40a8af747f7800c7f8b8a0394ce7049d999941e", book: "627953d5e19cd0b9f3e1ccc446b6dd457a28eaffd90c5b13c4e0182dbf4f9d75", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "T3 family": { deck: "ea94ee71d844864e541553541fe5de0a4c1c8a59048a54e7afac38f87f4c162f", book: "b814480a08ca703ac31ee7cc39b70e52c9cd344b4378b247ad14976bda823116", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 client:cl_c8532b731408": { deck: "a70035cbbb8a2683dc3ebcdbd9d01894057e6dbe304f3be68132d0988377da1d", book: "38e57ea71aa3c2494355b8b5ed59e36300fd6f9538f9cd0cb8e4c27e640df113", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 advisor:ds_e7fb841f7877": { deck: "b95257c11233cc64648eb3042d33dab9845ae80b9ec2d9270a328f19a5314d11", book: "fc35f56bd6eef994306fbf2094c3bc0971c5842f8ed31455690c84c437030874", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "CR12 family": { deck: "7066165aa0b55d6141dd6ff193b928ddaaf50c1c93fef734889431861fa5fc95", book: "d3f176539321d08d5a7d807b025892f883c18765e92cb923d3e1c904ddf0dc6a", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 client:cl_c8532b731408": { deck: "d6b4132b5ca6d464e11c788b609560df557b737e252c0a7be37fa60d99308fa9", book: "fdf1078a4b43c5fe665cfc4483b99398a5946929528767c7fe8f233139ba04e8", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "0976a06ccf73f0b3f2f3900467b1ec3c89736cb4e6503a9107c4454ef5a4e444", book: "04dcb47e59f44fea6ea742c32a3864785460d486c5326ab23b494a92f4dadf44", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "N6 family": { deck: "b8c0e217401f200402b5b666fb2757e888dc47399abc990b47170aad2a26229d", book: "83e32f0745410cb64c93341a6f60f253da4b4a7f5085f5fda41ee892adeb32c9", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_c8532b731408": { deck: "2ace35d83d9517d7305db119629934c9fcaea3ddc5a37529684399eb9ce509a9", book: "7f573a59fa4958ac7272a7e4d5c0a01302e0a77f4a30b16a57c71495791f3a27", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_033a95d46079": { deck: "dfcd5a07e650fcc9dfad8de01e4916fd5019e15dcc4ffcc16371cd805750844f", book: "c1ab2223c033c2bfc65a8280d568b22b8001c47ce1e87861db5a3697febed8bb", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 advisor:ds_e7fb841f7877": { deck: "0196616b030faa6e9505cc0bf3c251d9324d930c6d025d1e12e8b8c8a55b6e79", book: "c0ff74bfd326a68dbe8ca312f4541a0211f6a43d1b3d8c7f764a072dfa168467", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N7 family": { deck: "9f46e474cb12c09fd47cc299d56eb351b49243c9616b85dc2ccb012f18248624", book: "6268774a3f8afd2af65f53c292f3fadeb117e23bd5a1d614e9c0580bce8a8987", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 client:cl_c8532b731408": { deck: "09cd49dece86b5b449159cedb149c1529e7f38f06ed08d1c5e85ce7bb205e554", book: "bffd4e196da43351723c7a3893ef5a79d8cef6903be4e499a722890c03c63d5f", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 advisor:ds_e7fb841f7877": { deck: "d3800c6ce77cf340e668eb9eef376073c7c808d1788e43b6cce40ee02c1b23ab", book: "e6367a0467de9cd4ae5f3f3ddf96b6017ef74304f838a49f0934a7bba31b87b8", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
};
// PINNED_W115A re-pinned by the November 2026 data refresh (the data blocks as on 30 Nov 2026; no code change): the
// decks print the month's dates and figures ("Equity analytics as on 30 Nov 2026", market-cap, sector, company and
// overlap shares, the PERF-06 lines); with the October data at the same code the old values are reproduced.
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "d5db1c9883d1cf7d86860ad81c4c5d69e61f8e12e2d889108a709321a45bb69a",
  "F02-only-pms": "2143a4d571f88f336e7142dfb3404681266e462a17bc8c8d01c53c9ca68e3fff",
  "F03-only-shares": "ff9e2ac9bc72c9776a56d8d8ee7a083569ceabcadb32fa4a16c045a25a630d9c",
  "F04-one-holding": "816651a249f4b133cf05426a0c3db9d8e25f16551a31e8ac913aa7809d0aff35",
  "F05-two-matched-overlap": "77c5c1b8b1bf373eed50f520dfdd664b37487f47c4d776bec1fa96f8803a1242",
  "F06-no-benchmark": "1dae16a017cc71b58415f172b483e1318a84ae9dfa85342f1b91fde5a57c9048",
  "F07-stale-monitors": "b1cbbdc26233c5d56933d65a24df2087606091a20b08751cff1d3775e2c7124a",
  "F08-refused-monitor": "42ae80083a493e98a119a0bd131b4de8f5017d793ac85b11e9ed39344f78efe9",
  "F09-no-monitors": "1f97214107efd1baac09b837c5df98e3a4d8fa8840e300fb53735e64399b84be",
  "F10-aif-mf-house-cap": "53a2a12882103bcf948abe4f6fa3775cb1d80fc7aa3bfa4db288ec326845c082",
  "F11-synthetic-book-pack-scope": "10bcb886804d7b7ed986113f09c18087d3298e0172bab0d144febb0648f91e07",
  "F12-two-families-zulu": "ccc63fa2babcf6a5d0b915b4cf37af4f0eaec344d656f29dd42d9c51cbfd3af8",
  "F13-debt-only-invented": "e5dce363536385fb63a9743beaa302d4ea703c73d380058b7b92ef6b58186eef",
  "F14-gold-and-cash": "beb277e6dd214afdcd5d5f8c22b226af778a5e5fb6cea1bcb56ca78df371a51c",
  "F15-perf06-shares-missing": "a590735e6df9e94ddf0b0466bf6269a81b0e3a9e093227f8a3c5b4b2072a3627",
  "F16-shares-partial-lookthrough": "64d3d2edce1e53d13c50067e27d5cc607a540386a762319fa748a7d4ec5cb3a9",
  "F17-shares-three-sectors": "9a9e1865b9002aed266da8bc7bd37821547e438e95aa921fa619f98ae818b2e7",
  "F18-low-coverage-many-houses": "b12df33d555453bc3edbd800f34cee11aa70dc5e0bc09609d9c81e1b0da5ac1c",
  "family-a-all-classes": "bac82476aad5186eb0827338efa5ce81d3af2d743f7bd402c1fdcb0c3cf65413",
  "family-a-fifty": "3720d4859ccb8aeca69ec1f1328e5211fb1b586b8e372af02f697af36384bd4b",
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
