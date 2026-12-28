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
  assert.ok(m.get(keyOf(m, 'client:'))!.deck.some((x) => x.endsWith('table: Grand Total |  |  | 0.00 | 30.00 | 30.00 | 100.00% | NA | NA | NA')));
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
// CR-0037 (W-261, the client-ready deck, batch 3): re-pinned from the printed values, the Balanced profile now chosen by the test.
// The decks move by the redrawn cover, dividers, Market Update slides, disclaimer and closing slide, by the Asset Allocation
// sentence that names the profile and by C-21's title, the workbooks by that sentence and the Audit Log line of the deck (compared
// slide by slide with batch 1 on the deck-scan families and the three deck books); no section 4 (vm) digest moves.
// CR-0038 (W-262, the client-ready deck, batch 4): re-pinned from the printed values. The decks move by the slides C-08 to C-11, C-15 to
// C-18 and the footnote of C-45, the workbooks by the Audit Log line that carries the deck's size and digest. Compared slide by slide with
// CR-0035's head c980388a on the four deck books: every other slide is equal; no section 4 (vm) digest moves.
// Re-pinned again at the merge of CR-0037 (main 9a90ecfa): the decks carry both batches; no other cause.
// CR-0039 (W-263, batch 5, the table slides): re-pinned from the printed values. The decks move by the slides C-12, C-19 to C-25 and C-45
// only; every other slide of the 20 deck-scan families equals main's (c8d10f40), compared slide by slide. The two-families workbooks
// move only by the Audit Log line on the deck (its bytes and SHA-256), compared cell by cell. No section 4 (vm) digest moves.
// CR-0039 round 2 (review V-231): re-pinned from the printed values. On the 20 deck-scan families 21 of 471 slides move, by their footnote
// only (C-19, C-22, C-24); the two-families workbooks move by the Audit Log line on the deck. No section 4 (vm) digest moves.
// CR-0039, merge of main 9a90ecfa (CR-0037): re-pinned from the printed values; on the 20 deck-scan families every slide of the table types
// is as before the merge (C-45's share has two decimals, C-21's title follows CR-0037 with one client) and every other slide is main's, compared slide by slide.
// CR-0039, merge of main feb5b168 (CR-0038): re-pinned from the printed values; the decks carry both batches: the table slides as before
// the merge but for C-45's sentences on its pairs and its matrix, every other slide main's, compared slide by slide.
// CR-0042 (W-265, layout faults seen in PowerPoint): re-pinned from the printed values. The decks move by the slides C-08 to C-11 and C-15
// to C-18 (layout and words) and, where every slide is ticked, by the second title page C-02, now in no deck; the workbooks by the Audit
// Log line that carries the deck's size, digest and slides. Compared part by part with main feb5b168 on the deck-scan families and the
// two-families fixture: every other slide is equal once its number is set aside; no figure and no section 4 (vm) digest moves.
// Round 2 of CR-0042 moves them again by the footnote of C-11 and the colours of C-16's chart alone (compared part by part with round 1).
// CR-0042, merge of main 2a0e2939 (CR-0036, CR-0039): re-pinned from the printed values; every slide but C-08 to C-11 and C-15 to C-18 is main's,
// compared part by part on the deck-scan families; the figures are main's and no section 4 (vm) digest moves.
// CR-0043 at the merge of main ff544ad5 (CR-0041): re-pinned from the printed values on top of it. Compared with that main on the deck books, no
// figure changes value; a workbook moves by the Audit Log line on its deck and, with a large company, by the two observations of D339.
// CR-0043 (W-267, the rebalancing views and the layout follow-ups): re-pinned from the printed values. The decks move by the layout and words
// of the slides CR-0043 lists; the workbooks by the Audit Log line that carries the deck's size and digest. On the four deck books, compared
// cell by cell with main d95c44eb, no figure changes value or goes; the added ones are 2Y returns. No section 4 (vm) digest moves.
/** CR-0039 added ReturnsScopeVM.notRankedText and laggardsNotRankedText, the slide's sentences, to the view-model; the digests are of what was there before it. */
const withoutNotRanked = (k: string, v: unknown): unknown => (k === 'notRankedText' || k === 'laggardsNotRankedText' ? undefined : v);
// CR-0041 re-took the digests that moved: the words of the commentary slides, of the workbook's Portfolio Observations and Observations
// sheets and of the cost note. No figure moved.
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "877f7a29b8e3ff9ef696aba08b047304a270fad24cab336272b6d30b3d72ec1f", book: "a81fd9b71a7011b11e18390af19a6dd88d6b7e55b946b1c13fce1fbc8134c963", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "a2c3875527ed769ecf7c380a635d5c8b73d5d63e85975a86a7f66b8fa02b986c", book: "91c5db02fdb9e2b13f15bde5a41f7265d96a3fa18a1bace93dbb15568be25ed2", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "b77b61e5912182c99b5d241fb991f6cf57a5311cf0448a4d13f40e07145dc70c", book: "20be959e758f51801074912fc259dbe5955aa80af8e32827d6cfbc64e02be061", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "B16 family": { errors: 0, deck: "d48e4831a01e2a3d7c9107b7bba9263c0bcf3c9419a0b3fcaf34e422fe6d902b", book: "6f9d1f71ecd443d02bceab42ad61f3303de3003b708bc51d53c2b3ac7d3d84d6", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "d302422dedf408b8f493875a683d540c4219d00ac232304a527c24fc2f8426b2", book: "77eb872abb1a39bd965864d8415c9d76bba4858870623f97aa2ff9df6afbe564", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "19b90a25bd4d7f35daa7645f2488737005ccc064b323b31e8cb8e6b8420f9f43", book: "53cfb7ce9cf2a254480f1de650477b51528cc84bf310d426fd22f93b2a48289d", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B18 family": { errors: 0, deck: "5f1f5d5e444ffcc3cce7f6d75dc09dafc3c3f7050f349844d5fe24ccb43834e8", book: "80ad8b14fee4c1a68b85fc76ac6a86cef23e7d1f116004fd3ee90b407085bfbc", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "a3b67f1ee95a5e7c7e61764dec82ef62368af712a4487eb7ee98d94b501609be", book: "ce9d3f4f7fc8b881e4bedafb984d349e078c3e31a7c949b6f03dcd95698036b9", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "310815198475fb531aa028eda7bebc9e80382f738cc00ba9e90e8f1098b80785", book: "69f5d7f93c327c59353698e7dd0ec38242fde94c8a48cb4fdbc873332482a854", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "P001 family": { errors: 0, deck: "bd9f3b3b1e21f5d8c1f1f862984ab7afe4ceded691ee25bfe4445aa4ec3ee947", book: "ee814ecd940f394aa42000048e6b37d45bef5f4371c43735b2b2c6581c9f70da", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "50a23d2ecea0e98935024cf5ef2aa1e96fe47a17ffec8eabfa45096d8dfa2137", book: "bf0034b0b3588f07ad556ad02796e51efe43920d4c92abd601a88cd3f51cc7c2", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "203566fb6d41bad64ad32cb74cf6d469174e038d74f7cfde7548382dac82cab1", book: "4ce6616b108f08cd8831820d571ea689e8b0303f323babb08985958480342e72", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "M001 family": { errors: 0, deck: "877f7a29b8e3ff9ef696aba08b047304a270fad24cab336272b6d30b3d72ec1f", book: "1478bee3d4aea65ff2a4b86abb4a8737189c7e037cd5cd6af89b3573a071117c", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "a2c3875527ed769ecf7c380a635d5c8b73d5d63e85975a86a7f66b8fa02b986c", book: "b07de81622af95bd468202563143868e72c8b8e13f0cb3504c92330edeba4287", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "b77b61e5912182c99b5d241fb991f6cf57a5311cf0448a4d13f40e07145dc70c", book: "d8a39466765ddf92a94cbd9bdfed6045053fc7863158cf0e625042db9fe7882e", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "HR1 family": { errors: 0, deck: "8eac92594213b1f183655144d74459004cc69a19ec5ce670a33025aee72bd344", book: "245072f87dd494a1eafabc2a849f83bda6e481585ecb378afd58ecfcde886f89", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "7da3b9cad3f0378c7c16294c27ce611d7029b616b6f1fc2b35fd3cf6d78107e2", book: "7faa21e67b3d9c70737c607bc1b1a685396069a3de11f9108b169159fc1a5ba5", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "ce283ef4a002610944f2a5df7421efd4ca7853f13d2e22d130973004e4d69e6b", book: "a586f29cb09dff1b3788e9a1e5cc8fdcac7389cdd927dd5e3a278d77af29749d", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "6aada6294ea997d79470121d34db99d840b46d60c3bf8e05c7e93dfd980bd18e", book: "a5a92dfe4c9953707e3f389a4d5111e5e24553299aeb7e4c333cfcfc9723b3d6", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "5ccf79f11cfb5c1a8f25bf8c6996735248be72f6407a3825c1eb3eed665df1dd", book: "047c1d36e1bfc0f9d0b400e16ba37a1b26a253943fcc655c60bb5a7209f779eb", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR2 family": { errors: 0, deck: "35be64a223de03900f46038e2814c1f344ca03f7972a8d3cf81020ef80c4d1fd", book: "b9e7fbb08bd988e0f785b78aca9cfae7076cbd10c4bf49bfd1ec38ca7385be48", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "4a1330e1c3f2f7f0e38713969e1a39ade5c3344d7977806f91cc5ca474674283", book: "5cc3b31434db3bac9b21952b35931acf4de20b4ae2ec1283845cbd97fb32f045", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "baa3124c79cd2fa98955519ebc63022f41b4ff9e59faf2c878fee4a0de8b7a53", book: "3f2080439d07c6fe86be6ccad42d630045d610c42c12f8d7c5c81afe0f9c68ca", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "bdfd3e8a5afcdfe72022b0ebb543bb1a20d3c274fa46c8351d146f0e0e37288f", book: "962c7df175b85baf905822eddb7dbb5ff830ac128d28fdbadfe715563cff9ed2", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "508266a9637e46fe21f64094d42d501fd6539aed607cb991ba4d0179f719d843", book: "621db6940d2e92172f22fbd185acf37766df5eb41a6645717e3f3f47a0f8e567", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR3 family": { errors: 0, deck: "535e7ece51088178f322ab4ab57360f92e4090c5001263c9800a283197f58bf0", book: "e4bef1b3ee64e8371d423aeade21066b40f6d82d9cbd2682ba2e358c908a0c38", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "4ee35378eca3d9f6724e438a58336b295a6da4fcb52f51f5fbbc95354286555f", book: "64aa5ce6937a9b26d48512666ecac9add5c383eb7f3347051c9927bb39604839", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "d97241790fc2744317ca9c13f36c8edede58017c44565cb89ea030a2dea0caad", book: "3f76792122292d4a62a64fc360899896243a3b05d3fd03685613c62b0a525975", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "09d82a5c5917268997a490d391f12c663c4d9fcaeeaf9a49f2973bacf413bf2c", book: "ec84687fe219b458c0a04da83f4f259f60b98cf6a6377424507bca1978de001a", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "9cf0b18974754876b091f120e201835c3f32ea134ff0dd5e662b4999e61bd017", book: "3465d28b9e4d96be62daeac7a15682f53951996fe919f59be1984dd4800dfc6b", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR4 family": { errors: 0, deck: "7e1bff867ae47c7ae6f5504152ccd0acc11c79e6bac9947638e6be5a5a6fa417", book: "95507d69074fd3ab43d059d6fd26bd0b69ec56d18ecfe664bcc4cd03fbdcc179", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "70d153381c821fdab8a7c7e321f68aaf8c705235836bc1ae6439511c7d7f75a8", book: "8cd9567e1b845d5a21b66927d4d97519a41e491601c69783fb3ec83ad9f7a047", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "af7d2d6b8c0715d67519ce6c5118de4b299b23399c41995e466613c2afc9c99b", book: "473604ee64b865ebed7846b0472304686117706f4250b16dc4ad54c278ad5539", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "ddf77b42fca1e0879ce3527a4287e06082bd91f44ffa88232f8e6330d123a126", book: "32a98d0f0a6fc70b707bdfac3342b99fd78cb47ea45a02b2cbbc0134cf0513dc", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "ae57d7ad4ce1ec32ac4943ef12e8bbfef0c54cf8337893c792de2c7f6d43e4f2", book: "321a76e405d09ca49a848710c8836f7505bdc1ade9860a600bb3d47a587db84d", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HL1 family": { errors: 0, deck: "11639af988b17d5c3747065bc75b8dc9c8da4fb1272759a7b709affc1bd41e66", book: "d986d12df085156fad09bff47b707cbdb7ec17c21104e33d77c37a10bf5e8c00", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "7da3b9cad3f0378c7c16294c27ce611d7029b616b6f1fc2b35fd3cf6d78107e2", book: "bf9317d74f49a4556fab06020d3955353016ba7184d945dd207a684045a29c8b", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "ce283ef4a002610944f2a5df7421efd4ca7853f13d2e22d130973004e4d69e6b", book: "8f7e48f211f144540d1e39c85fcf8a328cc9d2cdb2da50004282f4307f54be35", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "6aada6294ea997d79470121d34db99d840b46d60c3bf8e05c7e93dfd980bd18e", book: "bb355ac20d04468768c713a251c4c10d429de467cf9c14f01350307aa3d746a7", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "5ccf79f11cfb5c1a8f25bf8c6996735248be72f6407a3825c1eb3eed665df1dd", book: "29fc48dabdf183168652e9ed76755b48f42d8aa6ea8f2a0c202c927929673e1f", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL2 family": { errors: 0, deck: "3b14a3a0ccdb0e06958feea535ecbeb630ed1cfeabb842126c8bd52d4020200d", book: "c247e3d15d6434f275efc1ac2217dbc2880aa4ac381b4cf6665c41988460a59d", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "4a1330e1c3f2f7f0e38713969e1a39ade5c3344d7977806f91cc5ca474674283", book: "3c0e66b08ac46797cabb2c042315eda3f79e2088f8364b3a4d8daf3f867a8256", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "baa3124c79cd2fa98955519ebc63022f41b4ff9e59faf2c878fee4a0de8b7a53", book: "f845b3061a7a2c16b73dd9178dec9187110afa36a500e38992f85153eecef5b0", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "bdfd3e8a5afcdfe72022b0ebb543bb1a20d3c274fa46c8351d146f0e0e37288f", book: "8424f530fce4fc20412140e848f2652b53307b6d357846a70b5a915a0e1124e6", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "508266a9637e46fe21f64094d42d501fd6539aed607cb991ba4d0179f719d843", book: "ab42da079ec175cdb5a9870dc675129d84fc8c446f8173ffc8caa0a50aabfdb7", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL3 family": { errors: 0, deck: "eda6a10cfdf71d06b7a67d61071cf4224d3745bbd4da476c2bc329cafb090fec", book: "242881b58a8ffbf46d28004ccb31f5a706787daea4fba0b7367fd0e3b6a745ef", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "71f94801d3b27d7f868aa541b460e514dfbe9db3a2bc56a166f3f1f31d5d2509", book: "c5db0f05cea389b07be722fc81e79f83f140be04104911f6d0b095f9eb815a0c", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "4c6335db91dee76ed3bfdc2d04691e64fb5ff9a105e78b97e4fef8c08e95771e", book: "1026a751185b0ee7463bb552999de8bd95604738f66df8b961a843ffe94b3a65", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "59523c112ea13a85dc4d3bb426d4419fdd609c8875162f0a86ec9df51d60bc2b", book: "47f3fe26c4ee4ae65cc4f8f9bd33061fb92815d5e2f8e7c2c802b0058e01ebd4", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "e8df0bfdb4abd4347f0d1fda0445f3ef0b75048549a57a10a4b58955837ee351", book: "c4dc12f577d971026e9fff3eb1055d304e0becda1226c0e876e703712dd3b201", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL4 family": { errors: 0, deck: "5291120ab0e8462e73cd8fb9eedc02121a760debf2e6d5ae821a5d234ff6a780", book: "1d9253756c98248b50419601a8f04441b2a35e23591d66256916c43b48cda14b", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "70d153381c821fdab8a7c7e321f68aaf8c705235836bc1ae6439511c7d7f75a8", book: "b77b081d2ae570315ece3d7c968fa4f6c3b5430e695fb388ba30dde542dd8a45", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "af7d2d6b8c0715d67519ce6c5118de4b299b23399c41995e466613c2afc9c99b", book: "ce90e6b30b42cd321969f94fc8cb983c6e7fdc02502bdbef5b20f6059c084c71", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "ddf77b42fca1e0879ce3527a4287e06082bd91f44ffa88232f8e6330d123a126", book: "cc4fc0b60aac4197fcf849f7b8cfe424d12455c6dc7703cd6b760c95acf197c0", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "ae57d7ad4ce1ec32ac4943ef12e8bbfef0c54cf8337893c792de2c7f6d43e4f2", book: "3916e66c139344a969400aea724eaafe3cfb2242d040b96ef530275b1877e440", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HC1 family": { errors: 0, deck: "c32885bdc85a7571fea0d69a5081d780a93951fa2b27b8a1f53949f8ba04758b", book: "66bd46557d79093bf84b5d043d30bb8f15b5017c5e6e56864fcc3b2984e7faa4", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "f08d75e758d0cce24d888e2d717cf516d6c4d089bbca046f2aca0fe8a3d28b27", book: "08c185682de39ad7f00610e7e2dbe3656484a0d3f8046fe224726e7ad6215e32", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "aec5de671b99a5286b98b3245e59d17649dac5625a2f3c1883b5f261dff445ae", book: "455db62e18c8efc745adae443c0bdacbde9a142764fb896ab3b7165d76df789a", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "ee9ccd0ee6596e93448f0406b4510dafe422b7c7d9f0a887c64d12ef68ec170d", book: "99f6fc537a0a02c847d99fc518fd6854ae124adba2a6aa3b6f2049e13d2af3b9", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8f82b0222dbcefcd7a6bd27b2e71c0417b06814851f774a812cc08b01e9a9991", book: "b1b6f9d33334ddfc0dd6416dac4f38f06d36c3fb823ef541f1f8a0198114f61b", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC2 family": { errors: 0, deck: "81623b02b974b0c6739469c7c991ce754d6804e22fbc7c8ac596a9f8a93aae84", book: "cf65a35387802c43c79e097a66c3877206736fd78605010fd3aa585455cdaebd", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "d15e90e3eb87c13d6e093b6f3b49a0ef276aec00bdfe67de8100b6e9e188eaef", book: "35ebe130970d7e031e9d68e8d411b06bddf78f520db5cc0b3278afaa3c929c64", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "20945f6dc8f0b57bb5fc02fa866d1db282bf7382e15dab0135042cc000eb56b2", book: "266d74bcf83d0e03812abc7b82490baccc4207750712e69b9b831ef93ae928e8", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "9c9ba23820900b97422e218ab3be4da2a31a96fc5b83464cd5c9f7b6d768b85d", book: "05cfc7b59e0ac1a858b28afbba57897d23df4cdfe2270548397b580ac47eef27", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "f82e25dacff847a7265fe1ce9cfdf7b85414f04f215ea8d60e07d2abecb56b60", book: "1ee9061c1c998bfef55cc4d7bacf7f6ffb9cc6b680b0c7a06d7ed428c637f963", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC3 family": { errors: 0, deck: "bee4a6f4dc11ae0322fc2e724ae1feabfa4589b1a6f517be0f7ee964c6621970", book: "9efc003fb9465aec6aad757de6b95fe1dec0428a6d672a3632511ed753de8429", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "d52fa2254c55c84b079f896fa0492b5ec5eef02df6be8890ccd207ce14df18a5", book: "6ddb9626a94d7494171108e4a25082beb92486e94ba9bb824b12b4547ada8be6", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "f4267b74ead99c5f8f2eefbff8b7210d1a35350d2aa97b0d8ea3b17b68aa00c3", book: "0a27025f8dd3125534232bf31e6dabdff9f29b7420b7656e0b74d13da515d97d", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "d8dd71fa55ac7b7c77165a824f1f340821d15457a5a22aec769a5b1ef9fb9a12", book: "ae357f4cad1ff5f9ab5c602a9bfeb2e3477019b0974b5ed0fef4958281168308", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "3df8a312413116af5a680b0f2ed8e4424e2a1b9e3f6bd8d6a317c3fd2c366c6d", book: "04185d99ff847d3b81e17db95830e732418a1098aa9d77d71c102fef599c3a64", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC4 family": { errors: 0, deck: "404e6b23b4c9039b484c2f0f524f236ce7a470204802ddab89fecfa7e5e08f79", book: "318a409b82d6b1c1edd07c2f925cb2cba9777f8b04a84069605bb3783424f6d0", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "1e7f19bc471cfc993fce4665e964d95dc114526465fefcdcc49e9958f55153a6", book: "44923d16772069282981ab268cbb0cc6bf2ff40480c8faaefb62b1019c3322f9", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "e1f1c1b26ad48e6c9a0358b77b9d6b745e1539b2221d6d3309fe2e7f664bbe24", book: "89804caad2c0fb862bb4df6134b280c3376565a835c11a267639ee5155e3c067", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "dda28211c2ef89512d7a559a782d0aa7c4755f8f5a29f35bc8b170ea3075f439", book: "7e9dbb04b8ad55b457be4c2b76ad0dc9649b378c3f3716c3f4332206427fe75a", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "cdd4de52504dd9b4141a20286f34a5d2c09e01f4e6c453060162ba3c2fe55051", book: "aac95d3f43b5ed016e3d7bd9864404382bf33cf6bec6c78927f4d939731d611e", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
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
// CR-0038 (W-262, the client-ready deck, batch 4): re-pinned from the printed values. The decks move by the slides C-08 to C-11, C-15 to
// C-18 and the footnote of C-45, the workbooks by the Audit Log line that carries the deck's size and digest. Compared slide by slide with
// CR-0035's head c980388a on the four deck books: every other slide is equal; no section 4 (vm) digest moves.
// Re-pinned again at the merge of CR-0037 (main 9a90ecfa): the decks carry both batches; no other cause.
// CR-0039 (W-263, batch 5, the table slides): re-pinned from the printed values. The decks move by the slides C-12, C-19 to C-25 and C-45
// only; every other slide of the 20 deck-scan families equals main's (c8d10f40), compared slide by slide. The two-families workbooks
// move only by the Audit Log line on the deck (its bytes and SHA-256), compared cell by cell. No section 4 (vm) digest moves.
// CR-0039, merge of main 9a90ecfa (CR-0037): re-pinned from the printed values; on the 20 deck-scan families every slide of the table types
// is as before the merge (C-45's share has two decimals, C-21's title follows CR-0037 with one client) and every other slide is main's, compared slide by slide.
// CR-0039, merge of main feb5b168 (CR-0038): re-pinned from the printed values; the decks carry both batches: the table slides as before
// the merge but for C-45's sentences on its pairs and its matrix, every other slide main's, compared slide by slide.
// CR-0042 (W-265, layout faults seen in PowerPoint): re-pinned from the printed values. The decks move by the slides C-08 to C-11 and C-15
// to C-18 (layout and words) and, where every slide is ticked, by the second title page C-02, now in no deck; the workbooks by the Audit
// Log line that carries the deck's size, digest and slides. Compared part by part with main feb5b168 on the deck-scan families and the
// two-families fixture: every other slide is equal once its number is set aside; no figure and no section 4 (vm) digest moves.
// Round 2 of CR-0042 moves them again by the footnote of C-11 and the colours of C-16's chart alone (compared part by part with round 1).
// CR-0042, merge of main 2a0e2939 (CR-0036, CR-0039): re-pinned from the printed values; every slide but C-08 to C-11 and C-15 to C-18 is main's,
// compared part by part on the deck-scan families; the figures are main's and no section 4 (vm) digest moves.
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "b1c4cc8c742339c29b8b3e1480cad75ff85242c86a5d7838f1faff06cfa89106", book: "e4604caa8f2070dc420d97a400b920ed6048e4ebb4875c67c98bcddae6b647bf", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp client:cl_c8532b731408": { deck: "26fec0e503c8237eae564bdb5ea0b38d3aa903a95129515f1d9319601b3466ff", book: "5537c9df87e53aa579b0859d2ebd62d82beb32255249951a20a85eeeecded455", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp advisor:ds_e7fb841f7877": { deck: "b67014e5d957563ad140ee72a9e0c55c24a8f1a14d3319a2bd9bda77f6d37095", book: "6f4363a3955fcf3976db4fa9a9bbba2c0a95d4cab63c197bc1b8646ace80c5ef", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zm family": { deck: "877f7a29b8e3ff9ef696aba08b047304a270fad24cab336272b6d30b3d72ec1f", book: "3d38f3c1716fcf5c91dc23bdf74ab10109b5e4b397f53d2b0a0173e2376bb2eb", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm client:cl_c8532b731408": { deck: "a2c3875527ed769ecf7c380a635d5c8b73d5d63e85975a86a7f66b8fa02b986c", book: "8f2c21584212262906e8e7692b490a04e49ec8eb060ee80f9a21e2452ccd30fa", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm advisor:ds_e7fb841f7877": { deck: "b77b61e5912182c99b5d241fb991f6cf57a5311cf0448a4d13f40e07145dc70c", book: "c7b98e15f87ee936e84a75cf9937f689fcf989c15df1f5a45c60bd67f45f583f", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Z1r family": { deck: "d38c94db8256cd666a5005fc46b2bd97e39f385894f16d1dcebc7dd86793ddc7", book: "b10678309281f4029c4aaaec05408f333e4cda5a222d8d5e72df97dfc44c51fe", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r client:cl_c8532b731408": { deck: "4eb153785b99cd882cb0c344001af0989c08f73c3a81b8f76842d90bc3bf1d8b", book: "d8e0f00f69162a93caae3bc3f39f88513973df9a027e3f358e3aead909b62afe", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "8ba916e4a3f7db22de356fb14ddab47e9d88cada7655dc33be2e90eb15b7c6a4", book: "c4d3ed9e1234888a93ff08fea890e9c8119dff2f4e35410458264a01ec60f425", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "T3 family": { deck: "cbb08b8ceaf0eaa7f4b03321ed40a4276d85b182db0212789322cfe9bc4653ab", book: "f0d0b07e13f2a56bcd5b26c8769420e2888d425c4b2eb3f5c8bb591a7621d8f3", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 client:cl_c8532b731408": { deck: "ae85d14dd3ed7a4ee8ad0a2b285ca75dd6390e0e279e9037594a9a55374865b3", book: "fe0a888fdd7b8cbfb29595019ce1889cc702f7451a3f4b061635eaaf41849067", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 advisor:ds_e7fb841f7877": { deck: "e9577c69b0da2ad8a25bb8039b71c924ad13c642883274c04b3b74f62545b8ce", book: "7cbe95a06c58e72b166cf62d38204e7045cac96a13df7cb5f4a412b35f975ce0", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "CR12 family": { deck: "4fb5c11c76a1291d0182f3db7cd6f7bfab373d83772b787b94bf4e2d3b1a91a8", book: "72dc5e9f2d26afa4884fae1a33867fa698d20beecf549163efe7ba380a5a2b70", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 client:cl_c8532b731408": { deck: "e3ad31504f662e92b836fa79a1973131016c25ded8020ab0c570a5fada441dc2", book: "20fa84097cf675359594982fc2cb4d7328e11f55196f19243558febf4a6a362d", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "d9909a2737065609fa467173ec1799cd53f0fad5c67370a61c9dca3e5747d48d", book: "e2f8e2831cf096751952a2f1ba39a6bbe5020d7145c9b5770892bd00a930ff01", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "N6 family": { deck: "afd710a14382656187e471e0e7c57c3894181c4c708b6ed71c40ba42ef229cde", book: "91dd7bee39587e43567675cac7f41f3a4e09c1be4da607f4602bb5d9f0184ffe", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_c8532b731408": { deck: "ea034ddfe85235c36f40e8cbcc474b4d19b925645ebc41e7a1088523e42a6614", book: "3acbd4952650d5caf35dcf538a8093e5b1f3effda6f2f2ab79ac38c001df9f83", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_033a95d46079": { deck: "e0182bca485a6e6e696efaad8dd894bd0facee9b40dc10dccf74772e19694a0d", book: "ab017bfd28d6c2a8a5ca3fc8bff6bd2927a97e53885a92b1ac69bf2c28d7f27c", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 advisor:ds_e7fb841f7877": { deck: "b77b61e5912182c99b5d241fb991f6cf57a5311cf0448a4d13f40e07145dc70c", book: "cdbbcfcef947cc481aec2765cad92e380f718aef916d0194bc888b71ba86c1a6", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N7 family": { deck: "3bb2b358948ed2393bded5691e6603b3692a11862f4285a8dde9d320c6057ae8", book: "1810b8dfb134d2be89ee061d9ccbd9a74579eb61b81993db549150afd154b741", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 client:cl_c8532b731408": { deck: "b8971215d4b8983d77d08f42928379968b0be203ef497b33947a911a9fe1c77c", book: "c92d6e433ffc584db6d251d78d92abe449ca532a14036c4a43b8f8cd43a05381", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 advisor:ds_e7fb841f7877": { deck: "f81f8f196d2dfe16b1f0d9776d71670be9d509386d6b7b302a20725550688264", book: "4b83bccfdf2474192ac3816a4caf89b2bfdcd4d56a554349ef323a4ea3a2c631", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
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
// CR-0038 (W-262, the client-ready deck, batch 4): re-pinned from the printed values. The decks move by the slides C-08 to C-11, C-15 to
// C-18 and the footnote of C-45, the workbooks by the Audit Log line that carries the deck's size and digest. Compared slide by slide with
// CR-0035's head c980388a on the four deck books: every other slide is equal; no section 4 (vm) digest moves.
// Round 2 of CR-0038 moves them again by the wording of C-08, C-15, C-16, C-17 and C-45 alone; no figure moves.
// Re-pinned again at the merge of CR-0037 (main 9a90ecfa): the decks carry both batches; no other cause.
// CR-0039 (W-263, batch 5, the table slides): re-pinned from the printed values. The decks move by the slides C-12, C-19 to C-25 and C-45
// only; every other slide of the 20 deck-scan families equals main's (c8d10f40), compared slide by slide. The two-families workbooks
// move only by the Audit Log line on the deck (its bytes and SHA-256), compared cell by cell. No section 4 (vm) digest moves.
// CR-0039, merge of main 9a90ecfa (CR-0037): re-pinned from the printed values; on the 20 deck-scan families every slide of the table types
// is as before the merge (C-45's share has two decimals, C-21's title follows CR-0037 with one client) and every other slide is main's, compared slide by slide.
// CR-0039, merge of main feb5b168 (CR-0038): re-pinned from the printed values; the decks carry both batches: the table slides as before
// the merge but for C-45's sentences on its pairs and its matrix, every other slide main's, compared slide by slide.
// D315: re-pinned again, C-45's footnote alone.
// CR-0042 (W-265, layout faults seen in PowerPoint): re-pinned from the printed values. The decks move by the slides C-08 to C-11 and C-15
// to C-18 (layout and words) and, where every slide is ticked, by the second title page C-02, now in no deck; the workbooks by the Audit
// Log line that carries the deck's size, digest and slides. Compared part by part with main feb5b168 on the deck-scan families and the
// two-families fixture: every other slide is equal once its number is set aside; no figure and no section 4 (vm) digest moves.
// Round 2 of CR-0042 moves them again by the footnote of C-11 and the colours of C-16's chart alone (compared part by part with round 1).
// CR-0042, merge of main 2a0e2939 (CR-0036, CR-0039): re-pinned from the printed values; every slide but C-08 to C-11 and C-15 to C-18 is main's,
// compared part by part on the deck-scan families; the figures are main's and no section 4 (vm) digest moves.
// CR-0047 (W-271, the deck's follow-ups): re-pinned from the printed values. Compared slide by slide with main 2afa1139 on the 20 deck-scan
// families: 5 of 449 slides move, by their words alone: "On the return since purchase (XIRR)" on the Review Snapshot of F11,
// family-a-all-classes and family-a-fifty, and the benchmark and the periods named in the Observations of F08 and F15.
// No figure changes value.
// Round 2: one slide moves again, by one word: "No active equity fund ..." on the Observations of F08.
// CR-0048 (W-273, the look of C-46 to C-49): re-pinned from the printed values. Compared part by part with main f78edef7 on the 20 deck-scan
// families: 5 of 449 slides move, C-46 of F08 and F09 and C-48 and C-49 (two pages) of family-a-fifty, each with its new native chart; every
// other part of these three decks and the other 17 decks are main's, byte for byte. No table figure changes value.
// CR-0049 (W-274, the text pages use their page): re-pinned from the printed values at the merge with CR-0048. Compared part
// by part with that head on the 20 deck-scan families and the two-families fixture: 119 of 505 slides move (C-07, C-13, C-17 to C-20, C-22, C-45), all
// with the same text, and no other part; each workbook moves by one cell, the Audit Log line that carries the deck's size and digest. No section 4 (vm)
// digest moves.
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "f1e50bc9172a175531f62c1aceacb3bad177213c2dda3329a072d3899407cb0f",
  "F02-only-pms": "42f542e6419aee1c6642e368a156aa0dbf7f6e365e9d3c2e3fee690dc9311db4",
  "F03-only-shares": "e94b53630280c2538b1ec92bb0f04be4b76d19f04422e4072699c43f495c1c53",
  "F04-one-holding": "c1005b01a42f4746d5d66fe6ae6cee62a72da8fc3fd024c852894108d548036e",
  "F05-two-matched-overlap": "3edb6783310341170c8f55c8b5b7be7d79c61f60674cb21e6845bf4ec552dbf6",
  "F06-no-benchmark": "68d6a257baa3221e580403f081e55a2452675effe1aaf0a616ecd8658b0d0909",
  "F07-stale-monitors": "e9e4052ba65562e05522d9c381b2345fa8fa516e4a04c78f0ce9d41da098f1c1",
  "F08-refused-monitor": "06ae26af386761da3c077a368159914b698a9eaccc55a115e70159cbcd248f63",
  "F09-no-monitors": "4bb6d0ea6adc0bae029150572986c841c7fb2161c4b0a2cf845db42ed637b5af",
  // CR-0040: re-pinned from the printed values; the causes are listed in two-plans-no-direct-unchanged.test.ts
  "F10-aif-mf-house-cap": "a0bacd56dc6e23575d5155b6e2dd7df0d9d15e9abbc0dc71c30e15478331233b",
  "F11-synthetic-book-pack-scope": "8cb4bc5fe33b1d8e4d25ec1ae9ae37a729b94d3b5ff91a698b888196b3003b7b",
  "F12-two-families-zulu": "a3f46c6fdf952bad25dc8499e71f4372bf7142bbcca5be5738f62cd3e8bcfc61",
  "F13-debt-only-invented": "38ce0ac2576c771eab8a2face31df015a469316566a5e6ea1c10f6b4d67dab09",
  // CR-0044: F14 alone moves; the cause is listed in two-plans-no-direct-unchanged.test.ts
  "F14-gold-and-cash": "3ba381c1dc06138025c0d6e32cfc97310384d59ce16968aba00135a2bc1af576",
  "F15-perf06-shares-missing": "9323cbbf37f8aa0859ae78ffba78f00c1d6b51d6541cda845a4d59182957daa2",
  "F16-shares-partial-lookthrough": "d1511cb187d43b3a51759b8faab7789f94147f4204a6bc229aaf110ff142f26d",
  "F17-shares-three-sectors": "74d2fa9d95d8b3e2aad59e1ce51381996941a9daade185748cec576fd2b73f47",
  "F18-low-coverage-many-houses": "928fa030968151e3a3f0d3561dc366a66bb9ee121b704732cb93ac18cfe638b1",
  // CR-0040, review round 4: Treasury Bills are in the issuer table of this deck's DEBT ANALYTICS slide again (KI-577), every other slide equal
  "family-a-all-classes": "92c2d72349f04fcc93c04ab619dd36e1a3739a05e8553c78ab2d5afe43f6ef40",
  "family-a-fifty": "727c6888f2a243f6e8390b7c38e98aab1d5a9f1ff83328c3bac94e7d88e0bb7b",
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
