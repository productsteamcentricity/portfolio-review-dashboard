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
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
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
    assert.equal(count(m.get(clKey)!.deck.filter((x) => x.startsWith('PORTFOLIO HOLDINGS')), ZERO_TOTAL_NOTE), 1);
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
  assert.ok(m.get(keyOf(m, 'client:'))!.deck.some((x) => x.endsWith('table: Grand Total§ |  |  | 0.00 | 30.00 | 30.00 | 100.00% | NA | NA | NA')));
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
// CR-0037 (W-261, the client-ready deck, batch 3): re-pinned from the printed values, the Balanced profile now chosen by the test.
// The decks move by the redrawn cover, dividers, Market Update slides, disclaimer and closing slide, by the Asset Allocation
// sentence that names the profile and by C-21's title, the workbooks by that sentence and the Audit Log line of the deck (compared
// slide by slide with batch 1 on the deck-scan families and the three deck books); no section 4 (vm) digest moves.
// CR-0039 (W-263, batch 5, the table slides): re-pinned from the printed values. The decks move by the slides C-12, C-19 to C-25 and C-45
// only; every other slide of the 20 deck-scan families equals main's (c8d10f40), compared slide by slide. The two-families workbooks
// move only by the Audit Log line on the deck (its bytes and SHA-256), compared cell by cell. No section 4 (vm) digest moves.
// CR-0039 round 2 (review V-231): re-pinned from the printed values. On the 20 deck-scan families 21 of 471 slides move, by their footnote
// only (C-19, C-22, C-24); the two-families workbooks move by the Audit Log line on the deck. No section 4 (vm) digest moves.
// CR-0039, merge of main 9a90ecfa (CR-0037): re-pinned from the printed values; on the 20 deck-scan families every slide of the table types
// is as before the merge (C-45's share has two decimals) and every other slide is main's, compared slide by slide.
/** CR-0039 added ReturnsScopeVM.notRankedText, the slide's sentence, to the view-model; the digests are of what was there before it. */
const withoutNotRanked = (k: string, v: unknown): unknown => (k === 'notRankedText' ? undefined : v);
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "576ca959a71c0451ced3cc69892d1046c8e7a69ad0566fb33ebf1ab7363e234c", book: "1c3c5638ed9a9451bb06f6d0fd46e92c75a3c475f4667951c459c94f6b4a10f1", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "ec1689fb12caa830b0b1e5f8310f349ff6322f216a53558d25c332847ce4bc5a", book: "b335f2befdebd90ed7eeb996c39c471df1b986c93702e64c54ccc1f9585a2977", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "5cbf387cec0cf3323329bbf4217d251b1cf9ee6b3fd465931369301badb0b0de", book: "3fd67c08eda462190184c7c973377eb536ecd9cd33e9c17019349637b54ded96", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "B16 family": { errors: 0, deck: "596aa980f91a0efc6ddf5e91d43490260801f308dd81729606826bc3ae1437b9", book: "1b11f7bd70bf657c8b273cee5eee065b8efd5e64933c032b6838bc22ace646c3", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "6d91de6ab3402e5f4dc5e50ab98384415cad50f49e2f0efe86dd7357af414fe7", book: "eefae3de983d0b6478769027761a33093d23a8c184958d941be6f2a29d955777", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "cc3f9b7256b6c39e0fea5cdf8185fbfb2d6ff450064cc38e02fba8020b7afb0c", book: "4f77fd6c793b9ebe32a86da588b50a1f7e319c9399b418660ca39f02014e8528", vm: "497a451228e5bc394a2871c6e4589e98c31d5883f5467e54b8a0ea7d3656f3e7" },
  "B18 family": { errors: 0, deck: "1196ffd58ada90796f31d63d1b53f36859e07a5630a657e46541de29672e0c1f", book: "98795ab47a0ea7742addbda684a8305abb29aa503464f265980d2843f26e8a2e", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "3b0c30425805d5df4fb6f1d5289f278398695c93ee1099403f3835c99f66620d", book: "73bf80ae3f7658bd9246ef8173edf1b83cd97daa05193229144f0bd4862f0d04", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "379292ab06e4b6f909ac2771f237b505dd370cc63d6fd6d43a1a0c8eecf2cf99", book: "933cab60e4c65311f90897c312a1c26fce650007b78d49d9da20307a24b755d6", vm: "5bb8e8ebf3b821e0a868398301e4ed768d0bc56bdc815f6936b6115654b05597" },
  "P001 family": { errors: 0, deck: "ebd7bbb15154ede7af69fa6505af9db597a24c0bccb0c999377aff2231adf40d", book: "2b31f7e00dff679b0fcc57a311e9cb483b668054dec069cb3c30e67f8c2a089e", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "f479495488d23a53024907054cfd52515f299390461ef989588dff47b1cf004a", book: "656183a827d9ccfc8b9a229fcd7aae1cf44b420a55d851fb5c40e692e5b1be8f", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "85c1e4933301e3689259b77bfce596a6a8b0e5c824e689cad0cd5f8b3453d765", book: "7087cb425a4b01ab13015d5784e65f92396944e6fb5790801c5a2732d67c26c6", vm: "bb8b0f5d7739735ed0fa6550ab5b082edbbfacf2b836b5ac2940c2eb447abe86" },
  "M001 family": { errors: 0, deck: "576ca959a71c0451ced3cc69892d1046c8e7a69ad0566fb33ebf1ab7363e234c", book: "2250b488b4818af1015da856c5718dedd396c65fbb698608f09da047d898c31c", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "ec1689fb12caa830b0b1e5f8310f349ff6322f216a53558d25c332847ce4bc5a", book: "bbb12af658b3cc12cef372b6b262f4c61374a4884e4ee6a169ed02c3f3358ab1", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "5cbf387cec0cf3323329bbf4217d251b1cf9ee6b3fd465931369301badb0b0de", book: "a42c31eb67f0c80b6524b1548f9f947c9a62598a3ccc023d73509cadc84f3ddb", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "HR1 family": { errors: 0, deck: "2a3bb371008607688c94cfdd3e66f15a7697fc2f004b377e80b45e221a675805", book: "e54b4b3eff322f8a5b3f773f41fb2d7b85e6061f6ae6a0cb33c46b9cdc068a38", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "697227d0658cdff2f030ce1f5002561002c3e5b16c6c3e8757e5831bedb2830a", book: "70cc29d97a9787ac528c7e2adb92320ffc7e32605231c729e2f45496a6a619a0", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "3482116a34a42db3f8ab55618d78fea7768ddf26fb2668bd638953811b4d86db", book: "a3d76523aa10080a26a64d2b1307829ce43ca843623e6f02ba23e8f504656efb", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "46e906a2bccc78be82cef38b0411dd1015641aeafb8e5e5e90e52a99ffb4a260", book: "f3c20615be8313c77b62ea7c33887d31227447996dcbf17aee65e6f62e0df36a", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c81972fbc18a2e653afea933f385583d7298a38649542100216261d0aeaaebbb", book: "4f63afef99d1ccae298cf0c5e47225893487dcd8197063059d8746cc7926123e", vm: "05adaab0e1f20bbcf530dce43938a40557ebfb0e12949e401b11cef5433e0987" },
  "HR2 family": { errors: 0, deck: "df6dbf1dcb942895fe96b6ea6563402e702d3812706e7ce40b7150a035de42c8", book: "72cfcdce8ffa0a7d6bb1e1233040f5b6f6a95d8c45e25fa2859238a08155bb98", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "460d1240212c3121641d704acbb2729d0e7f8705661540db03a722c9c750b408", book: "b746130ee7a6d5a525b07aaee2a2a24c452a93a59f30a579d19ab0857b82d79d", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "718a2831451e952f7e6f4934b7f1be4ffab5f4593c88516b7eac9697612f7b24", book: "6ec71e99df50c0ee25498266f78c8199cb7e2b99e66e75be28b757b744d562be", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "5b6bffebcc489f4e934090eae4d1fa28065df7a10cd79a188a7f9f6a30924ff9", book: "6064b4f5fe6929274b2f09aa1d98aef972edbc2401ebfd0c03dcaf4e01eb3c44", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "017a252482f105a17579c5f4cded14b65bb430be338929d3d50c3b9bc5566978", book: "6dcaa3756bb61fc3d380775078a8ac1a06665da66dbfbeed197bc01a34f21955", vm: "07c170a3ddde327a376ff28bbb6c5a2f5f7bd3361acacc7acfdb7e6bb4d30cf7" },
  "HR3 family": { errors: 0, deck: "f0fb3746581c4f5b6f613a4d440787416b2c4fac3aca69ede78368e016b6023f", book: "c3eb088f35cbece5baa536e19c2b84742c69b13382a099e7b82e65a03d2b819b", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "83c714e314191b61cb69ddc6b7866defe5f736d6f8737e0a111f18a049342f8b", book: "22982aa9d390e4b2127537d18a6bc35b040d609365d29210a5afa4ac1817b183", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "a30c3032f45ee095863a6688e1c7300a3b971fbb39c9ca09cf2631a44f78fefd", book: "000c4b6e69f37bb78e293ec4dc282dd79a8edfd540fefb319e7bb6785f4fa52e", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "f9d5cb611ebd4832050918127ba36717136d04354398514e9e0850452f5efe32", book: "cad79a62d8db974e622d58533a9940c0a95b7a11bd146278f479c3a8a5410109", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c2aa54941100319a6f6549f3873818ef423b4872d767db3794b69a714a0e5c9d", book: "8535fa8ee65841d3e04b4a9c14add0181f96d2766beb6c652aeea2202c25eba5", vm: "5479a3985a41b3e96387081176785aee58bd6a5f1fe8852534d6f373747e3782" },
  "HR4 family": { errors: 0, deck: "65033b0d7bc6b39c53bc0bb1c21e00fb9f6c37d9b9f2497ecfde230abfe1cbbd", book: "ce8702c2dc95861ee31a5ff3b46f1188e50396265c0b8ab2d3e944f70d70359a", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "afd5e0a6d6198e07ea33b54d0018df7d4da184789d0f38c79acea5c93d775f9a", book: "ac5fc9995c0333aafdfea053caf3c182515222c682e8a64f804459f675086646", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "74aa0e7dc32aa60399f2fa57f5788de4ccb1fce1930d611884ef291d5453f0c8", book: "fd4cfccc1196ddd2ffd3a9caa87269fa9a55b10a46fdf70fea24543bc76e4492", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "5a849cc1c9b32981c5e10685b33295370d66ea568b0548f7999c205ee417bc78", book: "196390d87cfa4b584b9785a72f477fa39d3851b7e6d5ffe4582db6c377dd7449", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "43839251d87dd72ff76c33a53c9d41c58b4ac1a25a40565dabab3bb9fa591d05", book: "db6a9d896d93b1d654ad97829ac370a4615247522aefd9af88d09fe99b31bdb2", vm: "07d42e4eee83892b44c26b2b081ba08b0034b32777f3958debc47d55a74df29c" },
  "HL1 family": { errors: 0, deck: "fb2b2bd3ba3cf39f9ed516a3f2079ef65902c198c23623ddd626baabebf74430", book: "daa6f4528ade39ae131b64907b62617b0f0a03e27577a366f4dbcf11eefed04b", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "697227d0658cdff2f030ce1f5002561002c3e5b16c6c3e8757e5831bedb2830a", book: "b408011b36f4c3e73ea010f648ac3fddf1ffbe6a1f57372e017121b1d60c98ee", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "3482116a34a42db3f8ab55618d78fea7768ddf26fb2668bd638953811b4d86db", book: "9a71176539753cb146a8b0e0daab98e0f400846508b2383bea550ff675407400", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "46e906a2bccc78be82cef38b0411dd1015641aeafb8e5e5e90e52a99ffb4a260", book: "751cb2a348e5406154d678dd638bfaf2543509f8c7bd40f701b0e6b47597d50d", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c81972fbc18a2e653afea933f385583d7298a38649542100216261d0aeaaebbb", book: "35dbdc8546c400af2ae2214ade2269ab78eb538156d643fcdda54b0213373006", vm: "32594da63c1f64cd3af7dec17602b9d18b3be34ae87bae4686c4d7d73923968b" },
  "HL2 family": { errors: 0, deck: "f44ea0d05161fa158786241dc5c4623992dfcb4c1a08b51956f253272367793e", book: "ab7fada68edf9cde5a35a5f52d7b35c8700487e1ba30fe94068e388c1720e750", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "460d1240212c3121641d704acbb2729d0e7f8705661540db03a722c9c750b408", book: "f95bcac9e7a376cf36c9f7eedd9e32f7f3df8d10adc9a8b0299dcb4620dcb029", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "718a2831451e952f7e6f4934b7f1be4ffab5f4593c88516b7eac9697612f7b24", book: "6af1e62e4412ff81655a2ff0bc53407fc28b6132f8ae5dddc3fa6223a11baf9d", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "5b6bffebcc489f4e934090eae4d1fa28065df7a10cd79a188a7f9f6a30924ff9", book: "b9198c9dad005a12e6f4b955686fd41ca0d624cda9b9335fb086c70a0dd37acc", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "017a252482f105a17579c5f4cded14b65bb430be338929d3d50c3b9bc5566978", book: "3e9dac1d32b3bd6d8b3f90e1f143d64a3f43ca00905a85396eb50930b5c13c83", vm: "510095e7ca68059647eb1fe9e7e06f3a3eeddc0024fc0dfdbe15cc10c246435b" },
  "HL3 family": { errors: 0, deck: "fcdbd027f05f93c7c318051124dd6324b7d00d702c886e21a00d85baf2d9affd", book: "18e66cc380fb445a0edd20cff4afe88c1fecafdb2a2e9f2bf7a2789a88f577a8", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "84c755f22a2ad2ccf1e34357bb9d367250d59ac24434ca3e2b5473219f0ce26d", book: "bcc6f55de54bf426ce0686c1f478a3893a24fa308bc719c41ca05e56f5e94760", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "6dbdb548324d28fc23c632af4e5051777c720dd927fb6ef1ad246efac396256c", book: "8ae32029d4a421708032075742886fe7195846528f3670fa2fbabfc8b43871e6", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "923f008c25506f65f56404c2d438108dd47a02bd11c0b0d3242eae2d5192290c", book: "b75bcaed4a70ff7de8913859c8eaf5c4675b1066201e5d4f391a57cba02975c1", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "329e917f1d252c3dbee5fb54dd4e672e3c9b05a3de18f870196be0e88025cd83", book: "6e0a9cffa1920fd313293ad447f070f0c66ac03976ba69afd5ce48c2b0afa38e", vm: "a81ce38da88c6fa4a42a0f79546f3257369311f6c331e1daa4cd306b1cfa507d" },
  "HL4 family": { errors: 0, deck: "f5126dd25b62eb26fcae47cd1d4b006e6a338e5da5d6ec802a8fc6c9c24c4382", book: "2093bf4eb6a431ad9df4617acf4fda8bb58d08582450edbbccba7759a0c53e31", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "afd5e0a6d6198e07ea33b54d0018df7d4da184789d0f38c79acea5c93d775f9a", book: "e39e65a456e5789a3bc80987a76a2498146a991c8aec755bbfe62a7281559f31", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "74aa0e7dc32aa60399f2fa57f5788de4ccb1fce1930d611884ef291d5453f0c8", book: "e2929b69fc73dc783718d512c90bf91e7fde1bcb96c8ab9848699481ce7965e9", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "5a849cc1c9b32981c5e10685b33295370d66ea568b0548f7999c205ee417bc78", book: "d61de784fef651fb23e5f7eff59ac8f78ebe5a17ec12ffbdbf3d425e5a148d1c", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "43839251d87dd72ff76c33a53c9d41c58b4ac1a25a40565dabab3bb9fa591d05", book: "672935bee390d381183ae94b0c32f48979c80f80b0f4d59b49f2c3a7df28676c", vm: "b371664c1029eb44951258d6d36692699a091c97a09a99d4ee73301617cc48db" },
  "HC1 family": { errors: 0, deck: "76626c194109ae748939a14127a5c694c1403a009845651a829fc3f3821be3a3", book: "d275801c717167db653c4c3e154a104b9d73865fe7473ed8f5006a20bf812fd4", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "c2dd2ac7a8858b37f123dcf357d17eb63bcf34975efa8990aeeab4c82e5acc7d", book: "23c45e21f2654d7508d53a18e6e6c163d4d8a0a404dca86ff003e52a40554966", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "a9613fbfcfe0beb3c04a7b81b9cd463cbec3b034b512e6c7ac7ce5fd42788e24", book: "35a4812feb8030082271e3c0783370cb05184ef71a2a9263cb121b74598b1e24", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "94e55452de83ac2da27a5fbb3ccefca595600be50c7b499da0053acf31fe778c", book: "f463f39b28e63b98bc9690eb29f189779e0d67eac2b30bec8f301340e578c054", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "64a465f6c20dc0a42fd2101638f7ced6125a9d5d9c15620278f2e53d5fb018b3", book: "010b1b8b59276694d199eb7e86e823ed7b53763bb0f304e0da6766f8dbb1eb75", vm: "0a843169780754010641bfb92c7d72b2b710cfbfe055aa05adfaa26efd6a8e5e" },
  "HC2 family": { errors: 0, deck: "be1d111576241bb2a8b9402aebb79b4844e2048cf3a09a89ce3e866c5922b2b3", book: "b78fad2b0336fef2ce018ae8a28240001e67ee59cc96cf55974f9a850587b464", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "a1747d7c7b6128371f890fd81516aed67b5841cf4ccb9fbf3ce8095e3417e4c6", book: "feb054cdcb336f7d61a0f68fbc11fe1f6dffd14ac0b2c1c4a62296ae088f107f", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "66b46b5862e08ddd09c750a091225b0280725c29643fbcc4994cf92c905a1e2b", book: "169e5c9e46d6b7c9aabfcb0bcdeb82d08bc22b71db1305e1e468cbb1ce80ad65", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "211210f94047dd283746eba728b0506850ebc4e4ce0dc939e41eed73f31bc5f5", book: "dcc37e84279b6976abb3bf92ebc586965e1edbc07593e07925f2383f02f9c0f4", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "260cd0de117c3b293ee464aa40a928fc47d4f93c7dc76bc676cfc113d54c9464", book: "2014c08f128e1e9b1f292813f39706f1157b36f559992249d64c97fbe537122b", vm: "d42c017e318230bf51c24819b0f109b4878a0207a6afec8e8ceb4e1893fb278a" },
  "HC3 family": { errors: 0, deck: "985683a866c748504104ee437c3737b6adaf68647cdc7778e62de6e8c875b749", book: "c1ef48daedc4643f3faac6971dfe2ebff12c58dfce295dcbd52872b735ff8a28", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "4075c330142a5bbed921d790ed00ad9dcc3211324a57fbb04d8c546776aa3f2f", book: "25f39d2a705477f5008be4b1d6193a59f60a76f3c3c589ef6c72ea1011dc6464", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "c6eafd142689a2b101d805c7d206018ce553a84e2a1fb132f41b1e747fc0a59d", book: "20569ef739579f5c0bc80e207b3f511c6fa048c15429c9bda9ff8c1e80040912", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "8a8db2c3523f8d52686ee6af901f1a95b8c2116c603a2dc02c2e7764dbd9e94c", book: "8de6445a49e81277a67d886deec620cb76698e0b77562a634b227b44643e29d1", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "baf549c664daf82a12df32088e9e82b7335c797bc135cb704d6c16f4acb450d7", book: "e4ac234ce0c1b3d28a65bc63064ddb8ec8d16ce0d6d702f06a96eceac105b704", vm: "1daf1d86b12abccf7578c3a3d771a37b9d0d2d82db2db89139b5826a3e43b223" },
  "HC4 family": { errors: 0, deck: "89157eb0b75335c32ce210019fdcb83d4e199a383afcbc100b8872584a8a4e69", book: "9808e6924c404295eccede3a8e596d5ae1658c48332e65af978944c8e2e0e05d", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "bdde0493085e214ac790603efc6356eff6b28856b6b7e3be85d4a823a2f1bb82", book: "78a8a6185ca95b74d97ba12259f9017a5da6e8135c70f2b1407a780ff9c841ae", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "33ef5fba6c93b2cf6d44005463ea1d3025693416a3e21ada7c19d73dcc93a638", book: "cbee6ef31111859eb8313c7395c95ba314e9b8692bd9421bc409ad11242cf9b2", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "499d3e5bdb0d22011440c4e6ec81429406849911232c39d9d6d39dfaae277155", book: "4c73aa806de40dfc1bc25fb832bb2b20fe5d5c93460a99fe47acc55d062c4eb0", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8a75e9e95a6cec97ee55e3af29069496cf20a00205dde324f26b71965a3e3ab5", book: "70581a615a57d3dc87e11ba00d4a99fd5a6d479bd6a6dabccb3123c7adc1b543", vm: "aa9e2156c8b30689be86d971c7ea6500c42b20cbd3864f37a4f48c9785be14a1" },
};
test('real remainders (D162): S3, B16, B18, +-0.001 rupee and 12 sub-paise books print and export exactly as at the base, at every scope', async () => {
  const got: Record<string, { errors: number; deck: string; book: string; vm: string }> = {};
  for (const [id, mk] of Object.entries(REAL)) {
    const m = await run(mk(), I2());
    for (const [k, o] of m) got[`${id} ${k}`] = { errors: o.errors.length, deck: o.deckBytes ? sha(o.deckBytes) : '-', book: o.bookBytes ? sha(o.bookBytes) : '-', vm: createHash('sha256').update(JSON.stringify(o.vm.scopes, withoutNotRanked)).digest('hex') };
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
  for (const [k, o] of m) {
    assert.ok(o.deckBytes, k);
    const r = await scanDeck(o.deckBytes!);
    assert.deepEqual(r.hits.filter((h) => ASSERTED_W163.some((f) => f.id === h.form)).map((h) => `${h.part}: ${h.match}`), [], k);
    // CR-0039: the table slides carry no slide notes; the sentence is on the screen and in the workbook
    assert.ok(!r.texts.some((t) => t.part.includes('notesSlide') && t.text.includes('no fund rows in the transactions file')), k);
    assert.ok([...o.book.values()].some((v) => v.includes('no fund rows in the transactions file')) || k !== 'family', k);
  }
  assert.ok(m.size >= 5, `${m.size} decks`);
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
// CR-0037 (W-261, the client-ready deck, batch 3): re-pinned from the printed values, the Balanced profile now chosen by the test.
// The decks move by the redrawn cover, dividers, Market Update slides, disclaimer and closing slide, by the Asset Allocation
// sentence that names the profile and by C-21's title, the workbooks by that sentence and the Audit Log line of the deck (compared
// slide by slide with batch 1 on the deck-scan families and the three deck books); no section 4 (vm) digest moves.
// CR-0039 (W-263, batch 5, the table slides): re-pinned from the printed values. The decks move by the slides C-12, C-19 to C-25 and C-45
// only; every other slide of the 20 deck-scan families equals main's (c8d10f40), compared slide by slide. The two-families workbooks
// move only by the Audit Log line on the deck (its bytes and SHA-256), compared cell by cell. No section 4 (vm) digest moves.
// CR-0039, merge of main 9a90ecfa (CR-0037): re-pinned from the printed values; on the 20 deck-scan families every slide of the table types
// is as before the merge (C-45's share has two decimals) and every other slide is main's, compared slide by slide.
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "57be6071829dad515e96acdc7bb65e7d884b721d8a202b89ed8258076e34d49d", book: "c28280d25a13d77787a0a48c7581764b78d275c8cec457221a029d1b9d491e4d", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp client:cl_c8532b731408": { deck: "71fb07e5afd5d80aedec38e91cdb05472a1e9e2c31879e2c5b3937317f3356e7", book: "254799bc15ea20702b1eb3151f8455f5659ff3d17f2cc861f6da132fcf35f52e", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zp advisor:ds_e7fb841f7877": { deck: "03654cb7dd6c390cf1311f4f52e583434313f18b3f5aebed72ab07f2199c7bee", book: "33a20db5c7a24e61e9ab79361e4d4c8682b0e804533c549d638ff7215bc54157", vm: "706170f219d509bc8fce1af373506eea8b0023c75390abba185df7d1bd324e75" },
  "Zm family": { deck: "576ca959a71c0451ced3cc69892d1046c8e7a69ad0566fb33ebf1ab7363e234c", book: "9375d73a2fb514b0777d012bd49751e0d06c6a33b59a564c2d895e6d9e4eb7a3", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm client:cl_c8532b731408": { deck: "ec1689fb12caa830b0b1e5f8310f349ff6322f216a53558d25c332847ce4bc5a", book: "1137d6c580e638cc4f06b9f50bcdef8b4a76e855021fbf1ae3a477d4a7445aeb", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Zm advisor:ds_e7fb841f7877": { deck: "5cbf387cec0cf3323329bbf4217d251b1cf9ee6b3fd465931369301badb0b0de", book: "d38fd2dd4a6e8afff9ead6cc8627d5ae5b77a837bc9b1efe5aaffe05fb227735", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "Z1r family": { deck: "4fe3edca5d829f7f75233c0af434565606b86e33fa50c4ef5d94927b496db278", book: "3602eae05617963b249183596addfd8282bdeeafd28c519e2d5fb952147759d1", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r client:cl_c8532b731408": { deck: "f48bc6428fa56e1c738ced5969303261f735f41cebbf9107419dbc0f8ae1112a", book: "f98f9a2e0426a9e9dd5fa574317202fefd6ba25ce73a9f6e36c58ff6f548e002", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "099fc2bd47160bfc5403d47b3f17e599325bbd2d729adabec3a347ff854e7793", book: "ed4acef08ba1ed0aeed0f3e9e38a070b9b6dee100e35cb92412637706c8d32d4", vm: "4fa8df982523fcb52c2c6158dda37117478ec0eb1c44fecb4e43d7bf978eb974" },
  "T3 family": { deck: "88b9815a8d6a6415a11b9866ca802c11acff2c061ca9ca556a0c2b15ea472948", book: "1a7085cc1c8fb1073fcdd79f796c1489cb36e8d4c075db2f74c6fe6215249a1a", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 client:cl_c8532b731408": { deck: "9bd831f2d9eefb4017c4469a4e16fb84e86169d3364fc875a7e8b98e82ed7042", book: "d39bd51d3b4556cb3707ce7b5422d1f23227dec63598970c02af7bba755d23db", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "T3 advisor:ds_e7fb841f7877": { deck: "2ca44dcc95fee446920778a5b1ff9a128c8892beac8d4196caf285896ce12b54", book: "b4ddf67df4bc2bb35c92a5c28a8ed27175dec49e12def05d11848a465cace1da", vm: "87d2972adeeb5d35a7dd98f666ffcb110994597d11326ab2241d6323f3eab868" },
  "CR12 family": { deck: "1c0176ac594f7df61e87f7b0cc53c1faea86f38ddad330bb6f3f23d26df7886d", book: "6c5f5a4068a330cf898d16833559eac2467d77eae385221589a576562aac16b9", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 client:cl_c8532b731408": { deck: "6714833f1ab02104b57b16cfa1b88ebda7981585e1238d95c07a6647a74db41a", book: "27d2da6c2932211b6d95ef3fa701e7a5e1a81907603b7d15655ac96bb66a649e", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "485cffe9f0200ea59cb9364b9982826af9083b785a66d5c120236419087ae4a5", book: "e4387c89da0509797610b5da805a36fe4d88f1fd343f06fe71ef651f1f3d2f8a", vm: "5879b8d4de701e6b01390faebe4197744fd8a03d7cad5853f38b93aa2e468b6e" },
  "N6 family": { deck: "de291422c5c960e8e8763db967e1aa23bae6e50345d20de9824c2fe0befcd34c", book: "6927ea140f74e528239d0705af9728b2b5396d1ecdc6ebedcfa2d8969725d058", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 client:cl_c8532b731408": { deck: "bc0aa2e18cf4f34bfb0dfb7ad71dc8e77c14a7e6603147abe8952ff8edf5730f", book: "1e9d5989ba938acd4a79850950d158afee0f981826b1456f4eadcb859c9096ba", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 client:cl_033a95d46079": { deck: "9fc47b8d8d180fb68c521523cfa5596f000f0d89f349d0d403cf9e5abc38f07e", book: "d14b7f08d1ab36dfa2ee2de39255035a59e99ab37a5b132ff6ec4cdd36d5c60d", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N6 advisor:ds_e7fb841f7877": { deck: "76c22e215dcd746d3e0f74d9702608cbbd9ccc9313d42bed7bb1b14362268c19", book: "e1afe634a15e18b09d452bc19bbf702575b84c923a60f0c20d1e135b679cd4ad", vm: "8d5668b06f3102b4751188f29ee71c74079f95d4861395859ec1d456a351c28f" },
  "N7 family": { deck: "63e1be994b5f783ea9c9d1d2ffbfbeb502fb2e3bffed60573273465f7bc07d36", book: "c751c2309a302b096e4222a2126c52ce21b4a6052227cada3e25a39434432168", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "N7 client:cl_c8532b731408": { deck: "4376c242352a5e3207ef98bf4a00a019372be720c0f4d795315c9945de4cd699", book: "9e07b568bdd654c259073027fa9aa0c0e48c19cc8da6521fe57fd4ea7dac292d", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
  "N7 advisor:ds_e7fb841f7877": { deck: "6b86e0a57b92a6bda88b9379a7cbb2782b10d0b8b4a7981ecb795056b8df4df6", book: "9f27b169b206eb94dd3c3a7dc8ca186411acfd8290e261533955fa513e17a6c4", vm: "0895ecf34288f2a1ee7795567d82129089f20457490db530b60df99afc4cde3d" },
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
// CR-0037 (W-261, the client-ready deck, batch 3): re-pinned from the printed values, the Balanced profile now chosen by the test.
// The decks move by the redrawn cover, dividers, Market Update slides, disclaimer and closing slide, by the Asset Allocation
// sentence that names the profile and by C-21's title, the workbooks by that sentence and the Audit Log line of the deck (compared
// slide by slide with batch 1 on the deck-scan families and the three deck books); no section 4 (vm) digest moves.
// CR-0039 (W-263, batch 5, the table slides): re-pinned from the printed values. The decks move by the slides C-12, C-19 to C-25 and C-45
// only; every other slide of the 20 deck-scan families equals main's (c8d10f40), compared slide by slide. The two-families workbooks
// move only by the Audit Log line on the deck (its bytes and SHA-256), compared cell by cell. No section 4 (vm) digest moves.
// CR-0039, merge of main 9a90ecfa (CR-0037): re-pinned from the printed values; on the 20 deck-scan families every slide of the table types
// is as before the merge (C-45's share has two decimals) and every other slide is main's, compared slide by slide.
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "2103abc6a39c692d716d52a742e609fd32e5d0b72fc844c9132cba1c425018ba",
  "F02-only-pms": "371e1a90c8247c51dcc643aa1d994199de86ac86eb0cb474508a7d130b9e99ca",
  "F03-only-shares": "3488f05580c8d229d1ad2237d2d79fbdb719f18e2fa8f7dfd65f9e85ab35d326",
  "F04-one-holding": "49b0fde50d601cbe59dce704d960c41039258e4f9c8062ecc2ad5e6476032139",
  "F05-two-matched-overlap": "ce964f6b4912e4206552e2dde9524df6f31fc233b13a1347b57cdd96e19fedc5",
  "F06-no-benchmark": "7c6653dd79a427cad651513ee254a95e8e196c3918e74a43f9cf5fb207e890c2",
  "F07-stale-monitors": "b03707f9569f341bee6452679a7db18ca9454a090bf120d52b3f819194291de0",
  "F08-refused-monitor": "977e14f3adc7e3fc5dd815a9b951ffa63c9f5614dfe6fc420805a6b6302573df",
  "F09-no-monitors": "e7bc00b3ce9221fb30905548f42ed9a3e9363f73e95d253f2aa4588d57c11654",
  "F10-aif-mf-house-cap": "cd3b5e14c9296a9b0456972f2e3ac54be492050f1b377625a810a8bc5e1640cb",
  "F11-synthetic-book-pack-scope": "2f2aee13e5c2ff3fae0596925e275562ae337cf5f6d82d1860a89ab3ab4e5a76",
  "F12-two-families-zulu": "a1f058c0d1ab2e5c256ab6400db2c6e5b48baf5c2e516bca064653da981d8852",
  "F13-debt-only-invented": "1e44c6b733af018241f28f37d64c7d86d4a350a730fb6fcec855644da2984707",
  "F14-gold-and-cash": "c611cd8831215a70d15fe8656aeab61efd0ec01117bb3bad3c20210b3a8c6568",
  "F15-perf06-shares-missing": "93607dfa0e6cdc77d8b1307a7c9efc1d94bd9cc2e8ace7b0acb68e204024ae7f",
  "F16-shares-partial-lookthrough": "b6cee6311fb20e7f29167a781373031f559d391268bf27f99ed0ec53ac627c53",
  "F17-shares-three-sectors": "5b77d9a5fe867844740f9ab559213261ac934ef86d22384f76b4f5a1297de102",
  "F18-low-coverage-many-houses": "404836227d54a3ad2481dc2973821e5028028ebe123a0bd1c443b24811087e1b",
  "family-a-all-classes": "a1ffcf8ddcd09dec5e259abf7838090d2c27931094b0d5f7a46bd3a37c69e7f9",
  "family-a-fifty": "46c3b21c66ede407496a7d05d90850fedec3fba3d918913c571e2f12b1fa3bce",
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
      got[`${id} ${k}`] = { deck: sha(o.deckBytes!), book: sha(o.bookBytes!), vm: createHash('sha256').update(JSON.stringify(o.vm.scopes, withoutNotRanked)).digest('hex') };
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
