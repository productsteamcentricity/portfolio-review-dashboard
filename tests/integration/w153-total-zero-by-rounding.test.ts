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
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "49821d61c214e212fe47bede77991901c88523f2e1f81c93b9a05679441078d2", book: "0991ea35ef6cd286bf697936ab6ac6cdb42e100712f37f7cf592e2c36d1379a1", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "1615fc379102ac7f5e6b6b07826767e53d47799c890e12bdc9dcaeb76154d5f0", book: "2953223cfaa48b81dc2111a4ebeba00e3a97a8776fce51102fdb6ab0393322e1", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "91d21cdd58d07dc87a8a739eeea3a64aa522e5cf56786ad8ef5e8cc0242ea076", book: "97dafb4bb23a45cbf6e4e91c3b9658729a5ae756e6beebd553a37026db1c7d4f", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "B16 family": { errors: 0, deck: "ebd8fd22db65eaca64b16bc7dceae3777fbc04b1f5f15b9fd8e5dbf5fd72f6e3", book: "9a30b88a8b59385f22f440657523ae391755335ee278152e2a6b9b2fa70af5a8", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "321ab6d88273c25479aa61f1ee78abd25a694a0a46ac3fee1f08d496bc9fc045", book: "9a50935534338b9e65222c090eb204fa4fecc36327d48e3eb39b6d954f1b93b4", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "53a7615f4901f7e7bc22d7925c26677a7d8ce8dd708a4e8e7ffdb4217579273e", book: "fb8149344d9cc26690ec1efde5beebb0d8c4339d027d81d07cd7497c1525ce28", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B18 family": { errors: 0, deck: "d2ae71579b89afd42ab19f2fa7906f85250d67808d1c021e9210c5b8ce197848", book: "d930752e1d4d7f0bd8eb66b75a0342e52f8970f34e03a69d7c1ea73d76937910", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "e79d3ceaabcea677f5a1a1d7b391c8541ba32524ea4dfe521c5301f5bd9a443d", book: "8fe8f5ea732d87fc1854c156eddb7e95eb085a84102fdb7c6e8981ca33d0474b", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "16c6ed3991bea32ed5bd6a1f9f7d84b0157255f2b2643a821318d91ea5f74527", book: "636d449df12659d762575212579757f48c9ca1c5ad86d041b98ac8105a899e57", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "P001 family": { errors: 0, deck: "9d643753059709c0e1214827b42a0c5c50e256249504a8b4cd246ee05b3993ca", book: "80de7bde3f38cc6f8e13c58c86e896b467cd0ab949bd0a6ab08a5fc1f0a55294", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "71996ea5c689a2e6aedc15de5556aeb755c38cc6322d475a9fdd7549b478a832", book: "0192e1cdaf40c97a2664d69242c03e37d5c3fd3f5591b035e6c97b91654e12bb", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "5c0ec80e8df2465b9980705c5c85fb800962b975a92ebd820414dabf4cdd4a33", book: "9523f9b9cef2cbdb2212d28dca665c1c9f20851f58ef76ae73a452de0589dab2", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "M001 family": { errors: 0, deck: "49821d61c214e212fe47bede77991901c88523f2e1f81c93b9a05679441078d2", book: "7831414d9be8fd9851bb2135b1f297d611bf94938f58e0b2670023dac9a7c523", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "1615fc379102ac7f5e6b6b07826767e53d47799c890e12bdc9dcaeb76154d5f0", book: "dd06f755ecb312685c75858dc07a3b07e37582ff4f024cbd6d5c31046950558d", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "91d21cdd58d07dc87a8a739eeea3a64aa522e5cf56786ad8ef5e8cc0242ea076", book: "08c29174ce860cf8c44300c5d9b133f804fe850f5a7aea653c552db550c970f6", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "HR1 family": { errors: 0, deck: "24c82ae3fb06639aa7362565b50a4c5606ecd47cdc4d583f6994add0ee0bf4a9", book: "f9c440457902d3bf5e2005c77bd3a30e628e5ea337f81bf50bc518b38060d19b", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "e4ba157e58a0fd106e2cce07c2771c53dfecb49b8ea2f7ccc1a0c0dd572a3d5f", book: "0fdacc5fa76caf3c39d8c070c3f8b4ebb226385d3cef59a1b2ee0a46ff937c3a", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "8711a4b05d4500402b4079982238344e1c54cdc40869a47d60fc4827d119456b", book: "a441c669bd3f007a8e1fe0de78a948bfe53ab9bdc62ab2da9d1d466e3f1e8d05", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "c7dcbea5657c12f323f4732db8f07473feabeb5d4cfb67a425b2a01004c73a6f", book: "34e3ddacd3cb0005c6fe451417c644e3f030fa9d1d26307fd15f7b26e40267ac", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "af39e19f79a4633e03980d34e92df149feceda28e392c860df774f2ef8177876", book: "9a7100eb2408338549708f8640443227eb41dc11f69b4349bc718bd95ec5c9fc", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR2 family": { errors: 0, deck: "48fda25cc84fac2fea31ca3f0878d37abb688e363eac6e68f3170aadb9d6115f", book: "dfeb340b5c07d68802e50f96c4aac5f11970ac2c4048a64ceda5ae988f528d95", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "80bd1a3c79e30f766fb0be2cc2e2d95d32129ab3f5ea0c122393232044ef7147", book: "80c5e54395b29438e855b65caf80823d28dc85597e3feefedddb007aef53d831", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "4bf2a09803b7faf33f43adda2041651544e77879d90de4747c83b12f359e31b0", book: "cfd62cc3dcce979c2658db8bc36946410b28e01bb38bde32fe54ed30407b05a2", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "ab93bb6a6dba9b61dd6c39e90a104e0a79aa2b6b747a88edb781db8c815c5f94", book: "8725cebf59ca9e4c67588a3164186e561d89e72a8329bb85ec4b435de4ff7f6b", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a91e9899d78c8e15a2cd7ec7443d1e65dc09eaf8f7fa0fb7ac2eb836ba113d94", book: "0c113e8e987e9ba9e25752a79b61127ed8d7d950ac101776681389d2074e7193", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR3 family": { errors: 0, deck: "0449e683a4721ae68b7cf928eb636ea9eb57f23ba675c5dcb6a8fcd8c6a19b0d", book: "7d5cd54ccbaf580033b764833015970b38838f6e67788fdb93b7466cc2ba42c0", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "d8d66c266b2e1c89ca3cadb1447bcc54bfe4d3eb391a0cd8b96ae518ddbfed3a", book: "748c3848f21ce3a6999ead56d53df2285548f217a043bb27edc243522d40e0e6", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "0dc32d9889c81742cadbda6d1607fdde0a9183994b092e71cf9ff4900f52154c", book: "591b5c56e37e4a5b4b1fbeb0d7844587b7c4b59228d1674851b20960167c9df2", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "3b1f14a57bfb591f4302158fd43735428366a5428c0a4a41b1bf3c3ad7dc48db", book: "9f8be5b341f3ca24407985340215bf7a19f2442394c23ba123adefe532ef93b6", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "1a09b89d917818f09ddf8628f8fb701ea162fe0cf8e69140decce087ca68e896", book: "6da38f5c75597327aca24be0cc6c6611c6f81f66c88966721ba97fc04ffed85a", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR4 family": { errors: 0, deck: "1203ef0b1a7d0d03e7e85af29771663252a13ab5d1d00ae58bc8a3802020f446", book: "d8762a4a16bc10d99bd9ff9192fd8a4e0bd84587c8666c470d694bcb9f80899a", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "6db0efce45d7793978be2efec7a98ea687c9869948caa64688b5f99348613f9e", book: "95ba2b1225836c38b6d6d0ca2e172f12e7e18d998e4bbbeec9517234b0b676f6", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "9cdd43c9ef085c264884547f29de373da6394696eaa1cf11b00b56e39dab0a0c", book: "405541ef05199dad070f339237857bd63f4098fc120311dec4f5bd1d0b685a5a", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "45a479c390f809f19c849b283ea522aec56fab2e943abd6a6f330435ff637f45", book: "a3c7d7dcf7590724dfd666bc498717315a593839e9430869dadd71682d298f3e", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "6a709b60928d3d25a05cc674c4bd6a96ae6c38828dfe7844efc000f3796f2ff5", book: "9993f1115c1bc7d278ddf72bee00c9edb86ed6b48b0a7a59ca978564c7c5d0fc", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HL1 family": { errors: 0, deck: "595e42908489fbbbb18ffae3133cd85a22768c7310049be8fa2603064b28b8e3", book: "2a4453f2be4fe726b301284f462c3763d74ba58ae0f7a056ddf9d7f11e4907ba", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "e4ba157e58a0fd106e2cce07c2771c53dfecb49b8ea2f7ccc1a0c0dd572a3d5f", book: "c2a30d251a25f3fec927c666b5301ae712907250fb3ef28eb176325be843c2e4", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "8711a4b05d4500402b4079982238344e1c54cdc40869a47d60fc4827d119456b", book: "ae0235ff50d05c613d0bca6acab987cb9db9a87f9fbac4190eadd84c973dcebd", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "c7dcbea5657c12f323f4732db8f07473feabeb5d4cfb67a425b2a01004c73a6f", book: "65fe45574d440733ac87436329edd34eabefc7f5de3775ed56e8c4c93c3a05ab", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "af39e19f79a4633e03980d34e92df149feceda28e392c860df774f2ef8177876", book: "55bfa0cf3a8014230ba11e33eee946b725a946de8fb82a78affa1e583ce3576d", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL2 family": { errors: 0, deck: "629a692320e60670032a926a45b1c8c7f7afffe072dc9b146b81d2ff90b7951d", book: "af53b4c94ae89fdb33ee7cfc7d7b546c8d8d1e20f0ae7cd5af216aae6307ff77", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "80bd1a3c79e30f766fb0be2cc2e2d95d32129ab3f5ea0c122393232044ef7147", book: "05b36c2ebfd2ac31ba95c9651d71b7059136fa98f1745bfa67ee0ef0d63c1ca9", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "4bf2a09803b7faf33f43adda2041651544e77879d90de4747c83b12f359e31b0", book: "ef90fe59b87ec7e4043ac66efbba78943f4f9854ef56de112cd8651bb85a53b4", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "ab93bb6a6dba9b61dd6c39e90a104e0a79aa2b6b747a88edb781db8c815c5f94", book: "1d498897e8b72221e83dcb137f6b5c679876a224cf3d4f8e8611274f49f376a8", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a91e9899d78c8e15a2cd7ec7443d1e65dc09eaf8f7fa0fb7ac2eb836ba113d94", book: "041217df4051f24f5e74d6c33fcd77d43647802221614139a439cbb29cc2cca2", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL3 family": { errors: 0, deck: "6e5f0fbabc9b61e5f283d72dc5dc5524978795ec0b194cb681be8ba4261973c0", book: "c562a6ffb1cd75f8df80ba1903698d9a3783dacc31296e9da211df9a0ea71b26", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "dd3d2f4193e8dda732310e8270581c6db597afd4f71bec8b5a012d9e3879b3a1", book: "47961bfdd4a9626ad60496aefec459874447109cf552071724758164711371b9", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "46f45590312901262430f762e824be15b7e3fe22efb7dfae5a722f579e3c1211", book: "cda861d9f9126116a694203481c8b7ec2294ad00d005e473e0bfe1a650e8a0ee", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "3b1f14a57bfb591f4302158fd43735428366a5428c0a4a41b1bf3c3ad7dc48db", book: "74078c278757759d0245b08640baa4f737d2edde39c54977ffac05bae0c10721", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "4d7c23cfc971f0bec68473934ebf9c259384da08bf3ac7b604d3906da169833e", book: "6f83955109cde600fecd680ad2ce47f6e4c18f8ca8f01f5fbd524aacd4a8c3ea", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL4 family": { errors: 0, deck: "fe0e68e6713a0a4438816946a2d11be209bfc88bb24f53c4a8e0b9b7ef1d24ab", book: "7faed7650c5ed3954c2888b2dd360d1e7009a76ca8f5202b932fc5fb8d4853bf", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "6db0efce45d7793978be2efec7a98ea687c9869948caa64688b5f99348613f9e", book: "579f8cca71da1e011c0cf6ee5778cd85edcb70be37600035a0dfdd0a911f0af1", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "9cdd43c9ef085c264884547f29de373da6394696eaa1cf11b00b56e39dab0a0c", book: "b459f9cb6b2132753a9d06285839b0ebe0ad0a64ba264d2a1216e99b66ef8867", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "45a479c390f809f19c849b283ea522aec56fab2e943abd6a6f330435ff637f45", book: "7a1e9957afca9220eed31fcc6c56bca505a5b30261864e2a7da90b1d2076cdde", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "6a709b60928d3d25a05cc674c4bd6a96ae6c38828dfe7844efc000f3796f2ff5", book: "f0f11a997be96dbffcdc6a5e30ff8a46751884029680b5c256dde01a3924b212", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HC1 family": { errors: 0, deck: "f092d625977e6d55565cb1aeb5f158913e16f48be67bad2728d11054b5cc7bc2", book: "ae806f4dabfa27b987c81ffd7525725803a198076d217b482ca305e125a08530", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "acacd69956708d883ad684db4a6d51437dca793a59ffcdef6fbd0f269d8d4f8a", book: "407a91aecf35c2a269767135db6883fb039daacd1724fa36ee4241e23a0ed628", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "b860f8d1f884db4a34485dad8ca0b23e6a47aea384188a123f758d1c9042706f", book: "88a4fb03d384741dbe39629d5f30ce34d18751e99881bb9ec63e5966f1dee7b3", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "4e5f271ce4773ee4f7ec8b3caf987add6f14ded68b1a9f6aa7ec242f24da5ddc", book: "0e6233fb511a13b1719ff23dd2fb70cf8149972e53b8b89ce44aa107b96a7921", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "dbbfa44ee167ff474a211fc0a0c8da421d29f3ece51509256909c4e09ec9b2cf", book: "e81e962a8e56ed128cbc9e8937d497e39b9fc60fcf511ba7ffbf618645a06483", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC2 family": { errors: 0, deck: "eb264a5d5770d2e4f74c4cd0f7e794e45bd5409ccf6d1119f3bb27407e96cd36", book: "fbae87c878420be85d79c94ac57f3b7b47c439c02f70e8ac98bd9fe8f819489a", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "cb7cddd2ac9ea85265180693a4efee4e3eff8dfae55f4725c7ab5104f1ed4072", book: "b35e40da68c7a63928fd7c5cedfd54ec1806194c23835dea3b9ee27545ccdd8c", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "83df41756928badda005c442f932f4f645a00607ad7c02ff4b3be512d93becfe", book: "45ed83cc636b8f2908fc2bc586f62f88b09b5714831618c51b917f5f5cc08a2e", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "3049ef00d7b5c736594284fa653efb71da1a2c059a593152328f415aae041a76", book: "ee4e9738cc6317259f7a6d34f3d1df55fe48ee9e382eed3e70c2cad96ff62f82", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "5e5f80a2613990ce0af9dadae183d93f2e9eb33ae4920f768ff1337309bc17bc", book: "166de34f2cb453a62317edc39987272848f77441f715a291fa48c1f378f2e077", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC3 family": { errors: 0, deck: "e3b74e8dd86c86c4d8c8a3e39be98e014d6f7e621489ae424defc48e3268f2dd", book: "73c13ec5342feefb04d1ea2aabb1a6b288ae9947fc1a53791fe8444abd03afda", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "bf8b188b8b3e1d0bfb7af95822035fa902e4857ed8cb400b08c6d4c4f60e96ec", book: "eb5d9766e44643f358805515ae72ffe02ae2ce8430989cc688f393305f912087", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "bc7fdcec09a51148de6a76181bed5542a822aae099b3ec8beb1d3e2ae258aae4", book: "00d54c2870abd028ffade576f297f556300a74f53d720859bfe6682b1cf8b549", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "8cf0e41e114e5df0bfaac7d8248d05b04559de8cb3a432e933cd9fb2b6051243", book: "07aa47d172cff29ac3d479587c141d623cbe0f8d8c5954cfa154a372f0cf5071", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "5a29fb0ac7d810ffd59b6f87fcfce4a35ecd78e364ea7828fc4e61c9897a51d3", book: "04b2b173f1bbe154262f4b1fff0a3b2ffc96f4819369cbb59472b595b4828890", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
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
// W-160 (D186 (2), D187): the workbook of every scope with a line whose own market value is below zero moves: column K
// (Invested Coverage) of that line is blank with "Invested Coverage: NOT APPLICABLE" in its status, the K formulas leave
// _manifest, and Read Me and Controls gains the existing note "A dash marks a figure that is missing: not applicable.".
// Diffed unhashed against the base 1a18cbb at every scope: nothing else differs; decks and vm unchanged.
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "b5cdc2b6603307c872545e68077276d37c15bf3ed8549e0a256f1e6f39e5e6d2", book: "403f76515b5344981cbe1a0e1e43d1d06b1c3615150a9ae242c8e28fe82e12b7", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp client:cl_c8532b731408": { deck: "9fc35e2f1125a27f35c599788f72937b8d2de64ee3018ec84241d60a57a070af", book: "e92c947d91b4331a85329b063083be85712de24f877b2e17e26e10a5bb983670", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp advisor:ds_e7fb841f7877": { deck: "510785059cd200ed6a4d3f6c9edce1c6d5f6ba0fb1ad480adcbd263ecb4c5343", book: "a19b904f99e4070056d41cdffa432eeba17e0cc989c09f4307e3a3f51b694f9e", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zm family": { deck: "49821d61c214e212fe47bede77991901c88523f2e1f81c93b9a05679441078d2", book: "dc59ee75f360d5af8e3f80967f789136f27fb12b1398edaf90d223bfe825e013", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm client:cl_c8532b731408": { deck: "1615fc379102ac7f5e6b6b07826767e53d47799c890e12bdc9dcaeb76154d5f0", book: "61eede44febe9d44103119e10c6ac5fea0a15ea0eac5d590ac64f70080677382", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm advisor:ds_e7fb841f7877": { deck: "91d21cdd58d07dc87a8a739eeea3a64aa522e5cf56786ad8ef5e8cc0242ea076", book: "2105a4326c2939db02d500fc47e6b80db5129e602f63f8bd7895f71c6501ab30", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Z1r family": { deck: "afc2c656efcfb037221ce7e2d6c4be49d0450dcd96c2a3382c3e3b7ffc0415cd", book: "40eb55a90f8834ec3c7467ea8a17e69b2052ae74bf0fe877ad4f8071ce8a6201", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r client:cl_c8532b731408": { deck: "ad5a4cde376314b458dd3632e5ad37c4f60c35bb7a5c19a19228a5b010692db8", book: "92a8ef5461723b16e748b78cfa6cc7f50829042a87b2708dc5a7ff3e531d9a64", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "2556fbf5354af43750a01d45dba06e8cb71384cfb18b99adcbaa7510d35805bc", book: "1f50798dec9f2fbfdd9aecd086b2dc54ead18b401adf5d381bbabca4c1fd5ab5", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "T3 family": { deck: "17ccdcc0eca6af5507abaeda70bd9b03e386fe277f64d56fe5114299b14a257a", book: "4ef66680008d085e847d3a557e6237e529b39678609aa4fbaba433cb02cbebd8", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 client:cl_c8532b731408": { deck: "63293e12e55c8a6da665d89474155f34acc9e98ba23b4d74ce65eaa0c77ef928", book: "8c9306fe3f96be4d16c9e2cf118ae9c7df2c189af495d484cd4537f2a1432d91", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 advisor:ds_e7fb841f7877": { deck: "7b40bdda256332110b050ba96a540e3a58b81ba0d0a2b3a5465af77c3a3e4f77", book: "82014faa741dbb702dfc8d87a730a15e97ee39bcda99dd68ae49d76af0b3684a", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "CR12 family": { deck: "258d4e06be659d45b0556b076bf791af9e2ae47501a4e8875e73f460d8110c01", book: "bff60e8b19e4c7a09668c1399e39179668743424431a95599096ba003f0c5489", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 client:cl_c8532b731408": { deck: "6a9da5413755324efc6a555138cbaf05528cd666be53775ca65d42d252921888", book: "f38d5c3e828a077a43470049457621a7465f0948c5c6a25b31ed898c64ebd5ce", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "b721b25328a188f1b19d426f09b148351553543416d6a6459f90bb9ce76d2a45", book: "97cc846acbc775455d0d6edd2eea421dd1ef5b3036921806ed087cbeb233d7cf", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "N6 family": { deck: "2d24e3995e824c679adb347f33c44e464b813216ce3f0a6a03adf51dacc0ea24", book: "b16e3648493777a1f26892b16174f078e06a85debf1db2cc423c574896fab13a", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_c8532b731408": { deck: "b3bbd824f478695a87845ea8f5b467e29b4fb3a2612bb20423604baac137d8c4", book: "8b6bf9457c66c945bcd074190f0352b4f2926baaad749750a7daf1b08d9596d8", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_033a95d46079": { deck: "1bf91e286ac073cee8af9bbb3f24b100f216359b63ed6d21daa155bede37217f", book: "3cd2bbb9f9f7199654d52c6125413e941210df15f995a50c233228e927890f9a", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 advisor:ds_e7fb841f7877": { deck: "4232ae34c81415c870b7b90e38144993597ef4c976269fc2c02d839d470348ee", book: "db6c88a76b57c57be89cb68ad7e791c8f2768821e1afe05a845609a539eb84ce", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N7 family": { deck: "eebf689c4efa29d41ef6f1d1e3aa932dc5f771552ed24a3b910186aa999af0fc", book: "af430a89935cadb65ee91d008330d3acbf6f7c0f43e26885c56cc14475b255fe", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 client:cl_c8532b731408": { deck: "21aac46a8d15b85eee0718213a0686ff27ee861341faa0aadee6d44e1ca6816a", book: "3dacf4dc536036999609611e8cb3b996046a7caf8a543e4eb0335125433e8f0c", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 advisor:ds_e7fb841f7877": { deck: "e97883782871abfe4d3d9911ac156fb20a6b043095ca4b9e85fd81e2b5806a2a", book: "8777bab7327be0f3fb62bddd5ee66a7252765d898ac8b6444c427eb5d2b3db02", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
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
