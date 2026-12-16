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
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "e26017b2c7e299420ef4a131591288560dde940f43934ca4be567f510390feb2", book: "c50567da58353a49aa3d7539f97dd323e8392b8509a24db8798f66715e7b9f0f", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "182f132c1e13fc9c0361041c9ac6a3f4055d8ec4940a30a16999a13594d3bd4d", book: "74023a0975671e28007fdcc013695ebdbe9f8de07778c25817982ee79094e1fa", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "e6a4b2ee844afaefc24de1fed6a73ce2556fc6536df9bc95efeb1d9c4cda4cc0", book: "50bf8529c82cb1813a8cabd8d1886e3df613c07fc7ea7bb0315119bfa630d1b4", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "B16 family": { errors: 0, deck: "d10f8d0edb68253b5b967c0da00fe730880931bea2a97869a3af0b0fab7e15eb", book: "fb25f43a715b8e51d5709c135feda7e64d2cf5e5f639ae814ed6fcd3508071ec", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "ef7bb6b34d1019f9dd8e5a50cf52edcb19d9e54b6570503bdee957bc5bab2ca3", book: "12d2ae1abea1655229b44fd8fe94c4b83c0c3c42df0f04ef3fe674367008da55", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "38c549b745330da71b2775bd060904e91b3f433c54a5a7ecce077b42007b5f14", book: "f07a8e7aa87b87f43d06eb7d2fcd16e227b947bbccc4750474498c8d36bc977d", vm: "7f348dc6c1d3823680abda4b1e0bf203ce6fc8ace49596c5d5f017f422ba726b" },
  "B18 family": { errors: 0, deck: "19989dea6d7bbb8ce51a8a06c17f4f3d950a3ecda76e5d37d2454e66fe91de5f", book: "ead5ca6ff3794f66de8b0e65957af6f2e3434547e13d2926af90bf6b406fbd67", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "4e9e2c5e78ed2d7a0c1ea847cf6666eed36282584776a82447d80688ab225422", book: "db4639bd574857438256c1c8ba539f66e98d3a06f1fc88ed5051ae75cd983b2a", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "4d5893ac3d85e64e9719ba4da5c29b56a38ef153ca805e5818fcc7daef899edc", book: "34a2dde73849493fc9f3165d51c0cbcd88187929a9164229ad6ef43de82d8f5f", vm: "0d8d1e364be2fcecabf033a6cfb2203fdb4187f58d319fd6be61801acd754376" },
  "P001 family": { errors: 0, deck: "ff6adc267b075f287cabe87ac682ea92ec242216d056391dde42c3674a227a31", book: "5494bbe1c4eebc3948c4a885c73b51424c3cdd07a9e4786924b69aa7a2085db8", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "61b65e1ac3f0248f95b4539bf0f3da167c5c155bd628fe4977762677805033f5", book: "804c3c08b71615de5c13184f6f35ac68e859c50501c22b9cccef1f40b2926e8b", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "7e08f49b617e2ece80fc52cf4ed1881aad1f00ab311c27934bf882437839fb08", book: "c561a4d4a9d559aad86b56287055a55c729ccee47d272be708baea1f1145d791", vm: "e612ce46b4cbde7807f95cda5d9fe4ed35221b273e086767f9482cb31dcec00a" },
  "M001 family": { errors: 0, deck: "e26017b2c7e299420ef4a131591288560dde940f43934ca4be567f510390feb2", book: "314987a766fff3278dc4cd8fe3c6646ca4c3e459426c4ff993f7ba8df77e94e4", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "182f132c1e13fc9c0361041c9ac6a3f4055d8ec4940a30a16999a13594d3bd4d", book: "54fb43b38bf9f1d358ad7378ed3db580f59682ef3c7f5cf8771b22bfb53f6258", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "e6a4b2ee844afaefc24de1fed6a73ce2556fc6536df9bc95efeb1d9c4cda4cc0", book: "fe3abd37175422139ac9e0bd9e5fedb4ca94e63a52df2a200f48126e8d705f33", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "HR1 family": { errors: 0, deck: "0fbf74439d3d05fff01458a1e4f9c96902b3984defa5d1b2c58328b9248d1ca6", book: "5f302234cb0e4c368ead4476d6797c848de7b591b77b86ac5b834d829cd5e06d", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "b5b36e72dedb890d8d7a2a51e7425af7d07939ea36797f8b67187f4c8e82880a", book: "ebc89d009336801d39ce228071619b422dc1f5928ef348ee07a4bbdde7d5c8ce", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "7ac23e38ff6ff9ffb1c701930e2424f673966ab7785014c0f209f50f52724e25", book: "862a4f4b2046caaea427565be4a63ed7aed7ca909ce66ae9f9a4e9d383b313de", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "e9c6de2b16b8324555a5fae7c8ef541eca4e8e077b2efedf9a56397b71012636", book: "68bd33fc27a11397a19e0c3a87d92179445ddfd079f673e3eb5c813c659fa8cd", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "60253cb56498f67e50968a55d777a71900af3ff727bfb55bbf28fbea3b6aef61", book: "ce0f4fce1c9dbadeb58aebbc90dd9582f681db0a825290d0f32ac6f2450c24b8", vm: "1bd38775211029fc818d020b79050d6d747d863adb0bc4d2a9eef737fa1adb7c" },
  "HR2 family": { errors: 0, deck: "7178b745f2de99beca7615965b1b96e5a6e84653079a4de39aa6e5f91972c920", book: "4e1c4d13e6833adb9db0c97b09b3f1fe71d225f4214d8896c17ed5fe9e4115dd", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "11515dd47fe0692d3f809740395066fb82d0c4b46815bff587782b156b193c9e", book: "25a77072bd8a7b27c5742e94264e39c6aa3e7dddbbec24a8391cdbc95e7f59f1", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "84dcb3877b5f51f84d98c0831b2ec6c783880d339bf56830f600d424fc43c3b9", book: "a50552abebcebad9206906731fbe5e779130f3ac9c681efdc500130200387a8f", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "0b0d5a99d5052c3299a4e1494df29333a45425af2903153dcce59a6847395c7a", book: "ddb54262bea7305b97103909055fc808b641e8ece87b7a31c0033ff3127098a4", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "51674403a78c439595dad5f5e5432c07da568e9ff6c7ecd5492c3666db2de05f", book: "c0e8010f216c002531bd589d065f3fd19349d49813d992bf63e7cab4299e6766", vm: "06b252d8407899d209c7bb3fbc2b896c9ce5f689df33da88d23196cb3d2a090c" },
  "HR3 family": { errors: 0, deck: "ea12599b47d5f4f43a78ab4558118c32c7e15acad4374e7e3b2805f05e2ac18d", book: "b34f62343fbc6510c314ee5de0fa7ea943609f2311b7236e111e58ae7db4671e", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "47cb8aa33e342fe3c6d3f755f1528b704b0395a8bade41388642cf8afa3421db", book: "43c36e8343c04bb23117a42a8f8a20604ac0f94c660a89f48acefb6ab3cc5d89", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "f6c3f7c5becdf9ebf3d941d54d39b2e7358cbf365b62113680ad53c9bc415aa7", book: "c6811b2d2cb8f00b6b242b58cf34d2c2c3f83bb3dfaf521bf8ca43f9cc1467ca", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "83667074a7f73979906bbc600fd2cb3338c5d7e5121fd9739e510f1667a85817", book: "07936572e346535a90c959362cef1f7481ad1076b6e583767f51627067bd4546", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "22568060af86f3e8f71715d674262460d8b1edc7baaab91debfd3c694ea17869", book: "6b1b6427610e3368762e5e12d4f579cd16827d73204e165a17b2b9f666e622ef", vm: "ab5be6a6462a4ed225074f8f5eb4fddc71dedd740a16c762af52d6c69f8707bc" },
  "HR4 family": { errors: 0, deck: "72216498b15d7d2c9f87fe7e871404f66bf81ca6577eaf5349a13ee794eb9dc0", book: "da9ea73f1823761615fb1eecff3373a44bf227e9cc980308783c69d04244ef78", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "295f41ef9ff10ba0236e7dc73b5dff3894609881712283aefb3527c9b67b6d66", book: "7afdb24e6665be6fb34a55c8d27fee1b61abbec617127e5dced6144ebc62512c", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "e03fd2acfbf76759595de9618ad984c2c78f94de24eb76f32dc4ca0ab9dc6b5c", book: "9b3b74bb46df3284a9c48001fe43b33e41dc0a1667868879e706654a79caa108", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "dc7a46de6842f8a06ca6f7b7918dbbed759c23030eee357daaf9e87a8af6a254", book: "47c50a9148ae57107fcadad4e87256c0e16492844c8c648d3bdbb85158485b5b", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "7a9d946e1353d643b32cca2fc08576c516f587d7a5648bd0d4cee51ac92f20f8", book: "4703149bfcf39d4c6e4622dd6da7b28bee3a3763207867704a4eb937622117b6", vm: "108c28ee5e0a3c573f1e5e74f793ad1b4c45f8414735b4baede13183f53b6a49" },
  "HL1 family": { errors: 0, deck: "48c35d86ef32051782e7ab4cd79d8e4262df0e26193dd0fa347e8253bcd04c3e", book: "77878b1fe9445f513117be17dae383e4692323469a28930c876bffba3a128b3b", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "b5b36e72dedb890d8d7a2a51e7425af7d07939ea36797f8b67187f4c8e82880a", book: "f7e2837c13f4ad04a9d57d4341f2e29a8771adad29d989a029c8d0b59b5fc939", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "7ac23e38ff6ff9ffb1c701930e2424f673966ab7785014c0f209f50f52724e25", book: "1b81c4a932066dc3724a8cd92765a4d35c4c8d90dd42ec56b7744b0400ed4678", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "e9c6de2b16b8324555a5fae7c8ef541eca4e8e077b2efedf9a56397b71012636", book: "11cc2bff5091ffcdbb21d26fb4ca30b0b565ff735b9bca28175918bf554b0a34", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "60253cb56498f67e50968a55d777a71900af3ff727bfb55bbf28fbea3b6aef61", book: "acd1faad586a7a4aa05ea6b5e7874f2a26c9941c4a47ced119d6ef267b0b5c5c", vm: "b6e886438e101f4b40f4772058218a0516ac85e1d130da8d4b890759f8a633d4" },
  "HL2 family": { errors: 0, deck: "b9fdd43bcb5c2811e3d4e47e6d641520269cd95959835e31bc10dea235e151f0", book: "580ab42247d10e9b2d8c70344bf6fb0c440f45612c6303f7ef5540dcb5aadc9f", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "11515dd47fe0692d3f809740395066fb82d0c4b46815bff587782b156b193c9e", book: "8808e77746e835a51f76d7fe54b0fbde3b65ce4caddc019dc6e038a6981aad14", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "84dcb3877b5f51f84d98c0831b2ec6c783880d339bf56830f600d424fc43c3b9", book: "0bf54ddbc3511ef5432902f76fd5fc029570e6b5969fb007f10602f313d12cc3", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "0b0d5a99d5052c3299a4e1494df29333a45425af2903153dcce59a6847395c7a", book: "e0c7a426bd7db3fd46a44760fb6780deb439f3afb24e668690c5ec38cd85074e", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "51674403a78c439595dad5f5e5432c07da568e9ff6c7ecd5492c3666db2de05f", book: "76906f98022a8e5d742e866139159fefc1503d9759250fa0c31940f020e7f521", vm: "b98f8b85597653870cb0215d9fc8b7b1a17ab8219cc24d56107fb645f7d1cf1c" },
  "HL3 family": { errors: 0, deck: "5bc005414d75832ea56bdc267a37bc21c5eb5f6f08f765631ecaba4e3a7700e6", book: "f5b3b82cb6b8f7926ba296766e957c6611732be3413e57fba77fc03a9197e134", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "a8dfe4df89335819547d3c43a55c4298c82e263a52f71847b570a640b9ccef40", book: "cc3a2b105d15b30cbab519f824ff92d22baec0f6e84310e69b1b55bff40311de", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "873a7107be4af3d4025fca3f6e1b170cdc8073509989213d4be22821ebc53deb", book: "083f69f77ef798770c199dd4dc42e7f038d034a27a4d757508e4864ae14c22f6", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "83667074a7f73979906bbc600fd2cb3338c5d7e5121fd9739e510f1667a85817", book: "9a2561092a208a854972ed2fe8084b8e5e4f99d3aa3638c25e4275707ca2e1a7", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "34eada685f798bce50a5c6782638ef6a2aa6f57af6adbf0862ebc7dc510030c8", book: "180ba1e4965a3f888b8244fa30672937ba862d93e852c174d43e0b50598c51ac", vm: "1794d44bdb98bc83137fd790c463ff87642e60078d7497de8a9ead7cb3c62a72" },
  "HL4 family": { errors: 0, deck: "101220eac8410b76433abb952d16b59f8167c34d4393dd75a2a4f1d8721454ef", book: "b0eadd6c1d09862c930cbf4362d3ef3cdfc12b7a4052de3d250021a6aa86af16", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "295f41ef9ff10ba0236e7dc73b5dff3894609881712283aefb3527c9b67b6d66", book: "caf205242035c18ec30e311bd2cdb6c08d4c561f717492840f797842503a254d", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "e03fd2acfbf76759595de9618ad984c2c78f94de24eb76f32dc4ca0ab9dc6b5c", book: "55e08837b4d91ba547fb7aa6cca401b4f698608b1173c76a7348679b6d49cd45", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "dc7a46de6842f8a06ca6f7b7918dbbed759c23030eee357daaf9e87a8af6a254", book: "18b1d94cd9c315700fcf75e9e351fcc9fbc3a66679b016625b773518d665ae81", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "7a9d946e1353d643b32cca2fc08576c516f587d7a5648bd0d4cee51ac92f20f8", book: "7aa87df138af2a8d1abf8fa201597717f2e87a873fd4c13f2de7708e94675da7", vm: "165aacdc4d2710ccf2108bc3030a3bc65dca89f1cd6701cc6993df0259dc3135" },
  "HC1 family": { errors: 0, deck: "a639fb54293270ffbe7fdf2b11d65d43db03870d3939ea1be7c53e937ad49f59", book: "7646a02c3690bac27c5e1b278a05013dc119f00c1fd4a99e94de90a0b232e138", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "45576ce64451428909585a4335a015896751a036ea8b465efae5b1b5b7503200", book: "6c45d59e6b198b2e3177f730e5bbbfd0235dcb5491c0b25d0586e18107dc7d75", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "a29083c438b1647e3ccfde04799225bab6b02cd76a6f23d3fd589c601fd91e8e", book: "5b25fe2932b0ce506b2f0acb3f54f06284ec818115b60f1876106886cbc0cbec", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "288316a16accb3a1e7c6dc5942902f6e5a3ab07ae19dcbd54f550716f44c4853", book: "6e09fd1597fbdbcdb05d415c92bcbf4fc52a4fde70762b87dcd84e3c9d2b4354", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "84d9a27996a9bea026150c15ec67c723633f458b73ed8eb724d25706c2d177e4", book: "da9147072a2cd691bcb43b6fee64cf1aea4bb189e5cfe4c397aed43b04472c47", vm: "2c1626c026eaa8972e7771fe061bae2c67a7eadbd99f4be755d924812eb72905" },
  "HC2 family": { errors: 0, deck: "da60d6872c2650e9deb0c9528fb7320f35efe841adcba1b4637194ea386e0731", book: "0f6aa975da3814c8cd67dbaff3d1b429655000fca4aa1da385fef6ca321b894c", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "54d7cb1c81455028696d29b0cf688b89cb228485ded7d58bf9a6dd9f666c5e40", book: "23dbfce61316a7c1369d5c584c92c3d08c78c710f932777938a38b4561347caf", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "7cc7f5192b85f5b3e970efc05afbef2d58e912d89c987302ac4b6880a4f9a065", book: "7a25b4e1475c61afcde63ce334d92c9b493e23c6e342d39f10169f20da310711", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "e33f6f36b9d3507909df8246580307152ab4720e65069a6dd4ce725be768694c", book: "4812abb93e16bbf7ee52e322e7fe8e8f5238e1184060fa4ec4fb1b0d588b1583", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "4148d8e484199cb632e68a1e84448fe997ed6f0f8811c90e7a1cba021a5a95f2", book: "fe385be620fd8575c2074f40682a64176f306daa573620a02dc002537143bca8", vm: "904d3f7b26998a65c1295fb35885cab86a644f5d3b92c0a9b51646d70f59f3d5" },
  "HC3 family": { errors: 0, deck: "5d1d2ee672d56ec447fb6200b1eb3d9f5050db79e28c6de9c7e74df9e159d1a4", book: "462b8b5e0757059ad797e9bd4b1864aab68191b769da999bf9200c67ba5e673d", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "92ef5ec3d2b339b611146777659cda8fe5413b3d6ecd2e1bdd85266991535d31", book: "3f9ea88c11e2b7f8e6a947575505eddd91d26032c7482ef8a930d01999ea4b2d", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "0f398c2a26310ca835383ab40036109fd08347bc7b06b6fa27f594266a6c821d", book: "8bf79fdd82e860a2c0f420c1709b5c40f5c1eb72f905feb4b512fc6530edb2f6", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "78b50c9bc25aa166b1940425927f5108affab777bf50bba19b57e36b76ae98db", book: "ef8de59fc603e3fb9827a57491cc29e9cb325567c3bab44777f75f01d85395c6", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "9687c5c071f4b79b83048747d57ea699779f35e57868df78e5e0c701c550df2a", book: "b97a85547608acf43b8fc942677dd5a851685bc2c9cc66425aa63f3f7a719ac1", vm: "c9fe0836b15b126ce3d5b38cc1b9df4ce292414cbcbae6c247cc1b030c0608c4" },
  "HC4 family": { errors: 0, deck: "5c09032c98f9149c5ba7c049ffc6bda49066351a46a5d416f0ac4a59288fecb6", book: "66168ab45070c5cdf2bb164656b5fac23e03ae26e97dde41ab36cb5d4b8b4942", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "c91c11bcb4147382086056fe855f107996194fb04c94acbd8ff708cca8bb2cae", book: "b7a8d0ca1290db37172a377a4be55d4ef56c6f04d731ac539cb75fb76d29ca1a", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "77358db93325c4c3507fcacf6408095a27628a2fabb385adf2d309c314a69659", book: "bbe54d83b8ee8cbcc5b09f5c3c3122577068f331eb81f784d079deae3402e944", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "b0140865be7bb062c32099dfa42037a858eb1bfe174b6b148c7112a2712842e0", book: "425c49b481b652fa9d89c5c199350659f9f1e8848bdd92dc608733b5756e5df5", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "51d803e2f109722167d24af958af98d4d7581b68e4aea3b0243143ed6aeec90d", book: "1d9a6fc048543bee4a7ab0c83d51a1925ce4eda7167f30b40ad6856b4818be32", vm: "6f44cc960ebe53a0483524d518d7d6e0044293d5c7963b721778d3ca2dbedb93" },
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
  "Zp family": { deck: "1894969835092d776558a9e193b7511f55814d5b95cce64ea2c654bc2a40a9ef", book: "42978cc1064c193c7819bb378ebd949fa330d2a86a07aea603a45ccf336bb970", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp client:cl_c8532b731408": { deck: "ec9c869bb8c0dcc8026944c109b0aee2a1c2bdac228e6ee5fe9105d3741a4d22", book: "2648b4593fb6953b5b5fa52cef755ae33884a1dcfb0925f064e3a54a36121235", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zp advisor:ds_e7fb841f7877": { deck: "61c78ff520356c16887ca875f7cf29362ff4e453a62461487724a066eddccaee", book: "a7e74a41d9d8bb06a5123802a40309338c02298a79012d24b66825f132a98581", vm: "95cf9a561f054905cb76a3b7a9133143512ea1c03b9dab0fa2fa6c4773407e65" },
  "Zm family": { deck: "e26017b2c7e299420ef4a131591288560dde940f43934ca4be567f510390feb2", book: "d629c4d5583008da79b5cee0dc3cca4344fd045e46a8638fda048dff2b1fbbcd", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm client:cl_c8532b731408": { deck: "182f132c1e13fc9c0361041c9ac6a3f4055d8ec4940a30a16999a13594d3bd4d", book: "50c4da80e00ec7a2453998fc723f67bea3fc80dbe10c16a0bd4ef499a302c1c2", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Zm advisor:ds_e7fb841f7877": { deck: "e6a4b2ee844afaefc24de1fed6a73ce2556fc6536df9bc95efeb1d9c4cda4cc0", book: "2bde20a18f38c37f8d1ee671c3a5827178c4e92668bc2096b84869c507e45a06", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "Z1r family": { deck: "ac19f7fe913ba73082668ee3b2b8ea7f0061a2cb1fae88f56d00e19e59a88b1b", book: "0c779980fc7a304001394a2c5154cf2a4869fff5f8a5dc3f9cb0da78daad8b4e", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r client:cl_c8532b731408": { deck: "fe6f13916b714fe0aceb251e41cc98d5f09ad9a4f4c3b6c8a2de477d34d22d20", book: "11d65b5c5d5e29c4f3627dac52c38d8740b278413e5387019e4d22fe7c034033", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "009412195880e2657979ae967ddf6afa5627934881c28cc276b9151d05a217d4", book: "dc3dabbceb038389a27f3c30fdbc0bb78a9f0f093354d9175142458a8358ea74", vm: "48f046943f2bb68a48f73f4dd46560808009fe9940236a1b47c13899211486f4" },
  "T3 family": { deck: "ce09444848e37fae082b32ebd023f94625ba181c3b50d770778d58a0f16eab0b", book: "5406cbb2245ca42713cc7a1cdbf5f2cac4dac35fe36ab37bf354254f3b14dc94", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 client:cl_c8532b731408": { deck: "0c451f01e5b10c8e4829f3357918fb6a1f41469c4848f60049e05d52c169287d", book: "86ed61241f219174c9372373d50f6bdf7aee7409775b71f65ced19c74f31f799", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "T3 advisor:ds_e7fb841f7877": { deck: "ecbbd0ea6fbfa9e7da9f62f3eb2c0b40d0c57fa634d7737433b5aba40f46d61a", book: "d835f747e173825e2f22d0de4fc7af0a296f59e492c9483d794e2efd5feaf64b", vm: "2540892b246e4008fcc7f9b0b4a43b6459a55fb9d68cffaadd826b3347f29bca" },
  "CR12 family": { deck: "c8a468f1b465c0bbb4a4e23dc18c19d968bb2e09438d7180e2ee7753f3998e9f", book: "d721e08ebce349adf88442ffb94020f3facf78806e67dfb8905c28bf36f48776", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 client:cl_c8532b731408": { deck: "d171f547f3690fcd99ec08ff52a8afb7b16e5ad00310936ec4451e3c608aa818", book: "4853cee44bd2f3f03de0a3ad0e02d60666069afb37fbb0bc9a54294937a7e1ee", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "e7a42ca107a4a1a72f4f03006a14be6909fcad667da1584e3cde9b77ee6b48d8", book: "aca0c995378f11978b214b505e46fc55ba001e64dd69d54381416a5ff0c310b8", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "N6 family": { deck: "d09680aaeec32e79666478969128eef519333b5f8f658f7d30295dc69c1de8e0", book: "5e4d189466c1b91d89234fc2344e4f0bc9ab7cf36813845bc793bf4fd288a4ee", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_c8532b731408": { deck: "48e6b5491f989e9aa68434ca06f6f230d722a389b0a9aa670c7c521c24700719", book: "c93a00d294eadf2f8a165fd386313490ad054c09f64c546da4675be4e5cf7c0d", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 client:cl_033a95d46079": { deck: "63fe1c3d9c166b13321dfee346de45ff9f580cf6eaf0e6acd75310a4e1790478", book: "976cf4bfb43279d9aa530c2628395f31a9803e096a1dc615200de3c2353aa004", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N6 advisor:ds_e7fb841f7877": { deck: "dc0fcbba15be0aa380969318bc965566174d5610e117b7a1ee1f5cf7ad8bc817", book: "e88ad9857dad01fc730103bec5321f4faceb72b82cd245d2f40b3ddfbadcbf40", vm: "b904e40c9495d700aaa6558225a2284213fe73d8baabd1b831bddee213241b98" },
  "N7 family": { deck: "41d03351261f8a77cfdf0cd25f735f1306ec661e7ca962d5d50612b95c388912", book: "8802ac805bb0e457e26dca46afc0b4cfefa3dacfdd8b320f1890897d176cd59d", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 client:cl_c8532b731408": { deck: "af56c99293c991793a154473ac3c13a59307c60d0d1d26862920bc873c22bab4", book: "34b6f8cd26be47d58c34206b952a728357a3efd7b8ec8b387dcabe19320e1f86", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
  "N7 advisor:ds_e7fb841f7877": { deck: "9c87a8f260af4d796a7462b92825fd70f13a7ccf5ca1788bcab574a94f57b292", book: "e36802a1203dccf3317103163203dd312c5d884e177014baef23f9aabb6e0caa", vm: "c3d1396a106968e265123e8803e7ab669c96c26529d889ffe362488b27150750" },
};
// PINNED_W115A re-pinned by the November 2026 data refresh (the data blocks as on 30 Nov 2026; no code change): the
// decks print the month's dates and figures ("Equity analytics as on 30 Nov 2026", market-cap, sector, company and
// overlap shares, the PERF-06 lines); with the October data at the same code the old values are reproduced.
// W-166 (re-pinned in W-167): each family's deck differs from base 44d2230's only on the C-05 disclaimer slide (placeholder to
// the approved text); every new digest is one of the decks prove-pins.mjs proved part by part.
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "48d5d58aaeaa5c3a6d4540342539ff54fc38052c137c4a4ace72f0598fc70af7",
  "F02-only-pms": "e492eb8bbf9b12a79e9e13832cde8fd442232b1cc54474d49eb66f721d27aeda",
  "F03-only-shares": "6459fe0ecf803b56826c130129763c67d4ffcfcfd7b0d62a535cdd2be1c2ffdf",
  "F04-one-holding": "b184f112f33cd3278192c7fe362242f8d9060109651b695d21f21867da6d8336",
  "F05-two-matched-overlap": "ac63586e6227a5515b30f20c9f98659fd85cb67553d064a241bd1e71fb3ee468",
  "F06-no-benchmark": "ecd128cd9b24b4ea84a245dc27584935f6b077a0690c7d9a9e98b26e0ac60751",
  "F07-stale-monitors": "6d4eaff8355989bc669d6e51dd84e2fedbbcfba3c62568ec89a177b5d1283cd6",
  "F08-refused-monitor": "e3ad26f57034a09d59f1f289b19da053b4b469a8ccce21f68586e02219318088",
  "F09-no-monitors": "2b14e54c06f23a42892519001951109e95595797983e9a710769c2e2fab67140",
  "F10-aif-mf-house-cap": "5cff53c57d1cfdbb8364b6df436b296e21c346b4fe9c4a2be2b17a5b96142cfd",
  "F11-synthetic-book-pack-scope": "d9f8f9499aacf398cadc6954cac331449898a6ad8dc74c7e33800b9baf4449a6",
  "F12-two-families-zulu": "e96e52e95e793651b19a82f69d537a1d571855be318d2cac3217d882bcb13307",
  "F13-debt-only-invented": "218fe3d3f6ae3a7328c754403ca1f90a20823e78eb027d6cfd7a31afcf786f90",
  "F14-gold-and-cash": "43a37c8d285b9008ff227f791ca79c13004bced4df13022f48b0368592159b87",
  "F15-perf06-shares-missing": "601cf91b8fcb047aee2e0b2a5b90d0e18dc3a93780b2ea480d3945a72b699c27",
  "F16-shares-partial-lookthrough": "80e29e50bafa514a4b30e5df522c8967419b648d3f9524a866e264b6c288bbda",
  "F17-shares-three-sectors": "985a509cd34cfa79a6a18fd078f341aeb8c9817234ec056201ec2848b7697e3f",
  "F18-low-coverage-many-houses": "d24298903ec32dca763584786c966ae47771b33ecd19b6285759463c68dacd06",
  "family-a-all-classes": "a792ac443cf5b7cec890a0f58938e665f12de96a1514422e0bb5d78782de4daf",
  "family-a-fifty": "356e3f17eec4e0c7a9edc054cc0a4dfa5669ce9b12e1770c9803c7bb44a1dc9e",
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
