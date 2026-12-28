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
  "S3 family": { errors: 0, deck: "8274e74655f2c7eabbf95b217adc4ea3a73ffd1eefc4d67840a7bd7c8886bd92", book: "ed735b439bc1ddadb880a111807f9e13710b002ea8f673aa4f66951b07ac41eb", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "ecc572f1c29c13905f29e35d9cd886b2e556833d97316bd97e8c5a8a0fac6ea9", book: "5968e88af17f4ef6f699df2d4e43db505c4fbaceeccbf178f4a6661166341756", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "d2afe8ccd41814806c5bcc6b39f875eb38bc9231b43dc487cb275317fc7bca37", book: "139df5748f48ef48f7035160afd4cd6c695fb152fca652deaf948a4de95c1ef7", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "B16 family": { errors: 0, deck: "a9c1449ba72e568760e4f03018ecb02848bc5767b9ed922c2d294c5a19281b4b", book: "a2439bf664baa46c597e7796520562498c1094eaa7915d4e046e546265411b8b", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "88834d0daaf9d80198bb898749810a4c04aa0cc69a409783cc82a25b9770ee36", book: "21b18a2e01f7c6cac673609348b3dd2dc328a72879038715af0035d49a2ffad7", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "63ed5a1703961e5cb8299dd1cf8daade8ac197a1ae9b84dc740e0fcd47345f2f", book: "fb3e3492c5616476f5a8533bd07636ace3170a94d25b22eb22ea4cb3f5bfbe3f", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B18 family": { errors: 0, deck: "58d6ffb44043412549a088f059a0b6a31135f6b8d5420e1eb883b50a9f5c6d77", book: "76f71c80a93cbd4ea7deae602a979dae5ae0eabe020f48790cd68d813f0a32a1", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "eda288d7b1e45c3638d785a27942b1213907f1288c1b0902e197a7e150ed5880", book: "53842b32b0e42236dcbdf910852ae7ddce8a7aefd28efa7b3c0e206940e013ee", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "f11fbc08f6b2b6c6c3bf1555393154440edd94df2642815e4a59973436553cde", book: "95b1f8da8dcad622648e174d51e33c694a6dc5616657203dbe68eacceb4483ee", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "P001 family": { errors: 0, deck: "274384a12b6310fbf335c1ecbb7ba579e5d592ae437823785d94d6ca370fe76d", book: "f95a5492d82da9d6492fd79e99d86bef9c68bb628a9f8d5b49e2b443602339d5", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "507dc41fb0b2a03c27e2aab3c813f978535e8abb9924734153be5835f15a7e10", book: "3731dde2e36572a4ae1f86df39a67f8d882138edf7ee837c4f8082e3a405af68", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "0cbe3c72de5a5bfdf299f04044fd53439cd88f7b0ae35aaf3d49329a557769a1", book: "32bb86d3290f23106810ff83085568b4406c99c23eb422d12983e6cb83d92bc2", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "M001 family": { errors: 0, deck: "8274e74655f2c7eabbf95b217adc4ea3a73ffd1eefc4d67840a7bd7c8886bd92", book: "566f6d0a0bb9e6890295da36ce7966183f74596e02e9701f74d76abc0bef97eb", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "ecc572f1c29c13905f29e35d9cd886b2e556833d97316bd97e8c5a8a0fac6ea9", book: "001943725ea54f992678a624992f2b8df74010a3d92c3863bb6f86efab73f0be", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "d2afe8ccd41814806c5bcc6b39f875eb38bc9231b43dc487cb275317fc7bca37", book: "17d6418375b2260f2ba0f90bc791cec0ce653076fbf95bd89da7116a24022b95", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "HR1 family": { errors: 0, deck: "6b4f452a6dae11326759e7909be5fe4354afda24bef69699e09d540ac6f90807", book: "7d6dca83045d177a4dfa44f6267d1c68be0a8d19e4be737998c698e9abbfa49c", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "d6c0e9bd470d6146a5f47104fb830782412f462bd002c3ca27851008b75b5419", book: "2c1820efc6846b4fd2583f3e60647f9890b74d5b235ff97f3a1c9bdc9c35ce06", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "eb1097bcfc2c96bee0f2d53d6b0a62501550a417fd95416cc137aee1d05b3e44", book: "410c85b9b4c60b960363d0c9b179b292570333599b905471d653a678093e426c", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "8bbfe63c624111668accc8efc73bf0a801696220073016a383889ef61500fb98", book: "b66b2f5e8dc2edfbf69f9ebbe48f110cf29560102e7561762b40d25bc8e53bfb", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "bb20b9660079608ed7bee9df6877e9792c61cbdca9551ae13577d5128047dd6a", book: "cfc52506b6096e7ec656eb21a66e86a29a92e9e0a1740205e7e7a79c37312a48", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR2 family": { errors: 0, deck: "2a05836b27fae365e420d6d25e281b730459c908a835c7bff28348aadd959981", book: "6a322a45d1b06ef1c6cec79ddf76b3d514b0ebd8f0072df1e8fca274f84ea25f", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "f2d84b11726241016410515cd1cf25d023e0cb60f056c0ecf4fb10b1d6822faf", book: "ec9aad814745096175f2f675a1530607bd06aba96390a023ad8d7c05049edda7", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "85a321ea47131f88cf5ba2f91e48e479c97764d275a4fec8e3f92951aebf07ce", book: "08c547f54990e0af8128b8dce337e8caba967da24e8c19cea085a7739fc6b85a", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "567bfc5e6504a118729cf44c0e8f75fef132d54d238c5c8cf745491476556d16", book: "b72f3e9e4505423428a58b867cccab89b5e5a92471ada701d447f31e53d76f75", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "54f77884283432cc9e451e1ca43a863b3bb58b9f1933b0a35ddfa08893f704c6", book: "071f04f3264a3af46dc8a1a5c45c181f944568fda5efb99b0f5c7814e4ebfc93", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR3 family": { errors: 0, deck: "8576f84aeb149d1ec63ba462c3d92f7b98bd8eb480bb09851887d8c76539b656", book: "1781772425290666498b4d66bd3fe0a8ed39872f5ee7c277b5380aa7e2aa9487", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "ac08028430cb2ffe94c213d3bece2b14b2e03b1fbb0ac46798c4ecb73f8d6184", book: "355fda7f7f33886a5bb59d67326f5b651fac6a84c0b6d7f7778b0371dd292032", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "45980598ecf3b8b51855c6153ce330a705770aefadcbbbc592f5ec3ea825c9c0", book: "36dc13a293a77dc0c03aeab99fabf052aab311599b9d18eac0eb485aa1eed609", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "deec3b02651b53a83e3deff4e22dc498867b296b2ed4de491b32f2e26a33be3a", book: "32bf1e1417c358732e0d1bc517f968470d8004db02bc6f83ddebe59a87478893", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "b19536fec3dd8126db6f39a33e27e7f11ca31a4bc076610b684d6a7d8abdbd57", book: "2e0eb7fab41a2eafa9e30b819acb11ca69ffe57ff816c81890164e97c6f33846", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR4 family": { errors: 0, deck: "33063e77d5183d822cda1b930253b2a12aa6d2f341d309b96ddf05cc4a521665", book: "31de5aa307b239e5c08a089cab3b1f9435d2b4fdf27842ed0a3bcf68f7e13c41", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "eefc4732631f685fde43822faaa556931c0b98913efa2ceff31c5fd583f655f3", book: "1d5ea8342b78fe3b493e11ce951554a9271f952b45b188d248eb850aa1ffeb5a", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "54e0b4e48cecc7bb8c90980b83644e6cb2a954b7aa1dc98f4fafb4bac273f115", book: "aead0838121f184e22cfe0f1818d1d15aa584b3be545a27c2832c36599d1f80b", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "50b8b66ea9eec9a95163cf79844c23cce89244c56209396ab47afae147f7e970", book: "b19d2f0a55d8b39575b0941abb25a9437c91703a4c541c70b25afcc320c3854b", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "ec0a5ada20807fb40fe9f20df048dabfba40fce357e124e89e7dbb4bc0480fc0", book: "c9b394c340ff1d2b9d3ddab6c3130e37c92d62bd507320177bf4021b0fe66bce", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HL1 family": { errors: 0, deck: "3dc258b1d1afab918edbcc3ae9e8ccb519effd3f80d1a7e0aeb36f763c33c26f", book: "df4d705b7bdc57f2207b48d995c1a7e4bf2830bc34b64b25454c47e29175960e", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "d6c0e9bd470d6146a5f47104fb830782412f462bd002c3ca27851008b75b5419", book: "05a9701f1e7e0bc08b7a2746811fac1ef475402600b262b7a80f28aed1b4f1d0", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "eb1097bcfc2c96bee0f2d53d6b0a62501550a417fd95416cc137aee1d05b3e44", book: "3e93ef028c41f5163932d792c4a45ca0be3c42031eca63402ff439e7c3fd2539", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "8bbfe63c624111668accc8efc73bf0a801696220073016a383889ef61500fb98", book: "338143ceb7804cca776da3d939176040bec5206a57296badbee216f1799d76cc", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "bb20b9660079608ed7bee9df6877e9792c61cbdca9551ae13577d5128047dd6a", book: "48cbc5226d934ffd0bef159fd9041b7af2fb87c1214340ca4c2a590a80b39777", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL2 family": { errors: 0, deck: "61d9c9db770a9e16b233d20d8d6ab86d02ba3090d857e02a218b75b124b239d2", book: "8f756b26975245c79609b39c9039834e88177f380fef6bf4b1f378e3758ee43f", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "f2d84b11726241016410515cd1cf25d023e0cb60f056c0ecf4fb10b1d6822faf", book: "167f4fa521e49cb10abf78a450863131de745ac289d4b93a2884b3a51fe3a3a7", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "85a321ea47131f88cf5ba2f91e48e479c97764d275a4fec8e3f92951aebf07ce", book: "267985294a868c825d8e8a100ee70af37039b35e09ebd373eaad75d9c5bdb32f", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "567bfc5e6504a118729cf44c0e8f75fef132d54d238c5c8cf745491476556d16", book: "3abc983d7b320fceda6e3ce073e208e07f99b2f4f9fe7524e37038924bbff8d7", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "54f77884283432cc9e451e1ca43a863b3bb58b9f1933b0a35ddfa08893f704c6", book: "61a159d60bc20cdc99213f23e77ed87c72ad236ed1d3d3915233cdd6ef600ccc", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL3 family": { errors: 0, deck: "16242296d928890cfca07bca18df6d86df065968edcf78e9d52945342d1f2613", book: "f65a222d4bf7373c8dafb4f89fa3a1f01be472491f0a18f0753237c06be66add", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "5c0f2d3c85612ff915a438182127522103a0265e0d144cf73e5b777758d7c181", book: "fc8da5de60778c49b1d7ef354807dea6daac633cc40db8a5419804a710431872", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "fd491bb93a50eca65c69adc90a1ed384ada8db1edef860bd0efbbaa1003e060b", book: "476d4291be9aa9f6af47892edb29ef874a70d49b2b0ad3563644e95044beb0c5", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "c59157615b26ac0665caf2250a085dd559247dc2e2c1afe55ae1a39007e94a21", book: "cdc10ac20ffdbbf2097b68e88d2aea127f424630e4846dff8451662f56f167a0", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "aecd7ad8703e14a39b44b45a18af16398574dd9a5687d484f771645dd907c80e", book: "9734892c6fee4856436c65c6e774c80bf572e9dd5494087bc2317bcbcd175e61", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL4 family": { errors: 0, deck: "ad1da9071d9dfb6b8520d8dd8c95549c8f6e5cb6ce5f002cc2d152fd38038be5", book: "5850bace63fbd80ea146ab1a869a45eca5991d7c03a889284690e5ca53f6337b", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "eefc4732631f685fde43822faaa556931c0b98913efa2ceff31c5fd583f655f3", book: "9cd37a3c961c0205143243abe0efc38147c2bf42847d97fdd23bd1d440164f0d", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "54e0b4e48cecc7bb8c90980b83644e6cb2a954b7aa1dc98f4fafb4bac273f115", book: "ca4c1ca0bcfa9a5d6b1f0ac580c4be9234a286937fd9a57962018cf6fda5f29d", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "50b8b66ea9eec9a95163cf79844c23cce89244c56209396ab47afae147f7e970", book: "06917c1112664c58306711091b3779859b5379d92fe2d499d0a3c84f350f725f", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "ec0a5ada20807fb40fe9f20df048dabfba40fce357e124e89e7dbb4bc0480fc0", book: "f58d3a1cc9a59940ec9e06bbc69a9a288e675416c18e2696f48f1a07fc120fd8", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HC1 family": { errors: 0, deck: "5c70a5b1ac59e588d1f19d4d54ee68d0af269f861eca4872b1e73be2bf3abdae", book: "cc69c177ff2c0f4cb47078fb178f86303600ab0a489343ba03ed9f3443124d4e", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "ce1af9116277b9579ac5861c8dcd08537c5c6313dad763603f4badc452c9708e", book: "c869320cb1a83fb6536de4e41b1a0e8180d0fa31f0e9d610841f2c92f03de2fa", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "0bd661e2bb7ccc626e77bc59f4f785f378d32fa1cf181b6d2e40cecc89e0ad7a", book: "41ce6cf2bc535bd72a86acb3f29ecb51cca4d17acf7c96f624f5bd8c92008ad9", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "3077f79608d81538fb0e9f1d2b128ddd3b76a4d586d339433bb1fb8df06d32d2", book: "ae00a6fdf24e6a33e3fcfbb5cca901e8c1e44c3f07525d93668b606896d57b42", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "60e49ea27bf55c9557eb9b7869b1433142d9b35958dc562e809d29c75e8d248d", book: "3780e5a9b9bc3bfddd5630387c8fe77f883777d92bdc9025d6489f10495bb5ab", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC2 family": { errors: 0, deck: "1c0f8739d97930727d13fb64cca231796ccd9e33b962f5e95edcdd2b0d25cf72", book: "a5921a2e88f82d63b80e2eaf043d6f15efdf913c280d33bd88e7b87904630e4b", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "75b30c17ea332e44951ed46ef0b88d185bfa7fa7557d9efeb5932fc624fdf916", book: "cb3abbfdefca401c1b180ac32754a0330f19169b72be2bcf48130d0fc602501b", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "669491654c32ed3209d710e20a4cc404f672d02650a5c9734b88cc56cfe02f0c", book: "18bc5ecd0e32abc18f7bcb0659391ddab820b189fe003cfd3b661f55d8629e07", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "4f7a967dbbc18ec4bd956eeba872d750ed4393594b3095d3cf72fe0f4125fac7", book: "5a7c3e72ea2db263d630e548b8dc1621d91598126c5d990c58f5d0b279e12887", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "058335ccb0fc2c1e2a5da3675964c5a4b7af4706cbe0926ca2b385be379cb9e9", book: "2253892c9d1c39b224285d9bad1a2eaa40ca98f40a3b5073861623a3be490b61", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC3 family": { errors: 0, deck: "e4f85afa26038b16535b66994cd68a8917972e40784de5911243d8944bbfbfb6", book: "7928730084cc2c910bcbd6b2dfe3e44142cb3dcb9c04312446f3aeee53ae1e30", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "c1919e5c37654bf33fa8d54d1b176ec9a3cf863ee1d4bfe479967f978bed46f4", book: "4bae1ba309324149733cae4476f8ef2bca6e84451bf5a7ebe2d6c2edf29e2e82", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "502d758c0a3c48907c383b303deeb40d6f89d20dc6895d06184db22c1442257c", book: "e9d43db30bd55ac3d6efa4eaa83b5ee6e487c9649791d4ec6c3cc3bacb4a61f1", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "d07edec9516be718d8b657b8bf1c904968b603b4b462f649dc88cafe6ff55707", book: "13636f38737ac561015a89b90d6aee17d1e722654d3cdd2b861da4bd25f2fa38", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "9fa579290fafabd5f074e8cfe40537d4249e2877bd327df9e8283ead82dcfde4", book: "e014c4707a4bcf72f19c01884a9eeead3abc21e4df00db16459c6a9dc968f596", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC4 family": { errors: 0, deck: "abd3710e7bd0f9928561e4936755a340c386d75b750a5e49d2405840a7922166", book: "27b7e72147292a72eb116299409e2c436b77afe84f96b5002ad34d6d7d617535", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "d952676990b569d0f31c6d42129c407b4f1645e458ee514eed65ae2a5d119078", book: "ec41ab3e1ae1609bd498b29f4614a059455bbee605ca9f89b8d9418cdf0cd327", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "0d1605ef80a0fcfe70225f3eff20bee68efd15ed7583e03f2095dd472ecd8823", book: "c811a845ce5b51b69dcfb4841811331f971de6c0b490915a26a97cf938c4e2a9", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "479c415705ae60d79d54e9a9419be845d4259b389e35db3e59aa1e8f6a54d8e0", book: "98ee1be840d33d1ecede5cd140c317d5e28899af0b1ea2eb39a0b3d8d79742fc", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8d384a5f8d5c49bf7e18318c64e969f9ee48a5d51cae990e4dc98aaf6c545c0f", book: "d934d08f9921cb74d07df4e96700d9c296fff15b5163942a2b024cb1ceebdcd8", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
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
  "Zp family": { deck: "ba0fcd39e3c8b880e5c26e61a1ae35f15a65cdc3272cece3919449fc95f446a7", book: "c9efb8db3081e36f0bfcf92e271a02845a8cfe1d5d56a6cf60e010e623431426", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp client:cl_c8532b731408": { deck: "aae35e769ff781e8be36292af412815bc57831029e5bcd42de857d5bc54a2424", book: "fc0a3c024a9f9b9936a3f387fa06bec68a9ace9b66988551eca49067678a496e", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp advisor:ds_e7fb841f7877": { deck: "5dad02df7430d9bce996dd05db8c14f295817e19bc53086e56fd2babe4da304e", book: "c133087fe7734a863a64f9dde09c5622e76c59524718f89e788b1a76426f5d37", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zm family": { deck: "8274e74655f2c7eabbf95b217adc4ea3a73ffd1eefc4d67840a7bd7c8886bd92", book: "e50d6825e09295bc2587513a593feb69a89de226bd2fa99c41317ad98b5150a0", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm client:cl_c8532b731408": { deck: "ecc572f1c29c13905f29e35d9cd886b2e556833d97316bd97e8c5a8a0fac6ea9", book: "b56b95f54a93bffb92113fb51b701080dad485deffc61df9bee51648ed383fbe", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm advisor:ds_e7fb841f7877": { deck: "d2afe8ccd41814806c5bcc6b39f875eb38bc9231b43dc487cb275317fc7bca37", book: "9fc8dc9c53bda2d88167039b2363c53213dfbd1b0aadf2aac6e43d80155801e2", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Z1r family": { deck: "edf442f1c0ae3c8ff0eac8f8f42bdbdbb7c16969c3aaaf2afd6952bab8eaf854", book: "4978f90089223ea128bc674b6836b39c4c40089739ae2cf38ac1bbc0e8debe02", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r client:cl_c8532b731408": { deck: "12af59d4a9a546b077fcd9de256d1b76b1b66d0d1741a593034f083e53a03f27", book: "d6159a78d3340fece604c2de7362295e79439d7b05d2bdd8169a57d089dff5d6", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "120babe16afa366eeb7e350f351ccaa9fa4a9389f4b02eef0c79295a96346bd3", book: "f9293dd11572408e324f08ae1af26a33150499f5e14d2509d96c36bd5351a469", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "T3 family": { deck: "680daec1755040e205a0da97b8713881af25e641fb6720bc1b349ce49c3d5c07", book: "94ed7f0b75abf82dc312c4437ea98195bdd682d840cdc10759473b0eec78a5ba", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 client:cl_c8532b731408": { deck: "d6e331e9c4dbda890d1344540211c41c62be5aee73397d7e02ab03871ff21722", book: "4dabffd3ead934f651a1d8c43c2af2e7cf179a26bccaa1750541239ff172b2c9", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 advisor:ds_e7fb841f7877": { deck: "6eff9137b15e5405cf9e832a2a33027482c3e74addd657063c38b3c7ebdd3ed2", book: "1c6b2c880e12c7ddb0cb0b4dbc99af3c6e9549c048223d86b578c989b754336a", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "CR12 family": { deck: "6d6e92faad41c012fe51d07b61fe4476f292becd26ab4273c5d5fba92996bc39", book: "e322c5e2d0cf17396714324e951a8d0d04e21cb0fa68402c76e557cf523b015f", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 client:cl_c8532b731408": { deck: "253928cc64c4af43c5588ead162a1540af4eacae743d0b34c39f9ca23f679397", book: "b87fd58c2c7772c3260cd578899ab6c1d76116106e6f09c66bac5b6c46bbb64e", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "2b47694bbdca20be2b10a0c15204ae0b90fcdc8ed23ab52ac4f457ad50c41c37", book: "33d33b0d7b79bb12870b90490dfbdc13b6922374773b60379916ba135e113adc", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "N6 family": { deck: "682a89046777a774509c0c3520da5bd9b16b46f07742d1614cf9540aae478a03", book: "cc06a94999b1939e0a69404f693fc0fac3d0f7f3675fc2522d0af7c2e4268001", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_c8532b731408": { deck: "ebc1d5b5d43f1b55819300720bb522784a098abfdcc362bc5730b62336f7f9bc", book: "76cef5f2fc8104ca245146f879cf22360d4c8dda02db0df4eee186ae37ca28e9", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_033a95d46079": { deck: "3f0285336212c0b98e54e6d7639ad6ccae7f88fb071c04a0d45140d29d3e60f5", book: "2b5e31fa8dc468a2c231cd5322719c9e93fa53d7c03ece13c672ee32f51f98da", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 advisor:ds_e7fb841f7877": { deck: "d2afe8ccd41814806c5bcc6b39f875eb38bc9231b43dc487cb275317fc7bca37", book: "07aacbbbc139a9c7971b1e5a2b61e039c6c0afd972f06a41db48e3368d781b63", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N7 family": { deck: "9f5d0cee1b2076e86de0c0f82244802e88dc881ed956a0aeb224735287639f38", book: "5ed760247f671a8c7dbcc058abe0c1727b50bd778818289b87f2b268b585e22f", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 client:cl_c8532b731408": { deck: "330a2e720f6fcd4f21c4b09bd5d9ec1aeeb790b274f41d2876e8c379d503801f", book: "e49e23b4446740cc762cd7f2c4f2088fa623795834f50e335dca7f4553480e37", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 advisor:ds_e7fb841f7877": { deck: "eb41c231f7a322e24a528f34b67bcbb37dbf0b20e09f17804549fc5c00f005f4", book: "bd20b4904c2ee47e29cb9ecaeda525bb80d9454e2bbe2ead35b332d82261b584", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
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
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "d721d942e2664bbe33ff8c6106a7dfb7d3137fef96dae02bb77802983657ad49",
  "F02-only-pms": "4f595bcfb4bd98ab8a22db677ca298262ffff766aafb4d9915e5d4b460dfdd13",
  "F03-only-shares": "85a1fb099f2caecc46cedde4d0f7d6d38886f1cb2b2f3eea0ce7c83597765fa7",
  "F04-one-holding": "39140c60e6a764706ec92adac54b991b36315b3fa9d1ce4afd85348a9f31f819",
  "F05-two-matched-overlap": "7ec61e2bbc69d4116e10968416dcfb02fb9e9c85e051475ff35a4353e9fd5cc9",
  "F06-no-benchmark": "dfef4adf3d641f2a94d19e449b171852da751c55aa338e7e055e8fa21f319e6b",
  "F07-stale-monitors": "37da9830b9f7b5c4cc76c1896871b584e8ddc33b765de1f75fbc95967bc8f059",
  "F08-refused-monitor": "17316325ed16df62bff8a0aac43199a79bf331bb60f24990f01e218999e48e46",
  "F09-no-monitors": "2c5b1fff22cf6d17b2135cdcadcd36618ff201f28d0220635336b024c40ed719",
  // CR-0040: re-pinned from the printed values; the causes are listed in two-plans-no-direct-unchanged.test.ts
  "F10-aif-mf-house-cap": "94c78f5fda7f6659549906821f718cea1425061dc477a5037b8794070f0dcbae",
  "F11-synthetic-book-pack-scope": "af4a638435924cbe134c93342b1c98132fd06c46b7f89ddd9d7e3db3d03f8a8d",
  "F12-two-families-zulu": "39c0025a05e31b682c2b6436c3233a767f3b87102d664d10e3c52c7d97ad5648",
  "F13-debt-only-invented": "41c505b8f3d25de6a3ef3eba393116e777650399c4d2714b5f7e907e69e02f5a",
  // CR-0044: F14 alone moves; the cause is listed in two-plans-no-direct-unchanged.test.ts
  "F14-gold-and-cash": "61cfefd90bae08f920d796feeb1d31ae96e065505aaf75c32d7d381c16380bae",
  "F15-perf06-shares-missing": "0d47dd9f9acc28eb7a37f4b53ff021d6b6531a507f45cc40665737b9d45d1a2c",
  "F16-shares-partial-lookthrough": "e5ad3d42940c8fdfc24d7174aca2a9de9b492819f114bc92857ce681297f152e",
  "F17-shares-three-sectors": "96d3105452432cc6d5e76c252e9021a33af34fa150d3b1ba2b8bf81b977453cd",
  "F18-low-coverage-many-houses": "d5a2aac8550bfb42909fa518093cb6c214bd67e806fc36ca4e0aff79a2df7014",
  // CR-0040, review round 4: Treasury Bills are in the issuer table of this deck's DEBT ANALYTICS slide again (KI-577), every other slide equal
  "family-a-all-classes": "a2d2814fa8336444545ef1c8a9b8761c8cff9a8903a6cd15a877929e3966f7d5",
  "family-a-fifty": "3ee4f0ea9054788d92154d26ff2b4611a986a0e9b88e4da14b4ef61ea9fdc9c9",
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
