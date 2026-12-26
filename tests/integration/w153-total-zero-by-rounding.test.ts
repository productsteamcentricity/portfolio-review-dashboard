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
import { ASSERTED_W163, scanDeck } from '../helpers/deck-engine-text-scan.ts';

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
  assert.ok(m.get(keyOf(m, 'client:'))!.deck.some((x) => x.endsWith('table: Grand Total |  |  | 0.00 | 30.00 | 30.00 | 100.00% | NA | NA | —')));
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
// only through their Audit Log lines on the deck. The family decks of HR1, HR3, HL1, HL3, HC1 and HC3 (the scope label "Family."
// moves from the Contributors face to its notes page) were left at their base hash in that round and re-pinned under D192, below
// (code review V-171a note 5).
// W-163 fix round (the Moderator's decision D193, which corrects D189 U2 and U3; he can overturn it): re-pinned after an
// unhashed dump of base a773f5e and the head (slides, notes pages, charts, workbook cells): every deck and workbook equals the
// base's once the D193 words are put back ("the highest pair of the <n> funds compared", ", at or above", "Clients of the
// portfolio file") and the Audit Log lines on the deck (its bytes and SHA-256) are set aside; nothing else moves.
// W-163 (D192): the six family decks HR1, HR3, HL1, HL3, HC1 and HC3 move: the longer note "portfolio file" sends the scope label
// "Family." from the Contributors (C-24) face to that slide's notes page (D114's mechanism, accepted by D192). Diffed unhashed against the
// base e0de82f: nothing else differs but the decided words; the workbooks (hash) are unchanged.
// W-166 (re-pinned in W-167): base 44d2230 and this head differ only on the C-05 disclaimer slide (placeholder to the approved
// text) and in the workbook's Audit Log line about the deck (its bytes and SHA-256); proven part by part by prove-pins.mjs.
// CR-0017 (the owner, 16 Dec 2026): re-pinned after comparing every file of base 275c91c and the head part by part and cell by
// cell: only the words about the average yield and duration on the debt analytics change (hybrids counted at their debt share),
// and the workbook's Audit Log line about the deck; no figure moves.
// The owner's ruling of 17 Dec 2026 (arbitrage funds in the debt averages as on the live page): re-pinned after comparing every file
// with the base cell by cell: only the note of the average yield and duration changes ("shares held against futures ... are not in
// it"), and the workbook's Audit Log line about the deck; no figure moves.
// The new tabs of 17 Dec 2026 (IPS, MF Analysis, Cost, Taxation, Rebalancing, Current vs Sample, AI Analyst): re-pinned after comparing
// every file with the base: each deck is the base deck plus the new slides and their section dividers; each workbook differs only
// in the Audit Log's line about the deck (its slide list, bytes and SHA-256); no other slide or cell moves.
// The batch of 18 Dec 2026 (the same figures, slides and inputs as the live page): re-pinned after comparing every file with the
// released one by slide title and sheet name. What moved: insight lines, at-a-glance and SWOT slides, Direct Equity, every client's
// holdings, Performance columns, a holding's XIRR from the transactions file, the MF Analysis amounts in the file's own unit, the
// Client and Distributor Allocation on one page, and notes without internal words. No other figure moves.
// Re-pinned again the same day (the Review snapshot's banner carries the allocation insight): no other slide and no cell moves,
// but the Audit Log's line about the deck.
// CR-0020 (W-202): re-pinned: the decks gain C-44 Portfolio Observations (and C-45, how many funds do the same job, where the
// scope has three or more equity funds), so every deck hash moves and each workbook moves only through its Audit Log line
// about the deck; no section 4 (vm) hash moves. Re-pinned again the same way after the engine's second review round
// (its page texts) and the C-44 spacing of the fix-up round; still no section 4 hash moves. Re-pinned again the same way
// by W-205 (the page texts of review V-192 and CIO-E2, and its round 2, D246), here and in the protection pins below; no section 4 (vm) hash moves.
// W-223 (CIO pages round 7: one item for several fund houses, the debt in a sector, the unread-returns line under To
// confirm): re-pinned from the printed values; 14 decks and 83 workbooks move, no section 4 (vm) hash moves.
// W-226 (round 3 of the four supporting CIO pages): re-pinned. Every workbook moves: the four supporting page sheets have 16
// value columns (was 11) and the tracking table its peer-status and peer columns; the merged stage 2 calculations move them too
// (the bases and lines of the debt and tracking tables). Decks move only where the merged stage 2 calculations change a C-46 to
// C-48 slide (already at the merge, before W-226's own code); no section 4 (vm) hash moves.
// W-230 (the merges of the CIO pages round 7 and of main with CR-0021, CR-0023, CR-0024 and CR-0026): re-pinned from the
// printed values; decks and workbooks move with the merged code; no section 4 (vm) hash moves.
// W-230 F1 (V-207): the C-49 table prints the minimum ticket and "under the ticket" in its seven columns: the one deck with
// such a slide here (family-a-fifty) moves; measured: with the old column order its old hash comes back. No workbook moves.
// CR-0024 (W-209): re-pinned after comparing every file of the two-families IRR fixture with base 6d0d97d, part by part: the
// family deck moves only on C-12 (the Single Scheme row names its scheme; its evidence is in the slide notes); each workbook moves
// only through its Audit Log line about the deck; no other slide or cell moves.
// Re-pinned again by CR-0024 round 2 (D254: schemes only, split spellings joined, one line on the slide): compared again with base
// 6d0d97d, the same: C-12 and the slide notes on the family deck, the Audit Log lines of the workbooks; no vm hash moves.
// Re-pinned by the merge of main (3904cfef) into the stage 3 branch: the decks and workbooks carry both re-pins above (C-44
// from the branch, C-12 from main); no section 4 (vm) hash moves.
// W-232 (the four stage-3 CIO pages): re-pinned from the printed values. Every workbook moves (the four stage-3 sheets, their
// Read Me row and Audit Log line); written without them each is the one before (w232-stage3-unchanged.test.ts). No deck and no
// section 4 (vm) hash moves here.
// W-236: re-pinned from the printed values. Only workbooks move: the look-through sheet's sectors table, on a book with no
// equity looked through, prints the share of the equity as "not read" with its reason code and a Reason row (it was an empty
// cell from a not-a-number). No deck and no section 4 (vm) hash moves.
// W-240 (the release round of the eight further CIO pages): re-pinned from the printed values. Every workbook moves through
// the stage 2 and stage 3 sheets (a reason printed once after "Not read", the tracking table's headers naming their sign, a
// share's unit from the model, the rounding note of a point on several fund houses, a share beside a limit); no per-scope deck
// and no section 4 (vm) hash moves. Of the w115a families, F08 and F09 move, by the reasons under their C-46 table only.
// W-243 (release/batch-4 step 2, the merge of feat/cr0022-logos): re-pinned from the printed values: the decks move by the
// title band, gold rule, foot band and logo moving to the slide layout (CR-0022), the workbooks through their Audit Log line
// about the deck; no section 4 (vm) hash moved. These books were not compared part by part here; the deck-scan families and the
// two-families fixture were (tests/integration/two-plans-no-direct-unchanged.test.ts).
// W-260 (CR-0036): re-pinned from the printed values, in both zones where they differ: the figure rules of the change record move the decks,
// the workbooks and the view-models; before and after were compared line by line on six seeded books, not part by part here.
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "8239d0e71731b6bfb5b5054f5a091be352e2eeaf11c65e2f53334de266cac8fb", book: "9bab55ec94e410c6a46afc09f997c8da53392fe40bf77673ac2c1239110e3481", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "d1595aca9d311145e932880fe24da572fdecd6abfc870691c77b88a7a562e80f", book: "b2d5802f0ca40a56de5b0c5ca7d3829b3a45c2d82f3d2346d682782419f308d4", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "82ca0284a2c631f016d50e2945e1c90b5749171140f27716f472d93ae1540aa2", book: "dd599292a37496b22bcddfca3a06aea35af2dc91bdfa7f412946aa4262882c60", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "B16 family": { errors: 0, deck: "1df2c44896c0104a69183ab84103c06c22e289a5874db1d1217c3d222770b8ed", book: "763c3a5ec4eca1b428e8492264fe0161852d0811724c2e8d70d4da85c34510c5", vm: "44008b9313914ce8bc507f02b76af3d2e6b3c774b9f9805f2d7f0a53f3a4a598" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "1f51d02ef5fbe5154d68212379fb25e9c3df13942045ca8a66246eb78b8d30ee", book: "b328634079b1b0a5947ca23ba50aaf296c3140ad76cddee7785a113736387b9e", vm: "44008b9313914ce8bc507f02b76af3d2e6b3c774b9f9805f2d7f0a53f3a4a598" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "a58ffcf2c95cbba0a93a492cfda144b0fd3391619b851212c583d9f7c52363ee", book: "8d30b7e1de086ca3681c810fe686a42bb52b0139aaa9b5340e2a3beebb1899a1", vm: "44008b9313914ce8bc507f02b76af3d2e6b3c774b9f9805f2d7f0a53f3a4a598" },
  "B18 family": { errors: 0, deck: "229f06887953a3f37c951e3a8fadd72f55f41ce7274da1023367e0580d6e91a7", book: "2c5bc4de4b60652df17762636bd276e1cb37e770c6dc39cc5a7fe9b024abdc05", vm: "3c2b13c028f7cca3cacf9a80d19e555322ee9707affd5fc41a7a80b0675d0c99" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "35a20cfc1b9deb53575fe25a925850ba3f67a868e21d8ca1377ba4defdfea3c0", book: "4c3d105e66628e63c964cb6bfe8e788dc1d21c5c4bf9b3515cb07931a1dd9360", vm: "3c2b13c028f7cca3cacf9a80d19e555322ee9707affd5fc41a7a80b0675d0c99" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "2e18893e6d46afe634be5313432d56123085c5f76b386c41cdeda725e19d9835", book: "75f87a308c9280bcef6c03198985958e0d5d7d902d72b6f364241e95ad656234", vm: "3c2b13c028f7cca3cacf9a80d19e555322ee9707affd5fc41a7a80b0675d0c99" },
  "P001 family": { errors: 0, deck: "db2e5ed2cd4328f33a5008a54dce219f604540d3c22273aaa4af4afbf08158ef", book: "fbf8ce37f216081af6e3e5547c0da7327c9c3afcad67fcdbb68c399655e7f514", vm: "3689e8b9775795b66e08ab4de896655c18dcbe39b71fa8617c709a1c9b419638" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "191755eb3e6a452ff7daea2301314c490d4e85e28177ec3fa0d6582aa678655f", book: "4a8882489dd245a4dfea5a4d28be4859c1383441fdcf1a0404e69eebd6362220", vm: "3689e8b9775795b66e08ab4de896655c18dcbe39b71fa8617c709a1c9b419638" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "3ce917c64a30d2d28e7364db29c0f5704ee064cc930b3c25a44a212e5c4170de", book: "941acf7769a920b5dde2dda6905ae2d872db8a3870368854265e568c29b9e7d4", vm: "3689e8b9775795b66e08ab4de896655c18dcbe39b71fa8617c709a1c9b419638" },
  "M001 family": { errors: 0, deck: "8239d0e71731b6bfb5b5054f5a091be352e2eeaf11c65e2f53334de266cac8fb", book: "443a0835b21e2b4f93e5c1b15d76ea4bb0e0489610dd4fd5db65f507e50bec51", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "d1595aca9d311145e932880fe24da572fdecd6abfc870691c77b88a7a562e80f", book: "a92928936ad7171f9c04a1599d7207f82315f5f34b0972195f3315ac80ce160e", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "82ca0284a2c631f016d50e2945e1c90b5749171140f27716f472d93ae1540aa2", book: "ae70b7bb61c353c88f5144d0f2f7a661036450204b644b1c996c8152875edc3e", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "HR1 family": { errors: 0, deck: "93d011a6c8699eb30b7e68a7cba675b1a5a57d46e0567f0f34fd82423fa7292f", book: "43fd173104b88c5b6d0fc0a1b4d26238802ffae69a58770e5778fbc51c6bd788", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "ab4eec89c392e0e0dc7faeab64b3e0007dbcad44c6eea97fdc8ee6de5e7f5271", book: "854ef251cf541c085201147cb42733bd515cbf09ac9fd26f9e4bc4bb3137a573", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "f29b3fff3450f7dfcecec23f2574798fe3bc82cb0ed417bc786ca11bc9c087c2", book: "8de18eab5676060f4ae074dd784b66e7910c2d1f1014160d3311888962224c24", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "d6e693496eb41043fc2e22eafe21dc10b5452caf25f404d90c49403304b46136", book: "248bf13b734595018acb712ffe0637ce18231a6a744b1ac588bc82246bac5ed3", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d28c274920c4d0994da7dd880a6aac5850b52daa0377ced9f73df68b280b4d24", book: "d469e57c879d1c04b2083a584319fb26e9931158ee0f1ff26322f3c600ebd786", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR2 family": { errors: 0, deck: "00135133efff1493f923a7aa9d3b1a2c999611bffcca5820b5265c9a80a3bc58", book: "c2177c6a36ae5299cc68a244de30fa19e11f785f6c71995ca7b2c60692e30264", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "7ec068e41655dbfeaf246456fa91ffd27edc3a46a9e6de7890d2131bfff4f071", book: "7997fbab2c044126d569a44a684b7ae9a1116c3e747e5ddff58d2bf85ea366de", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "00e029cf22e05e2efcda7fa840c5deed84a3337099efbdc25621e929f0c3f59a", book: "baab8a04f88b31aa848b041fe8d5a301387a92990d5e5cbd1c9c739af1a73aaa", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "15bb2ee9f0713f337a775a2f51663be7fca7f586dc0398a0587a793d167bb00e", book: "f5deac742c90e673310629ff4df20d093434836aead1098fda1147c906d726a7", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "214839d076e99480477b21257e13e51ed32c3f799c6ee0b37f8d89ee88890d64", book: "35424fc70499d7dfef287cf22ceb0a9610f328f9f113aae5d6dca8e0db0501cd", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR3 family": { errors: 0, deck: "b77bf747276a1be13e4ed712d55538ffc1995a9dd8997ee3cfe7e4921020027d", book: "0dd390b6485a96c6b86b9b5acef5c8c4015bd4c5945d55ce4a52b6d7ac119b87", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "505ec9a9a04372c0ca729b218e4516c943dbaded4650825008e259f1a62c9976", book: "3203a5b61a8c471867ff36426ff7877372397c8f6ef62b5249580a79930976c7", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "978d1e38bff57c2deb09441fb412273681b3e7090da84af861792c4d2d1ec3e2", book: "2030c9842c160113ae882bf2080a52af7303f38cc4949b14326ab3f8fca9a725", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "9fcf6a638231ca8f655219501d38facf40a1529c75def6b526740e64043511cd", book: "1bef90a1971e92ce50086dc4bdbe36c5bc31f75578dd60dcd0cbc282101cc3e3", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "adf0103dd26b2d32fa19cd8683579ee313fb5707c696a172cf56cb5301fed47a", book: "67d9028d83e0c87d1538e4fa3355ad98c75d75143a7eb5fe4e9519e867a71a5c", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR4 family": { errors: 0, deck: "256f74709285f47a80921e082cf155cbb04f1d8a883982f26429ad9c288b26e2", book: "a6eeba707cbd38fa5d76adbdecc5fb26c44d634c6ca3c5cccfde999f0d51ec1d", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "ff95d291d6764eb3fe2043d573f9ad48513e5e0eda7c3705a730c4e8997dd4d5", book: "b8ba076e99f85d2e84698c5b791f01e591ab8b4970af75d9eb037ef43bba8b73", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "2b3adf62639f1baa9f78456f26e58dda0c4d44493da3de9d515e4e39ec94851e", book: "87109e82de4c1c2de42b5e5940e4a90551cc43c6f4bfee2fad23d54724ff222d", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "bce303914a8676a26cfcb64925c0d66a8f6b3a7830722e0f58b9dbafe6443d9b", book: "0fa89c603ae9baa2d8e7b36c41b0dd0672177a9a4e8efc9f69a2e7947300bdda", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "f8a8450ebdd22cf3bb378e420ec1a025edaea3a5677cf86bc99696dd18057faf", book: "8bed8fd138e36108081de0089b214a58dae5654d7aec62346c593924bfaed961", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HL1 family": { errors: 0, deck: "138068ce872b61c9a7848e73699983113ce6087b50946fee978cff98277aafb3", book: "4d7388c4e34b077f46640d43df7def407e25ff59f2984937dca3b88fe38724a0", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "ab4eec89c392e0e0dc7faeab64b3e0007dbcad44c6eea97fdc8ee6de5e7f5271", book: "6534b76f7bb5b32ff8e1b324ce6f855941efb1dc99c9d63a6c9c44abf9c081f3", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "f29b3fff3450f7dfcecec23f2574798fe3bc82cb0ed417bc786ca11bc9c087c2", book: "af1dbf10ed28f3e7411f44c69c92d843389928d03f33f805bc8007114b6d6fca", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "d6e693496eb41043fc2e22eafe21dc10b5452caf25f404d90c49403304b46136", book: "089d82c9c917c77d6bc277c27785ebb1d82dc7879311aba21436f4f891609313", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d28c274920c4d0994da7dd880a6aac5850b52daa0377ced9f73df68b280b4d24", book: "964a62b4ee3db1470dc5e90358a784b4192db29e9898534b1483ecf1f43f80b5", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL2 family": { errors: 0, deck: "ab61f7526c31b5bef1d45d14b72012165ae3ea7fe5647f85df39684f41bd75d2", book: "3c35b7cd91c2efbf6db7eba53596d56691da4602d8b60309a3c4fb3a7a2fb226", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "7ec068e41655dbfeaf246456fa91ffd27edc3a46a9e6de7890d2131bfff4f071", book: "9145368d183bc1efceb2d253a911898e746c4a20e807d5c483e4f3c9dc02d835", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "00e029cf22e05e2efcda7fa840c5deed84a3337099efbdc25621e929f0c3f59a", book: "adc29617a740d367e297878b61ce306e5e92ed033792ad267db960cd877b42ca", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "15bb2ee9f0713f337a775a2f51663be7fca7f586dc0398a0587a793d167bb00e", book: "028b2c9c6d3cad6841b16cf5324dddb720cfd3c8d36b2ae208ecfb686772c665", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "214839d076e99480477b21257e13e51ed32c3f799c6ee0b37f8d89ee88890d64", book: "8c57a1626a237aee92b72037c5ba28cdb98eab3b6084a3c17dde1ae58ef839f4", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL3 family": { errors: 0, deck: "7a280973c5b1c3304289f44edb5f2e6a56e0ad8b1959df0df8c7f61ad114ce1e", book: "0b336509cef8fa3f88ff931e3bed5ed25e07bc8576c5582669252495221b2806", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "cba9de8601e925d88640a51f1cbd03d2ea6d649af36406ade4e938c5283c8f3d", book: "1c1beedb8d80d8a102f545c47f2786ca35dabc465f8cb2c20a2a8f8945f2d410", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "97c91688ab33b109f25d52ccfb0e5d1f2323437f2497530100e22dad4bb1c8f7", book: "a97ccd7fc3b7b24d50b53e4ffc3170213cc93a056fd39cfe04655375dd18a980", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "a4ea5038ba7d83578cd71c760d1745f739ed0cd3c4345610465d33d8d90cb9d5", book: "cdb56e0046c2de7ab7e9545747ea09688dfb9341758166304659c20328682171", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "17475827ba98c92ee56fb7b7a5fb2c2d6b4c4fad8dff1b3f760d143f0911c665", book: "0d968b1e93156a2bd557ecce49a3ae06af7bb680a81c6b15dbd56678cc0dc7fd", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL4 family": { errors: 0, deck: "1404eafb115b8ffe060b0c1fa52a60962304d1e40789365f3ba4bb4649b9a7ed", book: "e3b278c9ec88cbaea15c9c03990c59ee874188554a7f3b5d8474a35a30d00663", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "ff95d291d6764eb3fe2043d573f9ad48513e5e0eda7c3705a730c4e8997dd4d5", book: "1d494a5137a7fc07117d6fbda55a8fa72ebfa9fda38176645eb92c408a3a9222", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "2b3adf62639f1baa9f78456f26e58dda0c4d44493da3de9d515e4e39ec94851e", book: "8d9d72f77ddae9dbff8baab8a6a1d7b9a9bc81152f3f8060cd317113a0843a2b", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "bce303914a8676a26cfcb64925c0d66a8f6b3a7830722e0f58b9dbafe6443d9b", book: "1f25b003d334a0e5220db37bbc71168ace1f58ea6987475f34f459a97364dc0e", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "f8a8450ebdd22cf3bb378e420ec1a025edaea3a5677cf86bc99696dd18057faf", book: "c1e5a1ab0b79f48ef19ffa2fa61cebe885982074a241d06fd13c28b1f03e81bc", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HC1 family": { errors: 0, deck: "897f979cbf6bbb0b253b3d548137057f62742c2b856298d19223a3af0dc8423b", book: "9198cc5168d624170fd4800b9ecaf154d26a3f96d7f9c86d348457a5a6be83bc", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "f09d5bee767d4412760c2f98f3151ce6c09a9916ce797e89a40664bfe948f675", book: "8595b3a7115abba37f109c382aeab93bd1c0d4dc7650ac5b825a03b8f9e02a55", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "05049ee7f740a7f18be826ba6d1399907c37b606c49b8455df4ebf2afa71faf7", book: "5636e9c71fa377bf51c80e059f4c3000b0f15875d3f334885bba52099e6035db", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "e561aef8a4a24213924fccf053ec660616ad006e344b435285346301c89cd8cc", book: "2474b8802b167106b25a870830777e38119657e310579f8e6f20e3a2721b30f0", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "9efe053b0816f5082060819356a4c7cdf9902c151a190790f7d856c1c3d2c492", book: "c39d1eadd0cfacb363a67b6c8190dc03f224852f24dcf99d58625cc71cc12285", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC2 family": { errors: 0, deck: "defef0e36d3465dd18c33fe6e829e72f1f8ca3e4959441b8a3e29c1ad8186e15", book: "a5e7e1abee4e067ad911122fe6c49e37f2514271fe16d5aa1cdbcdb8396e9065", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "6c31ae1b76fed61f6f4596e3eecfc227cac7a452c807a35ba3d829be0688c626", book: "b24b684ab6b3552ac1649f024db708255f9ed87ea74cc4239766e1317c57da57", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "12e93c3911f30d89f2a8e5c8b8c941e5e8d0fd1003d5b92936ffa895d7417940", book: "7d93c37a5246b1b22f296243b099cb0a6701abc0247d87d71363b865a46d32b7", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "5c9ada226b35d3c282b7787fed21a6e6989d3206d59f60c947d5a5521615fd77", book: "cf67c4ae501a37ccc03fcd6f11e3739956b1c81de4312d6b6c28fa03cf2aa562", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "1a434e3d2cea856466c3926bb85963e6e0979de7a8515da0aeade1fb2c74895a", book: "409098a1ea30191df93a601da337c941879e5ba81edb5a4c7dd5e82c0c88539e", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC3 family": { errors: 0, deck: "7efa591f4a4b02c261acc05f63f95aa96de8a183b87681bc6010d84ad0a9556c", book: "cb76dac76b41e67045ec80960f0c41b2241c31a03a6c8e7ae36b352e12569d9c", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "b3ebc6dff469c8915d9532b458f960bd75dd6c51530fd68c521064f3eed035b5", book: "d8705808833c5bbf074c052ca9a474c36c8b192a416180016833bff15fe454a4", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "b3c79f05d1e2f95612cf6f333f1376e9b8386630fe88920ac9a4218e7a795728", book: "af148acb899411902682def55fb939ad000944e45e1af1017076ea290f6e2499", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "c1389e542e079acc8473f19c5a13144379121f70a566dbe39fa126482c35e4f7", book: "36aab2a4ad0092aec9dfdddf53115939a8b939ecbcba41928513747918114a1f", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "78324273cb4ecbb086d9222c728280b82fc544d89151049fb5c6dbb047f72c24", book: "6807a4301809414a58402db7b1cc2acca8b4a69f859f7ac4938fc30b59d86ca4", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC4 family": { errors: 0, deck: "51b4924d559260d0d734ac358b047e08c94603e136b2c8112144c7a195bf396a", book: "a13a0362da9ea991ceaa6ed349f15e8f107631d040978672491cab363b256fce", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "8ce925984d5912b8b8ffdea87f7e820e819bb9bdbedb169e56fd1abe29becadf", book: "dbbfc531cb71cc6a6fa70621a1691ef4e9021e39fcfb97420d8ac5025771d4e3", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "2796414dd215c6c46f2f695cead9ac4c09302518c2340b30b208b8240df54e79", book: "70db61a8d74ce7996748e1a64f1ce3d83f00828f36d01335c2c67436b75a3e8a", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "f4c8d91fa4a453ea5953ecde90e74590038189ec609f96986349db5af9d0393e", book: "6dfa9cddc58e3d9c3277a92d434684a887c7b7dc0b11353856ee8295d4d07beb", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c5ae1a1e0efeed97fa6ed1b945f227739c82ca764487e5b32d94f3a46593c6da", book: "0a4fbc5056b9cb1fde29e47494244bfc6e23835969e875e95d5fcf54dc304d74", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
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

// W-163 fix round (code review V-171a finding 1, financial review V-171b F1; the Moderator's decision D193): HR1 has a client of
// the portfolio file (Esha Pal) with no fund rows in the transactions file, which none of the permanent scan families has.
// Every deck of it, at every scope, is scanned for the words W-163 retires (slides and notes pages).
test('W-163 fix round: HR1 (a client absent from the transactions file): no retired word on any slide or notes page, at every scope', async () => {
  const m = await run(REAL.HR1!(), I2());
  let named = 0;
  for (const [k, o] of m) {
    assert.ok(o.deckBytes, k);
    const r = await scanDeck(o.deckBytes!);
    assert.deepEqual(r.hits.filter((h) => ASSERTED_W163.some((f) => f.id === h.form)).map((h) => `${h.part}: ${h.match}`), [], k);
    if (r.texts.some((t) => t.part.includes('notesSlide') && t.text.includes('Clients of the portfolio file with no fund rows in the transactions file: Esha Pal'))) named++;
  }
  assert.ok(m.size >= 5 && named === m.size, `${named} of ${m.size} decks carry the note in the slide's words`);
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
// W-163 fix round (the Moderator's decision D193, which corrects D189 U2 and U3; he can overturn it): re-pinned after an
// unhashed dump of base a773f5e and the head (slides, notes pages, charts, workbook cells): every deck and workbook equals the
// base's once the D193 words are put back ("the highest pair of the <n> funds compared", ", at or above", "Clients of the
// portfolio file") and the Audit Log lines on the deck (its bytes and SHA-256) are set aside; nothing else moves.
// W-166 (re-pinned in W-167): base 44d2230 and this head differ only on the C-05 disclaimer slide (placeholder to the approved
// text) and in the workbook's Audit Log line about the deck (its bytes and SHA-256); proven part by part by prove-pins.mjs.
// CR-0024 (W-209): re-pinned after comparing every file of the two-families IRR fixture with base 6d0d97d, part by part: the
// family deck moves only on C-12 (the Single Scheme row names its scheme; its evidence is in the slide notes); each workbook moves
// only through its Audit Log line about the deck; no other slide or cell moves.
// Re-pinned again by CR-0024 round 2 (D254: schemes only, split spellings joined, one line on the slide): compared again with base
// 6d0d97d, the same: C-12 and the slide notes on the family deck, the Audit Log lines of the workbooks; no vm hash moves.
// Re-pinned by the merge of main (3904cfef) into the stage 3 branch: the decks and workbooks carry both re-pins above (C-44
// from the branch, C-12 from main); no section 4 (vm) hash moves.
// W-232 (the four stage-3 CIO pages): re-pinned from the printed values. Every workbook moves (the four stage-3 sheets, their
// Read Me row and Audit Log line); written without them each is the one before (w232-stage3-unchanged.test.ts). No deck and no
// section 4 (vm) hash moves here.
// W-236: re-pinned from the printed values. Only workbooks move: the look-through sheet's sectors table, on a book with no
// equity looked through, prints the share of the equity as "not read" with its reason code and a Reason row (it was an empty
// cell from a not-a-number). No deck and no section 4 (vm) hash moves.
// W-243 (release/batch-4 step 2, the merge of feat/cr0022-logos): re-pinned from the printed values: the decks move by the
// title band, gold rule, foot band and logo moving to the slide layout (CR-0022), the workbooks through their Audit Log line
// about the deck; no section 4 (vm) hash moved. These books were not compared part by part here; the deck-scan families and the
// two-families fixture were (tests/integration/two-plans-no-direct-unchanged.test.ts).
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "a45c8f0773d4ea9e45c33bb2ace958190c0a18cff780f6b34630484827023be8", book: "2153361a159059c14d9d5fb8859bff257d9abbe319087e19689fd79d0ce48349", vm: "4a695c6f0dcef912ad945b98b6ee2ea1aabd869a16d3da57c8d597e106ed4596" },
  "Zp client:cl_c8532b731408": { deck: "fc8c379053032e4ca3cd5425317ea401508b99cc601c0da4c2aaf5d033929ab4", book: "747020c8bcd313cdbb5b55f70c53fe832570794007469876e752ed6eb9264e1e", vm: "4a695c6f0dcef912ad945b98b6ee2ea1aabd869a16d3da57c8d597e106ed4596" },
  "Zp advisor:ds_e7fb841f7877": { deck: "91229a55603e54ed7d88c218a326c2f5d37b147798cf4e9bb4360470884179c9", book: "ee5000d3b1e725facc52f0e4f3d903c9b17d3e0d1e1b17d3387faf66ef691dff", vm: "4a695c6f0dcef912ad945b98b6ee2ea1aabd869a16d3da57c8d597e106ed4596" },
  "Zm family": { deck: "8239d0e71731b6bfb5b5054f5a091be352e2eeaf11c65e2f53334de266cac8fb", book: "3b2dc1aecd6a06cd80b740c33464bcce84d0ac8d04546e125e46aa26175d95ef", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "Zm client:cl_c8532b731408": { deck: "d1595aca9d311145e932880fe24da572fdecd6abfc870691c77b88a7a562e80f", book: "0f4c40842771b198e9c64219ebf8db980a2b83c6104571609d17b46fb02e4001", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "Zm advisor:ds_e7fb841f7877": { deck: "82ca0284a2c631f016d50e2945e1c90b5749171140f27716f472d93ae1540aa2", book: "c27f250f45b9e7c592d66dcb4ca87c22229c5a380e6522d3f34d28f28f3502e0", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "Z1r family": { deck: "c2638d61270332294fddcb030ee1dceba69096239bdfafdfc21629ee089e9a8b", book: "42daec34b298eb39ac64716f8dffd2e67a033b755d8d91a0ce13c00a91a91d58", vm: "a5055c7f3c0b5f330353c6ca078c55fa9c237afeaad5cfb98b8ae64dc65b386e" },
  "Z1r client:cl_c8532b731408": { deck: "3133a59fe0614bf6b8d78508d3812292d749fa7c99440bdbbc9ca1929d417eac", book: "dcfe56ef4cb27ceafd29a49a6c3205ae5a3a2000bfd2e72e7a504eaeaa31b80f", vm: "a5055c7f3c0b5f330353c6ca078c55fa9c237afeaad5cfb98b8ae64dc65b386e" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "5451d0fd73b3049f222aedfdd6c22204a517cd39168ae792666c1ccf456de4ec", book: "26e9f3963018519123d6cb870d8cb0bf09191bfb10c30b261a52c610532f855e", vm: "a5055c7f3c0b5f330353c6ca078c55fa9c237afeaad5cfb98b8ae64dc65b386e" },
  "T3 family": { deck: "7d3f9dfca44e39b0a916a9c526ed30c0ac908c57dcee7271e979a281df1910b1", book: "1ab426c8a0ce58248da284a79c558dcf83a2e921c752daa04e338d01b35e3b5d", vm: "3ebb29cb1f3b486a5517062d0ebead3ee5043e7e6c4dc15d6cc653d79644cf59" },
  "T3 client:cl_c8532b731408": { deck: "45940bd1f711e38814a1368afcf78529f7094ce934f316745cda3565bea83da0", book: "3f5fcd5d9a070d3406dd237b0572a2b42d470a4006a82361979026c8dd30d9fd", vm: "3ebb29cb1f3b486a5517062d0ebead3ee5043e7e6c4dc15d6cc653d79644cf59" },
  "T3 advisor:ds_e7fb841f7877": { deck: "0efa7960c538df037d7dfacc631172cd34db13d334c23d6298cab5e0d5fa40ef", book: "0e7f13d4cd38e6bc41dbc98fd1f5dc615abce1bf45d552b5700354925d1400ab", vm: "3ebb29cb1f3b486a5517062d0ebead3ee5043e7e6c4dc15d6cc653d79644cf59" },
  "CR12 family": { deck: "46f0b9e69c2831ab276bf7fc779ba34988633b51a06648641e833b6bba1c7a16", book: "b54ced9d89f497d680027ee753c984e14696025c8b52e4be032c6eaf555e79dc", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 client:cl_c8532b731408": { deck: "e8f76ddda5ae1073e4267f00bb66956302511755db07a187c9b5ba305d404014", book: "3bd1b0969653840b9a4229337e518ea9f7ed409a2c99edebf855b095ddbef916", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "dd126d557659d7955a6c4fe1102729498f9b3971a05f93d5136178ab9dcc8ac2", book: "6f470711420d0a203824f418968c45f9fc12560983b7c13cbe0604c5f72e203e", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "N6 family": { deck: "440216f4a4c08f433a4c5b6322cd1c19cdb68e883f4e41ace35beb21178ba01f", book: "06a311a8758b7e39797f58f765d744e6502278a0b30969729d12805bd8ee560a", vm: "f82671f42ac725bc352e9afc3d10f1abbf4b917930a2888c3f45424041792b6d" },
  "N6 client:cl_c8532b731408": { deck: "2bed5d387c40bd06fda84e8cffefb6788bed8a57f65dd4034c3ca9145a7a7528", book: "327ed36416e1755d4135976a22a2003902f77ed02c71a45c368b2647093e3728", vm: "f82671f42ac725bc352e9afc3d10f1abbf4b917930a2888c3f45424041792b6d" },
  "N6 client:cl_033a95d46079": { deck: "1af11d49f80876a68900ffa0c173d0a9cd475358f745a3519cc112f4438de7de", book: "bc28ab6264cdcc759c5147d61d142b972dcb11fd39c9f7d7b47a73011eb91e84", vm: "f82671f42ac725bc352e9afc3d10f1abbf4b917930a2888c3f45424041792b6d" },
  "N6 advisor:ds_e7fb841f7877": { deck: "f0f7a6114871b81791b0d9f8b8dd5a245a391b54e47649f4345cb889ab6fe1b4", book: "5481440b719526efae4e0098b1eecdb2f5f7c39a1175c40e95fc42f0f7280cad", vm: "f82671f42ac725bc352e9afc3d10f1abbf4b917930a2888c3f45424041792b6d" },
  "N7 family": { deck: "9b2a864d62eb0cda4a449a5ec825debbcfa4ed8a88aa5810ae7ec943251d4cf2", book: "5bab7d929ed60cc0376db60299798e78915361e9bd05147e549e0c637e9cc277", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "N7 client:cl_c8532b731408": { deck: "894c4c1605b84428af4814c75ac935436be45a1daff35044973031250ba2c201", book: "66289ffb8596eb9deb2bfaee5a7fb33a57f3c9f3cd5ab0d643eaa694216f1f9c", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "N7 advisor:ds_e7fb841f7877": { deck: "dd96cd76d9e49e6190526155e3b68c38f52d7d9459579f37ffb73f44391b2a02", book: "f6baaccf4e7040407c432db8e95b6602a19ca3a34909f8e989d010c4943f4ba4", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
};
// PINNED_W115A re-pinned by the November 2026 data refresh (the data blocks as on 30 Nov 2026; no code change): the
// decks print the month's dates and figures ("Equity analytics as on 30 Nov 2026", market-cap, sector, company and
// overlap shares, the PERF-06 lines); with the October data at the same code the old values are reproduced.
// W-166 (re-pinned in W-167): each family's deck differs from base 44d2230's only on the C-05 disclaimer slide (placeholder to
// the approved text); every new digest is one of the decks prove-pins.mjs proved part by part.
// W-172 (the Portfolio quants slide, C-20): re-pinned after comparing every file with the base: each deck that moves equals the
// base deck once its Portfolio quants slide is taken out, with the "Analytics and overlap" divider where the section had no slide
// before; every other deck and every workbook is byte-identical.
// The December 2026 data refresh (CR-0018: MF and SIF as on 15 Dec, PMS and AIF as on 30 Nov 2026): re-pinned after comparing every
// file with the base's: the new code with the November data gives the old values; every text that moves is a figure, a date, a name
// or a category of the data, or the PMS and AIF tables' own date, row notes and benchmark line.
// Re-pinned on 17 Dec 2026 (D230): on the Holdings slides a group that runs over two slides prints its subtotal where it starts.
// W-232: four families move (F04, F07, F08, F14): each review has a CIO-B7 finding, ticked for the deck by default, so the deck
// gains its C-50 Economic look-through slides; with the stage-3 lines unticked every deck is the one before
// (w232-stage3-unchanged.test.ts).
// W-240 round 3, decision D270 (a limit is breached only above it): F04, F07, F08, F14 and family-a-all-classes re-pinned; the
// positive sentence of slide C-44 on the single-stock limit reads "No company is above ..." where it read "No company reaches ...".
// CR-0027 round 2 (W-234, D268 A): re-pinned after comparing every part of each deck with round 1's (bd374e1), part by part: the
// decks of F01-no-fund-matched, F06-no-benchmark and family-a-fifty move only on C-12 and its slide notes (their hybrid with no
// split on file is on no row and stated first in the footnote, one dash reason moving to the slide notes; family-a-fifty's REITs
// and Commodities rows read their classes, 19.58% to 12.23% and 23.89% to 14.93%); every other deck is byte-identical.
// CR-0027 round 3 (W-237), after the merge of main with the CIO pages (CR-0020): re-pinned after comparing each deck with main
// c5875a1's part by part: F01, F06, family-a-all-classes and family-a-fifty move only on C-12 and its slide notes, and
// family-a-fifty on C-44 (its CIO-E2 sentences read the IPS rows); every other deck is byte-identical.
// W-243 (release/batch-4 step 1, the merge of feat/cio-live-r4 into release/cio-screens-r1): re-pinned from the printed values.
// Every part of every deck equals the part of one side (compared part by part with both heads e53e819a and a346acdf): F01 and
// F06 are the CR-0027 side's decks, F04, F07, F08, F09 and F14 the release side's; family-a-all-classes and family-a-fifty take
// C-12 and its notes from CR-0027 and their other moved parts from the release side; no part differs from both.
// W-243 (release/batch-4 step 2, the merge of feat/cr0022-logos): re-pinned from the printed values. Compared slide by slide
// with step 1 (12a51c84): every slide of the 20 deck-scan families and of ZULU and YANKEE is the same, or the same once its
// title band, gold rule, foot band and logo are set aside (now the layout's, CR-0022), C-44 to C-53 included; notes and every
// other part equal. The two-families workbooks differ only in the Audit Log line about the deck (its bytes and SHA-256).
// W-246 (CR-0028 and its round 2, KI-535): re-pinned from the printed values. The decks move by their holdings slides (C-21:
// a row of several holdings is the XIRR of the pooled transactions of its holdings whose own flows give a rate, else a dash
// with the reason) and the workbooks by their client holdings sheets and Observations sheet (SWOT S6, O9) and by the Audit
// Log lines that carry the earlier exports' digests; no section 4 (vm) digest moves.
// Round 3 (the owner's ruling of 23 Dec 2026, "Keep the Grand Total as it is today"): re-pinned again from the printed values.
// The Grand Total cells are main's; the asset and product rows (the sleeve rule) and the captions keep these off main's digests.
// Compared part by part on family-a: only the holdings slides, the client sheets and the Audit Log's digest lines move.
// Round 7 (D277: the SWOT's S6 and O9 only where the sleeves with a figure hold 90% of the value): re-pinned from the printed
// values. Compared part by part with round 6 (847680a6): the decks of F06-no-benchmark, F07-stale-monitors and F14-gold-and-cash
// move only on their SWOT slide, which no longer carries S6; every other digest is unchanged.
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "49fec2289191a1fc81a8f67f3a26c2613697336aa78a63595411e8aeac12740a",
  "F02-only-pms": "d214bc64cc45b1cc5f8805beb76a5ad0fdb452a49988171f16860254de40666e",
  "F03-only-shares": "6a15d457026c9dbc874028ff9f393692d5bda66685ca1d22eada8c3c5177cdd3",
  "F04-one-holding": "b59a75b4000b42e732463092528587ec66c1901c68d9e19471b64d709efbd4b9",
  "F05-two-matched-overlap": "daa0673015dcfc0fceccc3f6ee4b3d4f825c5a959b1cf3098ec7e866a41bb07c",
  "F06-no-benchmark": "c904f8551704306dcd68dcfd219ed6314bfbc6e63dbff1835f836647041f51f1",
  "F07-stale-monitors": "8843f67804fc9a79a148a862fa24db8385f9010992623d046d026c05096defcf",
  "F08-refused-monitor": "649d13600496dad5c857a7f4176d51ef81284caa051734071ba5f4becf56fb85",
  "F09-no-monitors": "3536713341308dd6326f7973739aa4b33f1f5f8f8616fd2cf5594752147714f6",
  "F10-aif-mf-house-cap": "8c23e86f9f43662c2c9998566967970a0a8db175cfdd7e4735c9f96b1f280ec8",
  "F11-synthetic-book-pack-scope": "0ec2ab87e54518933b6d07395acf3a7527a09fed461fda188e64463a62dca6c1",
  "F12-two-families-zulu": "0e25c59397cc92afb3b65d974dd1da18b9677779c49f4c382888cc3dbdec8fae",
  "F13-debt-only-invented": "e3c1090486386be911a23a0abc5b84f4981ed77c1da9243c889514d4d40dfa2a",
  "F14-gold-and-cash": "9cc901392b9eb6720fc38bbeaf2527e83fdb7dbd07f5b5e121a7b71aac1f5d7e",
  "F15-perf06-shares-missing": "81699917e8f3ef7e49df4f2b9ffb5a0eff2b4c01533aefcb684546438ef6379e",
  "F16-shares-partial-lookthrough": "34e0970b3f8d73765cffe916b2d6c9e106b34798ec8b4e5161de49a27296111e",
  "F17-shares-three-sectors": "d8a1a32461adc0e3a256caa281743e4cd0b95f0fced2f8f7083dfb05c7551f4c",
  "F18-low-coverage-many-houses": "436ab2b3767650d2af53b639080b5fcb761d0ea5317a7273f07f7c6bbd90a44e",
  "family-a-all-classes": "4b6deac4257aacf53d0f2de6c58afdf518b2e5468405aee16c7e80444067038d",
  "family-a-fifty": "0d9a243d5589cec8100ffe9dc02288a10d4cec6c52df709dbf7e8cf3bd210b0c",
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
