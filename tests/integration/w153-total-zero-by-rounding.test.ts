// covers: E-21 E-12 U-48 AC-19
// W-153: a total that is zero to the paisa is zero everywhere it is summed (engine/aggregate/sum.ts moneyTotal: ONE
// Neumaier-compensated sum of the parts in paise, rounded once; 0 paise is exactly 0, never -0; a float sum whose sign
// disagrees with the rounded total gives the rounded total; otherwise the float sum is kept bit for bit). The Moderator's
// decisions D149 (2), D152 (F2, F5), D153 (5, 6) as D154 corrects them, under the owner's delegation of 10 Dec 2026 (he can
// overturn them), with ticket check 28's binding amendments. Synthetic, invented names only. Hand figures: 10 + 20 - 30
// lakh is 0 paise (float +5.55e-17 Cr); -5 + 3 + 1 + 1 lakh is 0 paise (float -2.78e-17 Cr); 10,00,000.006 +
// 19,99,999.996 - 30,00,000.004 rupees is -0.002 rupee, under half a paisa, so 0; 10 + 20 - 29,99,999.99 lakh-rupees is
// +0.01 rupee = 1 paisa and stays non-zero (-0.01 likewise below zero).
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

test('moneyTotal: zero to the paisa is exactly 0 (never -0); one paisa either side stays; the float sum is kept otherwise', () => {
  const fs = (xs: number[]): number => xs.reduce((a, x) => a + x, 0);
  const mt = (xs: number[]): number => moneyTotal(fs(xs), xs);
  for (const xs of [[0.1, 0.2, -0.3], [-0.05, 0.03, 0.01, 0.01], [0.3, 0.1, 0.1, -0.5], [0.3, -0.1, -0.2], [0.1000000006, 0.1999999996, -0.3000000004], []]) {
    assert.ok(Object.is(mt(xs), 0), `${xs}: +0`);
  }
  assert.notEqual(fs([0.1, 0.2, -0.3]), 0, 'the float residue the helper removes');
  assert.ok(fs([-0.05, 0.03, 0.01, 0.01]) < 0, 'a residue below zero');
  // +0.01 and -0.01 rupee (1 paisa = 1e-9 Cr): the float sum, bit for bit, keeps its sign
  for (const [xs, sign] of [[[0.1, 0.2, -0.299999999], 1], [[0.1, 0.2, -0.300000001], -1]] as const) {
    assert.equal(mt([...xs]), fs([...xs]));
    assert.equal(Math.sign(mt([...xs])), sign);
  }
  // amendment 1: not paise rounded part by part: two parts of 0.004 rupee (0.4 paisa each) total 0.8 paisa, not 0
  assert.equal(mt([4e-10, 4e-10]), 8e-10);
  // a float sum whose sign disagrees with the rounded total gives the rounded total (1 paisa)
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
test('moneyTotal on 20,000 holdings at 2, 3 and 6 decimals: wrong 0 times in 300 books summing to 0, +1 and -1 paisa', () => {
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

// W-153 fix round (the Moderator's decision D160 under the owner's delegation of 10 Dec 2026): the reconciliation decides
// its sums at the paisa as the totals are (engine/validate/reconcile.ts), so a book whose sub-paise parts net to under half
// a paisa exports, and reads as its exactly-zero twin. S3 was an EXPECTED GAP (both exports refused): flipped.
const twinPairs: Record<string, [unknown[], number[], number[], number[]]> = {
  // id: [book, values, twin values (the part that is zero, exactly), invested]
  S3: [[row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })], [1000000.006, 1999999.996, -3000000.004], [1000000, 2000000, -3000000], [1e6, 1e6, 1e6]],
  // B18 (financial review V-159b): a fund at 1,00,002.29877 bought for 1,00,002.30 (true gain -0.00123 rupee) beside 5,00,000 at cost
  B18: [[row(CTRL, 1, { folio: 'A1' }), row(CR, 1, { folio: 'A2', ...debt })], [100002.29877, 500000], [100002.30, 500000], [100002.30, 500000]],
};
for (const [id, [book, mv, twin, inv]] of Object.entries(twinPairs)) {
  test(`${id} (sub-paise parts netting to under half a paisa): both exports go through at every scope and every sentence and status reads as its exactly-zero twin`, async () => {
    const m = await run(exact(book, mv, inv, false), I2());
    const z = await run(exact(book, twin, inv, false), I2());
    assert.deepEqual([...m.keys()], [...z.keys()]);
    for (const [k, o] of m) {
      assert.deepEqual(o.errors, [], `${id} ${k}`);
      assert.deepEqual(totalLines(o), totalLines(z.get(k)!), `${id} ${k}`);
      assert.equal(texts(o).filter((t) => ABSURD.test(t)).length, 0, `${id} ${k}`);
    }
  });
}

test('B16 (a 10 L family whose Debt holds +5,639.2779 and -5,639.28 rupees): EXPECTED GAP, FOR THE MODERATOR', async () => {
  // The Debt class is 0 to the paisa (true -0.0021 rupee) while the family total keeps that remainder in its float sum, so
  // the classes no longer add up to the total within the unchanged tolerance, and the class percentages (a check this round
  // may not touch) add up to a hair under 100. No reconcile change without a wider tolerance clears it: both exports are
  // refused at every scope, as at the head before this round. It exported at the base.
  const m = await run(exact([row(CTRL, 1, { folio: 'A1' }), row(CR, 1, { folio: 'A2', ...debt }), row(GILT, 1, { folio: 'A3', ...debt })], [1e6, 5639.2779, -5639.28], [9e5, 5000, -5000], false), I2());
  for (const [k, o] of m) {
    assert.equal(o.errors.length, 2, k);
    for (const e of o.errors) assert.match(e, /Classes do not add up to the total: the market values of the classes, the total line and the review total differ/);
  }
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
