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
  "S3 family": { errors: 0, deck: "49821d61c214e212fe47bede77991901c88523f2e1f81c93b9a05679441078d2", book: "18da2fd07937f65c1a214fa91b28d393156f049229e0c3b83958d82d60641044", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "1615fc379102ac7f5e6b6b07826767e53d47799c890e12bdc9dcaeb76154d5f0", book: "9728917153d764a2cae631c2b943ca876232ffeed34e0bd7de308b9632f07cff", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "91d21cdd58d07dc87a8a739eeea3a64aa522e5cf56786ad8ef5e8cc0242ea076", book: "547b98f394da1b59901d42fe90fe7497dbc6424a36101f67f2997e501fc9956d", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "B16 family": { errors: 0, deck: "2136156202c2f3b5c588b66b9e2c1714e4a42830c83435a030398ac3a857a3b1", book: "bdf71a9c6dc96d7cb88cc7bb1b9a23fdb6cde397fafd48bf888695258752d2e7", vm: "f124774ce6d5f81cf802a29f77cb187ff03aa4fcfb1f14090cf117f05a6ba6a7" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "367f3518b3075b2b159a005158b2f323d9b35e22f7d014575e062f5ba418a802", book: "e316ba4175bec3d31590f665cd9bf5486a28f08f1408990c8bc46355afb5fc49", vm: "f124774ce6d5f81cf802a29f77cb187ff03aa4fcfb1f14090cf117f05a6ba6a7" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "f3d0b5a2c54bbd1854ca8836f19668349249cf58f7f6a79df3083bbf2c7ef129", book: "bbb36b0fb093cf84c12c3633a21421ef44b162ce7f0901f04b98b1b6088a0a47", vm: "f124774ce6d5f81cf802a29f77cb187ff03aa4fcfb1f14090cf117f05a6ba6a7" },
  "B18 family": { errors: 0, deck: "d2ae71579b89afd42ab19f2fa7906f85250d67808d1c021e9210c5b8ce197848", book: "d930752e1d4d7f0bd8eb66b75a0342e52f8970f34e03a69d7c1ea73d76937910", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "e79d3ceaabcea677f5a1a1d7b391c8541ba32524ea4dfe521c5301f5bd9a443d", book: "8fe8f5ea732d87fc1854c156eddb7e95eb085a84102fdb7c6e8981ca33d0474b", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "16c6ed3991bea32ed5bd6a1f9f7d84b0157255f2b2643a821318d91ea5f74527", book: "636d449df12659d762575212579757f48c9ca1c5ad86d041b98ac8105a899e57", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "P001 family": { errors: 0, deck: "5d6275a0da0b907433678561cc555c6ce041221b1f08c2e9a0d1c2c9a475f8ca", book: "7e36b0a479770fac0a34684abd8c02b4fd57e113d44f088ec94cc0d4410940ee", vm: "7e55a3d0d12c458fda4baa79db45caff38f89173794c19340a23654086805eeb" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "01d3e2639912ea0b1d8a661e69e3731c434c9f134372b9564261a8dbade6be58", book: "04718290cd2b349505c04412e5d994bb8464f051f0627e9c7720041f488c8c65", vm: "7e55a3d0d12c458fda4baa79db45caff38f89173794c19340a23654086805eeb" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "f95db9c6bce008a1e52560c94489fa3fece6d8d25e6d17594d4384c4f20e2ffd", book: "2bfc27f8114f4a8270e563e185734f8c391513400c237f6eb149ac14390ba4a9", vm: "7e55a3d0d12c458fda4baa79db45caff38f89173794c19340a23654086805eeb" },
  "M001 family": { errors: 0, deck: "49821d61c214e212fe47bede77991901c88523f2e1f81c93b9a05679441078d2", book: "51768895a3e0c97737b4871161382c61c35e71eb840a2f5c64492084b49a67ef", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "1615fc379102ac7f5e6b6b07826767e53d47799c890e12bdc9dcaeb76154d5f0", book: "8a42d15bd7ed08bccb6e3c9ab561037496e3f3710683e469ff962a8b6737aa19", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "91d21cdd58d07dc87a8a739eeea3a64aa522e5cf56786ad8ef5e8cc0242ea076", book: "ff1b6003e641a47b14556ebb03857aef6e6cceeba8edb67299b257ecd12fdbfb", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "HR1 family": { errors: 0, deck: "280488e6d7195357a87431f19428f4a218f41681c4ccbd2fb5ab778c57bc47f2", book: "10a6b400e4ca57e4700d20b067874e88c5bbe9641ca2c4222ed39a3824afe535", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "e4ba157e58a0fd106e2cce07c2771c53dfecb49b8ea2f7ccc1a0c0dd572a3d5f", book: "7af40407add9e9d9b6f10e5ef9301b9d33e2c884102cccadb5ef8c7de996d803", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "c143286b43e14219dec4080532b3ca08248dab49678b0362e8092f281e5800e0", book: "73ac31b74a33a1097f839aafa92b405fcaa5dac73e5d00f0a82d3aeeffeb9259", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "c7dcbea5657c12f323f4732db8f07473feabeb5d4cfb67a425b2a01004c73a6f", book: "246f07180d734844177916c6370de321fb67339bd746e374ebc47183fedab86e", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "65fdae4b069a5a396fa43a547395a3fb695a71ddfad78daca2cd2d5aaffb933a", book: "40d1c4d30777f5d692dac533b25bbc8205ba3b321328f92992654eaa12cca3eb", vm: "a9bfd44154151c226639dca315796d282bf4451360d26220b1f348566ec55b04" },
  "HR2 family": { errors: 0, deck: "48fda25cc84fac2fea31ca3f0878d37abb688e363eac6e68f3170aadb9d6115f", book: "dfeb340b5c07d68802e50f96c4aac5f11970ac2c4048a64ceda5ae988f528d95", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "80bd1a3c79e30f766fb0be2cc2e2d95d32129ab3f5ea0c122393232044ef7147", book: "80c5e54395b29438e855b65caf80823d28dc85597e3feefedddb007aef53d831", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "4bf2a09803b7faf33f43adda2041651544e77879d90de4747c83b12f359e31b0", book: "cfd62cc3dcce979c2658db8bc36946410b28e01bb38bde32fe54ed30407b05a2", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "ab93bb6a6dba9b61dd6c39e90a104e0a79aa2b6b747a88edb781db8c815c5f94", book: "8725cebf59ca9e4c67588a3164186e561d89e72a8329bb85ec4b435de4ff7f6b", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a91e9899d78c8e15a2cd7ec7443d1e65dc09eaf8f7fa0fb7ac2eb836ba113d94", book: "0c113e8e987e9ba9e25752a79b61127ed8d7d950ac101776681389d2074e7193", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR3 family": { errors: 0, deck: "28cd85037b726de41b1be2a6c1770734d8f40e03f4a7512b82e9761cef9ac717", book: "3b4f624ae54c328e6f8b553e9fac9324a7b21a63988a77bedeee65561bc1395b", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "d8d66c266b2e1c89ca3cadb1447bcc54bfe4d3eb391a0cd8b96ae518ddbfed3a", book: "c9682371bb5f683fb9e454d9aeea298795c0ef40bc2499c39867ccbac2114f32", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "143c5d98ba18dcf1b370d2dfb58dd11c903b8455dc72925f69cf7a9b10d99f89", book: "8fb349bcbee88c5ee5f92645beed6149a4f9b92f3911f5bce5e0ac1401c6b27e", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "3b1f14a57bfb591f4302158fd43735428366a5428c0a4a41b1bf3c3ad7dc48db", book: "c7ad87c1401fae5aebf1b038454ba53d5a79363b8a2e513b76f0a42b3731b690", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "b18848c08ba82cf7d5db6b757d3616fc798b3d28e7fa5de096ff7ae850d1d986", book: "4234cd9dea215a49196ca8e55c7076ece955debdc89cd3ba5897b003e4c1c60e", vm: "91385e4eebd65b9201775d172df90ef5fda971c8af787abf9bea84c22807f228" },
  "HR4 family": { errors: 0, deck: "1203ef0b1a7d0d03e7e85af29771663252a13ab5d1d00ae58bc8a3802020f446", book: "d8762a4a16bc10d99bd9ff9192fd8a4e0bd84587c8666c470d694bcb9f80899a", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "6db0efce45d7793978be2efec7a98ea687c9869948caa64688b5f99348613f9e", book: "95ba2b1225836c38b6d6d0ca2e172f12e7e18d998e4bbbeec9517234b0b676f6", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "9cdd43c9ef085c264884547f29de373da6394696eaa1cf11b00b56e39dab0a0c", book: "405541ef05199dad070f339237857bd63f4098fc120311dec4f5bd1d0b685a5a", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "45a479c390f809f19c849b283ea522aec56fab2e943abd6a6f330435ff637f45", book: "a3c7d7dcf7590724dfd666bc498717315a593839e9430869dadd71682d298f3e", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "6a709b60928d3d25a05cc674c4bd6a96ae6c38828dfe7844efc000f3796f2ff5", book: "9993f1115c1bc7d278ddf72bee00c9edb86ed6b48b0a7a59ca978564c7c5d0fc", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HL1 family": { errors: 0, deck: "bac14735f80c880396aff2629b76845a27e1f4248ddb9f7493331358c9520d6f", book: "40c1bf983d4413a53b31ab55677ee503fcba4b5fff4e1795a8cf80326ea11ba3", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "e4ba157e58a0fd106e2cce07c2771c53dfecb49b8ea2f7ccc1a0c0dd572a3d5f", book: "fd4fd2e4d70e21a1ea1ba4b5d303effd0e5a26c04a0c0b0cd391b0714585d5a5", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "c143286b43e14219dec4080532b3ca08248dab49678b0362e8092f281e5800e0", book: "cd9e74710168d76a1738a770ffbea0aec30d4630eb51adac0e2652829e151a75", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "c7dcbea5657c12f323f4732db8f07473feabeb5d4cfb67a425b2a01004c73a6f", book: "21d6da63b90ca853b07ae79eec8810072c45c4b992a4241c40172e9ce3e671be", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "65fdae4b069a5a396fa43a547395a3fb695a71ddfad78daca2cd2d5aaffb933a", book: "71a2d0fd4f57b107e75d0797a28dc5c7bd288efa4b67e4b40d208ab1d16fbf5a", vm: "d2bad504152600177711b8b0da9a04c94bf18bbf26995c7b11148d4413f511ee" },
  "HL2 family": { errors: 0, deck: "629a692320e60670032a926a45b1c8c7f7afffe072dc9b146b81d2ff90b7951d", book: "af53b4c94ae89fdb33ee7cfc7d7b546c8d8d1e20f0ae7cd5af216aae6307ff77", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "80bd1a3c79e30f766fb0be2cc2e2d95d32129ab3f5ea0c122393232044ef7147", book: "05b36c2ebfd2ac31ba95c9651d71b7059136fa98f1745bfa67ee0ef0d63c1ca9", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "4bf2a09803b7faf33f43adda2041651544e77879d90de4747c83b12f359e31b0", book: "ef90fe59b87ec7e4043ac66efbba78943f4f9854ef56de112cd8651bb85a53b4", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "ab93bb6a6dba9b61dd6c39e90a104e0a79aa2b6b747a88edb781db8c815c5f94", book: "1d498897e8b72221e83dcb137f6b5c679876a224cf3d4f8e8611274f49f376a8", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a91e9899d78c8e15a2cd7ec7443d1e65dc09eaf8f7fa0fb7ac2eb836ba113d94", book: "041217df4051f24f5e74d6c33fcd77d43647802221614139a439cbb29cc2cca2", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL3 family": { errors: 0, deck: "d3c6717299c019f38f384c8f5b6d0617ac0db87d05ed9cf6d2199c7d7d034c5c", book: "0d6b622c8ac892e05ab605e059e40e9d978fdf83fa060cf6040b8208f3ddeeb4", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "dd3d2f4193e8dda732310e8270581c6db597afd4f71bec8b5a012d9e3879b3a1", book: "2d3925dc98631f6d642e7f16b3a76751ca021e9a919919ac7365c87d5b898498", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "317e4ff9100a9e006705debc00d36b8f5831c7c04b189d0a37d33e3d895f1a78", book: "edb5d3a72d88dac00284fba1dec01ddf334fcc40d8cb6e9a0adcedcb22001171", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "3b1f14a57bfb591f4302158fd43735428366a5428c0a4a41b1bf3c3ad7dc48db", book: "f17b81702c35f293a5f0c5ccb4ab43c91e8432e3f654f43cb6f33cb47fd73188", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "eba56feb3546225c994c668235fcb284e149ff54886cef2fef4abed2b92b9271", book: "c5a6aa190f0edf112f1c6cb4118fb8dbef094fe173954bb960333f8a3b56519b", vm: "385149a4228369509fd0cea73ac483ce778dd98ab6606bcee4e34bbb005cc18a" },
  "HL4 family": { errors: 0, deck: "fe0e68e6713a0a4438816946a2d11be209bfc88bb24f53c4a8e0b9b7ef1d24ab", book: "7faed7650c5ed3954c2888b2dd360d1e7009a76ca8f5202b932fc5fb8d4853bf", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "6db0efce45d7793978be2efec7a98ea687c9869948caa64688b5f99348613f9e", book: "579f8cca71da1e011c0cf6ee5778cd85edcb70be37600035a0dfdd0a911f0af1", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "9cdd43c9ef085c264884547f29de373da6394696eaa1cf11b00b56e39dab0a0c", book: "b459f9cb6b2132753a9d06285839b0ebe0ad0a64ba264d2a1216e99b66ef8867", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "45a479c390f809f19c849b283ea522aec56fab2e943abd6a6f330435ff637f45", book: "7a1e9957afca9220eed31fcc6c56bca505a5b30261864e2a7da90b1d2076cdde", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "6a709b60928d3d25a05cc674c4bd6a96ae6c38828dfe7844efc000f3796f2ff5", book: "f0f11a997be96dbffcdc6a5e30ff8a46751884029680b5c256dde01a3924b212", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HC1 family": { errors: 0, deck: "9f8bdef6b091a07d79f6fcef93cf41d61c264aa18c797f93c6ee5c29658a46e6", book: "c24587228b523c4303b80a859e31a304104d05d943e7b301ba65192bfaea5739", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "acacd69956708d883ad684db4a6d51437dca793a59ffcdef6fbd0f269d8d4f8a", book: "8c0e7f2a6c99f143bba44cab8cfa49a69673af0110e4f43519cf45b501b17f39", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "569c9c2ce0fb813564f559e387a2c0cf6499f2552ef1553a25faa250c1b4bd37", book: "1bd113aaf25f5f1dfce566f256502916b11ade2ecd2734b9bb884764745cdbc5", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "4e5f271ce4773ee4f7ec8b3caf987add6f14ded68b1a9f6aa7ec242f24da5ddc", book: "4ef31edbb616719349b9676f64dab9c856d91d83f10d7bc07e007e6b1586c6e7", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d4cbf20ecd72bbe11e06df7f81caa24fe6385a8dbe5bd2a1453fbf5fe38a3808", book: "61847ea424503fae65680086f4e19dfde5f45661bd9e3d07d07ef1ebaf21e171", vm: "f5cca86d117617ae3271020c66d30a00131b74c8604b752a6e5b49a21b3b309e" },
  "HC2 family": { errors: 0, deck: "eb264a5d5770d2e4f74c4cd0f7e794e45bd5409ccf6d1119f3bb27407e96cd36", book: "fbae87c878420be85d79c94ac57f3b7b47c439c02f70e8ac98bd9fe8f819489a", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "cb7cddd2ac9ea85265180693a4efee4e3eff8dfae55f4725c7ab5104f1ed4072", book: "b35e40da68c7a63928fd7c5cedfd54ec1806194c23835dea3b9ee27545ccdd8c", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "83df41756928badda005c442f932f4f645a00607ad7c02ff4b3be512d93becfe", book: "45ed83cc636b8f2908fc2bc586f62f88b09b5714831618c51b917f5f5cc08a2e", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "3049ef00d7b5c736594284fa653efb71da1a2c059a593152328f415aae041a76", book: "ee4e9738cc6317259f7a6d34f3d1df55fe48ee9e382eed3e70c2cad96ff62f82", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "5e5f80a2613990ce0af9dadae183d93f2e9eb33ae4920f768ff1337309bc17bc", book: "166de34f2cb453a62317edc39987272848f77441f715a291fa48c1f378f2e077", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC3 family": { errors: 0, deck: "3ec1ad516b26b6ef694bb29698943a1812f4201c2c1c8b37d0e740bf77b77d09", book: "40b7737ba99c751be738a23e2e31422918a12287b1ac102066b1d5e3808e75e6", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "bf8b188b8b3e1d0bfb7af95822035fa902e4857ed8cb400b08c6d4c4f60e96ec", book: "a34cbd62fbe5705a25cd2bf09cafaec4dbf4f8cfaeec1169f5dae1381fcef5be", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "fd01fd3f91b9b4cf5c3a2acd8188741a0435cb6708781c975f298762a967367a", book: "625d65d53387436ae8b63de1139c26d104097c8f1f2e18c98724137e860570ec", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "8cf0e41e114e5df0bfaac7d8248d05b04559de8cb3a432e933cd9fb2b6051243", book: "ba7838e18cba686a3eebddec6cf9aa9d7f19b2846e9c3e59fc71419e736fd022", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "7e5b78e5f9b04012f5f5727b3f84f084f42fcef43c1d731fd91c970fbba9fc3b", book: "2b92fe40da1f43bae494eb303ca79e61827934c7fe19f493c76de56a60bd6a74", vm: "a942bc3c1283371f5be9d744b4ac4624ef8fb944e8cbefcb4b4bfb42b15b8df9" },
  "HC4 family": { errors: 0, deck: "94021f700ac49a2e480dc95bc07fca5811792058d149e8d76f27fac381c4af06", book: "df0b33c2fd6e353be63ec2fdd41242772580f12418bffbaadf6550c872796684", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "165871118a949ddddd210e35950491eb022acf3098cf516f72cda328b9b9f017", book: "ca4fed04057abe90d2a19027da7a48116568b73882f6f01da6769d6e12aff087", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "cb76d7a2183736555a2ff507fdf62f9c89e01b236869a0ce68c5427a2653f26f", book: "e2ddffa11ff148a575bc1b19e3f96af38fb68308d029fc3a87971976c3718cf9", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "6828bdd53e75777d026a83484f8b85e942e9c75490f413a0b4e701f093ad96e7", book: "da62b05783dbe75fdcf8971221d0b05368c95e877a0625d3443c32ce794bec53", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "416bdf374849e65b969fde3a45ab69e8b46d78d2fce1136b95180bf8e0269636", book: "b0e16c452fd56db7b8ebd6a7327809385e43b1f4f13f1411d941c63d1277867b", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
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
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "b5cdc2b6603307c872545e68077276d37c15bf3ed8549e0a256f1e6f39e5e6d2", book: "449d762f2cd32ebaf7c9f7d5e4df1c66dd73a8de8f78239c4374ff81503e4c80", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp client:cl_c8532b731408": { deck: "9fc35e2f1125a27f35c599788f72937b8d2de64ee3018ec84241d60a57a070af", book: "c9948d05cbef01462f4220ca0553d5de781c08482a6bde199782a8069507ff0f", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp advisor:ds_e7fb841f7877": { deck: "510785059cd200ed6a4d3f6c9edce1c6d5f6ba0fb1ad480adcbd263ecb4c5343", book: "4e542f27211545457a86dfb08804964bb66e2b883cdc4fd91cdac4c587befa50", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zm family": { deck: "49821d61c214e212fe47bede77991901c88523f2e1f81c93b9a05679441078d2", book: "0d3c18bd1e6560935795cb0acbbbeb649feecc40d1633294a3720ee18ee6fe52", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm client:cl_c8532b731408": { deck: "1615fc379102ac7f5e6b6b07826767e53d47799c890e12bdc9dcaeb76154d5f0", book: "0edae131daddafa4282e26682a195ffeadd4dc69bbc0aed8ec6c48a82798edf9", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm advisor:ds_e7fb841f7877": { deck: "91d21cdd58d07dc87a8a739eeea3a64aa522e5cf56786ad8ef5e8cc0242ea076", book: "7a434bf03470e110410e13f7fe9d444c51c9e7e1750bf577a3250ce7b4d2cf30", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Z1r family": { deck: "afc2c656efcfb037221ce7e2d6c4be49d0450dcd96c2a3382c3e3b7ffc0415cd", book: "c57da5c768c53c7b7d77c1c4e1d797da6ddcc528aee1fb77fab2e98ad87ca9ea", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r client:cl_c8532b731408": { deck: "ad5a4cde376314b458dd3632e5ad37c4f60c35bb7a5c19a19228a5b010692db8", book: "2637518f1b445e33bd58b684a22da267b5ed5cba82ad4af5c8f5de4c5e8531fe", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "2556fbf5354af43750a01d45dba06e8cb71384cfb18b99adcbaa7510d35805bc", book: "2038c9f14354b6b862d7f33a6a85e58795cbe21507e6d09f4cfc5009726d1476", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "T3 family": { deck: "17ccdcc0eca6af5507abaeda70bd9b03e386fe277f64d56fe5114299b14a257a", book: "3b60c68bb57352f809385f008b830b90867bef7b26114aa23f3c8f16f9d6b64d", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 client:cl_c8532b731408": { deck: "63293e12e55c8a6da665d89474155f34acc9e98ba23b4d74ce65eaa0c77ef928", book: "2becaeb4b7162d11251dca87b6f5e89c321965a6298207595212bcf622089010", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 advisor:ds_e7fb841f7877": { deck: "7b40bdda256332110b050ba96a540e3a58b81ba0d0a2b3a5465af77c3a3e4f77", book: "eb7920b15a3c43b5338ed124d02a5fa7912640966f1c26c9ef27d3735d34127d", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "CR12 family": { deck: "258d4e06be659d45b0556b076bf791af9e2ae47501a4e8875e73f460d8110c01", book: "bff60e8b19e4c7a09668c1399e39179668743424431a95599096ba003f0c5489", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 client:cl_c8532b731408": { deck: "6a9da5413755324efc6a555138cbaf05528cd666be53775ca65d42d252921888", book: "f38d5c3e828a077a43470049457621a7465f0948c5c6a25b31ed898c64ebd5ce", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "b721b25328a188f1b19d426f09b148351553543416d6a6459f90bb9ce76d2a45", book: "97cc846acbc775455d0d6edd2eea421dd1ef5b3036921806ed087cbeb233d7cf", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "N6 family": { deck: "2d24e3995e824c679adb347f33c44e464b813216ce3f0a6a03adf51dacc0ea24", book: "c6cfddb83f65a4e6c3419fb5591520c7837bb5fd15e4b50d1aa1a82069f90a49", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_c8532b731408": { deck: "b3bbd824f478695a87845ea8f5b467e29b4fb3a2612bb20423604baac137d8c4", book: "e62f6ed1314377b4654240dcdbf523d10efb671aa25dad75b933a56e73a2a86f", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_033a95d46079": { deck: "1bf91e286ac073cee8af9bbb3f24b100f216359b63ed6d21daa155bede37217f", book: "fbe07f4841714d3e3105fe50078eaaf303efec3a43f03adedc35ccf6dc509f7a", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 advisor:ds_e7fb841f7877": { deck: "4232ae34c81415c870b7b90e38144993597ef4c976269fc2c02d839d470348ee", book: "3f1204785b369b5b233aef3c1f3c4395ddb92f4b5d47265a0e647cb2a42490c7", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N7 family": { deck: "eebf689c4efa29d41ef6f1d1e3aa932dc5f771552ed24a3b910186aa999af0fc", book: "8e64c2982594ebf83baeaf70f36954e947e823e7d8539aba1654678f9117abc4", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 client:cl_c8532b731408": { deck: "21aac46a8d15b85eee0718213a0686ff27ee861341faa0aadee6d44e1ca6816a", book: "9f17842957345861bae1c572af06c44415f08369c393ae12803c07b17aea581c", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 advisor:ds_e7fb841f7877": { deck: "e97883782871abfe4d3d9911ac156fb20a6b043095ca4b9e85fd81e2b5806a2a", book: "cd488507abc15870cd1b8c82b9c8c56590ba4d8c416a54d8af49e2aa1b270058", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
};
// PINNED_W115A re-pinned by the November 2026 data refresh (the data blocks as on 30 Nov 2026; no code change): the
// decks print the month's dates and figures ("Equity analytics as on 30 Nov 2026", market-cap, sector, company and
// overlap shares, the PERF-06 lines); with the October data at the same code the old values are reproduced.
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "3da17a95ec59476b4ba6059ec21a348b2e1374dfcd3ce2c834cb07b78b41b75c",
  "F02-only-pms": "b69ba6d70cca85b43754c2042a73f70e45ddbb3aa28c388215ff5d13697550c3",
  "F03-only-shares": "ae7c798192a927b6610d1f88901b352faab5f765c893de9076927245ba651645",
  "F04-one-holding": "4b26acc127084f49dd60e5f3217bf37efe8e49d81ffd72b44c8af28ee741a282",
  "F05-two-matched-overlap": "6e7e4c47ab5a1d471463c55127efa9a414f3f9e3cb80d02bad082a8c2fc1f23c",
  "F06-no-benchmark": "7edff61061e89afa2525449a16d61ffe9cbe2f5d1bde0668c3357fe9f18059b9",
  "F07-stale-monitors": "dfdd729cdc7a0c50a54115179cce398f8ef7e46eec8bbcdc3cbda969aa54d04d",
  "F08-refused-monitor": "4e56dfacf99a8af666e166721003c94e2d93a921d33a5a2e7a2817e3d6f7558f",
  "F09-no-monitors": "a809269d2fd2bfe9b9528c29fe838b50926a36e9d24b8194ed384b4e1d5616dd",
  "F10-aif-mf-house-cap": "252b759138e139527138540e20e4901f21873a7af29223e1c44d6b2b5cc2873d",
  "F11-synthetic-book-pack-scope": "6f8b39a46bd063ee74a686c00d46efc92c3878b433742a5916a6a80ebc5bdb6b",
  "F12-two-families-zulu": "69f6c1650aa68d56ddba5c187c50a8c723f31f262eaa12629c594474d0c25309",
  "F13-debt-only-invented": "135e192c1268f402ac47636e0904f5238186b72daba968b48a3b4309371f14e1",
  "F14-gold-and-cash": "c0064a4df217cbde61d46eea3f253a2199eea83b2f377a973bb1b5fc5e0764a2",
  "F15-perf06-shares-missing": "c407ed14d8d08cde42d1111678fd570a1044865b654532d6e56f3e4ae550b882",
  "F16-shares-partial-lookthrough": "08343a9de524dd771a5ad940250455adea5aabd8b9f699da68e18c049835d31c",
  "F17-shares-three-sectors": "8e954484b6654301434e7f40f131781836f35e1118a5a692fd4299e33191329b",
  "F18-low-coverage-many-houses": "2597b6c0e559f409691bbfee39b4cc7b0386110de2aba949a11a194493073ed2",
  "family-a-all-classes": "d17f87f43481468aa7fae55f79c7f80bf06b964d31594a1547bbedffcb1f57bd",
  "family-a-fifty": "0b02c95e979acb1949ce742aa1e72e41394ee7cfe026ad29358612b067fb04c1",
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
