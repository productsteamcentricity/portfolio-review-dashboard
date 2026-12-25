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
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "b39f667086f43787a359d5347b665e379f42c167e57e89f6b429742ee57faa2d", book: "bb73106578febff84dd294431ce4efe262cb845bf9261d2046539c535253cc94", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "4b9a17831368b49d25539de764f77d558d991fe520ab41c1de67073075ebcda7", book: "d3883b5cdef2db2f2f0f8aef488d03b51fb04d208932e93cf5d53dce7c4e7810", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "82ca0284a2c631f016d50e2945e1c90b5749171140f27716f472d93ae1540aa2", book: "36644a6e0f4dc22d1b810817c4f17f0769a7ec98d9a77514fad40a050e03261a", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "B16 family": { errors: 0, deck: "86f37343cb5fee8270e318f554e3799b7ad0e2c4904c3d5b4dc10d36a3539d03", book: "3bd8981eb7924cbe6329da46c051df7a11add7643cf9a6d6e2fb14201d5ef70d", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "2b9c47122c5c06b928d4fa0193bb125cb9f84e86937773de8f53100d00c9507e", book: "6624213660a65c81664d0a75df4755c1f6113f0968c70427538f0a53e48b5985", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "4f2881dbc24b5cbfba3793d5a7d54113b8b5ec667d11fef8ab1004d91d9ae817", book: "4fe0e0c0b8fe0941b57f9099f4b5c3dd7dd8d8d30f18021f5d8e663e67f55dd5", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B18 family": { errors: 0, deck: "704881c835f6b662393dfddc8a9a2954315038020662d98cf746725bf444fe8b", book: "f6ae9948a1d087f417aadfdf0a002c8cb32f47233d8ac8f0a9f866ea0b357174", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "99ba2bfbfd21f14b225d765baf806c064656662806fb824cfe734e4e191f88be", book: "ceb30ff07735cab423d9becac482ed74b2e1a230ff1d4ef4dca78ade1dbed075", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "2201add437efc31239871d317265f7cb5ddb82f07350001e2eb9a3718d6ba953", book: "7ddb732fdc95bd57ea9d1315dd05a322df7e8401ea90b8242c26de3f7a86ce34", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "P001 family": { errors: 0, deck: "5a0fb5fabd49f9a7b086ee8fcf50c93ca5d2f1d54a0a86833d73c544f3e47896", book: "f41218ceb1118efdd6d25cff8ffaf5747fae409e48454c2cf662b73cd2228cd7", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "3e07c9716ed2d2e894ba48c97a5e210a6fe0b575d56c89cb1fd140b8757f72ee", book: "ebbd444f143b7e80a94cfbf4ae6f400626aaa9080613935d9289f22b810e3ae1", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "75cac7408aa02245d9ee37c35bff7afc7bc8d09ceb32a72aef288f6d6e61090b", book: "52c2b7b6e4f79f1de0db5ddb45c91af6f78f83fd739f07f7e1abb0edaa611e99", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "M001 family": { errors: 0, deck: "b39f667086f43787a359d5347b665e379f42c167e57e89f6b429742ee57faa2d", book: "c972857e561754e7cc3c199710640a233ba68b7ded1d43b50cb5b017eb8cd1ca", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "4b9a17831368b49d25539de764f77d558d991fe520ab41c1de67073075ebcda7", book: "653328d91155a9c11ac5aebc3fbb5e425da04d113937b5cb358d464a010325cc", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "82ca0284a2c631f016d50e2945e1c90b5749171140f27716f472d93ae1540aa2", book: "82f5b3459783b910a8934b166c7f44f3d6ba312ad0c5bc25063901136dcca561", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "HR1 family": { errors: 0, deck: "e4fa3a7ce3bea2449fd31eaaebc0563653f3dffc5f0237bea818fc28cb312785", book: "94e7e8e2adf77654da9adb8ef7e7e773e2d774f9550c1464710fae9110886152", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "f4d7afd38fdbd476eb35fbbca9228c8bfcfffdacd56d370ef83039d2f17d791c", book: "b1d06656a16a2336b9ee7ff7b0dac0e77dc930623f5536f5c9d3f357d31ff57a", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "cc1463f17a86d89e3aac76765786e02e02af05cbddac35ef312e0c5a60b35a54", book: "151b4d643c7f2003bd9549fa1ddcef6699b2efd5e2bb7b6748fd3d612759d0fd", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "1e291461965940ae955bcba46d0655e1de16a68a8fcf4c3d3ac64e85ff7ecf6f", book: "0b7d81eeae661220a5554c630f362920eb8812a942a15f267fa64181e177e507", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a7a885436b15ef5ce4dc4107d5ed5d4a7977f7ce4681e0f46062451374e9d6c8", book: "ff57a396452b47e7e2621a3ae1737caa84a6a7b7a12b2b62bce844a44b3dea9d", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR2 family": { errors: 0, deck: "dd1ceb83f89b30711709b49be323109c4ab8f4d8f6743511ceb9bd2d205e66bb", book: "ac7a77ea3a59fca331b18ecaea4fa62f88a2641b51afa0637d8febc7276212f0", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "44c184f5445b5eef09678525dfe1903d7d3358cdb668d951de4b81b00b1be645", book: "63de2ae4ff102f99c55fe4d07a1e5ccdd917dbe1dc13ef0b211c6d35ee50d9ce", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "2dd7f9bb512573921aae5942eaf4a97f454c2bd0711e171d82a16d21158db317", book: "7fc168dc861b7b768148a5a9b973fda451c63a5c74b3e828769705b7811b7dd8", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "11f68383435bb2cfaa6b53dce914ab51a7d3e9dc9a2941ebb42fcacd8d3c0696", book: "385eae2620dcf7c6a5d9b5adf20d92d6af48316d8cdfb59fdc7ee543074ed103", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a5f7ff26d13c78931a9ce2f99245957dd77c6462cae6f36f3d508281f3ff7516", book: "c7444cc18a113737725057ce473c52649db98ff905ca7822d9146304d143be16", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR3 family": { errors: 0, deck: "a35cd55e7e1772a7afe719e4750774845a1e3f8893a1202bd51eb65c763afcfa", book: "7b4dfcde978f869921b4a05d78dba3f5bcd009ca29dd2d38ea992a371cf35a4a", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "86150fa8baf3cd0cdd4ecc81124df892d5609ebd21dfed40d5c3ed7c3a6a1b49", book: "71ef821838434f78a5d6fd95b1d27b2f8f6591c3c1f9daad547e4e867b945239", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "30220f0f05dd30f119f819c6fd5e7d357f4d4aaf0582c3773b1b8324cf71bc46", book: "3c8d697b410c526462d85b44671076dca14da969e25a4b4a866b338f92186abc", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "d93d00e8bbc2e67a13eab76562894190aadea1ed448c27f9dbc1820c3eb076dd", book: "8e40e78302060ea1255ed224e87dd3bc66573e4ed4b6f242276131a7fa731655", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "bbd1d85cfee5c4e6a6502ced5c08eccd1c4f0128e4c3d59bd1128c73a69f53d6", book: "3783a9d0181daa0a7258d871f2be75b5a6728b974c433673abfb166363b21436", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR4 family": { errors: 0, deck: "4ca30e79f891e640451544a9e5f59642886b917fa7a662dab5e7e3a167784bbb", book: "184a87d7bdc70909f0bbb61d046da944608f14732a2803062878bda111081f93", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "7cd664961f65b5edf593d41e4336044be2372c3c01fbca4014dee3f4a5404dbc", book: "e3518c4f73f5e6f244bf0c1479b68f29d78506d5b43b8d96fee5fe6af711156a", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "b4890f4c02d21ac4666843f2cea367fabc669e28a76f1b9711987d8ee63ec0ea", book: "abc3544452fe40ec9a22e4380dfd6041267472988bf465f85142613b4240122c", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "383572af9fa96655c160dc79582ee8440428b2d6e72e4c68d6d5ad0751a6d45e", book: "b952776af6f7e1e70cd68d3dbb042540f0ce3c5b340645845abf2e243d1e1f1b", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "5a62fa1f1182f82cf919dcc59f49b96f7c188c080acc16406dd1ff23174448aa", book: "bc6c2ad6e277ab0c60723bcf46847e78460aa2721831590cb93668afd2d488f8", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HL1 family": { errors: 0, deck: "487c7279f3931b616915b35b5cd7dbd05d3f87f4e70e56068e229d6d1a128386", book: "db03aa7dc2eec91d08d057d6b1c098aa450e4ee983d2f55f2e3cd03c7c2d6aa9", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "f4d7afd38fdbd476eb35fbbca9228c8bfcfffdacd56d370ef83039d2f17d791c", book: "15afe169d357a603cbc82800f1f5b7549145b7905e69f610ab096af130baec7e", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "cc1463f17a86d89e3aac76765786e02e02af05cbddac35ef312e0c5a60b35a54", book: "0f687c2b810d4d416d780221a7f37a5956badf0ce4c6eeb97bf50f93495d9656", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "1e291461965940ae955bcba46d0655e1de16a68a8fcf4c3d3ac64e85ff7ecf6f", book: "be9498bf9806a463a87c42d21f172ef8cad473eb17d077f8c8fbb299662a82bf", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a7a885436b15ef5ce4dc4107d5ed5d4a7977f7ce4681e0f46062451374e9d6c8", book: "fe5c86800bbe1ab0038aad4a60dda4468c33995a1a8066bf5a3b050d9f4fe097", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL2 family": { errors: 0, deck: "2fce7fcdd630622e3430554c13ff104f45af13c1407c764109ea9f71dbad35d4", book: "cbaa2f7945076b016de06d605e1930c32ee2838bb61343bb6c92478723b87d32", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "44c184f5445b5eef09678525dfe1903d7d3358cdb668d951de4b81b00b1be645", book: "8a91e6201d1d77566278ff956283b2da43eda1557fd8c82fc5e5b333414b7084", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "2dd7f9bb512573921aae5942eaf4a97f454c2bd0711e171d82a16d21158db317", book: "41ffac4cfa96dbf7d21a69619f0bbecb4e360c53c282b98b3ff8248e456309bc", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "11f68383435bb2cfaa6b53dce914ab51a7d3e9dc9a2941ebb42fcacd8d3c0696", book: "15932dfeef29bd35cd4481094801c2670845b2e609d2c9b16e87d51cb9b9c93e", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a5f7ff26d13c78931a9ce2f99245957dd77c6462cae6f36f3d508281f3ff7516", book: "37234ddf56ffb10fdb8707f88d8fbef195f55237143d9cce499aa71e071a8f15", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL3 family": { errors: 0, deck: "d285bd73c8a91c6971080bca11a39e6e592362788746b7261b7a59f5ac6bbe9b", book: "eaaf8318b3040e69a8ca9d00b401aac3144e77f27717ee70af92b0a009e14ccc", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "7bad497e527fb0b6265510acc7bd2cd8372789e9b9426b335c9dddd21dab08d8", book: "11e2c942b0c433bc2d2294962b94e601c1a69d26a4c0527d9f50018fb572baa3", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "9724ee675147220b9613b4d65a81d16e0f1ea692e593648c7251f64eceface4e", book: "278b9dc1b5abf09403f77cf1c5208d75fb5745accb753b8db33c34883d0d3f11", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "c3df7c1ecb4dccf7f85984cc3aa605bbe69b758b9804f567feab0f26a19bd0bf", book: "8b1f9ff663c35b88bb8b00e1d817ebe655af5657a899c91d7c2444772408c67c", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "e5d4173cf425e0de14e94097dc2a5701947fd302a4af9b7da12fd4cda207d56a", book: "b1a8fdd6b6c3ce3bba5a6a3905719e65076cc27db748c4f96fa0ca1403dc501b", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL4 family": { errors: 0, deck: "eea1a290edd319c4d9311a63efaa8822843ac93b6c3b2f288b9bb942b90008ba", book: "455fb2f4b20be64cf1d9a505a501e99e83324513434f8baa300f960923745f36", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "7cd664961f65b5edf593d41e4336044be2372c3c01fbca4014dee3f4a5404dbc", book: "b4267989a43d9c0e0ee5c27712949038af738081e6d3f0610c2edf504b31861a", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "b4890f4c02d21ac4666843f2cea367fabc669e28a76f1b9711987d8ee63ec0ea", book: "e3002646a90c2b1b8ac46789c97988b65d71f50c5249b2dcf64c7ee904b62566", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "383572af9fa96655c160dc79582ee8440428b2d6e72e4c68d6d5ad0751a6d45e", book: "16e8dc45c1c8fb9a0c74892279c6ba4b6db4d176842464fdf563a4670f0ee994", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "5a62fa1f1182f82cf919dcc59f49b96f7c188c080acc16406dd1ff23174448aa", book: "9124bf0080df6dc5c5697a6a20ae1198287a089f5fb514afccded6bcb23f488e", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HC1 family": { errors: 0, deck: "4c5b89b249c58c1420a7a3f17de092ef929fd1710c595470e5e75de941eb1bcc", book: "e8074efab2a2079f0196d2f84b7d2647559ae98c1be37234cad57df6e5393b29", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "38535f2d6ccbca7188f0553602ad7034b287bbd7bc6cd666f4b60c13521eb870", book: "e1362fb292c6a3d2f6e521db6ed1c7d8632a73e753a3a5244b9cea30c9e1db76", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "aa8820e03617ff1912e5f3c980202a6e4d7854aceabc8df4826a0e2d2f70254b", book: "a65d7c0264af789672035b2e089581df0f8c8e51a67cf6daff5633610649fca5", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "01b0a0b84f6e71825c4a83fb9867a7b10a9b2e35a4dcfb8e6b05132bdb4589b6", book: "62027d7f164f483b806cc9043ba9436a57c7385e10391167aad27f4db28f4e57", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "5a6a7fb1df502ab65be023564ac1259b2d013123170fd52b61f476f9edd66f2d", book: "dae964887aad41e44ffa4aeb8b3a2baf14f37ffb500654e1152f8c4111538740", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC2 family": { errors: 0, deck: "2bac6a2296e83128fb59c0a5b524b88ea8d612131f3ec2fff8b2572fe7722066", book: "eb7d9ca111ccc0428b034e2f0ccd9ade2cd1efc8d42fb7d3d5e6800d1e05cbab", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "d520bf4619e30b975a27004ff95c1f2faff5392c7ba82519796f9f1a4505fbad", book: "1137ce02ab6f4f5a498fa8c1906814d7cac3f7f4a1fe186fac85ce6a9ffbe3db", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "dcc9c967623f2fc772ee12ead0ae8d6b009d37c5a6685b1eaeab189a590dbad6", book: "da9d2629b91e696d67948539ab4726f6a7856c59e9db74dc1ba75f3c5689d18e", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "e6c642ba000b37be8f50e994383e9850ffac6a607aef1207c4745e8ff3796681", book: "9f0b89763dc484d79c2c77ed932fdd1e90f08e6808d2dac7f74dcb5710bba570", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "094653e0a93aa873a0c2df8d354695ec663d7786e74de2d16a6ee22bb9a28408", book: "2fe36843092441db67fcf9892c0ee0cd02034b88d12df0f0fc9f81660e9d107e", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC3 family": { errors: 0, deck: "db72e50bbaeff989cd4c28fc3284d3bd537948be55d37f05f45970b17ae52485", book: "7b2e1ad6d1a5c0da11167fdcdd783d2a2281c6bd4bf0157112bb230328b7b184", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "96a60e1873c7c0ab948594f983f0d3019a34f11c6d86a009c68baf9500686d4d", book: "3d604d21280b5aaad2538984900832d81e5b4dfeda9bdcc33da037f64b3dd64e", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "daa5ebcc96ad01fee247e59b8bc9520d8ee0a71120d835cc2ad61195ffea0228", book: "7519bcd73c81b9b17b806e3d00b5b5cafcfedaab6b5e2811837c5d6f26e2ad5a", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "cb113c26fb85c4882238224c5448df4ddd112016c78f18dca1967a3ab74681c2", book: "8050a0b7f5d6d51b89dd0f879eb594403a7a7650f256f4c412cb48cf4da74cd6", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "4135373b1f079434c8fbeb36a3343e5e5207bdf0627f0f68304762b4d54da8e5", book: "0d6f1007878ae94f32bece0f648041ce5b6e07c5f1b6f456e9c1f57c44fd76fa", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC4 family": { errors: 0, deck: "45e3c0c17380460d591a2cdd5d97e4ecc9b440de60885fdc8c36a72703dde365", book: "576627b9a51d36366d472516b2fe7b1410a0edb680ac574907e2253a41a52d03", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "40a04d52173172c4d54e2a282ec6adb5ee9947d1b8d2ef3560d5b3679f1f157e", book: "c589b138b3a5e9d0e3ad8d067a05187464308978933b85322277ae9fa2a77a5c", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "864d396594284878e052d478f353d395cf300b396a0a94b267c1f40ed638cdae", book: "07a0016fb98369fce78afa7961cf52799ad8d75c4d0fc84e4b184fe4b197fdd5", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "d8eb97435205b6c2d03f0ef651f17ff69edf6daae7509caf70a67fbf05c2c446", book: "918ee9f7949ed3bf971d3b82abc9ce09df9e5f86d51043de81f6bd1595d4760f", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d7988fe45349512071d60b0a38be639fe7c3bbb570b9e428c636110146ccbb9f", book: "33548f555ca39bb7b75b8a1f7eae25e27c04b8bbb0ec49503d2926b260193905", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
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
  "Zp family": { deck: "ac02a78ced4149c05425bf32f4fe5deea937b15107dad941dbb2a3b500750d08", book: "9be2a5f5cb25b06fcd94cad8f01a834b7e80cc0ae3e788a8fbdb652d6284f65a", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp client:cl_c8532b731408": { deck: "945868bb5fab83d96301a9e94bff21bcd5eb0c1976cb4d75a918276a3532a709", book: "1865aaa8492aa73df30598386d3f19e64410424d12c3916a30f3e4e74c6e6305", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp advisor:ds_e7fb841f7877": { deck: "c6464a50671d74807576a431fac07a5f2c5a6276841ac88f1ca87c0e2fe471e7", book: "11c1bc9783357a265abb3f6b93ee56c00e7f2d45a867a46484f0b60643dd965a", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zm family": { deck: "b39f667086f43787a359d5347b665e379f42c167e57e89f6b429742ee57faa2d", book: "f742392e037e435086ba0e85d57ced26ca40d214d1cc74db0c02c3ce18ddf6b2", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm client:cl_c8532b731408": { deck: "4b9a17831368b49d25539de764f77d558d991fe520ab41c1de67073075ebcda7", book: "02137e3f6f2869399c12d3c310680a14d5075c39257cd99aad2a1abfcc761afc", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm advisor:ds_e7fb841f7877": { deck: "82ca0284a2c631f016d50e2945e1c90b5749171140f27716f472d93ae1540aa2", book: "2e3df2aad0fbeb9df7a57a5f2c96913aa3ff9666610cbaf818145a2d947e47e7", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Z1r family": { deck: "88b035c5facb3063219dfe5fc2955aab4b042b27cb61f8966ef2cf5e38f994dd", book: "c80985bb3850b8ad7f286397e6e1a2b66f23a7930dab15572b94c589b19e086a", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r client:cl_c8532b731408": { deck: "9069f152d7809eb8def0a19a33ca9c900bcacf20abe79003882c3db9fb9b250e", book: "29e7d0ba3cac4683b0521761a19f369abc49975cfa82ea4250d21fcf6105347d", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "825597891758482a0e85a9813d0cd8ebafae325df018c02b8f9957e46a11af64", book: "e1a455fdbe63a1d9d4654c2a920719b2c41975a0e10b5cad8501a74699d14c95", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "T3 family": { deck: "a020577c08a36821d7f9c41728850c179d03c361d9805b93e76ac348b3778602", book: "d51b2987dce16cf20994f5426960edd8dabe542dd4df66dbd3bca8203988b7f8", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 client:cl_c8532b731408": { deck: "cd7dbbc29ba9a65ab66674a4ccf55acfef9a4c2d0504d000a5e97b20e0a5eed2", book: "57a437af273f9652671130860279dc1cd514c833638247b105e55d2e5f54bf80", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 advisor:ds_e7fb841f7877": { deck: "0a8144c8f3a42dfd7517692f584db89172bcf8bf9379d493eb737f458d6991d1", book: "3171dd23c3fcfaf6ed33292eed571da2387b632735b1b26e4ce565e9bcbaea9b", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "CR12 family": { deck: "9904ffa6f4663c15cf9220476386e5aef48d267551b5fdfdffa7cc4035a58361", book: "8e03857248ef26e6f51dfbca8d4406dcc7d0226b1363dda6cfb9ea4f75f2c5a7", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 client:cl_c8532b731408": { deck: "7f7cc778b2f80f61f1905bb7a873a7b3c567b3f05f3fdb05b4c1e1f00541a464", book: "7227e36b34dac45c52bc0940769edad816fa990dfa3ae7a293ced8918983be9b", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "0ce01afcaa3fda63e7182b661eeab7879e15d0cf0876708627e1ecae8dcad140", book: "5616da8ac2f2c6ce1d0393b2d354dc346d5ca759afe595cbdacfc4a364c32e8c", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "N6 family": { deck: "e8ef6a2842aed2814eeb893de105c2b583352c6c99fd5c6de15cc6d9ee720c12", book: "3c277cbceb2ca6bbdc34c31fcbc632856314ab98785b46c541f75f823d421706", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 client:cl_c8532b731408": { deck: "fddedd961a5bac3c67ff350142a27672132dcd1ee4bfcde380a26407d83bd21a", book: "bbcee1a4bd7239aac99e32bc85873d5d5dc311669f752113ae1221f795919f5c", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 client:cl_033a95d46079": { deck: "8b674ee703b0be2cd81632269fb0eb8c3c0f61d9aaecf44eb3b8939dda4349c7", book: "7624943ae75c96c6983432242831e9777419b4218d6cb4d003830f8480de5c81", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 advisor:ds_e7fb841f7877": { deck: "f0f7a6114871b81791b0d9f8b8dd5a245a391b54e47649f4345cb889ab6fe1b4", book: "e0a1d39af2929cd845f232a6b9f65b5dfbbea153c8b603b58e42fa54c9ed1977", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N7 family": { deck: "28cb71c3e73d9d9f8ad98999bcc6e9c70daa0c29aff506c9581cec780928e250", book: "710c6769d232df41e6edcda0414735c5ecac851ace922f9c8699b254e39f141a", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "N7 client:cl_c8532b731408": { deck: "346dd02cca7a5be7148a339c2a93484e91d0e5660783938a9c7e65728623ce58", book: "9f46c6fdc493a436212facd0f4bff44cf0fbbb5928fa1d36cac74eb347310cce", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "N7 advisor:ds_e7fb841f7877": { deck: "dd96cd76d9e49e6190526155e3b68c38f52d7d9459579f37ffb73f44391b2a02", book: "f1ee86a4fefba9ddbd681b37a814e5b24b961bdc73169ad63d29a4ee8ac5174c", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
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
  "F01-no-fund-matched": "6fbcdddd238bf69ff7b272bcdb2eb8b067b4e7f5f12aca3d827c97ecae31021e",
  "F02-only-pms": "e3dc893e552152cacc9c11facd24b8aa4fcba12735a8a43589df29d25951e26a",
  "F03-only-shares": "c909be8cfbf7dbaa45192f89b8358771f20c660e7b468d9d3b4ad21a5b9d95bb",
  "F04-one-holding": "737b53c79c795b5c9089a89bf968dde00016a8b74358b8edc4d9469dded61dde",
  "F05-two-matched-overlap": "b83f0cd83c1ffa3669fac1dbee30531e9ce2c7e3fe8ff7d9f7fb6563220cbcaf",
  "F06-no-benchmark": "20e64b3db6a9c354d3162eb93a76d9c4fbba382f4c3ac4e628f16b88945dea13",
  "F07-stale-monitors": "b88b25a93d1047067be020ec2e3400efb1f97cb9b9b0595b8f6a3916ce04d68b",
  "F08-refused-monitor": "b0e5b4bda3c366341ddc8e31f7b49663ae04b4b878ff661c157fbcbb6fbecc84",
  "F09-no-monitors": "bacff4c876f52ae0f79b0c61ef58c73811d85d638acd5893e783229f7c03a72e",
  "F10-aif-mf-house-cap": "1b5476363db60d4f5b516cf90161227e4053f1f23deb5bf30f4bcc4d2360bb5e",
  "F11-synthetic-book-pack-scope": "ca8fd5bba177fddee0504928bb2f0a39a22692db80d712c5af4e4058191d41c4",
  "F12-two-families-zulu": "09dd9d421caffe16a80667cd12ea39de4b965e148ddd60a6a9a8ff5aefe9468a",
  "F13-debt-only-invented": "8580291b36278fb2b9a41d67fa41f1c190ca66f20383a7f1512f84b33db6d7c7",
  "F14-gold-and-cash": "41ccfa9d6321b99cccf083db8240e2c0b4e8267ba6093f8a4ba6be2d4cd4e6f6",
  "F15-perf06-shares-missing": "34a9b568fef0057ef841abce4b110e29d93c9e9b22a76f4a8f2508a06bccac8f",
  "F16-shares-partial-lookthrough": "70b6a07163cee1db2e6ab72944f5c51670add29cac8d570d5942f8515a7ddb27",
  "F17-shares-three-sectors": "9199fb9eb79045235daf802326a75201c8422a55a223ed0f685ad3e2d8903a88",
  "F18-low-coverage-many-houses": "81ff2a92e0e9964ba1dd148e4d3d0e32594dd14e01c90ed07dd83a0201e4690d",
  "family-a-all-classes": "cdb34e386e3fdb8b28fcd01c217f6461d9865ddd9f0d91fa354cce8f517a4215",
  "family-a-fifty": "b5c7360a5f41bb400c77a7f90a8d16f81aba6e99581989d3f37933f49265a403",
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
