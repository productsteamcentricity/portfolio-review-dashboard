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
// Re-pinned again by CR-0024 round 2 (D254: schemes only, split spellings joined, one line on the slide): compared again with base
// 6d0d97d, the same: C-12 and the slide notes on the family deck, the Audit Log lines of the workbooks; no vm hash moves.
// CR-0020 (W-202): re-pinned: the decks gain C-44 Portfolio Observations (and C-45, how many funds do the same job, where the
// scope has three or more equity funds), so every deck hash moves and each workbook moves only through its Audit Log line
// about the deck; no section 4 (vm) hash moves. Re-pinned again the same way after the engine's second review round
// (its page texts) and the C-44 spacing of the fix-up round; still no section 4 hash moves. Re-pinned again the same way
// by W-205 (the page texts of review V-192 and CIO-E2, and its round 2, D246), here and in the protection pins below; no section 4 (vm) hash moves.
// W-223 (CIO pages round 7: one item for several fund houses, the debt in a sector, the unread-returns line under To
// confirm): re-pinned from the printed values; 14 decks and 83 workbooks move, no section 4 (vm) hash moves.
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "7eee2ba1946c9b5fb4592eeee7d725e3e635ac7893f308f8f8d42e0de3c19693", book: "0f3bf2406128dedfb56bce9bb51fd9c24d14338946e1107ebc0fee6d74d1a934", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "0a73f136ad1067e08e29fe0468d7290441f15198338b12ec8403f459c6fd36f5", book: "22eb0c59748703e3a5805e2b67ed3ed3eefcf1b24e59878a06f145279ffd3b67", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "384a9cc31d9fb5c31098be5a3478ce6f267231ea1c77ee62e3cda4dc958162c7", book: "da6a8301a9f70b4da2fda12adbf9242344c582a6a8cf3ecc36cd307833a497b5", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "B16 family": { errors: 0, deck: "71940aacb176096b95316fb8e500e0f7f4a82655aed47648bd82f96e9f6f20d9", book: "df72b724925aa744efbb600577a8eb608d935f26846b17c916ec70309f9aed7f", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "0242dedf577332778e8b7e276ffb62ba4a3a74f2d0f8daa74686964ea6bbd858", book: "328313e85898e9e60ea3e017ee7d9e7c6048352bc7a085b7bdc0a69da99f5d28", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "68dba7341d082979727d7b4f9a124958349e4ee6dba27893d6f257bb2d441766", book: "a7add384383fb538cd5f3fb34ea5d3b27ba3ce4af0fb94017e243ed06e707bce", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B18 family": { errors: 0, deck: "e77798df8ce97543304b00ef39607b8a2b5005a873766593dc785d063c7b200e", book: "c734ae82d2f039f0b78a609b1a53ec8582c7feff0b90593cda643d9576dd904e", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "c56c616a1feec5e3aa7c18cb6f572f374d6ca30699edc2cf9403ef8109e6c610", book: "53523cd4d20b99aa9c4735504b1cdbc56ea406a7d30b1a04530ebdbf2b4c2298", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "60d43e039334024148f85d01875884864a71b1e5331398679e544ae60b48436b", book: "687a24b00403ccb9c38e2689012e149aaa2d72911ecd71dfc9aa10b3fe41817c", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "P001 family": { errors: 0, deck: "168129e224623bb31eee4f2d489d89542faa6915a9facb6354379b6f2e6fa648", book: "e70fb3bda9f5d159d8278e663d44f44563721d01f22f025f9e24dc59602d89ca", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "d6ed5ab19b0872264ef07182b487258cfe33ae81d82d466fa0a90e7a7d8fee11", book: "4d70e55ef624712092946232d691d7d97890144b72e38303653104aa619f98d8", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "3fb7f45e13bf8423d9b13f1e5e84619ea455852f27c669cdb0b90316620fcd48", book: "b059a398eb36a7e483620bf8b14817c8537f26302283afe9d3a924964971632b", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "M001 family": { errors: 0, deck: "7eee2ba1946c9b5fb4592eeee7d725e3e635ac7893f308f8f8d42e0de3c19693", book: "4c4d61d04bf673ab3463a07c70c1773ff143b606e9bae1be3506e8452c5e3561", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "0a73f136ad1067e08e29fe0468d7290441f15198338b12ec8403f459c6fd36f5", book: "b3f17fb9b3bc095cbd69d714e0680205aba6ede332a6e2403540d74f009273fe", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "384a9cc31d9fb5c31098be5a3478ce6f267231ea1c77ee62e3cda4dc958162c7", book: "5a912348db64439191b3ac3db1b9fad77f077a567ca225eab43c59707a9ee9e2", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "HR1 family": { errors: 0, deck: "c1e3ff363530cd2f699cce5b24701ec6669a8f70645651426e2af009705b3ac5", book: "60ebe439c55bd8b29406be52d09e984fd78a46b4fbc17df4cf70173fe10e33f0", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "38e0893aa6346a77fc73442e9564d8c4919ead1fe0d42f01fdcfa6b5c528cfcd", book: "95becf525ad7e3cbc11d94c735116e7853e66f232f3ab4a63d689aa7fff0666b", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "1c46c607f5678340a35a38a3927931acd1c85c2281ca84609b80edbe64f234fb", book: "1193a9b41eac4a2cb3691628fe8cebecac7021c9b0b639b8ca0a22333c4f74a0", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "4a5384badf7c44574834da861d62fe4ed396bcf279c65345464bf05e1a7fb313", book: "8723e4d9894af6f0105393321eb3cda57b3d86ebc183037ffa05746032e4a495", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8d126f8b8b25b08853bd211cca68aa1e27d7913baade8df6b9973ab90c06d062", book: "3522d589a68e08385a88142e6d7943faf9027a10fcdbb20f9f383bf330f39540", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR2 family": { errors: 0, deck: "de17cd644916d31a8a9cc98067556ff3f482ff2fada5f26d1476530069b19977", book: "83fdb7130d43a09f5361b212befb93a35f97559e5b93e1431613efe4cf793376", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "76790d7b5f93490c2d9fec5937c4b87ad3b323e45528bafc6d3b0d857db1715d", book: "d432e60fa9d0e2be40fc37a8130856c491c84d99058c8678722de0f8c908a145", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "59f0eb32e44bac5ae1c1de1296c5f2818dcc8ebe543ce3a77b70a018e0218f28", book: "228bae79dcb1607283c4bd55e2a25d09f66c5d634e07cabc0a804c5adbb13fc7", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "d2c00b988eaae39f47ec6da04565790285e0f8430a4c3a255789661e7eea6200", book: "89f3cec90d8f52d6d348b3e7d97eee73f5766e3834600b5f8a863e822d674766", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "794243123b9ae808f8a70f2445a7003e377595f0a061389ea4fd5cbf8d37194b", book: "2534c2bf8b24bbee70875056a74565cf4b10b9ff902d29575ff1391a2e0f6571", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR3 family": { errors: 0, deck: "e421c83aa557da2c812e625a1fee8dc994d0463d561b8bcf6a67de2a8ef1c9cb", book: "4606f6f85f315ed9e5b808b05cdf3a59adeb67c03c833b0b9fce8c8427f2c01b", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "7b7ef01c9345517ed615cb83082bb541f4aeb57bf202bffc5f62aca1d0f90eec", book: "b6475142862c4babc18280c77daaaa9ff89faa0f691c39ddc34d20b60beefca3", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "3c9122d1eabdc39b91be27c26199cff8b6879e142a9e334350e93fcec34c331d", book: "be5c63b3060d06081f30667a3d746bbccab1065eec977223075a7e67f8257bd9", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "938c10ba85981f6495563c0d6c11167b5bfaff49887f0e3eac7281c309db80b7", book: "e5cd8312dcd3fa6b1f1b748b1993eff58bf999e69969fe98b81b061b3f78eb5d", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d93ed710019f68ab290c7fd2d0fb29e57b2e796ae7aef3c9d24885a84feeb159", book: "f7c8bf6995044da74620ae080318efe70101643d20cce6e531f14944d9f4e5c4", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR4 family": { errors: 0, deck: "a9a0e9eb6f42db6c066a60c7467f09d85aa79d67face0af094a77406ab02a51a", book: "3a9350fa52c17bb39aafa1b646c83eaad70f82e915d5ee1d09a75285c0bd1934", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "a830e7d8c9c58c5e1cecdc17bb66038ab7a3609eb55585d4aead1243c2f80bac", book: "6b286c42650b9ce134a85c2a747be400ab4f2a064dea66662d4167aab366ba8d", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "5551e5ca08da32fd3de16ad4a06b154181a35c242f8db93c9bd3d9c12eeb1256", book: "55c2e1df6e7051508807c0d0f0b0972205896bc4e231e5798dc88907cb842705", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "1d4412745bc55a9a61fc900855f492d0fa8cc723a42491484acb2a769b050670", book: "df69effd0f571e2f7871b709f8431e98306ace1087e6c84515ae72f7ac4bd612", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a666386e3225cc89609274046a87b8f2ecfb80a3ab049050ed533c2db6dd0b80", book: "040476a0b8c7fb9b32a7dbbbb2e1a992d02e58d2e17c94a9c06562c8ff8a3426", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HL1 family": { errors: 0, deck: "35443a1bd214172b6391110438e06c5529261007aad4257823705d7d5fbd6a18", book: "542781841bddcd98b312dd8971d5215580349f9c24024f3316c1aa70e0e60ed9", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "38e0893aa6346a77fc73442e9564d8c4919ead1fe0d42f01fdcfa6b5c528cfcd", book: "fc799cefee79868b55a761e02346e7a3a1f2c459321e9577cc054669554251b1", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "1c46c607f5678340a35a38a3927931acd1c85c2281ca84609b80edbe64f234fb", book: "004c46af494cb25b788e5eb8b7d74a068967ab2eead6317bf3511ee9b72d976b", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "4a5384badf7c44574834da861d62fe4ed396bcf279c65345464bf05e1a7fb313", book: "8bae25474c20a87e359555a57db898231ea8719f0213b6e0f663e44ac38c395b", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8d126f8b8b25b08853bd211cca68aa1e27d7913baade8df6b9973ab90c06d062", book: "59cfe3551274d4a2e4aea0655eb44ca65a898b57c8580f922d44214bb6f4a6f2", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL2 family": { errors: 0, deck: "e8748c02559ce88abe3ba0821a8e7ab258cb6eee38e44be631f494a6c255808c", book: "d4ce876530d52d37262928f392a5bf30b734b4146effc5cb44c7abd567b8afaf", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "76790d7b5f93490c2d9fec5937c4b87ad3b323e45528bafc6d3b0d857db1715d", book: "cedd38e6c0d89ec57254db7c2b2efcbbc5562aec3932bc09260987a519669ed6", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "59f0eb32e44bac5ae1c1de1296c5f2818dcc8ebe543ce3a77b70a018e0218f28", book: "8643090d0a21a91b2c5cdf416cd15b6ef5c4176dc2bb68c0f7f0f03e74dc2a7a", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "d2c00b988eaae39f47ec6da04565790285e0f8430a4c3a255789661e7eea6200", book: "8a1938e9496f520eb44b0989db0e47a61b04d087ede3d1c5fe28922fc62c8fb4", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "794243123b9ae808f8a70f2445a7003e377595f0a061389ea4fd5cbf8d37194b", book: "82995719c13658394c9302018fa066d4cbf17535e7c010d823558d4ca7159e8f", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL3 family": { errors: 0, deck: "b2e00409939dc1f4fb9b988a5cf94659799e331e27f790ac6d89536d465b43ad", book: "b8277818194a1715d2358b8d6c2e97571a8c73e43aafcb59912c6af0a2f968cc", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "73a0e9999f90017f40553252621b146b4fece101117bd8602fa2fd954e315f53", book: "7b9b08339ea7d9fd5f072b7fd9e12ca371480bd0801674e45a02ab4482c252d6", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "8c4e9cfb129dd215100b2bd816ee40b97ca69c64f87d6cde4855e20db5b3c808", book: "c13a17b7ebfa7dbd3b8794188cb917250be9ab494304e352a120b0f548fa0271", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "fc033843e18053ab01053e3a32b9691fba0e5ff31036d3f546f2cc019a7c662b", book: "f4a275e5af28710dd520e76f4a094df3894ac9850214e1cdc5d674f7e81c3525", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "7026ab4b3859a8894db13cca9b8f555ef7032140b7150a299fd546c1ba43989c", book: "a3bf4b1676fb630a9f978ea57a0465e796779143e704fa6bea40ace3a29087a3", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL4 family": { errors: 0, deck: "5e129b2740a7fa0f3062366422613d3881f8e62f6ece6bb1d20399dce0ed4ddd", book: "32aa75f7b2cd4bf7296a63b08bffaa24c8fd9fd9a0c8b69d6f6a80e80e157063", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "a830e7d8c9c58c5e1cecdc17bb66038ab7a3609eb55585d4aead1243c2f80bac", book: "3819322037972925d7e41234fe1934b1e0683cb050654497d8c7963e86a9e210", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "5551e5ca08da32fd3de16ad4a06b154181a35c242f8db93c9bd3d9c12eeb1256", book: "456b7d1de4c6468ea4d5f60131a7c3276c144e11aa8bc463e70961ba76f90dbd", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "1d4412745bc55a9a61fc900855f492d0fa8cc723a42491484acb2a769b050670", book: "9f993cd27ba46eb56545ac03e0e19fae19cd818693c9d3ceb4f37832a349438a", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a666386e3225cc89609274046a87b8f2ecfb80a3ab049050ed533c2db6dd0b80", book: "0ce29a5e02d22707431264ad39b9157e903446bf9092822f91e1ee3a5f3794e9", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HC1 family": { errors: 0, deck: "fa38c58963d0d1af2f710aff439db090c98d80bf022927ea8341366928060dbe", book: "3745e24e6255b91548994718a1539d6c2f24f84a8e8ae833e2cc27da9c336b78", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "ff1be56b37e4f91c00646e94dd3c1f0bbca126a75d63132390ff18489aa42ecd", book: "d6caa23d48746e3d297fe50f40824e1b30fe3f7e1f491ff67c5fc4560c518a0b", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "b023390d246857dc355c8b5d69e340cfff01466e2752c867c5ce25ecb7e2988d", book: "fd1c17d31d6253a8f96a3843da2dbf19d45193634dba1d825c18e695616e4698", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "a021de5b1439eb9a2fd2ae7b02b5ff1e069595f74e2e5986d73803585ad6ed5d", book: "6cbe5f02465804b0f4b1b6f75ed96fa232500567d07cd8a65e083649f2f23395", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8a0973b316303c8c21580d566249accbf22b8d227838d2d3fbfe95f93bd10176", book: "55f6811b8eeb92fdcd85ab6bec3a90f36ece90bc9b3ca59ba2a26ee16ce8bd2e", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC2 family": { errors: 0, deck: "22684326dcc89e8ea95cdef7c796e6677ed75089b886da75df3070f92e5f5884", book: "8a5e36cda1611a214cff161090efd5d85dff49e14d4a36c2c20b6f0287c56c0c", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "e7b9dab46a85069559e3ab318bed0f2f1a8c52910686a1f027cdb680ac12bc75", book: "0e4774e8c3aaee60f80fcc913cdd25f3d82a73482ce093f03ed4c63aac661bb9", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "aa3fd590af9a851790ef89b06ef3f48ae8946819160b51391873b44cb26dc64a", book: "8c8d20b3a4a61d3d91e9b8a30589cffd306f3685b10384620fb3363fbc2ef5a3", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "1501374403901763cb4ac5829118aabf01a1c28fbaa3f0dd255f678d56c858e5", book: "ac5c2b312675809f53e5743388a253083d4253de6089beffd9b63006f9252e62", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "932b9d93f3012a4d978e7b8a1840070d25063309087405b9651efd4ad9da96c8", book: "e502c491beab4268eae249dfef386994c3e05ffe53c8246ad1658835db6d8d81", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC3 family": { errors: 0, deck: "14ecd75f05bbe79380fb78bf3e73145a6697c2a8bcbe39657920a6263f9db812", book: "7c3ec56f4749ed36d249707a412996b618dbea686ed75c59fbb9bde2bc217a21", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "b361f496fa518f21d1d184aa15e219c5e271e1357a00ec7d07717002838f69e5", book: "a2116effe927c8d3013d38e464a9acece8593f9dabea214429e94d2c26064866", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "89098d96a5306053b33131b41b274ab269687f32c85dbf2e40c0dbbe4fbff37b", book: "40222a78afc337022cceab739cbd51633ef9032cebbda81735b9ef7723ef5266", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "ce90418152f1973176b081a3718e4954d5023cfbc20a028ad10523cc8bcfa0c3", book: "6035c6d59ea7f895110db8b98cdd03124e8ad8500e78a3c343519789f3469d7e", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "944a6932fbddb52ff63280ab817a12e6501c5f5bd65573ffb2eb291d9f23fab0", book: "f87d96f5a5b9fed3e0733ed433b073170bbf2a524b6fb5adc69dd20a6a5cd663", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC4 family": { errors: 0, deck: "99247278b289e43f207e75f77b710df642ca443373d1227c479df481ea73d8cb", book: "743bc442544b6ea6a82acdb95d0e09906d15ca5c2953314ca54ee935acc6f79b", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "e004f485aaf0f28d646acf83658dd3cb3a8adf24eaf1f889b000289e1dcdb6be", book: "ea0afa01ac284017b6c0e39380698b34bff90a1bfd4c1a5e8713a8b018da7e62", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "badf25ccda2a359bdcdb802545a39711cb0c1fec1b2e98857195c3afc9928b8c", book: "b6aa0f41b7ee09b8b891adc7c1565a222d213e9f74b74eb077027ae6c46f9643", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "1bef61068519027644a55e0cbf118bd3c5648d9b07a4691692151b41c8224807", book: "3a722e981e278cba0845484756a76b9a617e445278ca072e6587f66edb5404b0", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "05455b5df845e7b32246c4daf322219d3364a7456fb740252ef16166512b075f", book: "fccc6bb466b23cf83611b9b5e328410c5b2960787e9fa6992706bb6d1571ee34", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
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
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "f7da7220f61e70ff7349f453df7fa2fd91b55996e58c1623428a740b6eac88a0", book: "3c0ab8c355df7ba9e981e75484ca495b07a778c75efe0b877ec08a7270fc2466", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp client:cl_c8532b731408": { deck: "5f8e363f1996a1c27b02dcbb40414345f29030d03d5fcec5e77be9ccce1a2ae2", book: "29ee22d145619adb18b2b61cbad656a9ccf8bf9007175b2810d4551e3f715781", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp advisor:ds_e7fb841f7877": { deck: "6e990d07cdf7a042aa156a32d86ac9b4b7045128d5b304b2e4f1e65e8b5f8676", book: "a093bdd0886e0051d1d1c916f43f06b810114efb727f23e7dbef45f097582a62", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zm family": { deck: "7eee2ba1946c9b5fb4592eeee7d725e3e635ac7893f308f8f8d42e0de3c19693", book: "fa841de6bc878ffd60dd2c257b299e6cca6b3e11d4f5dfa0b0cf6904f67c37d0", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm client:cl_c8532b731408": { deck: "0a73f136ad1067e08e29fe0468d7290441f15198338b12ec8403f459c6fd36f5", book: "2e7eb8dc9c1515046255556b57f808830862efe282eac6143a27ce3058cada25", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm advisor:ds_e7fb841f7877": { deck: "384a9cc31d9fb5c31098be5a3478ce6f267231ea1c77ee62e3cda4dc958162c7", book: "d934be1d644c032311add81d50ee8833cc90a2d2400479a9c5f0581cc2215261", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Z1r family": { deck: "f683cbfd13151727b7a69441378bbc5414ba9732adaa6d27423f8dcf49b45b8d", book: "1486c24459a994230e5a075f593a3eef143a60f3395c0b016ace11f07b7a1169", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r client:cl_c8532b731408": { deck: "e0440a4c03993c8bbc5d256ac78e4865aafc9c3cc0e0e244e48d02c1d7ccf968", book: "25dc00d14b9ff299337c45a808d2fe10bde9bce3e339b8d3cb6514f2bbf8048b", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "c1b22a810d141c25fed8943440439db00a0b0ac7a0d4534813a1b36bff25a2ce", book: "9a067a83db34f35fa75c75d3cfca453657209bfb3cf1d34db84bc855ad61d91c", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "T3 family": { deck: "87cd8950cc47cd95cc1d3e49d18f0ad92920bb766bc2311604de279022838f02", book: "6c4a1953d30bc02ea4cbe3e296295b574ab7887c0a10cee5e87ac78bfd083ed2", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 client:cl_c8532b731408": { deck: "2d80a5d37487671e08e2ae6e285d611b5e89f2008e3572729904f343eeb32d55", book: "2ea639c941725b451842a8eef848d4970a499e89e862383e19d7564f8583ea90", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 advisor:ds_e7fb841f7877": { deck: "d36f1013700809f3a26686e15b15ab1eaa9294e9947a5a67ee5b85729197f57f", book: "c0b55beb539d0622fbc6a0dde49d10da9338a6d010377983ddfed5d84154f0e3", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "CR12 family": { deck: "7067c4f55169c37435b6d38f9afc269d4b7523178ebb037f2d1d20d6eb4fedf4", book: "e0cccf5799e1c9e877a4a704b2a4db3236e6b93304fa7c2fc4ed4e49bdb60425", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 client:cl_c8532b731408": { deck: "25ac3594100a2ec4fa2b7167ae6b7e7f6226951dcd09460bd9b94eb1a702215a", book: "02f0c52e8ff06e4b8549f71d30dbc0b5de16800b756c6a85bd54739c6e4b0370", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "c2a1f6494c55fa182d5b2c24f4493223ff08dbbafbbc1f856cebdc485d9eed17", book: "cec58f6ba5602b20bbc417145f9803811e3e26bd9cd109878a8dc2c48baf4de0", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "N6 family": { deck: "517e4e0c61dd5e40a2eadaaa4cea3e9429779968e334c405b9950868cb3f4cff", book: "c73fb92552178d13c2da782d3ff819a3034070ee537ba6302c91fd3761bdec11", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 client:cl_c8532b731408": { deck: "88b2a9d7fcfccb26df02af3a117dc0f61eea2118f9ae93d40059a4952f5ff842", book: "fb67be8426a8c05d9271cd93ecb9ce179fcdc8f2e6e74bca7575151822491fcd", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 client:cl_033a95d46079": { deck: "3d5329c347790759453f08532e70f4cb5f93de3b9de5e06ffd477f1f591a96d8", book: "3bc26527424e3dbaef8c60ae27287a7a2a70c3433ef28e608eb916c3dad81095", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 advisor:ds_e7fb841f7877": { deck: "9afed4b34ab7375716350ddc7689edd58509fda02b59f5a4bfc32460be46d84e", book: "f2cf2d28221d9ec8edb8e78b07bffbb4875662233449158458906bdb74bf7773", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N7 family": { deck: "d5a9a07d4d20dc37b2f03b14b578088cdf8df6691475e94cd5a7df9f6a21304d", book: "fffdf034a125acde76c14b23739ac21ea0b6ba4cc6ccf3d74b0f2a74441fa1f5", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "N7 client:cl_c8532b731408": { deck: "8ddca14ff41a9a7790e3f4ab4f4555d8bcc9e4caaf7659870e97dd32c16beee8", book: "c93ba05c82c3eaa4ae2cbd7aaab8e8e35269f53c69e6f99f804d7f24dd2dc4ad", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "N7 advisor:ds_e7fb841f7877": { deck: "11187ea19722af22e1c32e642ec6ad611fe619a27ed780fdc7def79323944169", book: "32c3361daa9d3058da925359a0d56532db2a5e77a9bcaf33db06e784a47b43b7", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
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
  "F01-no-fund-matched": "73c2c362a4203b69ad6221942a0d1ffd4d43681709a03c004ffcb92750fcfacc",
  "F02-only-pms": "65ba06de2cc3e3c526c398734133087b56b6fdc070275b5df47cb170e4d69cc8",
  "F03-only-shares": "849112e2924d651c3248dc063b6675f2b9193268e5d290be86f5cb5faa994d84",
  "F04-one-holding": "62daca2488a6007c13a999a132417dd3eeab1347aadbe5e10875f1bdd8952f53",
  "F05-two-matched-overlap": "4c72546586deb3b88480fe72b060c4774116bb9eb5470680efa4aafa903704cd",
  "F06-no-benchmark": "0a0eac15024dfad4ac7afa79ede3b3e1db15014ad7d5014798942e9d26f1a047",
  "F07-stale-monitors": "a2c33464711c51b92852a85c3121d3679f64b29bd63f270225eb25bcd94a05fc",
  "F08-refused-monitor": "ccb557f54da39d78dd0afd0fd983bf354c26599ad066b2e8e76b7b226e2b9096",
  "F09-no-monitors": "646fa639bb061ff946c9bd00042c549403b8fad9ee282839f247c441396f9d1d",
  "F10-aif-mf-house-cap": "802eaa96c7e55b65aa109ea01f37fc9f717815cf4512a828a52cee3bae9f55ed",
  "F11-synthetic-book-pack-scope": "52bc2572e1a08aea3c33d93e496c80824719230a38dea2a69e67a574df11b33c",
  "F12-two-families-zulu": "a2ac356e8ed6cf00ed609651e4539974c9912624f51f7e72f81c0e201a9a364f",
  "F13-debt-only-invented": "58783b71f94d4a0a2d41fd1360b03dd17dc820b447293f256b471a66c1fa0ef0",
  "F14-gold-and-cash": "91fe3aa725c53a5908cb503dabef9f9de03eef7def32e34fd93d2eba19b30bba",
  "F15-perf06-shares-missing": "5f882c3ef1a0a7adc497dcf759b341acdabf8cf410bc46674a449c8a60db996a",
  "F16-shares-partial-lookthrough": "828a2988f0a2f89dbcf58bc11c570c36bf161e0819cb0b28bdf68d00391e1761",
  "F17-shares-three-sectors": "6bd7150a4f5d1a8eb22acdcf441de8f081bea193cfea9800bfcfcf86d427e87e",
  "F18-low-coverage-many-houses": "4a695ebb9d59d5f7d0cfe13c9f6de20822789eeab95d307625498ca3a0e3b68a",
  "family-a-all-classes": "5af8c794f2065a61665dc7bc3c50d72b26974788a9647e03e85f15a199f3c809",
  "family-a-fifty": "7221a090ce72240989eb16c799e0f476cdf1c55ddee2e39211e401e9365c02ae",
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
