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
/** CR-0039 added ReturnsScopeVM.notRankedText and laggardsNotRankedText, the slide's sentences, to the view-model; the digests are of what was there before it. */
const withoutNotRanked = (k: string, v: unknown): unknown => (k === 'notRankedText' || k === 'laggardsNotRankedText' ? undefined : v);
// CR-0041 re-took the digests that moved: the words of the commentary slides, of the workbook's Portfolio Observations and Observations
// sheets and of the cost note. No figure moved.
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "dc1b222a4d90a7b25620aa17129e7e911b6b245b9340de51f8463bdd49f75e5f", book: "45bf075056941eadeb5c80a469e2a534473bcb225dbe64c40b1dd10e145087ac", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "692d28b53ab95699f0c2588c7b81a4d721dd1cff80ffe1d4f1221d942c080bca", book: "823df80d6fcf7e061ebafb8a2c0e165acdaebf66e61fb802e3a69280bf28876c", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "00a05e18cbec592f9b07487b57ffb780519680017470a687426bf70f0d2ff12c", book: "e75983171c6ae3e644c5f98bbc476ebf4587c3ee4fb29b754e9e12ec52037955", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "B16 family": { errors: 0, deck: "baa96aa6a8be3adcdca78798e77cb6fcb82133be6cbe985591a4cb95641598d1", book: "080c4f4b29d26c24cb9655ac5cae493786d9d4b07fa6916905df4c1684862c5a", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "7a6cdd316eb2104578dbc359a9963aebfc1c8c020cf3dfaa764089e52444b06d", book: "8eeef5e56b3a2805622d1c06007c088cb796cf81acb2985d63a4c63149e8d71f", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "c1c65b74e7b9cfbf60f8f470ab70cacc51e8aad4b7736f48a5aba33ea7cefa44", book: "fdc4691605c475fb100a37bceff93d3ac7e09f725a387d925aab738203419a2e", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B18 family": { errors: 0, deck: "e65aca8335acf9ed957b71fded9a5d380cd244ec5d1afebafba5b9d79cbed667", book: "b5232a96fd9af6a0e5b58184ad86df7eb8108f09cc3f30973ce8b211ccd01a83", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "b39c174b07afdf0fb707afe265db62c12d334cdf914e9b2e9fe7aeb8874e8ad3", book: "7207cacaea2168ed5d7ec8f57ea745332c6321113305bbaf835313da1c89d92f", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "8c0a2f5507db727319e6d8c80f562697eace50e0596d62bb708673b94f5d75fc", book: "ca9dabc9e9af1effee793f7828c5a687782f2bf1bdc78968c64d4538065df7e2", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "P001 family": { errors: 0, deck: "0f31797d129436852e7ec9eb4816ea18798f6b6dd29249d43ee3fe9bd6c1867e", book: "891b3e6ea5f39273e7e987b62d3e26b82c63200e6d200693af1e0a8a7ab09719", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "84df6a780cd5dfac7ee790ebbf92f4e1ba534ba8f5f8fe883c92f952110ede55", book: "f819a02fc387b16eb987153341c5731929cd8e99d8da47c923062987ef9d5b98", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "b0030dbfa2811eb7622720637bc0b12f0123456c1facc0425a56d7a0703fc130", book: "373776e73c81d4a331210a4ac1a3c458055e922b8eb8909752f70058245b1760", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "M001 family": { errors: 0, deck: "dc1b222a4d90a7b25620aa17129e7e911b6b245b9340de51f8463bdd49f75e5f", book: "5293a8f61eed36c18dbdcc3da074204a2b65ed7d2ba53a41c191fee8e931a301", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "692d28b53ab95699f0c2588c7b81a4d721dd1cff80ffe1d4f1221d942c080bca", book: "0f0266332954fc6b6e28d1dc5c260a0e782f797ea2c1d9048dab8d99963360bc", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "00a05e18cbec592f9b07487b57ffb780519680017470a687426bf70f0d2ff12c", book: "3d05fadb473c5f44a80b7182c29e1526e4528571801bb0dda5917f584c7184bf", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "HR1 family": { errors: 0, deck: "63431ef070d55503dfc5c414dd1219026359bbff32d0899f5ed78c58acc7ccf2", book: "10586b4f7b3279b8fc650af22e0fc4200514b10efc6c9be4520c817506e1cdc0", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "0ef1067e601cc80b6ede794103b3fb5bf4c80418245900cd105410feb4aada6b", book: "ac9b89055c8036ee40b55e03d3cb898fab764c03b0ab1dbe3182c597a16e6168", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "3f04b8ef8fa94dbd56b2e594a6ac7b9cdc97577ccb2d469383a690ca974ac494", book: "4acd551f3375b3dedb66e873c9351923c79610f62b06eb0c383462fa7a8f5023", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "d7d7f65b77bf3f612bccf8afe32a6d93afde373c857d03a7b3bfcfe0762e4a5d", book: "9dbd781083f99810d6362746a7e87cdd57e0999311a3916523e21e4becf5b177", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a023946755a85daa41a83279feb860f0a6118bcc58328131d30c603b1337d82f", book: "83635e6c36838cd4abca48c95eebfcd5261f8ec0a2952e21fb9050b975e3012b", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR2 family": { errors: 0, deck: "df82ac0f7e1ff79bf505f1423cbffb2bc78b9f98d8c3572aa5560c3b547da706", book: "0a9fe1b4bdae3e4500cb100fa99007c997f83765d949aa6d2065dc62c37fc16a", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "37dde99651467262644f0942960a9091667b17dae12c3198e852e350a1517ba8", book: "97d4cd0668d3030da8f63b347f4f33ee9c70f07a11b344373a0f3a90685992cf", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "c653d8f4940ff5d5e6b88a88d43788914c3233f55f217b646b28aa5f57ee6d30", book: "12c26ec397a7ce0bfd55f116e2780df31a4aa513543676280f16ade66af29de2", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "54e8197746c5de62eb7f0f395cc6e50e6526fb889e95755b243da491176c67d9", book: "b81baad142a8eb5ca03b608b280c2b7bf418899c46f1d869687c7fcbba4db914", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "b4e2c2cb3aa15fd30578da24b96515b0bf5cc18a8a88892c41d0370744198d09", book: "bc4c6c9d9d8ad24063b15ada1333ff13df992979f18d92cd8891371cc0716a53", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR3 family": { errors: 0, deck: "3f91d2ca01d3b0cfd67008bb9db3c809f58232daff896f40bee829ae8fe67b0b", book: "dd479c1c0c9c01cf9327de6a597bf2093ed596bde69b03d0308b4e40f28ef02a", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "e543b62460ec1b50c01da3ad0ea1a27ec87440f0c8282cfd39b26ebd21adfd82", book: "1bda867050465e2cd176e86536fb17537667577d8a9c9ce33edc57d7cc66dda3", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "b5f24e385b7fa6a8d3187e4994db94e40b912a3521a4bbd1520db4c0a29b01da", book: "a6920f10ec074daf40d0c0a8fcaeaf1587ca0c14184de07d90c19c119a0e08b0", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "2847c9508166b5f17a07148178ca81a27a8e5f420cfa640b12cb597e14ad35d2", book: "d151e59148db0418cd925362167834ccf7eb40590893ab385c277bae7632e5c9", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "f2e997de8a5ee397888b7db2d5b6ef6c0674e21d96387a24402eab259e20d7f3", book: "7de45edbfecd033e4373f98bde43047fab279b320fef23c0dee208d09e56a95a", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR4 family": { errors: 0, deck: "13a28d520d8ef87d6e1d7c8e3da5176a01e6b1026d5bd66cac0193c213d43262", book: "37ad7e86edb708193fc5bbadcd93b3764fd7a80ae6b7c12a2836c76e8052c912", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "bc65e672edfeb6a19f9676f96851a04776ffe73efc4219fb57b001eba795bf67", book: "6114e98da8eeb415ebe26823dccc7f3131a8b1ea65cf8d31fe10bf5eaef52ce1", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "cebd64d83be26b4c5290acb38215266b7d52922b00ada9f94d90b45f2ecbea83", book: "d693972ef6caba3903fdd1cdb9637fd87cfa3b80f6c5b654eab0d9a7e2fbc9c5", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "424940f97835080934d0db90a998944f5f02cd2c333692524dd144e6d812705e", book: "a4b6888ba3511e753a03c8aa867dc9a163f469dce37c95bb8c7c1c647041704f", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "55f69dc5d1f7dd2a062a8b75309b79947571135f438c70f99829312c8dd219c6", book: "b14771b81547a9c436719eb0b73c1f63f569b91f4fdd9394efd06a59d0811e71", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HL1 family": { errors: 0, deck: "0eb721f7e13845b310a57a0beca5525f3fceaf6cadf7feb8e6c6a89e9762f8eb", book: "f8c0697371a5415269edc9a6d0207e6c2596c8415c7870192033fd453da98bc7", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "0ef1067e601cc80b6ede794103b3fb5bf4c80418245900cd105410feb4aada6b", book: "09311c1bad6e9596e457657c26360b98c5446f566de6ff2672dce671d8eecf55", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "3f04b8ef8fa94dbd56b2e594a6ac7b9cdc97577ccb2d469383a690ca974ac494", book: "a2e85c3667d0a6209cec16184f3114c8dab479c98634b20ad3b222bae585862f", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "d7d7f65b77bf3f612bccf8afe32a6d93afde373c857d03a7b3bfcfe0762e4a5d", book: "56cbef49a88ec8efbff8319e646d8d76af1e97f74f6a3b13417acad1042883a8", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "a023946755a85daa41a83279feb860f0a6118bcc58328131d30c603b1337d82f", book: "52bb05ef87752a75d8794b379a8f8d3aad8cdb3f9109a48469a0102515aa82d0", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL2 family": { errors: 0, deck: "d88bc772fbac5b451c926eae4eec42bc218bf072e5dacf9f48b51fb3f0a90fa8", book: "08df0cff0bedaf4c9c70fd5fb656bd56068e9bdcf98ecb344c4ca7b8d36b6ef7", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "37dde99651467262644f0942960a9091667b17dae12c3198e852e350a1517ba8", book: "c745fc4828f417448c237eb2e6a566a631bcd5952583ae77ab38bae199968904", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "c653d8f4940ff5d5e6b88a88d43788914c3233f55f217b646b28aa5f57ee6d30", book: "419ef5312a61cb765d61e3fa9cbd5cb4528dd3f64d7260e1c315394135dad1c4", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "54e8197746c5de62eb7f0f395cc6e50e6526fb889e95755b243da491176c67d9", book: "68c7219f84e1d0e14ab777fbefa729e824b37cab86e4da7d5ce3790a7e811d4d", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "b4e2c2cb3aa15fd30578da24b96515b0bf5cc18a8a88892c41d0370744198d09", book: "a73128450c283b848a7415f19286580f00187cc6785f69356d998cd29926ee91", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL3 family": { errors: 0, deck: "f5d8723886439a7a59f09665bf50e8d210d18c7429d374ee06aa45f16fc3d567", book: "f6e8ecad3e5399d03a501f73448e9a32b8b32630f7b0f4c1d7d5ca7694c3f5f3", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "b23a7b1253673b5f1dd4395ae70dae0b8ecaf183992230989136eeff219e37f4", book: "acedeccda07d3b8eae2ef10fc48177509eb2ec86aa6b56e9e922710803575426", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "be95fb94471fd08b740c5b32a44e4293ddb10748ffb90e65f864bb97ad70fe74", book: "bdaeb478b5782926bd7f5b6c254aa407bacd6e773da75f95930404fbe8035041", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "799b619e7b4f3e0b179674efb834b79e875dd468848a3125888472a33973e0f5", book: "61bca8138fd4727c38e11750a9ba8428a756b70fff677dd35aa7f2ed2a648dad", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "e9387e7c41aea239597ad56b7abb97ea5f5617d8f86359ee2780a57fafc70f10", book: "0257335fe2085c8968002e96a0792d723311c90dfe096185bf162897faed6d7c", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL4 family": { errors: 0, deck: "a9a46d008ef569a6ed79419d03b7ac51cdabbe4ec324886bd3367dbdff2c6cc2", book: "fda9e3bd8609a3b3d18d9b4552dd972b4f2791ef3e9c955a1884a539caab4ff7", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "bc65e672edfeb6a19f9676f96851a04776ffe73efc4219fb57b001eba795bf67", book: "b9b26fc7bc58773216169ad63a1ce1e984ac3be83e605355663186a0343357f9", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "cebd64d83be26b4c5290acb38215266b7d52922b00ada9f94d90b45f2ecbea83", book: "229c9a282e6a53b0adcff43490ba0ca281441a6004160f90866597a240b54ea3", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "424940f97835080934d0db90a998944f5f02cd2c333692524dd144e6d812705e", book: "05b67b103e32ff15b364d1dca122a031330a0b41d8dc20285e30faf3a9872e35", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "55f69dc5d1f7dd2a062a8b75309b79947571135f438c70f99829312c8dd219c6", book: "8e3d260eb6c34d2d1f4e865a4d5586d1d15ac3b471673fb202312c55cc084f75", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HC1 family": { errors: 0, deck: "72441c9ed1c863c1bcb210c576eaab1f3d55738c27b67e0ce972177ae294c6a1", book: "00e2a107a1379db8de5546c43cec7516527ac6dfab02c88dac1c124aa1da399f", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "0095009202bd5759f512d85dd5b174052e78cbb3870a741bb973aeebdc9a640f", book: "7a2be32c43db4411eccceec64f2cbf3f9e1e79a3fadb4092f17cf279edba9490", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "fc80ef90af2e9e317f524029d7132bc714ffe25d10b3a9a3f1b34bdf1d0f8049", book: "b79c1646ddec9fae721bc7658e63f82ea3397f542d0ef2916343be80cb0aa4c0", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "26b7d3ca8eff6b3f78a37c76e46aa5e73dc570cf2d687ea499e06b89877773c0", book: "34c91def29c7cd10c218aedd6a85d96a845761d22fb1b2246303d5d872024cfe", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "0c190f203d383fde5992a913eaa451decf11f65ec7e9e6afbf463265256a090d", book: "dfa8e35006f80f8941f7fc95f6a0f51635dfd720c0cf8f4ed6c8aefeac1b15ef", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC2 family": { errors: 0, deck: "61893dcb1f8d56bcf87c4c773ee6850f506c4e62f05e12e4665c26e85411da2c", book: "094292cfa4e4a90c716944b69acbf090aa8c2079b8d19b49b9ff4f2ff2caeec4", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "b0b6fcb561262322c9a6483c87693f8bc803b9de77182e0b38b807814174ab8a", book: "43340ca2a6df388ed1ee229757eee6f4dd4991237267fcfb2805e74695a84e41", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "5ac89ebdaaba69e1b64fbd6a89c004792048b9889c4f22feccd26cda176b9b85", book: "956f378dc6b7b8e390d1c1ff8ed7533365012214b116aa3381ba64683cce7942", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "bfee838d5e5b5963989c0f354aaf56d579f65acc01acede9a4c2fbd56d700665", book: "b5e3772a98e02ff660264c9d8f508aa56159e0a92c89f15f7c48bb37e7e41302", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c28c590e2403bd76e9c6c9a5e6499f1c797df3f91e1d548f18d86493c81efbaa", book: "b6aeee4b14643f29549b783bc32d2f1a081ac390f80d073a88d7233597f80fe1", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC3 family": { errors: 0, deck: "5a75d902e205af7f38238caa9869ed78d203ce5e4be83c2deaa16576353778cc", book: "86313f621bec250282494565d0a2a8c400db30842cb01c22173953c84390f436", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "10626649bff288e06f74120799befaf4b88358a778b09f4d3d5e49d34b24d7a1", book: "db880c8559f2b4609181dd0ff64e7048891848a772e656b01933be492463922d", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "0d08d39db1e1b8189671b4f1056840241976752a9a1dd366bb823059165c130e", book: "8368f73fdc150c994b301388074882ac9463c1438811e307c3e4fd65dabca079", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "c6b90d06b55cf840639da3666aaed80ed3894796cedc0bd7056ad5d97fd5d917", book: "0cd842a292a91605d917c3b809736faa4867606de1449faf3453fbfc9bc6f6cb", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "97c9e163c64fab2a885d19486bbbc18654c291a23da75e7fdec997048b8e61a6", book: "a3dfaafe08c5faf6c374c5e1b4879585fc38ba017aace689d3f5bf9289aa0b96", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC4 family": { errors: 0, deck: "81c12028de659f88ff137aaebe3d53d0a670e9282cb9d2ae9fa9f961143a7644", book: "e66457b9d193a6af000fe292dae8b87093e5f80a857fa1002bd0c072ba233267", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "ddb8aaa534d8f3b54d18e2a7967b9272cc543bfc940e85a10cbbc1cda07585e7", book: "4ecd55637c551b5b4102d7f868ea64bb18a8f8216455f5636c6ffe6fc6147db6", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "8e6ecfce983b165027f9d25531d9f99ea0a748277286b45cb2209d069f2606fd", book: "7a092f6ab2671a1a49a2aedde984e18dad02bc5821b959aa6e0035d695555dd5", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "5b5c67bc545d47b1cdc8f1250654918e87112137408f974772a3512cbe956ce8", book: "baf92bc53c90c29987822bb0c1855eeb3f15933f963bd343ee443af170e3c4a9", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "0e6619a59e873dcacd64f8990d69b522927fb8f7f12fb2ae3267db8e0abd53ef", book: "1dd2eba55780e929907a1cda65de2b096d78ba848357e5ec1939b5e05acc2fdc", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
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
  "Zp family": { deck: "be1c0d230d961e8b0004dd07d2b0b860d7cb1198477c5ff6c84257826927deef", book: "86eec42a450ac16edb01cb3f54a64fdf2502a948ee82c6eef2f8867a8cb630ea", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp client:cl_c8532b731408": { deck: "c4fa617bb87b905f7ff56fa2b58cfa234bce7ce9a36eb3b7724f302c86000bba", book: "13d4a12fa9b21e9c747801836ed7118d36d6d9b2a27b0faebbc167a16f4ca41d", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp advisor:ds_e7fb841f7877": { deck: "c10b3b0c83e9eb38e3cff8d43f4617e236f532c20eda6d6dd92acf69d3025877", book: "9152486316558b231f2471e509cdf941fec00b536da33d5fe02ca378f9418ddb", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zm family": { deck: "dc1b222a4d90a7b25620aa17129e7e911b6b245b9340de51f8463bdd49f75e5f", book: "2704eca3acf3ef6cc8d418422054d301666beab1678c349b4ebb6668da053611", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm client:cl_c8532b731408": { deck: "692d28b53ab95699f0c2588c7b81a4d721dd1cff80ffe1d4f1221d942c080bca", book: "9db4db86af894eb31383ed026308ffcaaf6d4ae10baf4ab03655f86fecd9d036", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm advisor:ds_e7fb841f7877": { deck: "00a05e18cbec592f9b07487b57ffb780519680017470a687426bf70f0d2ff12c", book: "9b3da903df358387c7fe8f8df7bf3e560ff4d525ade1071084eaeafcd396c6f1", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Z1r family": { deck: "5d7fdf1bfdadbf2f3a4a2e9579b2c8349d90eb2086de6d27dd61afafaee1e078", book: "eb41a3269f0c93045241ebe62333b508989a396b642536dd518cf0df81725776", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r client:cl_c8532b731408": { deck: "8574f4711ad4da078a69a5a960145b785cce37b883a8803967d65f0153b52b8f", book: "c7cda86ac05c83d4d96e8a4da774953dbe268eabc3e055b50537fc15d6ef4855", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "ac5a87e7ec49a6dcca3151e6831bf027f8c6a4be1fea5af05fccba04a24c08fa", book: "6d00dfd1f0fd96fc2e280daf624e3bb18ed77cc6aad60f05540103d00d9f81f8", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "T3 family": { deck: "09df20d67b0df728c56cc13a8f99f1169e4fea06fb2e7725899dc2eaaa7efe62", book: "20b2973df78321a9831b360cf174f6d30eb0db70a2869df6b84b72313cb432e5", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 client:cl_c8532b731408": { deck: "45066446fcdc7a0ac6048413965c9ad3308c0392227eabc66adfa31f4bd7298f", book: "2d10e9a4dc2380192f5f47127d6737c86673498e289cdc64ef8c158effd46632", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 advisor:ds_e7fb841f7877": { deck: "b70556882ad0e3ddd2b0214299d8f2717dcb8ce77c6d265537b50ad44fda28f1", book: "fd1614d1fc44648197b1ae253e4dc7b340400d49dc605b2822d7f8ad12c40ce4", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "CR12 family": { deck: "5ef15d37e352cd9c8778dc175abb2cdfde05867adbfd408be0b5d35b23c5c2dc", book: "8bf463a497b925266e2a8758bb035432e332737940b52bb187ec672211dba8a7", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 client:cl_c8532b731408": { deck: "82b74e56bae939f7a3b8e0c778d0bcb4221c8ec7394631fa118b4c34f657975a", book: "bef683d1fa0db9a174fe6bf8189b027f8c6c19cdd9fb2dbea691b2642ff8590f", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "b95526d24a4341dbb69d139f5004878dd0c7854b6bb3307a34b02b4cff93b3b6", book: "1f944d8ac932e51969dbeb83b5acf0aeb12bda9d6fe223e4baf34aa7bedca835", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "N6 family": { deck: "c6eb4659b68d49233fe9a10d9ccba01c96fbbf518210acd004941137a5c0851e", book: "77e7bc53125ccdd9adf598c9d8e72c25c9e2c20399a88bdae741bd2751100107", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_c8532b731408": { deck: "89d36372d0d3e474ce1cca70b6f7e00592236f1417638d07c81656dc6ebeeb27", book: "0a8bee05a6c32c62538cb39518d97257df76c7121d8e82d5fa2f929122484334", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_033a95d46079": { deck: "6630f42503a81bb1ffd662b0bbcad6bb5a15ba65b4c6b98d83af3046b5f9a7b2", book: "c52b74e0ca596402fc41fbf0be1693e6c0160dcc62586112b221ba4e1de6f330", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 advisor:ds_e7fb841f7877": { deck: "00a05e18cbec592f9b07487b57ffb780519680017470a687426bf70f0d2ff12c", book: "3f13d666af5c48cc4b5e8811dc3af3933c3b0d5a33504b487f26d309a4d82d58", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N7 family": { deck: "a67571870254fce132e59aaf9a3939c27e410c09dd5e1de15a5bd01d847fd418", book: "ed50cdfce57950531c61aac15966d535cbabc8310a0a8ebe35f2370dbc22838e", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 client:cl_c8532b731408": { deck: "492cb59f14a3834c0e5c9f7cd067b5139ffdcaf4325b7301d74f7107e924e2bc", book: "80b976844f518e7d0d63b998ba75403ab66c1d529df5bb3d419bf48943124a3a", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 advisor:ds_e7fb841f7877": { deck: "280a7067756c89412f1a134347fa10d4b7d7f7ceac73f7600a9b851ef2717945", book: "f49def5c969ef500ce30bdc36059bb8e496b149a0a6020f75cea5fad871fb22f", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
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
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "9102c7f354b15a09cb8353d0dccb5b56db0d766a75dddf05b3ba5a9aa8a63ddf",
  "F02-only-pms": "240b92047b6caed5db620911099715d3b500dc6c76c61f1403b4b98b932dd553",
  "F03-only-shares": "9e6b9c40dc7c61a7da98bc60aa65951df6490193a54e398c52c06609704fe48a",
  "F04-one-holding": "49c562211712fe7b28b0a05e7bf90d11424b21de9c0c48507f8d61223d654382",
  "F05-two-matched-overlap": "795aecf39b687c5af62cfc1e07265277aa46bfe33fbd86ce262d2a7e03c8a02f",
  "F06-no-benchmark": "46f44ae2b540b66705a7b4d71c2ded276bb2d549e5dc4503d48f673cf115a9d8",
  "F07-stale-monitors": "91051628df28637bd823a9d49fde586144afbb4ff05cfe2630bad579988963a4",
  "F08-refused-monitor": "ccd1735b539c2617d489b1bab0a858a0627719fecf3b33dd4285eb4428c93a02",
  "F09-no-monitors": "74fdd295bdfff76996981cc787b3b154c24ad2170126e3b2c6fe8b02d65b7b24",
  "F10-aif-mf-house-cap": "7bea75f86ea58f3ba140466f6e03e6e32f1461de21bfe8e39502a65d1af9d177",
  "F11-synthetic-book-pack-scope": "6ac5a996cdf865764599ec8103e01bf44af8839d74afa12ba710d1cf855b8d4d",
  "F12-two-families-zulu": "0d44774fe70039aeb00c54ac388f3e54b6005965d27eb7dd666e732290843bfa",
  "F13-debt-only-invented": "1fa163296b8272cd34c67b45f6cc6592982344736f431945af705a9a4e58da0e",
  "F14-gold-and-cash": "d30f05361e615a180cfb9cfbc19643cadfff3a86ecf58b3a7131771a41fb3f43",
  "F15-perf06-shares-missing": "2af442a60f65ba3eda67686ac0ffd48dc0135e20f7c7c286c53af2c2ea8f0ab1",
  "F16-shares-partial-lookthrough": "09276916cad23218e1b539007fadb4020966f2e79b5d40701c4a0ea83f4feb4c",
  "F17-shares-three-sectors": "86d177182f7873607b6297a9aa740f25101ee9b600e7eee7abdf23d315006ec6",
  "F18-low-coverage-many-houses": "6c28fc73dacc1c719488e57ba2642ddfbe5c98b0778bbf0c1557eee827b25baf",
  "family-a-all-classes": "c5b5407d0f2e4791d08704a711abeb176e34304654fc0cc4f3bedb529007af40",
  "family-a-fifty": "d9b4018a9a13fbc8fbd6ee6260a56d71ead98e8821edc44bb893b997629c9146",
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
