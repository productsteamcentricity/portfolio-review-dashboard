// covers: E-21 E-12 U-48 AC-19
// W-153: a total whose parts cancel exactly is zero everywhere it is summed (engine/aggregate/sum.ts moneyTotal: the parts
// summed once more, Neumaier-compensated; 0 only when that total is float noise, within 2 EPSILON of the parts' sizes, and
// rounds to 0 paise; never -0; a real remainder, however small, is kept bit for bit). The Moderator's decisions D149 (2),
// D152 (F2, F5), D153 (6), D160 and D162 (which corrects D154 (1)), under the owner's delegation of 10 Dec 2026 (he can
// overturn them), with ticket check 28's binding amendments. Synthetic, invented names only. Hand figures: 10 + 20 - 30
// lakh cancels exactly (float +5.55e-17 Cr): 0; -5 + 3 + 1 + 1 lakh (float -2.78e-17 Cr): 0; 10,00,000.006 +
// 19,99,999.996 - 30,00,000.004 rupees is a real -0.002 rupee: kept, as at the base; +-0.01 and +-0.001 rupee: kept.
import { tickEverySlide } from '../helpers/every-slide.ts';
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
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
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
// CR-0035 (W-259, the client-ready deck, batch 1): re-pinned from the printed values. The decks move by their order, their
// dividers and the size and paging of the holdings and performance tables (C-21, C-22, C-23), the workbooks by the Audit Log line that
// carries the deck's size and digest. Compared slide by slide with main 28ecd9a7 on the deck-scan families and the three deck books: every
// other slide's text, figures, places and notes are equal, and so is every table row; no section 4 (vm) digest moves.
// W-260 (CR-0036): re-pinned from the printed values, in both zones where they differ: the figure rules of the change record move the decks,
// the workbooks and the view-models; before and after were compared line by line on six seeded books, not part by part here.
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "d6892136890f015f0b74794a0ddadc67434ca5a926916cde3c21d1ee900246f4", book: "5545908166bddf389d1352f87d536a458730cc8b316eb4261523eefb84abaf63", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "d1595aca9d311145e932880fe24da572fdecd6abfc870691c77b88a7a562e80f", book: "a5e1b2ed76ad054842f9b425c550cf35212807d1d34d8a9c75c6dea9af6d0b77", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "82ca0284a2c631f016d50e2945e1c90b5749171140f27716f472d93ae1540aa2", book: "e5a62d26c066bf21c78bc389a4cddd49bb924b3f9bf8524142630f9deb59f45d", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "B16 family": { errors: 0, deck: "4731b3253c8cf76dba07a5c33de2f71c8be4ca38a29b8886961fbe9bbf68655e", book: "8371011d3e90efbe895bacbba4d5f15c50aea3521bd582605ab83370a2e04645", vm: "44008b9313914ce8bc507f02b76af3d2e6b3c774b9f9805f2d7f0a53f3a4a598" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "1f51d02ef5fbe5154d68212379fb25e9c3df13942045ca8a66246eb78b8d30ee", book: "3347e1c10de145e1a0194b00c1ebd7190e863f5fbed2e51d94911def2ebd66c8", vm: "44008b9313914ce8bc507f02b76af3d2e6b3c774b9f9805f2d7f0a53f3a4a598" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "a58ffcf2c95cbba0a93a492cfda144b0fd3391619b851212c583d9f7c52363ee", book: "5b63172ffd2a9cd096eb4a71c002bee2474723404abbe24bef6c8f4742292c50", vm: "44008b9313914ce8bc507f02b76af3d2e6b3c774b9f9805f2d7f0a53f3a4a598" },
  "B18 family": { errors: 0, deck: "b78747812b95dc0bc0bda9c55246fab1bc587552a43731998352be17d3ae9a6d", book: "76e0109625978c6601ac54f6c4d031ecc1affd677b3c59625bfe14731430e36f", vm: "3c2b13c028f7cca3cacf9a80d19e555322ee9707affd5fc41a7a80b0675d0c99" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "35a20cfc1b9deb53575fe25a925850ba3f67a868e21d8ca1377ba4defdfea3c0", book: "03e4100cd82303789aab38a09720c44ef8c245784a95f613499de9d34ef8bdba", vm: "3c2b13c028f7cca3cacf9a80d19e555322ee9707affd5fc41a7a80b0675d0c99" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "2e18893e6d46afe634be5313432d56123085c5f76b386c41cdeda725e19d9835", book: "a6dad4cb2a78f3df3dbe7a6a29192f5b20e2500f666079ed2080683dd8cd90f7", vm: "3c2b13c028f7cca3cacf9a80d19e555322ee9707affd5fc41a7a80b0675d0c99" },
  "P001 family": { errors: 0, deck: "27a8718b02cc0022b43df5db702533be2b8df9a6e8c87c856b1efb0c36ce009f", book: "3cccf3f9e815aa0fca6b5192dddf641c87fc01f9c02496e2eeceef7d41522601", vm: "3689e8b9775795b66e08ab4de896655c18dcbe39b71fa8617c709a1c9b419638" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "191755eb3e6a452ff7daea2301314c490d4e85e28177ec3fa0d6582aa678655f", book: "fb01b29a89128e942729888478760dd0e3cf963365948640ff99e6704d8053cd", vm: "3689e8b9775795b66e08ab4de896655c18dcbe39b71fa8617c709a1c9b419638" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "3ce917c64a30d2d28e7364db29c0f5704ee064cc930b3c25a44a212e5c4170de", book: "e7abe4d553b6c9154fbf3afe8ad619f0837e2246dfb1126997485f1b9ab944cb", vm: "3689e8b9775795b66e08ab4de896655c18dcbe39b71fa8617c709a1c9b419638" },
  "M001 family": { errors: 0, deck: "d6892136890f015f0b74794a0ddadc67434ca5a926916cde3c21d1ee900246f4", book: "4bdfb925f6efc3874632871cdd844c267d27850934f0996258a7b36e4ecf3c04", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "d1595aca9d311145e932880fe24da572fdecd6abfc870691c77b88a7a562e80f", book: "c5bc2cdac484e62fae683febb9e51398b2c682ef0e25a688c03eb793cdfa2e4e", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "82ca0284a2c631f016d50e2945e1c90b5749171140f27716f472d93ae1540aa2", book: "127464bc4086433d6df9872523f66bdc1dd0c69ac533e33ae3915bed1612a228", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "HR1 family": { errors: 0, deck: "ac1fdaf0df492325b70f18abb80d51f11cdf02f706872171a7616b0b9e543bcc", book: "aa35cc62981ecd160cf1480d4093af44bdbe918e0b5dadc61710cf273b51f9da", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "ab4eec89c392e0e0dc7faeab64b3e0007dbcad44c6eea97fdc8ee6de5e7f5271", book: "123427d9a5ae758c91e9c3693c0a08e2f04c3dbed69f302f9fa2764f5b48a8dc", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "f29b3fff3450f7dfcecec23f2574798fe3bc82cb0ed417bc786ca11bc9c087c2", book: "0982ef56f9b97d03243a5b83880ad7e76296f3c1edfe47d4235cc2796bf29598", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "d6e693496eb41043fc2e22eafe21dc10b5452caf25f404d90c49403304b46136", book: "0a8755aba195b49092e6b82e0b811b94e1656c65dd95fcffd72248ba9fda4c3a", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d28c274920c4d0994da7dd880a6aac5850b52daa0377ced9f73df68b280b4d24", book: "1eb8ddf4f2c92886e0be36224584bafd7908ba3c5c6cfd590d164baa6c6315e7", vm: "57ad4bc29906aed2899763e0cf83ad9141c40981e4b294bde29cb998f7cab19a" },
  "HR2 family": { errors: 0, deck: "e8c94f08115aa14adffb70563f6c3ff574070683832f46aebe732c88cb11ff14", book: "219443f175cfc5014e1fa2c7b1f9615081f354a06d90c71646e61211a2cc2664", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "7ec068e41655dbfeaf246456fa91ffd27edc3a46a9e6de7890d2131bfff4f071", book: "8181c41fc40e48af64f59bccf0dd056cdb82bce3d9827861ab16b30347073b7c", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "00e029cf22e05e2efcda7fa840c5deed84a3337099efbdc25621e929f0c3f59a", book: "da8696f382ff2d5f8f45786d2fca9e0cac8497e77114eeb003321a86c6398bac", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "15bb2ee9f0713f337a775a2f51663be7fca7f586dc0398a0587a793d167bb00e", book: "797836c7596bda9bced63439e33fc9096d3a7de2d8ac2e881b33212868464e27", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "214839d076e99480477b21257e13e51ed32c3f799c6ee0b37f8d89ee88890d64", book: "b2bf3c339ca94f56727fabff8d73c1e4c000596a749943706dcf740f82a4ab3c", vm: "2449c097071f0ade0d46219763c40fe89ba88f19710a86dcee9dc6878ea54a38" },
  "HR3 family": { errors: 0, deck: "61156f469ac8662591672ef5d1f1b7f2b7c907dacb92cdbc821b3c0b666532a2", book: "34382a3ce32e2a229f5938e2a99fa8ff0aba6ff5254456b8db8f018258d379c5", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "505ec9a9a04372c0ca729b218e4516c943dbaded4650825008e259f1a62c9976", book: "f41cbacca46c72fa3694241cb5e5ba5e56a9467179a81645b20e6b304abe604f", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "978d1e38bff57c2deb09441fb412273681b3e7090da84af861792c4d2d1ec3e2", book: "5385efb6fc328bd9b511d77387e2d7102d17722db7042abead3696de9c6216e8", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "9fcf6a638231ca8f655219501d38facf40a1529c75def6b526740e64043511cd", book: "175985f79973c5a0ae41f14b810c94a9cddb7cc60171656ba5cda2c663c02656", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "adf0103dd26b2d32fa19cd8683579ee313fb5707c696a172cf56cb5301fed47a", book: "2e88a6c69a384c61fc4ff260ce6df53098b3e1ce2963f1d6bf08ddccba715d0f", vm: "8085be8b073288bc0e2c205d7fca93029b35613aad72654fe63f7e914ac0a3f4" },
  "HR4 family": { errors: 0, deck: "d4002bcfce8083387537043b8880106c4d0ed1866add53dc98861eff98932789", book: "9998cae4b8c419fcf37716d65890735bb3e39be23002af83c16677dcd491fe1c", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "ff95d291d6764eb3fe2043d573f9ad48513e5e0eda7c3705a730c4e8997dd4d5", book: "ed4080b3bb0567ef7d261d9ab951a7051669d9317e1cb52f12080f84f03e776c", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "2b3adf62639f1baa9f78456f26e58dda0c4d44493da3de9d515e4e39ec94851e", book: "39fac91586283d82f818215220e385928f9c4d53f9933d7d6aea30575cf92ca0", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "bce303914a8676a26cfcb64925c0d66a8f6b3a7830722e0f58b9dbafe6443d9b", book: "fc261bbf47486bdff10740c2760e409668dfce5854e094b605d939bc5612f41d", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "f8a8450ebdd22cf3bb378e420ec1a025edaea3a5677cf86bc99696dd18057faf", book: "03cfb87c60c72285b60c5b3b024ede0c9729f5b8a0d35f99d0df32026c0e16cd", vm: "5869fb722926e2d5d302f6068f0c8ae65b1c84fa2cd0435ec3f2b992672189bd" },
  "HL1 family": { errors: 0, deck: "3ede37ba00bc56441641ac95b4effe43ca8a8cf12b0b3d311128fa7f8df07b62", book: "767a12de33bb4e9a42545267152f976ddba627f789c2df116dca51d2c393d888", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "ab4eec89c392e0e0dc7faeab64b3e0007dbcad44c6eea97fdc8ee6de5e7f5271", book: "eab65851410a61a4171db6ebe8425510a69e4fdcdc5991d9b82c4b5274d594de", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "f29b3fff3450f7dfcecec23f2574798fe3bc82cb0ed417bc786ca11bc9c087c2", book: "9c3af6fce177378fcccbc1e7afdc566a4c351fd5eef32f44715f260f27cd9ec7", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "d6e693496eb41043fc2e22eafe21dc10b5452caf25f404d90c49403304b46136", book: "cac05f876570cb3b945e07d546f02df300de9f6c386e8c60ff9f31356d2dd475", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d28c274920c4d0994da7dd880a6aac5850b52daa0377ced9f73df68b280b4d24", book: "e172770bb99ca3f0704091e0bb38778e4ac9887c8a3effe8f5aa1694e35c637c", vm: "cf74aff7a4e57b12c1130e238518921ee8b356331e943235b080ec7fdee0ef09" },
  "HL2 family": { errors: 0, deck: "bae344b443ede1d513adbfcea39042ae1a2ab1bc4f457e6d6eabc586445843c3", book: "e9f1a6b1caa91312455ca13a247498a2690456ed266ffe6ccc8534c892d778a7", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "7ec068e41655dbfeaf246456fa91ffd27edc3a46a9e6de7890d2131bfff4f071", book: "03880c48a564d07f861c3e19250a845af2325255e9767ae579dad3a312405d0f", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "00e029cf22e05e2efcda7fa840c5deed84a3337099efbdc25621e929f0c3f59a", book: "3e691da253d140817602b6bab15a01b80b62c910489bf2a47816330d54372cd2", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "15bb2ee9f0713f337a775a2f51663be7fca7f586dc0398a0587a793d167bb00e", book: "3ae2c85dbe3c6a774917cd94297f40774aa6cff29c589d19cf934682e9c1e8fb", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "214839d076e99480477b21257e13e51ed32c3f799c6ee0b37f8d89ee88890d64", book: "0df72ef3e35ff0bec75f5199e1f36b590ee0a752568c4cb85b24cc8b975f0fb4", vm: "14edecc419e3dfc101a5b683ca8f1ee1ab43154cb1fb32f3e250d993b18e4444" },
  "HL3 family": { errors: 0, deck: "1a33e526712485d9ba2e7d73189e2ca9ed137bdd6a699c763585cdbc6f87e308", book: "eeb2e99559d531f725c48816c17678f96b6d2a3091239e09e841f19ca7e42a08", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "cba9de8601e925d88640a51f1cbd03d2ea6d649af36406ade4e938c5283c8f3d", book: "36a58bddb5d9823a90ee30d662baee9914fa1b99dd022f5a663f8bfd4aad4467", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "97c91688ab33b109f25d52ccfb0e5d1f2323437f2497530100e22dad4bb1c8f7", book: "2ca5d358ad87754dd78a05d43108fa44bd9a691f7b1d80f09aabb383b4ac7319", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "a4ea5038ba7d83578cd71c760d1745f739ed0cd3c4345610465d33d8d90cb9d5", book: "1d38697518c92b8ecb23f99ac965e64bbdc8171a0c96e380f05c7cc8df9cdbfe", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "17475827ba98c92ee56fb7b7a5fb2c2d6b4c4fad8dff1b3f760d143f0911c665", book: "3dbeed2dba64a2fa49428303044622de705e6ae6dac696c2ab9fd8c402adc2eb", vm: "d59ff587956965f6b8f4b145fa9048380a8fd16efed76b720e943dca85149752" },
  "HL4 family": { errors: 0, deck: "d28d0e8a5d655f86b837b3b9d2ea57bedb1c2dd3860a86138fb449fe34404b7d", book: "14a17e59599dd413cff4f1663054d7c94b4ad311b8b11ef3fa88b79507bd9988", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "ff95d291d6764eb3fe2043d573f9ad48513e5e0eda7c3705a730c4e8997dd4d5", book: "1f015ca8f495f17722e9cbf7538fc1a8b826af1e9be4a37572812d48fb2957e0", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "2b3adf62639f1baa9f78456f26e58dda0c4d44493da3de9d515e4e39ec94851e", book: "50ce265ec6647a6263af1c812014ba1f5a3951ac493e529135a8d087bf0ad5cb", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "bce303914a8676a26cfcb64925c0d66a8f6b3a7830722e0f58b9dbafe6443d9b", book: "c4c72a21e2b41f75db50aeb11df0e9661de497a63b24774f72c17691caa00095", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "f8a8450ebdd22cf3bb378e420ec1a025edaea3a5677cf86bc99696dd18057faf", book: "fe91790a5c98053c08ffb4c50b2a50d778997e527cfeee19c8b0fa76ed165137", vm: "4b7877923dc42f249c2360067c803557302220826f31addfd0fc83fab370dd22" },
  "HC1 family": { errors: 0, deck: "909ee6e1c158bff659bc1cc46a2d14aac6121d953cc73034caa072405c3de4ab", book: "9f281a2fb6116840d675f4ca729e000428dea847a61ad7f1b2c384cb1149cd3b", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "f09d5bee767d4412760c2f98f3151ce6c09a9916ce797e89a40664bfe948f675", book: "f019cd1d2e7924367ec6a5405477cee2176d1bb74422424b5be0386a37238d1b", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "05049ee7f740a7f18be826ba6d1399907c37b606c49b8455df4ebf2afa71faf7", book: "902029f823adbcb5f6c0191b8019f75593106051d93af49f54ee84d770c42cd2", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "e561aef8a4a24213924fccf053ec660616ad006e344b435285346301c89cd8cc", book: "b35c33383aa3db902c3609edc928ad9d102740eb6ab4786c48ffe166314c9d49", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "9efe053b0816f5082060819356a4c7cdf9902c151a190790f7d856c1c3d2c492", book: "f8e237a084ce34ee45c011857bc5c568fe3666821d52bd91593fe16d1303aede", vm: "c151730105aee807ecb4b57f70c860c2a3a720113803557996daffc26d71eb72" },
  "HC2 family": { errors: 0, deck: "dce3c37ddafbac886b3e0876d6da5e45138173f45a90732a8191a5bf45ede14a", book: "f5f713d164b910d8d739c6d7d7e0c53319574fecd2f99b11dc020b6d16839c2b", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "6c31ae1b76fed61f6f4596e3eecfc227cac7a452c807a35ba3d829be0688c626", book: "3304923e73724ab7985d53806cedb3fa51386c80598c49f80a44f4499d2d5a2e", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "12e93c3911f30d89f2a8e5c8b8c941e5e8d0fd1003d5b92936ffa895d7417940", book: "1f41ca2b4df50f857bac214bd4e3b974356903e13b468faefbb17af5bb676229", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "5c9ada226b35d3c282b7787fed21a6e6989d3206d59f60c947d5a5521615fd77", book: "a3c3804071b26fc4dc2d5e742eb31bfdf40fc56d9ee2639eaba0378607aa4e0f", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "1a434e3d2cea856466c3926bb85963e6e0979de7a8515da0aeade1fb2c74895a", book: "3d8681cb3ad932a4fbdc126c597200dda528c3d2d5124f401f79ad8750bebce9", vm: "b7d36ca6eb71cf4d4fbca84b54bd66ea81fb1fadf60656f4c8bc154601f57489" },
  "HC3 family": { errors: 0, deck: "b1c8f61ed53f125f08835bfc3eca9319fef1ddf954d4c2068f1756d64f7123c3", book: "539b824b2421d556ed8ef6f5a1d6e101e78331053daf305ab6a302e37d0be71d", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "b3ebc6dff469c8915d9532b458f960bd75dd6c51530fd68c521064f3eed035b5", book: "581dc976985a0a83bf7c97f5172c1f8b994f15b3e5b33ae8a24ac990f46add7b", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "b3c79f05d1e2f95612cf6f333f1376e9b8386630fe88920ac9a4218e7a795728", book: "b7c214545e7fae63f04edfde238b2f71232e51111196e288cfe52f6b2e6c883f", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "c1389e542e079acc8473f19c5a13144379121f70a566dbe39fa126482c35e4f7", book: "ee830d2d72b3254d0143713fd61fafe854077cc255496fc5bc8baf15b66e0d4e", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "78324273cb4ecbb086d9222c728280b82fc544d89151049fb5c6dbb047f72c24", book: "44450301fb66c1d78a22c2cecf7cafcc2beccffa17439046056325c5389b6710", vm: "a46460c5117b1fd67c269a41d3d4d3447975c07c002b5330a7e2f68b00f3d2d4" },
  "HC4 family": { errors: 0, deck: "743296f1070b05c47867a5c3d2cb242ced8337155a96fd288aa73f94dfb38a1f", book: "70d1a96d01ef38270aa04e92934e44290286f65f74ae4221b54a24c65419e179", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "8ce925984d5912b8b8ffdea87f7e820e819bb9bdbedb169e56fd1abe29becadf", book: "170a8872f5dad2738ceecf36ced0b317f4a38517b79f9d7a197093732ca379a0", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "2796414dd215c6c46f2f695cead9ac4c09302518c2340b30b208b8240df54e79", book: "89f4d74cc5a80f19a36dc4b84e951abeaa7c7ffe61cfd616b0735b7a1d2dcb7b", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "f4c8d91fa4a453ea5953ecde90e74590038189ec609f96986349db5af9d0393e", book: "bcebf061f891f131d9c8a5a7487e0f15e6ffcc059882a792e115d075e1cbf251", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c5ae1a1e0efeed97fa6ed1b945f227739c82ca764487e5b32d94f3a46593c6da", book: "324e84b1f36c3b767fbf0c502099f8eaa4f98a0b47dc319aa4cfb05ec719df27", vm: "591e2511161a18b792cfead42cda702b814dce0dfb1ce1bcd1fbe6b27f068c51" },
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
// CR-0035 (W-259, the client-ready deck, batch 1): re-pinned from the printed values. The decks move by their order, their
// dividers and the size and paging of the holdings and performance tables (C-21, C-22, C-23), the workbooks by the Audit Log line that
// carries the deck's size and digest. Compared slide by slide with main 28ecd9a7 on the deck-scan families and the three deck books: every
// other slide's text, figures, places and notes are equal, and so is every table row; no section 4 (vm) digest moves.
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "0eb42716ca65bc363c5c382a6e3b794bc1631b5b7564bc048109f6b1a16c7886", book: "ca1010cd9a5b68890f741c16d46191e38c9a158a1511d55943008bdffe441e59", vm: "4a695c6f0dcef912ad945b98b6ee2ea1aabd869a16d3da57c8d597e106ed4596" },
  "Zp client:cl_c8532b731408": { deck: "fc8c379053032e4ca3cd5425317ea401508b99cc601c0da4c2aaf5d033929ab4", book: "34edbe3191732bee7913e9db5f1af2a08161bddf9eb6f9d28b20df3128b9e2c2", vm: "4a695c6f0dcef912ad945b98b6ee2ea1aabd869a16d3da57c8d597e106ed4596" },
  "Zp advisor:ds_e7fb841f7877": { deck: "91229a55603e54ed7d88c218a326c2f5d37b147798cf4e9bb4360470884179c9", book: "4bdcdc16d1d5f623851beec59007911389989bfc30857303dfd1bf27169f40be", vm: "4a695c6f0dcef912ad945b98b6ee2ea1aabd869a16d3da57c8d597e106ed4596" },
  "Zm family": { deck: "d6892136890f015f0b74794a0ddadc67434ca5a926916cde3c21d1ee900246f4", book: "e06575812a8dc5477016ee13237c828dbf67758b242409fad294d08daffef1d0", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "Zm client:cl_c8532b731408": { deck: "d1595aca9d311145e932880fe24da572fdecd6abfc870691c77b88a7a562e80f", book: "35d1256d9b0bfaa13f1e60028fcefedc1b9a43cbd2c46ae685e1860f7225bbe3", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "Zm advisor:ds_e7fb841f7877": { deck: "82ca0284a2c631f016d50e2945e1c90b5749171140f27716f472d93ae1540aa2", book: "a18f0cdef357690fc6317ecf9af250324d20cddaaf98e4231ea606b618abea3d", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "Z1r family": { deck: "1ff7cf9b727fcf7b3e5c1e046132a5399dc2b349bb2be894dc866888aad3d65b", book: "1dc546d581528478780504bfedb7dee72d9b347b7dbf1e1a8ce3199a6d616916", vm: "a5055c7f3c0b5f330353c6ca078c55fa9c237afeaad5cfb98b8ae64dc65b386e" },
  "Z1r client:cl_c8532b731408": { deck: "3133a59fe0614bf6b8d78508d3812292d749fa7c99440bdbbc9ca1929d417eac", book: "11a10b1062d07b53d444e15e2b0ef22a4dfa72b3173904f2b5b71f8192902b71", vm: "a5055c7f3c0b5f330353c6ca078c55fa9c237afeaad5cfb98b8ae64dc65b386e" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "5451d0fd73b3049f222aedfdd6c22204a517cd39168ae792666c1ccf456de4ec", book: "a35e1e0c5c8ba16397af2fcc5638093636af0f2ee2f5ec4624accd9b2b802db8", vm: "a5055c7f3c0b5f330353c6ca078c55fa9c237afeaad5cfb98b8ae64dc65b386e" },
  "T3 family": { deck: "970db0a86c34d20557a4014b0d6a32ae0c1fcb1737c70dc1a39c0b9556d1dd86", book: "124a24e77c2521d7a64dd8eea31861ab9ae7cb140bbb5ce57ebf89ed3d3f2dd3", vm: "3ebb29cb1f3b486a5517062d0ebead3ee5043e7e6c4dc15d6cc653d79644cf59" },
  "T3 client:cl_c8532b731408": { deck: "45940bd1f711e38814a1368afcf78529f7094ce934f316745cda3565bea83da0", book: "2dbcf741bed429986e20e1f605711e3b022beae286f69311605805c08794d1bb", vm: "3ebb29cb1f3b486a5517062d0ebead3ee5043e7e6c4dc15d6cc653d79644cf59" },
  "T3 advisor:ds_e7fb841f7877": { deck: "0efa7960c538df037d7dfacc631172cd34db13d334c23d6298cab5e0d5fa40ef", book: "e1317541874a8228061d28fb7f21ad04f85734edb27570b5958b83d9f2d77176", vm: "3ebb29cb1f3b486a5517062d0ebead3ee5043e7e6c4dc15d6cc653d79644cf59" },
  "CR12 family": { deck: "3432bd7e212e21004ca555bb081676fb5320cd00deb868b3f591827feadbfa02", book: "fe0eacfca45ecabeaa4e0b96a6a9b5eac24b6554c65a31659d52b5b3e950b3f3", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 client:cl_c8532b731408": { deck: "e8f76ddda5ae1073e4267f00bb66956302511755db07a187c9b5ba305d404014", book: "35052ad7c348b74e7db003a19d6ae0284e6b4f6e76b5f96d0927c9b0f15244f4", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "dd126d557659d7955a6c4fe1102729498f9b3971a05f93d5136178ab9dcc8ac2", book: "f7a554ffd88d6d3bd7a708a988f901237140ea158af7bfc581e37fd7c5e64ad3", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "N6 family": { deck: "471cff09162a5352bbe147189c8c2f38ff2fe18802852726957178e1df75c0e9", book: "6b441b2ed9b311cd151b4b62684452263f8752b424751bc3e7aa5f963f1bfce8", vm: "f82671f42ac725bc352e9afc3d10f1abbf4b917930a2888c3f45424041792b6d" },
  "N6 client:cl_c8532b731408": { deck: "2bed5d387c40bd06fda84e8cffefb6788bed8a57f65dd4034c3ca9145a7a7528", book: "986ffff511402c40640fa12ffeb5facadd36e55098feb5bbff23847081258f94", vm: "f82671f42ac725bc352e9afc3d10f1abbf4b917930a2888c3f45424041792b6d" },
  "N6 client:cl_033a95d46079": { deck: "1af11d49f80876a68900ffa0c173d0a9cd475358f745a3519cc112f4438de7de", book: "c488c7f4b74eb1bb69fe509b7f5ceccaa2c93e86a5a0e0753d945be5b02f37c3", vm: "f82671f42ac725bc352e9afc3d10f1abbf4b917930a2888c3f45424041792b6d" },
  "N6 advisor:ds_e7fb841f7877": { deck: "f0f7a6114871b81791b0d9f8b8dd5a245a391b54e47649f4345cb889ab6fe1b4", book: "0b30baab6411156d06f7eb74a3178065a55de4ab0fafb43824d8301e1bbea9ec", vm: "f82671f42ac725bc352e9afc3d10f1abbf4b917930a2888c3f45424041792b6d" },
  "N7 family": { deck: "1035138c2afae27a9cd6fa5ed11f3f8109d2294146a2e37f4acb30ea3db27500", book: "732c2a7ad22669a82244866d570b05ddbfb7e1508cc84b2613eaf7e546c8fe24", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "N7 client:cl_c8532b731408": { deck: "894c4c1605b84428af4814c75ac935436be45a1daff35044973031250ba2c201", book: "234f5651b165b8ae9c658b7d1b08de22e2935c5d13ccdc67018e99dfe8752373", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
  "N7 advisor:ds_e7fb841f7877": { deck: "dd96cd76d9e49e6190526155e3b68c38f52d7d9459579f37ffb73f44391b2a02", book: "26b0537488af762061cdff16922888625333e29e4c7a96ffd643b90fd4bc24ea", vm: "33d4ac83b94a358bd59c0174ed95e906518eadf2ac31304cd4c4b3319354bd0c" },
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
// CR-0035 (W-259, the client-ready deck, batch 1): re-pinned from the printed values. The decks move by their order, their
// dividers and the size and paging of the holdings and performance tables (C-21, C-22, C-23), the workbooks by the Audit Log line that
// carries the deck's size and digest. Compared slide by slide with main 28ecd9a7 on the deck-scan families and the three deck books: every
// other slide's text, figures, places and notes are equal, and so is every table row; no section 4 (vm) digest moves.
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "762f5a5faf76e62671947310de4875fe1b8de5fa59d924345ee58539b38d3217",
  "F02-only-pms": "f0b78883968d8a74d9dc899f2dd762b4f14efeccd04f5e01b9fccdefd9df2032",
  "F03-only-shares": "6a15d457026c9dbc874028ff9f393692d5bda66685ca1d22eada8c3c5177cdd3",
  "F04-one-holding": "18e5a903fa451620a1f9fb5e067588c5efe1327f681b31cebbea5918744bdbda",
  "F05-two-matched-overlap": "f2c826794f10509d70aaff06896aec69c7394023ad5e0d649da93a19750153a1",
  "F06-no-benchmark": "e8b10b252298d9c36b65c1464ca4742f1639dd143e98685627945e25957147f1",
  "F07-stale-monitors": "92befd9b728f8136f290ebe6d61f7c98942f37b27c3fe556cae01ad10740903d",
  "F08-refused-monitor": "d66a1a0cad14a2316f4a3ac760828904aa5b597de6e1a8548d56097597b5a6b3",
  "F09-no-monitors": "c7bfeafd42b2d10bbaddb515b042a9e614ec678297ef5b44fd444143c82c53bc",
  "F10-aif-mf-house-cap": "e631d874d834172bd324396ab6fa971093aed6429c1c66e01538d91a0ea2624e",
  "F11-synthetic-book-pack-scope": "0ec2ab87e54518933b6d07395acf3a7527a09fed461fda188e64463a62dca6c1",
  "F12-two-families-zulu": "4ba45e36d1c2c7ca64520ff271b68c1d4b0b73e17401082dc300e4b548ae4d69",
  "F13-debt-only-invented": "e3c1090486386be911a23a0abc5b84f4981ed77c1da9243c889514d4d40dfa2a",
  "F14-gold-and-cash": "5bbeca71c9e345031c3501c2bdc36d4841c9f8ffea237e283b2b913ea8a279de",
  "F15-perf06-shares-missing": "86b369356275de9a4a1eb0339d1e6782200932e136351c06b84f13e8537ecb03",
  "F16-shares-partial-lookthrough": "34e0970b3f8d73765cffe916b2d6c9e106b34798ec8b4e5161de49a27296111e",
  "F17-shares-three-sectors": "d8a1a32461adc0e3a256caa281743e4cd0b95f0fced2f8f7083dfb05c7551f4c",
  "F18-low-coverage-many-houses": "436ab2b3767650d2af53b639080b5fcb761d0ea5317a7273f07f7c6bbd90a44e",
  "family-a-all-classes": "55e3d13aedf4e23b2d521eeec71b9063e7e6406a1e966a67776b344747b33cda",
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
