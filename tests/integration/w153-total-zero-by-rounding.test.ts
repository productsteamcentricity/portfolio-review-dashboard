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
/** CR-0039 added ReturnsScopeVM.notRankedText and laggardsNotRankedText, the slide's sentences, to the view-model; the digests are of what was there before it. */
const withoutNotRanked = (k: string, v: unknown): unknown => (k === 'notRankedText' || k === 'laggardsNotRankedText' ? undefined : v);
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "1897b1cc7108e1c810cd1eaba72927be25e837674c8631525a75b6b356db9e2b", book: "0f5ef5d40138ec69b285f02a065375df9723896dff9c515f2e0190ed1c9b2e3a", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "d052d11b3dfc396973c8d0a2b5380ca195e377f51fb7597e1c7ff078dc999b88", book: "c106969d0419419ed7f16e0698f1bc76f7b798b50489c172d7ba9a9af2b8ddfc", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "6869e2ee40b406fb70f9415c7e0e7dfc4387316f9e4c0b0269a4c8040480156a", book: "7a934fc102b8dd8524f2b249465f13185fbe99b653a90a036f44368a0cc38e10", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "B16 family": { errors: 0, deck: "0f6ed700cc3880a99efc2066519901590ddeb03009c90c1fddfb309f4aea99a0", book: "5d24d4b51f9ebff5fb49cfda0b6bbb75e5c3ec980afcafc5f2ed1b7e5cae6aeb", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "5f555ae8499e1de3c9501d0f83f2d00ae3729e8d46fd1e39a51b248ea52ab6f4", book: "8cdb72822904ea4482f6247fd543a80f35b93ba2f67ff388a3420e9732f438a0", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "7d84eb7b80f8eb52fc29b500f1cb6123ca4f4d7c33155dc3712c2b76374ed7eb", book: "d8bdf836fe4579dfa88740f7c3c9fbbb40217f98a083516afcfaf891bef2dcaa", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B18 family": { errors: 0, deck: "8838e01d5e392d90ef3c4a6044d6c66c0c38dad61aee61fd46464f69d58090e3", book: "800f45ad657233f32480422a94c8a178d81c677b36f074cd8d850c71f992ff7f", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "cd5d536c7c14f3983f52dcd9fbea423b65c2f21af2e7f93cde9b12adfb5f1508", book: "3f273a4e75768798d7a11efe2ba91c210ba9b020361aab06b9b6df373736ebdc", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "79bbee8aa98ccd2da26090e1bd8fcbba34626726c1f7bbee32c91718e2b74fe2", book: "e00d7af97f0b5d10028b9a9865982879c7d616cac70ee64008caabc858f9ad1d", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "P001 family": { errors: 0, deck: "ba112682c4a6a23397aed34011018aa5e2e4d5dd3ac25d3bf38c993a42e287b0", book: "9d2f460b8680087d8ab1fb6f70097be1032a7b898fe1a13cb3a705996b0c3251", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "36e5c7e1975d4cd79a9ed3b54d673ced37e81c8ef958410f09290c8030ad591a", book: "a82c8eb2cb70d3a68c3fba4bf5500ae3c33a55ee5b495a512c1d88dc9bf3d670", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "4dc89fbf5e143c2999ff19000baca8f479952050e72a181576bedac97d23087c", book: "4c121d237598b1fa048bc71402cb2da0260dc200b01997501cc583efb8c5707b", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "M001 family": { errors: 0, deck: "1897b1cc7108e1c810cd1eaba72927be25e837674c8631525a75b6b356db9e2b", book: "edff0ce9e706274caf3825eee2bd1f7133f61406e679614e18bdf5c25e459ee7", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "d052d11b3dfc396973c8d0a2b5380ca195e377f51fb7597e1c7ff078dc999b88", book: "014ec1c8580f7b23a96869bd0601394df9ef114a1bc6ef92ac74552d920530a3", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "6869e2ee40b406fb70f9415c7e0e7dfc4387316f9e4c0b0269a4c8040480156a", book: "df14246937047db709fe08306126a87504ac7de25a73407fc5b45bc761918c1b", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "HR1 family": { errors: 0, deck: "9a2a821d3ec65c5415f60190832f446edbe3878438648faa413fa03c89cc61e6", book: "f772324a73e42e06cf2fb6b6d12418052f897cb9c3fe3c0aa40fc642f43ea7ae", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "f6874a95fa3df98eeaba826ecd560f8aa17cdf47dd01e69c210656099a41686d", book: "ec7accd8b6109c327d30a1e82292391bd4f6b1cb88be26b4bee8c7ddca5423db", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "857cbe04957c5da25305387d32f1324bff670b74238c1fe814b7e89400c9da8b", book: "fb358373a4527c7662316b93379577b2db2ac64776da7ed1cb739c356fc0e879", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "8f72684c794775586d8f0646893b229058046073ffe4ebb837db75abd596da64", book: "92d7e9672f22c23a995820d24488a731629e2ca5e69f0104f0e6c972b43c4b7d", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8df0a8643a429016c19592d25ac5f22880f0f544c525e01c20ea4babf6f25697", book: "cbd7a32197d5ae1526d6298f4e24ccc5ec7f18f81c3b4c7ef5f215b1beffe063", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR2 family": { errors: 0, deck: "ac9aee4a93a94546665bb88db63c25e35867942822c28ce73f4a01b618aa350d", book: "092d621e8fc67182202ba686e33c1b18535e4f4e32035016ce271bdebb7b7942", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "83d08de9dbfbfd5764a4e16788253e8131b197c015dc90420ad8c076a95e5db7", book: "fb9a8965ff54d38f81c6f75a06a891c704c19235367f52cdbc69267672696877", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "4a22cae76fee850bce83f7e20a4c5f5c120c3cbd5755d928b52fe61396cd9eaa", book: "bff7009750761b874915d719431cb1d396942c37c4ace6fbbcd4c77b950e9314", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "41c7263333947efec373ef3439fdfac807b126790a494871ff996ba5cd7df7cc", book: "9ac3c0ea893246aab4b050e4ba818879bc978e32580cb7d990c7c2fa6e748747", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "fd417bd1a8b3c2203c2a0b83c79619adcbdffc1415417b3544436a8bc6897edb", book: "3565a9bb82f6072590134d4a215eba58767a45ffae8a71f529f1ee4ffc24993e", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR3 family": { errors: 0, deck: "68e6c2fc9748791de54223203e9f6bd48a52a40a95aa3a959bec85176fe065d3", book: "fbe36d3fe60299aae0236b9fde5e97e939d800375645dd5e8610895dc4bf250d", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "8bc77a4c8697d99ffcb0d7cfec8fdef10d3359a2197a728b59e1169b485a55ab", book: "5f4957652c4b7584c55c913a15a6311b156cf6983067d988078859858adce092", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "df8efb43be0058e8dfda6a476a71d625c4c62988398385c54b7c4c556ec48484", book: "06a9661325534d32bd1f8c3cd4384d9847eecd158c495384d9e8d2d76d22489b", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "68bfcb85441b76530cbcb9eab34e41094f416b630cf20dd63c39d83eb4e5d19e", book: "8df51df92f1f2cf3fd599a3d1b718561fa92c9e931e4760deaa2a7f0c551e7b2", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "df3dd28994c38c0c00971e2f101d43c46b78f0c9f4e438cc2b6b9d2de385eabd", book: "b61e62e2221e4f6431f0ad7a3a4666544e571967538614a2e5f81c65936ab954", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR4 family": { errors: 0, deck: "c3b20ac16cd0e53d9f5b7a36cfc2e2663c32a774e7ca6e498431e8df92a114b2", book: "67b0bf6210ac4f40dcdeb9a2085c86adc274caed3ffa66cf4d1743e1f1dd1caf", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "8f88163b849ea63ca6fdc3dc7c89beb1c407fe8a8971dbb606728f29a4b9e8b2", book: "2414ea76593adeb14c1256f391752aec3c4bb639c7752d99622672799043bdd8", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "d99a9184e7dbd455cbe226445689976d60a03c4725d7b8b38265468cf88cf0a9", book: "c00b209fc64b614166d656345f1a033c0b6a9f00ba3c19b9103ec7e5cccb75ad", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "962f1f15e5d79f2946ed1f7279e7719be47a1101835203af8739f8df9e34e806", book: "e65b73a51ebe4b94fbe0e75102ddc0f68dfa9b151ccabf12355664d97be5bddc", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a702cb9e19c223003780b0ed81b406051c25f58ac2980a60f6f80697d880eb04", book: "ecb4920b3f58d2268616853e593e6fe682b9c7eff866d45c16a30979ca7f2556", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HL1 family": { errors: 0, deck: "68f7151448f5dce93a871bed8ca6edb2952f15f4626c8951ef2f710959216b77", book: "6130290cb6b1ba549dd7a65a7cc081a34a91375fce63d533554ea576eeb6d400", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "f6874a95fa3df98eeaba826ecd560f8aa17cdf47dd01e69c210656099a41686d", book: "34c1f33b73fe3bf15d7ee3bb95e090f95f269297df67cf82021caa1f019adcc2", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "857cbe04957c5da25305387d32f1324bff670b74238c1fe814b7e89400c9da8b", book: "5d5840d2a557bfcb6d422f2275c17330849a113a32da11fbac76499c68cc6e29", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "8f72684c794775586d8f0646893b229058046073ffe4ebb837db75abd596da64", book: "e2171aec74090265829aaf353428a221a3e983d9f35dd775f6c5f3854866d447", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8df0a8643a429016c19592d25ac5f22880f0f544c525e01c20ea4babf6f25697", book: "85820480db83517354e6c02d1a8730a29aa2ab5917ef248412932c0374d2bb30", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL2 family": { errors: 0, deck: "f115874f6c9bd6bee0ff3cdd2ea27bc31f4cef4afd0cf3797c35bef45c899f75", book: "1504b0491533020254b6da97b6603c4171fd3eded4a03af5d6f52868df8cc919", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "83d08de9dbfbfd5764a4e16788253e8131b197c015dc90420ad8c076a95e5db7", book: "bd5d1608734e8c31427e9504864d0bc0ca91c87fc0cc515768904763f1969f22", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "4a22cae76fee850bce83f7e20a4c5f5c120c3cbd5755d928b52fe61396cd9eaa", book: "06db0519eac8b5a7e7bca02a3f7218d5b665f4a9807759fcdbf9ebf8c2432a14", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "41c7263333947efec373ef3439fdfac807b126790a494871ff996ba5cd7df7cc", book: "7190783f464a04b2b1e7fabf308d94c545ae3d97fc2813b7eb19a0ab4abcf1a8", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "fd417bd1a8b3c2203c2a0b83c79619adcbdffc1415417b3544436a8bc6897edb", book: "e1be760447a39de74dce8665ad3f41ec02ea9fed51a63a7f24f0d821bdd6145c", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL3 family": { errors: 0, deck: "7198fbeb7733799b4c31253062230144da8fed458219b52332a9e6374243024e", book: "0daa5881407fad0c2936f7c2bcb69cc07abc07e63ddf292ff1a15941c10580f5", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "705446393d1de7a4a5345bd9f57d9864eba5aa2b797241115ad6b9b15ee192b0", book: "8c723d69404ea8acf83ec93a725ef713c26d3030dd611c0ec9fcf0ceb65ca45c", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "521e13d80c790c71131823b993910497176d6f5831c0321f953cb20ca5832a71", book: "2ad1a792aaccce9e7a89361935e5c6f714e61cd2c8342c55266a39d9ebe450ef", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "d52cccdc92a10493e7560253d238e3ffed64b18c2c661f44947c6ccb1992e468", book: "5b044f5a1a87cff36ad4a78828cedb4f4ea5ddf76ce8eb612323986583eee645", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "50555b2686bea8b1c840c76013c538bc2ebeb534cd40d6fcc7145390b0feee51", book: "ec30815d7468bbda9fb6e31856784b19b191b0a3cecb5761f9bbb51e3b581732", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL4 family": { errors: 0, deck: "6a5f47720dc7e82b7cab429ca65410ccd7c8723a4cef48fc362b605c126ace11", book: "f03155564af4db8bbb060eccd5f2fe133b3f523fded8d2919f947c0aca002464", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "8f88163b849ea63ca6fdc3dc7c89beb1c407fe8a8971dbb606728f29a4b9e8b2", book: "cdf880b6e986ebc4dfb73482802ade961df337d382c3d0acd69ed20376c7b777", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "d99a9184e7dbd455cbe226445689976d60a03c4725d7b8b38265468cf88cf0a9", book: "7d86a640921b343c055e818f552887a5a5c964d7cdb5407b11346269c9fb8780", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "962f1f15e5d79f2946ed1f7279e7719be47a1101835203af8739f8df9e34e806", book: "f7ffedf3cafd3b4b4e2de9f3df4f6f14742bafd4245dbf08ec39e9a774508843", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a702cb9e19c223003780b0ed81b406051c25f58ac2980a60f6f80697d880eb04", book: "01f1f9d31a6a5f1312fb3439f34b3c3a8970fda768c5de6e53ec8c3edc4c9dbf", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HC1 family": { errors: 0, deck: "28da473c6105356a65c7d4c1f068c6b41885a54d2d07d33f9cfdddcb04fa43dc", book: "f960ee779afa221e0179bdb7b5cc7d41952f4f175e1dfda14b8b2ec85d70a78e", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "d0b49ffc3181a86ca5504b29ef86182a9aa6a9eef5c75535d5728f552c9a9928", book: "b8908ea3a72030cd7a4e83e53052a48981046d4dc15d5d0e96b47cfd1147f976", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "159eaeca6cb4efe8d46d07552c03f3660597c6842c7b8c27111cfc51843bc5c4", book: "41357687b198b0bf069657b57dc6a211a198d0f94ab46f55951cf19ae81cc9cc", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "b9cf8588418a4d2819c4c656dd8f95c9ea623deaf8e0c834f35ad870b5ecce06", book: "5e6126ada2c0899c192b435bcc5b17f1252fdf20c33b5de5980bd4e8c8808fe0", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "aa6d88924a2b43ce7b7c518fa6cca3e45d82043ee60f3275917f5c60b3285d3d", book: "84fba262bb37d7f11ba76ba3998e92c36fcbc3904fffa5695d39bd94190ffa91", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC2 family": { errors: 0, deck: "962bb5d7e9404f7e7ed91eeb27547ddf41357696cd0eda9ed916ed96d4471b15", book: "9bb6b6c96ecf70f7ee1bc01dc61185b906e89c8cb52fe9bb1fcf58c34c9f2317", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "5ec270ff8fdd6d622cf0debe5c4fcc6d65a671bc9c343881c9a51af44039c6b5", book: "6acf41b35b085f454c76ffb8ff5660c3a48b57cd874833d9b589bf61fb5708f9", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "7edec1a9e216c6f186f6f7b49733f309f5a765013f7d1b1bde79dd173b58432f", book: "ef742700d85fe2eaacd72608d9e9ea3538b7431c80979fcc3561f81eb3a03b4a", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "88214db98db4929f686c1ca8079182c0b5f0823a7eaf6d095bac9968c5638709", book: "5895ec86c49748a5ce50012c1b1095ad4eaafb3f1d2baa3e646247d0cfdb27ad", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a9c115d9e62faa35891a4e2959c0388821f21b6abe2f9e7bf8f554f1f5d35b87", book: "01bb759ffd08dcb1b92ee7d55c96711a9d5537b5fe4fc5ec0156b0a62298a5e9", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC3 family": { errors: 0, deck: "80611734851b0549bbeff4d400366d98dae81c843c514d6e234440361c57b701", book: "03af94f0fdd0f83d01e0019cde6c21026b42957bc4859482da92e61976bf27b6", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "0ff2df0af16902f38623f01dde39ae89991eaf4b1e23b951168ca71073698f6d", book: "b18ba0a08a4ebc267e6717c1644ad80c517284712cef40c502a853a46da68ee0", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "6f0c3078bf42d2bfe37561dadc2255be5c75dd0c12ef5ba4b258ffb216c5aa0d", book: "c7b8c9e595c937791bd9796d0a94ad69cbd28b4ec87cc66a8d9bad3cd22c2cff", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "1e53e8ec7faad92dafdd4c7a35b577350f2fc93b9f16c3407180db573974fcf4", book: "2f32ad4518dc152bd23fe173d3d5d7ce0c14c33d42047563ac87e365cbebd017", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "301e4d1e20608225c3844f13716a36e4ed93eb402d3165907dd4ac9db06fc715", book: "c06895273eaafa6fb23427c21235582adb90822fb6db4a195ef526478bd82495", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC4 family": { errors: 0, deck: "1b58f3c8957a3964fc47572c30f0bf4dda26ab7050b4a4c8d7cd1486d96478d5", book: "c0a6862233abae43dbd53a8c48396668d85e5544e31f773d3c5887d273fa0ef0", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "7c9fbcd0927547b5957418dd5abbaf54846571bda69983659f5f1fe2958ef4fe", book: "11bcf57f0ae970e531835004cd451d9a2d54373952e7132d146daa373bdf67cd", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "3ed9d8c02db229d82c2bc6df45a5b630c9a43fc3a5b65ed1604f6481880d5ad9", book: "ce09e44f31594182cad0c484ccf2606603591b6a1a53c9928ceaecc676dae589", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "6535a8d9101e938ca09c43a355a7fa3ee3f93fe4579ac28a12e5555909719675", book: "4f08d3ef2dc91a0c4afea4210f8c2086b4e9e220bad889ddc28be41b1c21f6b4", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "2cf6748372ee2c248b32913698b797d3c7934e622ffb42f0668f9434ffd04aea", book: "21eaf122d9657e3588fa79acb058437b7b3c83a13fbe7690bdb9f70e5afc9a1a", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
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
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "e2f1508937bd22e059db1ca2718441cba25312d28e02de5ae369e2f4754b28f2", book: "666da4b0750a6d449a87c6266f48cd3d7a704b761589822527a201dc249cf363", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp client:cl_c8532b731408": { deck: "a3134ab1cb5e4b22c3ac695a9e559c90abce0f2f3e911b0b8d9d747b5a529054", book: "0700e796f485bc9211fa107581c229776c3cff3c98b9fb41d7163c2e5e46253e", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp advisor:ds_e7fb841f7877": { deck: "68551e36380ef44796d56e5c64b55c79961d04837d80634a9890954d97ea2e90", book: "8d24157a31fb2f5c11f73ca5f9470d0792be73a28454fff95f31494f280d8f08", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zm family": { deck: "1897b1cc7108e1c810cd1eaba72927be25e837674c8631525a75b6b356db9e2b", book: "22ab80d4c3caa938aaaf4a47676b7751e8c828c10f965ba277f473c0d8e76221", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm client:cl_c8532b731408": { deck: "d052d11b3dfc396973c8d0a2b5380ca195e377f51fb7597e1c7ff078dc999b88", book: "d9ba64fcd72220c4dc9beafc7197214780ff670943d87dd735518148857a3d6a", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm advisor:ds_e7fb841f7877": { deck: "6869e2ee40b406fb70f9415c7e0e7dfc4387316f9e4c0b0269a4c8040480156a", book: "206042d057592621713a67471f78495998265db437cfeb233544027fd646a605", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Z1r family": { deck: "e1c4057d39bc775795c7530c4f3cceba110e4294c7b247a9eb3bc86822d6cc2e", book: "51bb3e68655f29b2b94fd179d3669bc22c783e65f96450a647a584592a683810", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r client:cl_c8532b731408": { deck: "9d824e6955cd522c5da0c837a6ec6726c05740756745788bd9b57dd098c70b69", book: "31daf842d9aef5f368edf8ac41366703772bbc93166724e73c6eeced174dca35", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "fdbed0af421de06cb3189fbae0f20222facadeaa8e8fde8f4c598f3707105c18", book: "760aac04d97cfd1df799ffe2e09081201b33301e0ab12f84c334ff514db36b36", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "T3 family": { deck: "91970928d2554c436b87a4afcfd03640721b02a6c1bc403580240cd64104867f", book: "e830d101265654c9d5fbac48fb0ecb166acae45846bbcf1750ad997b0b76ed14", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 client:cl_c8532b731408": { deck: "19d836c0572e110703749ba4f5af003c25795612cfe227ece52dab2f816a0df7", book: "eaf443f1bfe0c6c8f2f72e6188b86aec6b6cf3c2af9a1ddd159ab3a3ef6f30a5", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 advisor:ds_e7fb841f7877": { deck: "c1fcac4b73d568facc813df5fafef6efe3eb8073353549f93a1282c95952c17f", book: "5e9d877c44b14ac405a857111435e70c730e6f5ca077c56210779e4c4fb2a4f4", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "CR12 family": { deck: "f713966545b8793e35fb964fae1f286a9e04e8782f100566fe9da0c88b815e8c", book: "7a194726b90832295a354011bacf60456555b44bf6f48905e0e4d06ebfdefa3b", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 client:cl_c8532b731408": { deck: "59b28c8858604840e9ee654e8247dea6e52547307717f6caf7865144bc389d20", book: "7f78d2c0a6a04e3fd01bcd2545a8562735c35490a65bd264f2e0166147ba7b24", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "1b1037a22c75f043dc568c4cead8042da8816ff25e648685b3526f136accde10", book: "a0d63be0087c60350544e2d4b9bc2052247ccdcd4fbbd32a6f40ec6a6f330fef", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "N6 family": { deck: "bed7530ea62906e20c327bfe5e962d498f4e30e0d0004d0ee79bf41332b57612", book: "639a2253091369e1c5014fad5e87b25f076641e919cb8a69367dff16ed422974", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_c8532b731408": { deck: "b8588035dc859ccd74493635b1d12c9883798967137fba8eac6a3e189a0361e1", book: "4956fc8bed20c21286aa1d6ee30e57a516d7d821ce463b84d8b50c25950e515d", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_033a95d46079": { deck: "d9535d1043b204c2f8192f0251b775a7d78eadef15ccead2e8d396d21f1b3cd9", book: "85fe2ab18184fa9f693214eb1f3bc084591aedf10f3ee83b01e13666837e0c11", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 advisor:ds_e7fb841f7877": { deck: "6869e2ee40b406fb70f9415c7e0e7dfc4387316f9e4c0b0269a4c8040480156a", book: "27eaccc437e8ffd6dd9774e200f5cbe61f5faa26ee729b55bdd586888d0afd8e", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N7 family": { deck: "21dbe332e3adcea87cee1459ff8483e90dd1d4f55990965c52c60dc2b6586f4c", book: "138d18490295ba5fdd6f6a1c8ed67b977ed1fba36bfd981879d46cf13dc82f7d", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 client:cl_c8532b731408": { deck: "9d101ab810fae38cc98e7c9c332509c3f2b96fa4a907f586b23d7046d1c6aac4", book: "98aa46b9ca5237ad1a40e9bcfaa456be9c29e1deed4dde6b38c8ab9399bc7fa8", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 advisor:ds_e7fb841f7877": { deck: "05cf5eda4f7d1b713c5add00eb9d75ca58abb4860b3015b26784d719f4d27f3d", book: "f1d2fc8d77d2dac11999b6876287d53ccd6444149210a094e3b459b15a95894e", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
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
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "27a186b51c9f28fa3c595b0097401956321801b2aae348e17cc057f8daee237b",
  "F02-only-pms": "7a897c68a687b59c8e5e52e869f414099f9ce2938ce91344a226efbb7faea0be",
  "F03-only-shares": "7f8635e24bbd701fcebeba68651c845a9ab28e3c152cf504c1a126d28cddc4a5",
  "F04-one-holding": "3c85f45d862a9e661c4a35d077348350f5b2f5c023fda14c183b0cfda85662fe",
  "F05-two-matched-overlap": "7279cb3a4e15ba82cdc3b22ed35ef37c9bba1d1464d58dc093112bc242eab786",
  "F06-no-benchmark": "ad11d7f39a1b05bc5b6cfec7b2dcc42c30ef40868a6b629a74df67bea454c9d5",
  "F07-stale-monitors": "ed75ce7cf064f83cd79dfab33e868e5cadfaf4d0fa20d31a510d279d75163410",
  "F08-refused-monitor": "621b22de507f6fcd90011c535c4daa10899aa0931f45ee702eea5a6c9105918c",
  "F09-no-monitors": "e6cc4dbdd2f71ae83bfb93e2a90923e0f76aa8a7e9b9275d6b25dc90d632f39f",
  // CR-0040: re-pinned from the printed values; the causes are listed in two-plans-no-direct-unchanged.test.ts
  "F10-aif-mf-house-cap": "b2f1217c16b8622aedbf604003fb197a19561996e1f86fc3130cf8e8d14c7a4d",
  "F11-synthetic-book-pack-scope": "17a17fdd7982a3307d630976e17d90726926c996f6c67691373b382fac005afc",
  "F12-two-families-zulu": "fa892cde4e74eb79886582bff64f0d25115d97e4276e2a039c3005c96e417f03",
  "F13-debt-only-invented": "eb840a31b3017858d03c204e71be8c7b460c16314456b8f76773e2f2f8b8e052",
  "F14-gold-and-cash": "17d36adcfd917a9a9cda1e11fdf08a779ac36055e4a7bb692ea3e3e7ac9773a9",
  "F15-perf06-shares-missing": "0beb727399a0d1ef19ee05fa392b8e0298a344871f46bd6e773d714e5d2ff4b5",
  "F16-shares-partial-lookthrough": "92844c2fc8c07ee6babdadd7727d4eb591f33ac6fc12e6cd04fd128ff5a52e28",
  "F17-shares-three-sectors": "ce83b058e6bf41ea6c8b63e50415af9b5301c9818d6e536ab548281a48a09345",
  "F18-low-coverage-many-houses": "6b525c1a366d8e99932c4a5433dbd7dac278bc9621ed37e875d51ed533ee3ad8",
  "family-a-all-classes": "50edc781207cd626d863d6c84c744adc0fc060899bc8b883ce4e85859cf2af80",
  "family-a-fifty": "bd048a3e4de171a4b3082b56f11918848c858224f8a498a90f68f94f9defd3eb",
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
