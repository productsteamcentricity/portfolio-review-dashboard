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
// The batch of 18 Dec 2026 (the same figures, slides and inputs as the live page): re-pinned after comparing every file with the
// released one by slide title and sheet name. What moved: insight lines, at-a-glance and SWOT slides, Direct Equity, every client's
// holdings, Performance columns, a holding's XIRR from the transactions file, the MF Analysis amounts in the file's own unit, the
// Client and Distributor Allocation on one page, and notes without internal words. No other figure moves.
// Re-pinned again the same day (the Review snapshot's banner carries the allocation insight): no other slide and no cell moves,
// but the Audit Log's line about the deck.
// CR-0024 (W-209): re-pinned after comparing every file of the two-families IRR fixture with base 6d0d97d, part by part: the
// family deck moves only on C-12 (the Single Scheme row names its scheme; its evidence is in the slide notes); each workbook moves
// only through its Audit Log line about the deck; no other slide or cell moves.
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "7eee2ba1946c9b5fb4592eeee7d725e3e635ac7893f308f8f8d42e0de3c19693", book: "ce6a44c768f148456483144cd475bbb6273a00a9938985bb578362e61a882509", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "0a73f136ad1067e08e29fe0468d7290441f15198338b12ec8403f459c6fd36f5", book: "663e04bb0a1ad2eb6e83d493b64a84855bacf39fc8b2f121415d5d7ab23d043f", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "384a9cc31d9fb5c31098be5a3478ce6f267231ea1c77ee62e3cda4dc958162c7", book: "3dd3dcfaed86c29b8fdd45d1fd6691452829a12cb1ea3a93ecc93c2da144791f", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "B16 family": { errors: 0, deck: "d813c22d4e82419c00c8a52a40a3a81c1e2e126101fac775d1efc9840f906d6e", book: "f6517032582554bc84d56b46aaefd08745c61665fada48dd51732135c1d9b1db", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "622947980e323fd2be6ce5b9c416f3c25501dfd09195ae3a7b2d7cf7ef767aa3", book: "6424eb9f381d45725a10a004edd432a07b1ec51097ddd363cb2a6c3577ab8a29", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "05e4013ef6c1424f1488558ce1d08f1bba13f1cd3e9abd69c9e1f9149f63db6a", book: "0b8b8fe65b0d06130e42471b24aafc3f52bf5e44d33359bb46dde51b454756d7", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B18 family": { errors: 0, deck: "b90dc84c0f1586a701d5e20654488923e6352b7af3833888956c965185babee0", book: "3251cb8f51505921f58c77446cac302468177f912f5e2524f178e35161d54e76", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "d58375c32d9e4c28ea0a3bf8c1b9f67a803de749162e821efe7aafb065ab7c18", book: "3cc15b7ec611146a05cc6cd86394074336646ac9656ed4a5ebfd78a8d054d527", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "fff620a39482c8c9411912c8b2f30de483de51cbe5557b457ca3786e0c6daed9", book: "b7b1239a22981367a8442dc7eb5d92ea138a79cbba957d6d8eba0122daa138fa", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "P001 family": { errors: 0, deck: "c3aa1e367062a94710bc9820eff38de058e3eeccabc4c7060e0175530c0f4572", book: "62cb0147c71a22e4c5edb54063ee1d803f00789bbbd2cbeb6dfa35442866eaf5", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "78d0320f4b046720855e6106e6a343409d9abd0a86aad8688f806e589f0e1622", book: "e2611ba0348b958584c2e76d1c92546f8bea22934f8d746d439e887bdd422c8b", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "926c81de3c7dfdfd8f635e379b2105d278cca403ba6e91814ab3b200f841eee5", book: "3cf1941d1f3b4968221ccfebbc46e9befab84204114e2848630b45df4cd337a3", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "M001 family": { errors: 0, deck: "7eee2ba1946c9b5fb4592eeee7d725e3e635ac7893f308f8f8d42e0de3c19693", book: "d2cb22e210931cf28e461bab536e04859f036a51045d37b6b8538030b664bbf1", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "0a73f136ad1067e08e29fe0468d7290441f15198338b12ec8403f459c6fd36f5", book: "1519b8294e878bf3706d23387b6f8155a5a27e8d50d70642399c2b2dea50ec9f", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "384a9cc31d9fb5c31098be5a3478ce6f267231ea1c77ee62e3cda4dc958162c7", book: "d6a000afbb57b903ae853572606108709cb0db0c900c6610f033e9b121d79258", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "HR1 family": { errors: 0, deck: "69ff115349b7557fd2eb416ee75dc2ed55162e4a7bb05b67a40c34d5baf7ea94", book: "797a412177eab5ad065768573f489f9a1d2ccaae8680fa126c276d9e144eb493", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "64c0e09640b2570b7983c778e9139997265ccf5f5f986df9689ebc6612b2eed0", book: "648084981bb9fbdb876fffc11daf147682d13052144826b13220031ca15429a1", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "0ba99b127ccf3e7e75cc70a88aa2bc1d0a7c2aaf85b85da03644085805df10a8", book: "a1903fbbdb4c2064770c5aee98e31cc4a274efc1a30fb4ce852b7f6f7b88ad70", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "1a901049b32e05cea989645e8e8d1bc7807130364215367a3181d665accba029", book: "3f8051a69f1d5513567c435944bfc064447c9431c2b12ef911bd53a62f3824a9", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c24c9257c421c4e4766edd99fd5a949379f95367d573e28da76b6f525fcb9746", book: "a98c580c86d3097bba8101c3fb32f42de1871225f3730e4691be2d39aa8f81a4", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR2 family": { errors: 0, deck: "bd170f3c7fdb95aaf8e2635f0e31b009494a122997d8e5fb8186ce7a07d01421", book: "e220cb6d474fd3244f922223c626b0ce507d9c290847c9baf6abab3fef772b05", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "f297808587bf966df0f12c96b1caf4bb67167f05bf51624ac8fa21297f0934b0", book: "2042cd288e04d2262046de91d5b6294f40724ec1e353b32694dc0cd0f90d3511", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "203d1137786be3af187df150f334165799a5f601ccf415f31b08d17d2658e8c1", book: "3dbcdd7f0ab12b6433728f57f43b0993a1f1be8efd926d94748a991396f38c50", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "4a95ebcd0c4c84a61aba7a166053c4e766134c4e32a2451f0c79f2b669fa579d", book: "597f426348d0105392ae4a0123c9cb87be6db89c3cdacba839d14c5fe9e97eea", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d80d5cc796e09281866c236bf72b02e21124ec78603733340983444f104f1456", book: "07e97f9b8a6f05b60dbe800846f4fd2209d69901342857b49596c307b387dabb", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR3 family": { errors: 0, deck: "62f5b34b365b76d4f2fad12bdeac1d7fdf21a721e08a6ffced0d1adb7d928f25", book: "48140cfc004f4fd378b6d9957b7d5cfe6d643769c6a4731c47a5ea93bee55f39", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "fcb31f88ab3be864b60b2e398347129984a3a6fdd820c91caccf653b2e07a855", book: "3a5d2f3daf48951532607c3bd3eda85bb0da1caaac46ac8485927dbfeed5c20d", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "c7fecc40f4b851d3dfad25058606927f9fdd9e41dd476de0cfe34c5b0ff78b74", book: "3a5e0003d9476f115bc3474da0c77dd62f6e9e9043e83804c91a4088a2765ef4", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "92dc1a6dcbb4c871424d22a6132186531a4aae06e65b2292cf017ad355340dbd", book: "80346e8ce3062e352ae2473164496527fdce377ac7cfe6a1d01b4d0c1e01b00f", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8cd95fec83b95042db30c2cbe17c75a4fec3101560bbab9005f981ab61602338", book: "0cb99641a854a47615504eab73710b753abf3ce0cd72606d981783f0f051bd59", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR4 family": { errors: 0, deck: "18356b7486ce2fafc9364297ad9e734692edd0bb99d4c08b36acaec98951c618", book: "990cd3f6c1864b5116a477f88a3be3d1e83178bbe2b2c51725c93966de194eb0", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "9107b794a70747dab6e68a2903176e31d4c4f81cb855a8d6cbf95e0042933eb8", book: "ad6c96a61e49b1e550e569b5a9626f59fd25d5fb10996d5195146f55de04f55d", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "80d28bfb4e99b6ad97edc14f7e9a7f2ed3ba44701310cf6bdcff4773bb607865", book: "8a3fe701415aa3ab4a84ed8e709acdb5d82b2b02b2f72e1c1ee6beffae844f66", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "d022b14e66a60ab74ee8b9f309d03836a705363533e7b1089bf7baafc083f1ad", book: "c41e648f1428e2aa60576cf26c2abc92e83b73669f5717df390f7bd13d036bd5", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d31a92ca62e971a1a38622f3fa93d1bb9d59ee101fe681cb5abcd75a77b4ad77", book: "8c71b263e32ddfc4ed4f383eb243e95fae08fd82fefba0ab6af7d4c4f58a1c56", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HL1 family": { errors: 0, deck: "a3990c6da44ac07051ddbfe33daa235a3bba1d478e71dc239372154fec712966", book: "005771b71a81e6ebb47ebc5e7549df841889de185bc42c292d8ccf4604340f1e", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "64c0e09640b2570b7983c778e9139997265ccf5f5f986df9689ebc6612b2eed0", book: "618d82f758ed2969016f89c0dbf48e650cbb8a370e97bed8da3744e7ea868296", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "0ba99b127ccf3e7e75cc70a88aa2bc1d0a7c2aaf85b85da03644085805df10a8", book: "12b797597049eab5a255c835166957901a7e56576d7fc3c8c23fd81345fc8fae", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "1a901049b32e05cea989645e8e8d1bc7807130364215367a3181d665accba029", book: "a31d7e2a61bca9ea364a13d5790438fd4a232c90abee916d4fef924325838eb1", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c24c9257c421c4e4766edd99fd5a949379f95367d573e28da76b6f525fcb9746", book: "d394a3699ed445551cae0798ed0e0e5448d2e4c2117809c4385d1ae99e2efdb7", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL2 family": { errors: 0, deck: "a124c0a47f3d050b1e193d6607c3a0db89379d5177499bd6f347d3d99edb875d", book: "cae3cc4d41f8e6f74c7bef04e8e33868dcc8e5358f079be2e5244252dc755a29", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "f297808587bf966df0f12c96b1caf4bb67167f05bf51624ac8fa21297f0934b0", book: "7afc59de7b5e208e6c49b7365c993681fd25e42924ad9edd582f85fa409f221b", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "203d1137786be3af187df150f334165799a5f601ccf415f31b08d17d2658e8c1", book: "450eda25453e38bab4d70f0531a3d3ef7632ee6a769360978f4f324f9c3a1812", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "4a95ebcd0c4c84a61aba7a166053c4e766134c4e32a2451f0c79f2b669fa579d", book: "2e97ce53284f3761e710d51325e8d89c4a18e2ca5c7af2c8f36c53d5ca171151", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d80d5cc796e09281866c236bf72b02e21124ec78603733340983444f104f1456", book: "5b15e7c179191daa4a16a0f8f9f631292b8e9759fe89959561d137668525022a", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL3 family": { errors: 0, deck: "17f0957e89bdc1c1a53f24e7ab0f7e622db5c3e77ce4e9c16bd300fcb4c55fab", book: "34a0f9baf389b324651767ebbbbb613426f922915185a515a54f9f100e0a3eb1", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "37a4f1c5f5fc5038cd952596856c309ed9c130c5e7253423e86a57be77272e33", book: "f894c1421b861fa197c456e8a63fc5b5b4fcacb6b2cd2ce2eaaeba4ad547e238", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "63b61a7bcbbc3800cd1b5dd33195f95fa3cf3fab367414c49177d664b7f9ecfa", book: "4d56412b8b914f629ebe24765d0d34b172f520b82c222ace7798684f6e470dcc", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "92dc1a6dcbb4c871424d22a6132186531a4aae06e65b2292cf017ad355340dbd", book: "281d9b3580669b1202fe85d9ca29037634474640632fbe17c4998ceea5e99580", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "204f9af114c723488cf7ebc9c2406efa87329987d3d30aa8e1c33bff3cb1128e", book: "ac7f84b4e6c774b3a3f401a38c38be776e03de896bd25a30ab5c2eff70de3a20", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL4 family": { errors: 0, deck: "d640dac7f6092de0baef77d13d119ccebc68e59b37826bbde35536bd7b28a914", book: "83ce443277bf177d0cf22bf4b732a02d96e54364287d8de22e69280397a170db", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "9107b794a70747dab6e68a2903176e31d4c4f81cb855a8d6cbf95e0042933eb8", book: "02772e4983d9331f3d0e81c4ddd1511537c2313bfb48dccf6df8785aeebee75a", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "80d28bfb4e99b6ad97edc14f7e9a7f2ed3ba44701310cf6bdcff4773bb607865", book: "25ad192ae2b467d22426cc91ce055b07294d1945b80a9558d9495801d248cf5c", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "d022b14e66a60ab74ee8b9f309d03836a705363533e7b1089bf7baafc083f1ad", book: "1bfff0a7eb7d425e8480614524406e72db7e143bb0a46ae092290d73dc89f9e6", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d31a92ca62e971a1a38622f3fa93d1bb9d59ee101fe681cb5abcd75a77b4ad77", book: "ceafe050af157db985fe0c089d1f346ca515f317776f30ff5da872e01eb08b6b", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HC1 family": { errors: 0, deck: "e6507efb1f6d32d8f1a1a2bdf73e2ffcf79a3292833fe73cf4ab292d9533adfd", book: "cdf9663c7e474084008a69f57d295d57653696f1401cb039c49c4f476a46c095", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "4e72020c3e31c32bfc24cf9b908157fc5843346c11303d581a8f4dfa24f143cb", book: "1527cdd823f64e3f1115900b1a2cbd00d0608662a600f1fc27d9be855fb8f1f0", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "a27834aae7e6adcc9491441f66936a0741e902656b3eabb16232f23e16b64b86", book: "5e738f7d8d8793b2616d3f31def226b161953e674a7ddb09a929a35ac1aad0ad", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "b991fae9bbc87f12414c517ea32e0e6623adc145ad708cd5bc06894c2fa5d9c3", book: "f8e31a992b3acbb897ac7c33668cc74efc40b4f419bf40cbb47722f4193cacef", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "6af1f400dd14477bf15bd0beb58b95d03ae3ddf1dbc0388de23b226530acd78a", book: "92f09b9c5a43bd3954421e4080d0ceefdc5c2f3d3528d6659707bfca1d3b2de5", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC2 family": { errors: 0, deck: "9848a7837a659fd98b7a022b8643579279528d6b0fe6de5beed2a8d88d6ee1d8", book: "6080ca21cdfe53c51bc2d7eb576f1377a9a78f868d29f6425e7053aa7d249943", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "f985de85b1b1a08c1ce7542d81906ac602c1839c9d897927f33cddc001a9749a", book: "ee7927c454bc1e1398049425e8240fce6eda450371823906dcba636295663a36", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "be9142dd65abb89f614e59a2cb70845840ed6a9169e96cb4946fc9d2416bbb75", book: "d28d261e32616d32c07383f2fe4e587980835ecb96ca43f69e381b83acf0e061", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "37e917563fdac13535a753c5af0b4a161169bd20f53c86d8f6aeb430381b84ed", book: "400cdddcfa5f447cfd172ec001e73f3e08944e752908a705498feba8b01eb4f5", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "bdcea0e532efc5dfb47ed0a7ede89d2320b77b8d7c0d2ae55531bb1796372d0f", book: "0add67c06f10b46d5895bb79dffb85bd8740d320fbc25cd161f2d175cbd19309", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC3 family": { errors: 0, deck: "3c6ec532de0022a4ab60ece8f7d9c633a6c7e177fdea6d74d30a2f7f42b1bb98", book: "f72d27c34d1fff8929f5bd6dab957a1876141f917c1471641b4f9933202ff372", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "98456089e0ed4d287cacff9b4e21f570fbc603841c43c5724a826b6308a91311", book: "76469efc5b540d1f4adf0ddfeb25c12e08767412bbf1f4dde2c5323cdba6e817", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "55d44c515f37eb78890e30ad4ba90973c24873fa84e7d64c8f19c9cc6a5ff4a3", book: "f8f3cf87f455199fcd224e62e9702074b8a25f11d00e80d1061b552202d57eba", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "d8714326bcf688528bb47e1d2cc855ab0451390d04af9a16cbde1ced824a4d31", book: "0939fa4a9d6fc329d0cfaa35d332436bec05e858e1616888d2bb12d58f89b422", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8d9fc4b7c6150f9f8cec39e6eeea52fd274d73f510d284e912042048d80f1fb6", book: "8d07aff4cb7aa1f7a3e1947ca7a1cda02c203a855b02b4d6f7094cfeb550d3af", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC4 family": { errors: 0, deck: "6a9a1b356fa4e71d097616218a49cd56c7eb6fe3c4052c9957b64269c3776a44", book: "f0ee3fe68f439adca03d57c5f9097e0d4b0898a5111666f229b9d09378fd4ef5", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "2572589af3a26b660c4dd9badc48daac7ddb7ca444ab064e8c3b4adac71cbc4f", book: "b32b662c3e39fe9b9c9745e736796f5ab02f63f19b083bbaad21c6b98c111a4b", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "7a12ba9573699bc73ea61ef7d68a9c0221c3abcb541f76425a341361a6a19b18", book: "10814c119ce02917cca248587c3950f414f7436841b1715b3ebb3dd932876600", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "9cd2d4f95ab1827dfa3d962a16f4c2f68bae477cdb2cc0779d6e29f601b82451", book: "db5f9960ddeb13575238808e11abeb92ce5f6821371ff402af7986bbc5a6c41b", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "b0901681c5de9247315bfcd464a13a012ccc623839bfe2ccfc1233a64283c4ee", book: "8dbdd85c0d8d3a616dbd40e0c3145dc6aa788d26add8faa6336bdca81aa9b17b", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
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
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "577a1f3aea738969ad1c9721162f3d0ba8caeb9c8f35ebfdc1731d1dbe3bd732", book: "f44780268097c2a7359b7d63e1b92b8bad6c3289ab50e127631069575179a445", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp client:cl_c8532b731408": { deck: "2373a318d243f5f8e38b95a24d032055658fc5178d8f2be9515d9277e34392cf", book: "d65d3c9b140891c430cbc9a6b42adc8546d3a4c01394e5aa1bfc306ce9be78f7", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp advisor:ds_e7fb841f7877": { deck: "14f6940bd52f38d98e58374f7cdf0e34386c853dcee1cc99731a13fa70c0df0c", book: "387ac83a93f26a5e25e57722695d5b920bca09fc9718fff677dee1ef49032ef5", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zm family": { deck: "7eee2ba1946c9b5fb4592eeee7d725e3e635ac7893f308f8f8d42e0de3c19693", book: "20d61bfd1a64c93b521fbdf1ee1374f7d2fba5758e73c8818f427042ab01bea8", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm client:cl_c8532b731408": { deck: "0a73f136ad1067e08e29fe0468d7290441f15198338b12ec8403f459c6fd36f5", book: "322878b1cb550c6c928f6b9ca3714dc810727c5481d03cbd7f51cfc1cbd685c9", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm advisor:ds_e7fb841f7877": { deck: "384a9cc31d9fb5c31098be5a3478ce6f267231ea1c77ee62e3cda4dc958162c7", book: "5bfa983d8cde4c5058c3b1a6708fb733633a58d2dd7b309ca7fe6ec2e6a46869", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Z1r family": { deck: "bcef99a3f44a46cfa6c3b59ad5b3827d8c049df40b1ba3bf4ef18db74f2aa001", book: "dcd7360adc77dcaddef1d3a4315224c8e0abb4ea5151ca7fc5b21e3224c9d70f", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r client:cl_c8532b731408": { deck: "3803af2cb6d35f6b1d3eaab0379ee4e4a4fdec2668c9983d47cb900790973daa", book: "841e2375e16fff90df618b4bb29e5fa95d50d05a0b4a9e8c6ad1524db67ab51d", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "87ff135dcf431f5b71061408afb161ec8c089facfb0a5145cbfe1d834f381de7", book: "04e4a2e2d7ecf79e5ed816f95d19cfcc6e122ba45a052b5ff152ed09845660a2", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "T3 family": { deck: "19afe6db758a76b1e652efb6fc6ed9f0bdfd11dea51d24fa054c86595338c9fd", book: "1ecc582bfdd1e7d1a0ee190d77fe9f4ef92fab942a52fbfcb7fd39b94297dae6", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 client:cl_c8532b731408": { deck: "8b97939b45993c6dba40372491fdc71e38006ccf1a039dea8f9b331984f681f9", book: "aa0affe5a07b462fc253260973c8237aa06c8cd5bb051768bc7b952741751db6", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 advisor:ds_e7fb841f7877": { deck: "2fb726786216561379dac2d9ec771be4e672398f3bf0e77ad517273f7e15ad5e", book: "74fe320ea5d7bb1b4db79c0eeb906c87b2aa23637f08fb8b9dc8b8cb9abf3680", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "CR12 family": { deck: "e7d6d8088d5d449c617a39f92e0491d7cb1ff5a6cbbf774f56a866af00a5082d", book: "5bfd23a997a7b83d411458ee63968982c9e5a649a30e41e6c8617c627c379461", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 client:cl_c8532b731408": { deck: "dbe1fd703eb3df2707f4dc878e09166359eba8b928b66800765682670a248f9f", book: "a45a700527ea3a842b86cc5cd678e2bbdab1e8ce668888bcdb4b7a0809fdb904", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "cf2a58945b041afbcc5d2c41281ac4f2de3f3d024e4125f851547a42e278cc56", book: "313940f3ed71d2f4352b000d308f364c4e5ba0ac9cd8c6454a805cff4793f1ec", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "N6 family": { deck: "517e4e0c61dd5e40a2eadaaa4cea3e9429779968e334c405b9950868cb3f4cff", book: "6ef500c4dcbd63f6397733b75750519dd5ab3e8be652ca684047d4e414fe4b76", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 client:cl_c8532b731408": { deck: "88b2a9d7fcfccb26df02af3a117dc0f61eea2118f9ae93d40059a4952f5ff842", book: "a23a55f992a0336da5925313bbf72d42c7b64908e6d6609bc224824b14876873", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 client:cl_033a95d46079": { deck: "09c367c779cf1432b4613c2428bc1e7af34c1eab5bdfd691141515e5e4189b4b", book: "62c477cddc3b1a7f93aedc8895e3a952e7e2cb87dd870b3165ecbfee4cbc27da", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 advisor:ds_e7fb841f7877": { deck: "9afed4b34ab7375716350ddc7689edd58509fda02b59f5a4bfc32460be46d84e", book: "6a709b0f82d48674bda1c40ef9f0c0ef28a5a938acf87fa3e25fc10659da4ed3", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N7 family": { deck: "d5a9a07d4d20dc37b2f03b14b578088cdf8df6691475e94cd5a7df9f6a21304d", book: "fba663ed6800353ed91b84094ff2b4425ca7b5bcef004209ac89dd72e2737715", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "N7 client:cl_c8532b731408": { deck: "8ddca14ff41a9a7790e3f4ab4f4555d8bcc9e4caaf7659870e97dd32c16beee8", book: "84fa315a9f88bbabf67dd9755fc6e0f5e22b1ab00ac7f8bbb090ce619d1e3421", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "N7 advisor:ds_e7fb841f7877": { deck: "11187ea19722af22e1c32e642ec6ad611fe619a27ed780fdc7def79323944169", book: "208e92f5ab42bf6bc26a36afa1c0b66c7dba7b9531553399ba22b6dfc1815fcb", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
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
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "1686df46b499fa39947b1c1d294f1934f430879a00d7e5b230a2b31b6904ea7e",
  "F02-only-pms": "3c721607d7a21f433ae6534959f4f40a987378ef9afb1792dd2bc4666962b6a0",
  "F03-only-shares": "6cdcfa7089d826f5e18cdb198c92ca766c7a1468beaa1e192b4fa831f946660c",
  "F04-one-holding": "382d52e3f5392828aa656690f109e7a3b1976c9391666ba349820edb41d356a5",
  "F05-two-matched-overlap": "55d00d891ae4ad2a55e51b68c47123a9dfb0ebfb1a96f93cce6be5869b1c73b9",
  "F06-no-benchmark": "be9b7cdd99d522e1b8196b1bc3f5c8d3b3019dbbc5f211b11311fdb6fde63eed",
  "F07-stale-monitors": "2c9f2d3479a572ba1914272b8151bf3cc37473def3ca19eb26862d6cbe450dcc",
  "F08-refused-monitor": "d12b983c122f02818992d63bc6c87084e4756c8c335c2eb9014d20b7be651d02",
  "F09-no-monitors": "c7aff7f45356d245296d88abfed78b70d38e27e96d27aa823f01e69542f85566",
  "F10-aif-mf-house-cap": "f55c4dc20efa1092c4ce7d681cf82c7a8e447ad60f1cd071df762236266c1732",
  "F11-synthetic-book-pack-scope": "7611e392d9c1c20bf627d969f7ce71de83b5ea4a177a44ce2183c572e2e0f0c0",
  "F12-two-families-zulu": "9432d277c69ffd68b2b1cf13e26b60124b79f4f23cf5b09f85edf0cfaebd633c",
  "F13-debt-only-invented": "fc1993b11d21670048180dcbc8f2cc37ce481b492726e63b3ba0f6f77c3851af",
  "F14-gold-and-cash": "3db80b70cbb81ebde38e242cc25c9c8b6f5ccf8bf30be93cb63d0d6b84d6eac1",
  "F15-perf06-shares-missing": "3e1034edf9e91400bb2a6805e6d11e1fa82dd4129ba6277f91c54e6631704906",
  "F16-shares-partial-lookthrough": "243201a82b1eb40a4e60d38298c7f1a002558c3b4764ba608e83828f4057a39c",
  "F17-shares-three-sectors": "e04990133a009700adb9c909a0b089a6b87296863f9b9b4722d5608012684365",
  "F18-low-coverage-many-houses": "2d0d90ca95c19251de8abe9f2e1d36c7e33dd7e2261a263b6a94f43db9cdd7f0",
  "family-a-all-classes": "1eb95aca1b4387da614fceecf6651f8aeed7a353cba99c348bde01a5878e4c46",
  "family-a-fifty": "d4e414b92ec7e7b0e5d4a46f9c9e4c3762f3c892136dd8bb3070c65437c56b31",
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
