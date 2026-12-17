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
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "200ec865ae22755209f791ea00d67dfad8cc906e8ac181427fdf0c6cce83f1b6", book: "117864eb55dc20d46bff40b510b0deecafec8dd334ee17f4587295b034df7b0d", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "82d5d832932c134501813bf63b18102c078edb0d58713850a72e7f69e3df5882", book: "3f5b6ddc3e4307a9ac72ccd08f2ba93e4879c660a4d0e1a2c45150c64afd9f9d", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "e6a4b2ee844afaefc24de1fed6a73ce2556fc6536df9bc95efeb1d9c4cda4cc0", book: "295147ac488735556e7e9915543eb0c376d501d0bb9fc8ad2e763979564b9697", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "B16 family": { errors: 0, deck: "a482903770d8aab2aa2a32177e8e5762f9fc6b05e4baa2a5ec80c14c9edcbc78", book: "b07fee8f62f8b4f40b58bee0e6b06122ae6fd8266f978e71783b1889b19b8ecc", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "04ed0474486d2e40f9e7f1df3ad6b6e9031c003abb1a95c744e233a17471d1a4", book: "c7f7ebaaec6a10b842150d2fc21cdef31faec460a87661ac8c849a36a5471b6a", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "38c549b745330da71b2775bd060904e91b3f433c54a5a7ecce077b42007b5f14", book: "ab27a6981ed8c0161b5e2be8e19ad9a6aba8bd91fa214e797490c3b02fd6a729", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B18 family": { errors: 0, deck: "63a476fa11abd4a7b0b76574967640cda1dd4d6df196de441d5d77b82b077ae8", book: "faf9bd7d8de563c5339fac8ad52c3d75272c80a70d4642f9308083a68b5ccc28", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "e205fcd916072d3499b24639633923b57817f99cf19595f5d89ade2db884e13a", book: "389002564f1262ddaef356c02949ff66d187e56e5a8e3c177f7dc5e6c6ece637", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "4d5893ac3d85e64e9719ba4da5c29b56a38ef153ca805e5818fcc7daef899edc", book: "53df36ef8a5ff9a707ad03558f10b4618731731298744a6c2480cd7ba98a3f69", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "P001 family": { errors: 0, deck: "c304f40c6c3df41187ac96632baa3a5d3071e0837e53efa8b18585d1f2878ab5", book: "09a1cf402d4ca458aa52783f126e8f6ef24d2a47d0fdb180d173e81198589ad5", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "207ddef0f97ad1f97bb5e6e5b473be30d1377d68520e07995f40b1da63a7abee", book: "1b7fdcebd16902f5272579bb4b0152d237f694f3a9b747d2f2d624152346c138", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "7e08f49b617e2ece80fc52cf4ed1881aad1f00ab311c27934bf882437839fb08", book: "15685b8e807ce49c3e903859fc1f93e99d535540443c0b2a6c5297fdd7f6f9f8", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "M001 family": { errors: 0, deck: "200ec865ae22755209f791ea00d67dfad8cc906e8ac181427fdf0c6cce83f1b6", book: "9fbeaed079a4c47a41a1d830e4da5ef6f2bd06ef1943212760af734ee48fa870", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "82d5d832932c134501813bf63b18102c078edb0d58713850a72e7f69e3df5882", book: "80f404426082ed435b18ac53a3198c0915778b04e8a70164f9f40c20a2ebedad", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "e6a4b2ee844afaefc24de1fed6a73ce2556fc6536df9bc95efeb1d9c4cda4cc0", book: "f92843c459ac9c8505b4ce9929de6e18ea217a597b0578672c204e49b6d885d3", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "HR1 family": { errors: 0, deck: "2a97c5e9207d864848d00b574867a789d05e0bf7cc72b840d54522702582717b", book: "0a3659e362a045c15e948644b85946caa7e87c0b8433491ca86ad2a47869e48e", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "ec1126196f75d40b60069a7ccab4fdb97436b30b8270ba11be6fc2faad5279aa", book: "c8a0a9d7ba0ac90e301ef363e9415218a4c5efe5b392c4c45a2e801cf8f07142", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "f125d7563203afb906b76448c8f29c058e85fd7000c3e47f93e2ccb9cf82a4f4", book: "3bed570e2417ae1ca1ee8a4b2d19d259a7e1e05c2200773593bd103577380ff3", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "e9c6de2b16b8324555a5fae7c8ef541eca4e8e077b2efedf9a56397b71012636", book: "6f65a19feec046c38a3cab9597eb272db2887ff8578682acb281dc694ebd51ae", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "60253cb56498f67e50968a55d777a71900af3ff727bfb55bbf28fbea3b6aef61", book: "eb6b6bd85d32c28df0cb1603b5faf9a12c679387235435b20840cfa42abb88b1", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR2 family": { errors: 0, deck: "cce708cc2fc4ee6ab70d4ab9c6d9b2849f4f016fa34eaf4d5b32f3dd3d7b7199", book: "4224957953c994fd9377e3a966d674dce9bd636b7e1db88d94dc0070ebc7f582", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "02b1150e151c3416323980cdbadb03c29c1df6256956b0bb3f85159d3aa90846", book: "15ea0310c1a9d35e0b604bda7f6d63280a57ad030b476a45a52a37bb549d9ce9", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "e831e7fe700f55ee7b294eca0ce06828c0b2b4d18503bcc72101d54d086d2d38", book: "7351a61bd35b719185fe504eb4d6e2b305cae88db9907a2947b62c9d69f443bb", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "0b0d5a99d5052c3299a4e1494df29333a45425af2903153dcce59a6847395c7a", book: "ac4a4e4c79d551613815b6ebb7a53910549f9759fee7b40f5fa17a839b0c6a4a", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "51674403a78c439595dad5f5e5432c07da568e9ff6c7ecd5492c3666db2de05f", book: "ab5c2f8bcecc8c08fc8a28b9b2fc0b73436ba79b8df18474a64cd06c7da3984d", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR3 family": { errors: 0, deck: "f9ad6a3294c578362967161f76439ad12a7798d83a65ed5e495d19f8a08f0875", book: "9bca530ef8b765bf8410175339cc0aa07b231fb16c8faeae89e11a1290ca2d48", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "f8488142f912c302c8e63e8b6947fbeceda9d7c7313d85c3705271aa5b449f65", book: "0b65a6ab6d7858c012aa46a753e32ab614aa94d5c43396861c384aeeedd9eed5", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "8fd42b650b844fc492bebe15cbca5682d94e599a38ebd76b533c9fa349c329e5", book: "97019c361086541f3e1d93adeccf1c144cecc5e78dd1d5f08ac0aa7120a6e667", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "83667074a7f73979906bbc600fd2cb3338c5d7e5121fd9739e510f1667a85817", book: "5e1803e3354ef0c6a97623938631d4dc682b2e22737d4741331ea16c50ad8885", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "22568060af86f3e8f71715d674262460d8b1edc7baaab91debfd3c694ea17869", book: "e6123a7051a1bbe2c8e46ee4dca1f69099d8d79db803767d9c000641a2d5bb5c", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR4 family": { errors: 0, deck: "4c0ff5ac2b3a6be6d27f2b0bcb3ff3e2e53c7814161a11dbbc7626434eae1cda", book: "e95af179642b708bf7d6d4f3bf91f2627ccd382d8eef16b82ad83142b898f78f", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "f55165f1aac874ca5c0c3339161ce8e9651591fcea0f81cffbbff7d5fba55a1a", book: "f0fe4064d7eec2e0d1c0a489421a55b177b9d8b6e201fad1b74a9a823b937877", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "829d007b87dc7ff427be4dd5b7234e2697e70cb6ba677347ab1fdfe855dd1596", book: "d17b9bce5bfcfde0c41038ce4a3f96c8f1a447b57dd367c6a370580f87b5ea3f", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "dc7a46de6842f8a06ca6f7b7918dbbed759c23030eee357daaf9e87a8af6a254", book: "ebe6a3237021e6762f0e388c90485caea4ac1173b54db03a37ac78541b4f07cd", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "7a9d946e1353d643b32cca2fc08576c516f587d7a5648bd0d4cee51ac92f20f8", book: "aca6e0bbe2a36e4386b46f432d4c30054b314834b1549ef2e5620129f2a92566", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HL1 family": { errors: 0, deck: "fbc87d601876fa1f04b351dea402ce1e2d5a39ca22e2732a79122c3b8e6ef5ed", book: "1365d5d9820a4e303e93e7dbb31c47e78bdf2a95e20091edbc061e4fa454ea71", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "ec1126196f75d40b60069a7ccab4fdb97436b30b8270ba11be6fc2faad5279aa", book: "cbd42d171b112b71a4e2cea511d391238731ba003d44efe136499890de2f47cc", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "f125d7563203afb906b76448c8f29c058e85fd7000c3e47f93e2ccb9cf82a4f4", book: "35a4436dc355ab30dd516f812dddc1dffd8888f76987afcc33e1b496a3609207", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "e9c6de2b16b8324555a5fae7c8ef541eca4e8e077b2efedf9a56397b71012636", book: "c6a858ca85bc5b3dda09c82dcd0ebde3d99c3fa8b741c71e30b105ca8a19b4e0", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "60253cb56498f67e50968a55d777a71900af3ff727bfb55bbf28fbea3b6aef61", book: "64486a7314681bc65e9182da7792a3656e830aa06e8a3f90f497ec23e7bae0ec", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL2 family": { errors: 0, deck: "bef54f2033359b14b9d9f3848c90bf0c869220103dd6190659951f8c44eb8945", book: "732d851f88996686b55350f59fab37890c12adc679cc427dc9b42560de6121b7", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "02b1150e151c3416323980cdbadb03c29c1df6256956b0bb3f85159d3aa90846", book: "7736f22dcb7c31092084804437042e32996f0a269c49adb0cf417a3f51141505", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "e831e7fe700f55ee7b294eca0ce06828c0b2b4d18503bcc72101d54d086d2d38", book: "a2431065dacb4e833184768a5e78aaf76e76adaa456751ccd11b99e2a3e47b3a", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "0b0d5a99d5052c3299a4e1494df29333a45425af2903153dcce59a6847395c7a", book: "5300debde7d1236f4f5c2c463d27ab3947686829b0aa93491a6ce390dd09aa84", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "51674403a78c439595dad5f5e5432c07da568e9ff6c7ecd5492c3666db2de05f", book: "78bafe110a5e0e08e94cd77bbb3438bbc968f7795f48bc188100ffdbcdaf8f70", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL3 family": { errors: 0, deck: "bef8d4dc23aa9ce9f574425aff5fd32173b23b090347eb6e3d0d14430158c508", book: "2aa565bf5a4ebc15fe780551fd768cde5108ba6ef85e701b8ef780cf97afe519", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "670ff341a053b361ecd731d7afe3941e7019e1193981d9d24e719ed7ed856f53", book: "8c2b1725c36634b43ead2e08d0c081b0058b2352b1f869caaf79bdaacd14612c", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "269dea5c2585ec3deae97937fb42bd82f6b58a64f8d114da9a383ebe7d604344", book: "69d7fa1bfc895aa19a7463f7836dce70499c870396ea1b299ec80b0dc2c2e4f6", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "83667074a7f73979906bbc600fd2cb3338c5d7e5121fd9739e510f1667a85817", book: "399cd550f4ad57359040d71420d3ee3191d457053fc606a2dc6315801a8805b1", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "34eada685f798bce50a5c6782638ef6a2aa6f57af6adbf0862ebc7dc510030c8", book: "8f47dcd300f75bd930bb42d776f08f040b86a6bd1125a4c9a0afccbdc2b1d146", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL4 family": { errors: 0, deck: "3fc699aefaadf53006117ced35ea2fb0492a95a855b94ed5446fb4ff5840ce13", book: "8a3c54c930773186c559b931d63e142d4ed9a70a216655b5840b291114f048c3", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "f55165f1aac874ca5c0c3339161ce8e9651591fcea0f81cffbbff7d5fba55a1a", book: "8310f874c7ad4945986161ca8cda1db7f9519015d645595b713a4ecc9ff2cd72", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "829d007b87dc7ff427be4dd5b7234e2697e70cb6ba677347ab1fdfe855dd1596", book: "7e95cd69c193d75ef3ca5d53505f5ef30233461d956ab02769463238f7a94955", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "dc7a46de6842f8a06ca6f7b7918dbbed759c23030eee357daaf9e87a8af6a254", book: "95d04ce864f7feb871a7641ce8393a283941613a56776f85fc19fb324581fc24", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "7a9d946e1353d643b32cca2fc08576c516f587d7a5648bd0d4cee51ac92f20f8", book: "99f353838e9252a5515e39894d2f59836093c38b813fe838ee9023cba2a98bba", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HC1 family": { errors: 0, deck: "d9fbd47a535b0253208bf8acfc57b235e3663095a5e46dbfdf24ce4915a03823", book: "5fe467a45459b280a319d91ceb0bffdb28d9258d81de5cd5a67403abdbe55d34", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "09a464b5cf0d19472e1d06992a36ba4529365126df427204304b5361591e7126", book: "bf11b291583e65eff062e6c7ab949fabcf4f5022552cc52f9bb07fcd9e8584b4", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "6598234e50d152e68035628cc62484b0835c53dbea034313e26a53f7eef61adf", book: "459e2a8c24b17bdf1d1f74bef94613d1bc4d5bd86fa61f56da31262bf5a88b18", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "288316a16accb3a1e7c6dc5942902f6e5a3ab07ae19dcbd54f550716f44c4853", book: "515b427a40c770775e53f1b3e884c047b912cdff2865b9183f1c433fe5a34a78", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "84d9a27996a9bea026150c15ec67c723633f458b73ed8eb724d25706c2d177e4", book: "db6ba41e85ce4ca69628262cd910a7e34ff648cfab726ce8012529e52d2a2655", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC2 family": { errors: 0, deck: "cecb6470a3c2aa7cfab808c846b6e4978499d9154ed7f9474772aa4069a987b6", book: "39016495f37321f53bc8c87d8bcd64b8dbc45df8ff9d69eeddf87610a5d33eb9", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "1204baeca36f811a56af9c997abe3b302f182e4ad1b671a9b3ab92d3cad7c0d5", book: "b0abbf7a7c49df71df7bb8f35b1fa94d47798e48415c75bb81b7ba4238e9bc9d", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "dbe4514797db42145fe7b22190bdbb39a071aed95b8128ce7029d52dd3367157", book: "fe143aa03de52f8dff35a0dc99528a784f34f599414a86972e3d286f2fa47e06", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "e33f6f36b9d3507909df8246580307152ab4720e65069a6dd4ce725be768694c", book: "b9c935f44eb8ed47e04a67344e11d22888e53438fad9eea1c42a296b1e62e6df", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "4148d8e484199cb632e68a1e84448fe997ed6f0f8811c90e7a1cba021a5a95f2", book: "dc7d4b8c554dda71a467291a3610c01c731b6e27d694c8e91d32f6d02d64dcf4", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC3 family": { errors: 0, deck: "29678e9c058cc2c92ce16e92da1d43e2f23cf6eddf91852031af2e4d1319cfd3", book: "b370a8c1be78444a06cbf302460d0b953bfbaa6596ed2660d35a6e427ab6dce6", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "00b2acfc7c08b4964f96cad7c8510909fa7c5e342d4db479dc630cb96b7c72b4", book: "5f5ed1509c1b7b30b048695023cf5915d1449b051553383bf586bc81f183a6a9", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "7d912fbf1dd2b6680e2f4f73962ad585dfab70d49f369f8921ef2f409934cd4d", book: "d7158124c2bb37535070cfdb0050291b70fe7f54ea3700e9ebdaa41c5fc96095", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "78b50c9bc25aa166b1940425927f5108affab777bf50bba19b57e36b76ae98db", book: "c35659933b9d673f7e108eeb1c7e51623c32ab957bdd3cfa8d20463f7cbf40be", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "9687c5c071f4b79b83048747d57ea699779f35e57868df78e5e0c701c550df2a", book: "65ca51cf4d9a1c2fa84fd94267a3b61aef6c91b66be0d4066f857505ed052484", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC4 family": { errors: 0, deck: "165651356094ee6526beb2e31a7d12e87c72588aad1132ed42fcba1ec8dfd696", book: "38904659678070273b02a9a1eba353e4fcbf26d97a74e61e02315a0b7c8d44b1", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "e368eee08a90833f2686b4dc1d2309f6ab0778abae9955f1f5e7f82c0312db90", book: "af4a5f43436a2f0942920c4c7ad58ff75963ea04e9a98370d59afd95e5c5269e", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "0e64dd88d8a8a5b5df80c5df71ae8239cef81325b1660ae4ab609d17101235c4", book: "06d955cc1028557b18140cbd218fe99db932874454d46f0ce6c9b556970adb98", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "b0140865be7bb062c32099dfa42037a858eb1bfe174b6b148c7112a2712842e0", book: "739a95623640348a3b81bd31adf2f29c530a3f9852b6de859ddd7eb81f777b72", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "51d803e2f109722167d24af958af98d4d7581b68e4aea3b0243143ed6aeec90d", book: "fc9401a51b61b681140b4e73f86ff240af44969242098547a80218bc2c13afc5", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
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
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "0e4bc330229db45df94c450def8d7bb15a2ca655ad404e17dbc5522c2e48fb7d", book: "d3f0f106ad73bfd2792bc996b9ae59508f8e7bfe110edbe662255e52763cca9f", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp client:cl_c8532b731408": { deck: "9531ca7620c5369943378609ccf9f91f966126e3c6fba64fa1f835c54dc41cb1", book: "04337f77cab38b11ff89cf4de8ac99b7cf71f2ea5284f1b292edd4afac0de08d", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp advisor:ds_e7fb841f7877": { deck: "61c78ff520356c16887ca875f7cf29362ff4e453a62461487724a066eddccaee", book: "8ea6d36144c528a533fa54b326f5aaf2a6fbe25ce7cd29c3d7729404c88f37f6", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zm family": { deck: "200ec865ae22755209f791ea00d67dfad8cc906e8ac181427fdf0c6cce83f1b6", book: "35f029a0b54ff14ff854a09b495a204a8eff1142c5bf59dcf9264c5352835dc5", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm client:cl_c8532b731408": { deck: "82d5d832932c134501813bf63b18102c078edb0d58713850a72e7f69e3df5882", book: "16001c0f7193322f4e75e43c41868fa966e93957a21e3d372d5780a0d4765c70", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm advisor:ds_e7fb841f7877": { deck: "e6a4b2ee844afaefc24de1fed6a73ce2556fc6536df9bc95efeb1d9c4cda4cc0", book: "14b8f44a5dda44d66f747e01d3aa7487ae6473a1eaf5c77141a247f7ffcd9396", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Z1r family": { deck: "1ee188c0367947524b5082212487f5f76a244c048957c555d00a160eac6a1fb8", book: "1f4f4c58ca5e65331bcf3f644b7bd77890e4ebbb70cd4cda45e6b53c1014ba3e", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r client:cl_c8532b731408": { deck: "30721d5d4abce775b185bd63c54fdfb523cf1d1583cf02383b426e51618337f0", book: "cd6723a7060e71ea03228a5a8183f0a313f160a3b199fbbb830da97b2b10e0cd", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "009412195880e2657979ae967ddf6afa5627934881c28cc276b9151d05a217d4", book: "d3ac4a57252d739a79dc86fd7afbe504fc933ae2bc61a3dd638cfa29f2279926", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "T3 family": { deck: "4e733d6c8cc32276896d21a8de9099cb09e35feab563cafbe808790763f73712", book: "e4876313a29acd4eadc2a66cc078c8b583587138b72eb6e44c71cd03fd6ee3b5", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 client:cl_c8532b731408": { deck: "b17c9131a0a7beb1b01ad29f02381f26746d232cd6b7821c37683d66580efffb", book: "f31038cf6e2f34119aad34cd707d6b3b42450e199675ad64e4931da0ab90fc2a", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 advisor:ds_e7fb841f7877": { deck: "ecbbd0ea6fbfa9e7da9f62f3eb2c0b40d0c57fa634d7737433b5aba40f46d61a", book: "3fc4ac9c4f54ee5e8649885f3d631bbc118335b17e2b62ea983759e5c0d4299a", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "CR12 family": { deck: "63cc5f5cd5e28d321c977021d2dd6651ddb8b84b77721693394e812f592d70b5", book: "b0d45db51139b8aa45159546a7ca5c6d51862d073f6453659cea5b6ed8f569c5", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 client:cl_c8532b731408": { deck: "4773bdcb928a6a82a0f33265f65662a36ef218bcaf09a553093541ba0e0e2809", book: "43e1f78fca4c49b3e5e3f55ae8f2e4e7ffbff364937e5e2aeb16878810655d50", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "e7a42ca107a4a1a72f4f03006a14be6909fcad667da1584e3cde9b77ee6b48d8", book: "cf8f759c4e1c58c77a9aad84463e293b5c83ddedcc428cc424935845788ae170", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "N6 family": { deck: "906d0a9cef2d28e5b618fbd9a1644746baf02413113f9b877c47cc9a046c2331", book: "e91dd2836638db32b4b02987f1db19f59307785a892337dc1b061359a2d3abd5", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_c8532b731408": { deck: "cbc3fbc36589be4c5ba65154481f10218b6bc9392ec33fcf40803a6acf4d4c74", book: "c279af9bcaf536f19ffd0b16aad0761ad7c24079970b7bc1867d6e0fa67e60a9", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_033a95d46079": { deck: "14ac236583513a9959eee70cf200c54fc6e414309ab0390875de901b840e1e85", book: "519ffb73d707137dddccfc1746724f8b77f2da8b437d092426b62fcf3a14cc7d", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 advisor:ds_e7fb841f7877": { deck: "dc0fcbba15be0aa380969318bc965566174d5610e117b7a1ee1f5cf7ad8bc817", book: "d980d55612c1bb80ba8f80c9c2bb89e8bf40716b34608d4d66c70c36e5aefd2c", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N7 family": { deck: "5f524084863d27d01a6b4e816725ca868b6b3c5fe5bad7e358c3836690324c48", book: "ff5c57d0bed5f82c11324a125b95d46732e13876eb5b820e29028bb02c097fe2", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 client:cl_c8532b731408": { deck: "ea8620efc392a052c387d471ea084ddcbc987b0ed80c0d9b3c850164931b8445", book: "bb43f8426f8ec3283e369eac16ecb21c17d888796f36236ff33fc6ee00775137", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 advisor:ds_e7fb841f7877": { deck: "9c87a8f260af4d796a7462b92825fd70f13a7ccf5ca1788bcab574a94f57b292", book: "c3e474d96eaf342b7574f75abc5dcbd004f25f1da168026fcfbd9e2bb73d949d", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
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
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "bb7a35e1e0b3ba6b7d8ee54258e851b507cd7d3a7dfad16563ebbff823c76950",
  "F02-only-pms": "86773b8c7508452e78e1fcb7e41a856327ee32e1fef682487421a178b18714e1",
  "F03-only-shares": "828d39a7714bd1cdd15eb3f951e726da35f71aba3a38428ca1f902108a6f08c0",
  "F04-one-holding": "f11fb5b32377cca9d91a59992855cb7218cc24f04783fd69a7d3b168ec16135c",
  "F05-two-matched-overlap": "4cc2632ffa08a34e280bb71e2b84932968839c0c92382de85fbb048da95bbfa2",
  "F06-no-benchmark": "245a2e2fa9bd28f8e50a4128c2e62f42c673b1650faa099137508fb530b0bf86",
  "F07-stale-monitors": "adf0784364b5bacfc3d942d8df8d5b44a423c75ba1e0accf571f9aba867b958e",
  "F08-refused-monitor": "793d0fd1e4d4578e8d1a6e0ea568a46228c10c815e92d995d42c68031715f249",
  "F09-no-monitors": "34ea0d17690929fe6e120162f30610e7bdf25872ab153a899368f3ec2f548d78",
  "F10-aif-mf-house-cap": "75047e817533b3f6abb6fe32a3df720cbfce23629779e99f639438efc6c3c0d6",
  "F11-synthetic-book-pack-scope": "d9f8f9499aacf398cadc6954cac331449898a6ad8dc74c7e33800b9baf4449a6",
  "F12-two-families-zulu": "abf3d8e6e6db3fef132508cd43dfc0130b1149285d633acf0d47748bd58954d3",
  "F13-debt-only-invented": "f07698a7a3d9fb7eb4baca58013bc42ff357235401a3b0f54219fce7a3d143fa",
  "F14-gold-and-cash": "5d29f364ab1e559555f85dcb94270a8284bd03422018984dbd63683a0bffbf78",
  "F15-perf06-shares-missing": "e213e83b819266a9002ebe0dd2e72afbdcd0d6ae71a383bade2d4463ed671a38",
  "F16-shares-partial-lookthrough": "6975b4a8d04c1fc2ad48906ca93917bc17193ddca004377795261afb6d9cd876",
  "F17-shares-three-sectors": "ce30d760f20d153c91411bfd7ef0cf650e6bde4ccf9d1bbffcbfc743839781ef",
  "F18-low-coverage-many-houses": "638dba20c00573044ff5e500ec1c0b72c677ab72ff63a49ad49e7d307728b178",
  "family-a-all-classes": "073ccdf1af80cf216141adf5aea0628886a3c15bf0aeae6cf832a4f982b1a75a",
  "family-a-fifty": "000f2abb1216517562543bbefef05d71c2c3bfdf39e1043204d360ba792c445d",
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
