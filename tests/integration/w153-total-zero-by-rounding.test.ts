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
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "7eee2ba1946c9b5fb4592eeee7d725e3e635ac7893f308f8f8d42e0de3c19693", book: "ce6a44c768f148456483144cd475bbb6273a00a9938985bb578362e61a882509", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "0a73f136ad1067e08e29fe0468d7290441f15198338b12ec8403f459c6fd36f5", book: "663e04bb0a1ad2eb6e83d493b64a84855bacf39fc8b2f121415d5d7ab23d043f", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "384a9cc31d9fb5c31098be5a3478ce6f267231ea1c77ee62e3cda4dc958162c7", book: "3dd3dcfaed86c29b8fdd45d1fd6691452829a12cb1ea3a93ecc93c2da144791f", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "B16 family": { errors: 0, deck: "10dbf4f3e6f12ef41476bbbbbffd11e6134f976cf4be805727a7350f55899938", book: "489a0f176da33e468afe10a91e024b432c305fa24faf9f0f90dfc431eece555b", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "e670ca47280eda9043a91eb7a66044c7c740791314a663aaf151df193235bdda", book: "8a95f37a24af3357863ee7059de16773d1a8ec67f3a0229c9008d4e79d6d9d89", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "45ca4819773b1865c22e54528fa006e487f505956339fee7da796c873772df6a", book: "6f82095132ec682ad0ba9a94de37a9f56195ac34826318e98cb14f2ad9d49616", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B18 family": { errors: 0, deck: "7b87e9dbe5c19bd14f19038d2132dbbef9bc58574c4c5747d83fc6f4984c3513", book: "6f0be3c08765511a91ffec3c035fea78c169ecdebcdcf8785b49d618f875259e", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "9f0fdef7c6695922fec14a7bdbc6dafc428b6cfd98412994080de74217d745cb", book: "ab36ae2928050e644f5239cd1a048213aa784c15b6c50281016d12c430fd9042", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "c7a27ef29ae4020e2ec86638bba346c2d1de806a14ed26fe01d477c294b96ff6", book: "35099cc007403bb78dbcd888f094d835e0afdd7599c45460f9e641c7c38e63c0", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "P001 family": { errors: 0, deck: "78f0a9dbde36a8c2202846bb852e526c55dbfe548549acc0cf5da400b03271b3", book: "a89a1acb7e29bcc3d4c812324bd7eb0ed1c16cc124477a0d6145f273f93ade54", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "60493d54c8df6e27ac7f26dfa8ea9ce206ce4435b6aff52262bf1d933e1c7661", book: "e6ac5ef762070c66abbc9302186b3badb14ec5321346af6a87c3ef7cd8ec4b40", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "028d784423f91bfc1305a7bc78e32790640a4e81634a0c03ee5fbceadf376ea3", book: "21c92fd931a0ed6c41b42ed14c6e2cf92719b3ae307e98982e057d24b0338e01", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "M001 family": { errors: 0, deck: "7eee2ba1946c9b5fb4592eeee7d725e3e635ac7893f308f8f8d42e0de3c19693", book: "d2cb22e210931cf28e461bab536e04859f036a51045d37b6b8538030b664bbf1", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "0a73f136ad1067e08e29fe0468d7290441f15198338b12ec8403f459c6fd36f5", book: "1519b8294e878bf3706d23387b6f8155a5a27e8d50d70642399c2b2dea50ec9f", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "384a9cc31d9fb5c31098be5a3478ce6f267231ea1c77ee62e3cda4dc958162c7", book: "d6a000afbb57b903ae853572606108709cb0db0c900c6610f033e9b121d79258", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "HR1 family": { errors: 0, deck: "d593fb906b21d81ee3f4bcb7d57e9df6ff4a2b5f72f53f3c09f6ee0c11e6e0ec", book: "b93e08aaccfdff2ec47e21b0915f289b79b9c195b04d149c47932d81689f0a7f", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "9a928a917b052135b43c45d3ee8655a117d2cb316398797181bb5f52531e7a0d", book: "b60c6f2c711ccec18defcacf8d9dceb8b0dd9782aa436521f541dc19ef659e7a", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "f46494c85f1a323bd15130cf113ca0bc49613142fb5b9130b1ca91cb42c20527", book: "31bb63710da865b3c835f8cb467de065465b33a0a38d6fa9cf65b19429782a3f", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "82e9b3abd9e6bd9556f159a7de299658b910e5209f9f1ce4484946552efc9674", book: "bd6113005e2c8ba54f56cc8d86e43c0bf019da60f4b18d552ab7e0631cce09f0", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8133cef050732d6bcb6631d8b188e5138a305214bd269aaa1d27acbe09265a74", book: "393290267b14b303a7f03bbcea61997177cc1fd4f271584c78279071d5e662be", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR2 family": { errors: 0, deck: "d61cf0542540f27e2100ac9a0f4d2abc3aa842976e12e790af17fbc298545984", book: "38ea0e3c2c2405ace274453ca74894d470672f3da07d0d2b525bb734efa5e9ee", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "b6ba4bb88821aa9b6cad5958bfd1aad60ab6bad39e2b98a1df422f3dd5c6fc87", book: "c42a21d16fce2539eae5717cdc3736b4e309ede35aecba9482ec4b1f7db795c6", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "700df214b322f7abe17290811776bac5698b2555fa24d59390362defd64f54ef", book: "27a0de98e537f2bb46fae5e0b10f03bf6e10b31dcbd5dbc700c8afb281131bd1", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "4a2bf5e6f015bcf187940fd1b9eff5e98ceb18deae15da3dfc1749ce7e373d6b", book: "454686a92002e2dae96f524ccfe3909f7abe8412c8f132dea8462e9e2453a8a7", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "4636a25915cacad5dee3f0c181c08be3d54452724055ca858874ec0a12713624", book: "613dd5177dc25a470b1f44b6b08c02f6d340e9d18ad28a7aee1a6282620c10b0", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR3 family": { errors: 0, deck: "05a0d4c46abc9b05e5353ffad338f5a02f9496518e8b86b4eed12601302ae93e", book: "ec5bc1cd2c7a52f4d8d2279d902af13cedcd631a67bde3e49ca939ca29d2d450", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "0c2db01a3f1a96e5de7f1ec8340b8b77744f1ada2062c5013f44355e936b98da", book: "ce2475b3282d28cc8061611bdc27e6a269ac4773fb60273311be509f637d0f8f", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "aa09bfe67e20f9dd673fc51bb2909634fca526c6a851108689e59072c6fd540a", book: "f9f50eacaec1a54fa2e83f0204eeaf5e28ba208c83441167487099adffff0a39", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "823e5d43d5d8acf5702dea6573e63e8a06b63379522e5df071d6bc6fdbdd655d", book: "3e948c8d775607d76c3a56d4cabae638cc6b3c228d05b374474812f7f9d4de1c", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "3fcb5bf7a00380bf8ae00cd2213de63d5e69d9e3bb7924faf3931627ba9f78bc", book: "cf1d9dc87996f845bd367e6eb6c35dbc77b9c06832b27659880a0fbc5f850edb", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR4 family": { errors: 0, deck: "097c07ee9d3b51247eb86cb5926ce21bd2930b3938ac956e798f81a28a7b53cb", book: "cdef138106b6f05be40ae989a54510d8d4abd4775721002a0a47c2cf38725bdc", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "69d5b199bab1ec8cbefce33c6b173c08d5775c0f5a766f13e6d47d296d12e7ec", book: "b688e259588ee8b8971871fc612a61d6508ea46410f1427fb5170e2aea72fda6", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "1268ae7e129891edc9f1c0956f62113f33a1b533227b5a9a2ed3c3c95c844ece", book: "5fa539cd5d943c36dac22afa6e8ea738e008cb8c31d2dfc82b9fe188b80f0c6c", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "c50c3edce8f5c0942dae33cca14f63ba3a72da7b8846bfaad9838a0bc16db47b", book: "04a25c02d347bcacd62036edc53fde310a2c20bbacbfcb8c14bd26670b476cfd", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c06a147ecc61905cf402064a82703e018d28414da2d27b188d7490362adf7ec9", book: "183b907373e328bf6374d97e2693c36e747db8b8a4df666c791cdd21db425f8c", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HL1 family": { errors: 0, deck: "255248a6c9d1589d6ba25feca19cc7ec6d7d12c5cbc44772fef49d1aeb56b93d", book: "47563987548af631fc047443c603bdc6872c936751bff2b9ffc246d503406172", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "9a928a917b052135b43c45d3ee8655a117d2cb316398797181bb5f52531e7a0d", book: "23f4d795838c4273bc530bd913f4bc7b913f4923750ff673a5e2ade34b550bac", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "f46494c85f1a323bd15130cf113ca0bc49613142fb5b9130b1ca91cb42c20527", book: "ea98643e808216c92e8a0705269e6b1a75600a03240d8d28bd4775e87623f5f4", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "82e9b3abd9e6bd9556f159a7de299658b910e5209f9f1ce4484946552efc9674", book: "a6cf054896ecf5ee1171e1f8401057c0fbcebc95909e2a3066cd587f9428175f", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8133cef050732d6bcb6631d8b188e5138a305214bd269aaa1d27acbe09265a74", book: "44716a024669d3ced17c25717b157caa68771b117f014dcd4eed4fb6ed3c6994", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL2 family": { errors: 0, deck: "169dc399fac50b269b5418af054c494ac8051f6f65b30499cbc2597d223644e0", book: "5041f2b2e13e63b4e67596c89025caaf3eb9760272dcd313384f662cadc8991d", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "b6ba4bb88821aa9b6cad5958bfd1aad60ab6bad39e2b98a1df422f3dd5c6fc87", book: "6a288b03903c709602f90a10d31f25a5608c34d4c3881917e2d03de99d8ec5b1", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "700df214b322f7abe17290811776bac5698b2555fa24d59390362defd64f54ef", book: "f6f641ee66058b82b80d93fd036e23055458d7519b2550bb36812d8e9e8e50a9", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "4a2bf5e6f015bcf187940fd1b9eff5e98ceb18deae15da3dfc1749ce7e373d6b", book: "77a0fc8833f331bf62b78a9498abb34ae7e174f1a3a2d1c9a14b580d037431b1", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "4636a25915cacad5dee3f0c181c08be3d54452724055ca858874ec0a12713624", book: "9e081bce65920d81cc9bd8d3642e60135eef8a024d821fee7a2b51d32513cb4b", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL3 family": { errors: 0, deck: "bc5e113334d30fadc4c72fd55d83a245b944ca2d951795aaabc706275c614db1", book: "dc6962f3772b7ce9a71b0d3f336337f675d14c0573f77401e62848c5a7fbafba", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "cc483b570f43aa9188a99247158481e9dae792e8d84224bfccc3517ec8457727", book: "38d0d38f2f2509b5cc55b7b9253e7f95b7b87ac48489df76f09b256ce3cc47e6", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "4093b2e3880694dac0c7dcc4e3084e9b9ed07f54175502c5fd470b8bde299a07", book: "725b565e58a08273c6ad9d92a3583dd71c363a8b93b56ebef62b9fdbf6ba1bd1", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "823e5d43d5d8acf5702dea6573e63e8a06b63379522e5df071d6bc6fdbdd655d", book: "146713bfd83be10373a98fe55a32bed21a48863a46da49e569ac24d07e7262ba", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "47a193b42f4b322287c887a9f537a1f8252072195ee7a17154efe4969e125f75", book: "5338a37587afda656df7408d447960fe205fca45fd3a85f1c0cadf9d261941c2", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL4 family": { errors: 0, deck: "ccb067db760fc8c1eb7dbe384aa08f2500faaf2b37a79c9f0635ae2ef0b0f592", book: "683df1d4a434ba7d615a20a5a46427474439d0920e2cdcc7681855de6e1469f1", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "69d5b199bab1ec8cbefce33c6b173c08d5775c0f5a766f13e6d47d296d12e7ec", book: "91e5edd9056ace2de0fbfe4eaef045ef88503700da93ba481d29af98d3e1b9f7", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "1268ae7e129891edc9f1c0956f62113f33a1b533227b5a9a2ed3c3c95c844ece", book: "d84b8362360337696a5e385ffa2486a0cfdb1147c705e3ed4aa66f0c4aa27537", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "c50c3edce8f5c0942dae33cca14f63ba3a72da7b8846bfaad9838a0bc16db47b", book: "8bedb0977ea231ef8d1e916f827069210841c4901619189381d67243ab32d256", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c06a147ecc61905cf402064a82703e018d28414da2d27b188d7490362adf7ec9", book: "638aec7a422e5e2785db4298a231298aca9d5fb8c0898bf7222e40d1ad4b904f", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HC1 family": { errors: 0, deck: "9aa2327d1c951be12c57d640be741acf9f0ac9a4c8a4258c7f62b4931b00f9bc", book: "b54c5f4d57d9fd4e3e8515338aafbfa70078d6aae82d02699d254ad187635271", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "353950d51b5136f87964b8acdb4cf9673a49d48fd5a81037723f5a88d9056f37", book: "f539f77ccb1ee5694dc9bf9d9e968fd9e92da5b8bb724bddf628efb73ecc5968", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "4590141e485d0390a673944cf948653d3d666460c85a973d9cd975551368a2db", book: "6c1f9fddb7059ba30739b37fdcf3bb02c583e61ac1445be5088ecaf28732a074", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "5ca51f1b19da4d8b92990e8f85e244345c9326e13c5c0eba54a9bf22e862d978", book: "43f752163f734db6946b806e4ae6448b2e64c0b4eb8767a94f4bdcaa7f72efc2", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "08afc718beebfa162c0882a592b2556a6f00f2689b387ae6b5dc7f3acba9e97b", book: "eac8d8ac387678b59ca05a0495c84e9ab44e7178f1827ba69bf4aba35f261b9c", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC2 family": { errors: 0, deck: "315950a1b5c78913b0f135c9be5d096952fb4918765909fd12dc7223937e99d0", book: "ef29f581ab68f08fe10b4683aa8019da0895fb839e438fb488d5932367e6eb1b", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "f027f67c05cd15cd6d32fe954df357fcaf0c22796ede3ccb91972ef39505e861", book: "1785cfabace52e63b776123fb4f3bdf68bba9c9723378f50ab16e3a7375c66e8", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "b9738e6508479ab8bae30979425ba953a80f7605aa153a9bf55b66512db79368", book: "3b1cb2f1cd375f0f5ccfb2815c3b2c8e58f958535f3916bafcbb9584a35bb81b", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "641162890f73f84e3139b4afc5c5a1a2582b4ed71e94bbbdda8e193af0a0a515", book: "1390563af3a61921287ffffd2fdc10b4165f5ff4520a1e9643362ace874931bf", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "e7b9c35e356cbb4eeda5a2d453b0176c0993e5c84891b7231dcb188f4edfb225", book: "c6c184c397b4345adee48fb5f164ed9ac28719de8eb86e92529545a3fcc59cdb", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC3 family": { errors: 0, deck: "eee39132b54cf790cc22aab6869d151376143eb89ff80a844a208a178c7a9fd9", book: "dddafdee39966f8033f6e432e46de8ba2f289dd78ae57d10368243d0f5d6f85a", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "d4f29e7fe6bab0350d43930687b4a1e97c938491c4c64762cae9b9d9376f1379", book: "5f1a7cfe1520a52608c727e05ffcd243c49230141ea4ee97303725ceed8bb02f", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "9295eda0c29880f6b14a453eddaf0e2d6f1b7eb7ef1db13f73ad94cb75677131", book: "e9e3011e37ad6593a8a8e7568f489bd54968e390b82410e734fb32bbd911d9dc", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "3dbaf152163d7b5ff0453f85c7b35ff3acf8e9367dc4aff0634b9525ad92dd4a", book: "a2f16f9a8c543b5d2a940b7ad4eb5ef2402ec049ed36c75546c9803dcb33bc52", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "b6abb9cdea5ca70c2ea41f57eeb316faa3603befc1e5be1a87630d4c4264ceb7", book: "175cc6d60654a1ef77159a10b2f44494d466e1a833578acc23e9b1f5011a8c68", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC4 family": { errors: 0, deck: "daac279a9c4b2a6cbed323c59eb56bb107ea030866370129276ab8ecedfe738e", book: "f23d0c0eb78889e5af8f9663edf34e8d9dd2d92bded616ac5c4115ce0b246c19", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "c22b991448cc8c60b111ff7997f16373d24397293c0f39f3e2379672f4210039", book: "38cb6b18d460c052098f3fa3b56e77241e79cddd52a03369b20d73d1c9ec4c8a", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "1a3797e688ca83f72990c172c2f8db62795e01c3bfd244f4c27a5f1003131594", book: "8ec50c9adf1464924a5aa3f5054ebb2e223fc3da8458876af52f42dd82d1dd7c", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "ffd34a9ff7f16b9d25e5fee5fcdd8cc45ddeac755d51c3c7a880aad7437eeff6", book: "2a046ab2b456b8316b4ad9b37969b53f4db1689240d5cadc3a6e2cf6db377f0a", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "fb40a6233786ead04bdaa257d82497db3a3cc63b5676e4f770d28d7a5ab3935e", book: "dd23e7aef736aeae1f319a52ab625d361243e3377090162253e5522ca430b3f8", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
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
  "Zp family": { deck: "09fb736556bef384e118807ac0d1a5ed4d5486e820a726b760003aa06699d651", book: "eca64bd96a8c3c5adebd58eb8e362442a36751a6f1d9675df0d2d9b14719b651", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp client:cl_c8532b731408": { deck: "618432a36f2a29e2274dfe86cb5194f850b541b54fb9af71149724e716f22f87", book: "2d7ddc53229970af047c8f533c5ea2f8d60208600d77b1612ff5ce019d6fca40", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp advisor:ds_e7fb841f7877": { deck: "eb2d35b333b18a7de21a29d2fabfa3d4b2a7069eacd6834fc0159d9785b8ab56", book: "92dfe0c954bcb6cba33bd791562e6c4d6eb3f19727b8d238b073398ab19152e8", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zm family": { deck: "7eee2ba1946c9b5fb4592eeee7d725e3e635ac7893f308f8f8d42e0de3c19693", book: "20d61bfd1a64c93b521fbdf1ee1374f7d2fba5758e73c8818f427042ab01bea8", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm client:cl_c8532b731408": { deck: "0a73f136ad1067e08e29fe0468d7290441f15198338b12ec8403f459c6fd36f5", book: "322878b1cb550c6c928f6b9ca3714dc810727c5481d03cbd7f51cfc1cbd685c9", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm advisor:ds_e7fb841f7877": { deck: "384a9cc31d9fb5c31098be5a3478ce6f267231ea1c77ee62e3cda4dc958162c7", book: "5bfa983d8cde4c5058c3b1a6708fb733633a58d2dd7b309ca7fe6ec2e6a46869", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Z1r family": { deck: "de8adef30182e5c271d4b5f644cf57cda4c9ae91b40c3bebf3556a6857e10534", book: "2050be38bd5e00149e50557cd7040d398ca4821892797b61f1801b1ad62d3917", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r client:cl_c8532b731408": { deck: "ef26981678b53984b88d9f52de424c0ddafdb9f0e35c5149386a75da08acbf8e", book: "92233aaf6a4e7f927c6e14a85b3a1b33a70ddc1c2f38fa4a62cff1f974f055a3", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "4ad7366110f1066b1e271b38d8333286b23d584188f866faab6307b0d79d8ef9", book: "66b7259103d8360a6b51fa47af1cedca71156e57f3fcd1e3f814f4300f10d4cd", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "T3 family": { deck: "19161cf26b75276fa4e294c5b2932abae0d38721052f8908d6ee0d12d189c378", book: "665a1a801aa44e4a1d0c63a6da63e52d3aeda4683233ce075f2769bc2d46b03c", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 client:cl_c8532b731408": { deck: "94cfb7925917edff3c547394bba38f51e27b7a9d0ec85d30b0d9d3cdcbcdf482", book: "9ab87625eb5a5ab4d95073d89f915ad02460ad46a499bfa31afdbcc55c70b351", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 advisor:ds_e7fb841f7877": { deck: "a7b63901459d377fe3038f515ab6fe6d6b28e1aaf1d1269822d1117c8a181ef6", book: "8ecba3aa17d6da097dd38250652aa59f406bea3d112036d1e38ac6a9e1cd95b6", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "CR12 family": { deck: "d23ea0580aab0e6294ce7b2529f284a535171e9e80440bffd89bcc8eb18caf16", book: "3bf615ad95af3453ed58c4dfdcd46332c6722834dda8f01e8b8c5f4b7c4b11e7", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 client:cl_c8532b731408": { deck: "5587cf7ed897046da1636a651ddb29174a4fcba347071c35de2b3bcb8223b4fc", book: "5295c91e3af0ad44a18adbcb17b8357b9aa0f7dc21672bb7c111a6ab59f46da4", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "b70a6cd114c4e27bf0799ad1556d1a4f2edd67de0de09ff6bdf901bcca8b7581", book: "51a7267557abfe7da6ee7d5efb0732a76cefa41ed2c34f31ce4cb8980bff3913", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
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
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "97a36b24415c127efeeea4bc7e31bcdf9df9a1091eeec8212879df3603634fa7",
  "F02-only-pms": "c80ad34907ff9973da2a03dc37fc8adb107dd8d7a77662e653e3c7fcb16caa99",
  "F03-only-shares": "4451dd9b6d250a64ab990cff715b04536c4a556fc8562496a126c0519eeb8765",
  "F04-one-holding": "9d3f4e15ce7e3ef5cfda92239d105e511f55277586ccf0796d7b37781e655069",
  "F05-two-matched-overlap": "5f09c5a525e065eee4802680055816e0c518f99ba0e7ab6d2f9f33acbc0801a4",
  "F06-no-benchmark": "d0071260b75a6e49c5016d2b2ac6922d7b0d199c669bb80b81d1c1bc2d7583c4",
  "F07-stale-monitors": "b388e370a9d7e90d3011eea943db4bfee1baf3ed3f13999c1490280b868d0627",
  "F08-refused-monitor": "5c720c2b938f34aabd7efc3026d8197c0c721e5a8aba76369885462de70dfc91",
  "F09-no-monitors": "ef4f51be1e2c8c3292e17af58330bf57753dc8985a7ff04589806af7bde4b8ad",
  "F10-aif-mf-house-cap": "b1a76834480612dde6311893397a3c032c28da2c53015d70ae3f9ad48035cbcb",
  "F11-synthetic-book-pack-scope": "3a43f0f5dde66f73d7418481679c75ee7a61b99ab10f0a01502223bfd3819f83",
  "F12-two-families-zulu": "1e62885ca43df0c8014340070c5bd72b4ef525b7201ca57f58176f0c829b4ca9",
  "F13-debt-only-invented": "b4138f765f4e19452bdb8e01e33bf34c9e823bdf3b46d41cce450f41004e22ad",
  "F14-gold-and-cash": "4871df321e9ae48f972b170061ea605c4861a6ad251e1d3708d12943162b1e74",
  "F15-perf06-shares-missing": "221f22576a1f5d86fe0171f67c4c7a282b8ac828cad614cbfdfe4cbf5bef65c9",
  "F16-shares-partial-lookthrough": "8d8f37812953f17b20722faeb90bc09fcea9868ac15e5f2ef02305c4cea330d0",
  "F17-shares-three-sectors": "19d6cbf0e39cc4fe079491cc3c98bcb0ca4ad33ee0513b9d7a9eb723d46a5833",
  "F18-low-coverage-many-houses": "92ea79dc6b3e36bd1895eb234dc647c063542efdf86237f56e0dccf4dadce20d",
  "family-a-all-classes": "48665e973ead2510cbc7cc43d026c4afbe663cac74bed17bf4675d6320d609dd",
  "family-a-fifty": "077e735a8041c6ef9c8097f9962f092af09fba28246895db3b50c8a36f68feca",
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
