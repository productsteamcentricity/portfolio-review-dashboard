// covers: E-21 E-12 U-48 AC-19
// W-153: a total that is zero to the paisa is zero everywhere it is summed (engine/aggregate/sum.ts moneyTotal: ONE
// Neumaier-compensated sum of the parts in paise, rounded once; 0 paise is exactly 0, never -0; a float sum whose sign
// disagrees with the rounded total gives the rounded total; otherwise the float sum is kept bit for bit). The Moderator's
// decisions D149 (2), D152 (F2, F5), D153 (5, 6) as D154 corrects them, under the owner's delegation of 10 Dec 2026 (he can
// overturn them), with ticket check 28's binding amendments. Synthetic, invented names only. Hand figures: 10 + 20 - 30
// lakh is 0 paise (float +5.55e-17 Cr); -5 + 3 + 1 + 1 lakh is 0 paise (float -2.78e-17 Cr); 10,00,000.006 +
// 19,99,999.996 - 30,00,000.004 rupees is -0.002 rupee, under half a paisa, so 0; 10 + 20 - 29,99,999.99 lakh-rupees is
// +0.01 rupee = 1 paisa and stays non-zero (-0.01 likewise below zero).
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

test('moneyTotal: zero to the paisa is exactly 0 (never -0); one paisa either side stays; the float sum is kept otherwise', () => {
  const fs = (xs: number[]): number => xs.reduce((a, x) => a + x, 0);
  const mt = (xs: number[]): number => moneyTotal(fs(xs), xs);
  for (const xs of [[0.1, 0.2, -0.3], [-0.05, 0.03, 0.01, 0.01], [0.3, 0.1, 0.1, -0.5], [0.3, -0.1, -0.2], [0.1000000006, 0.1999999996, -0.3000000004], []]) {
    assert.ok(Object.is(mt(xs), 0), `${xs}: +0`);
  }
  assert.notEqual(fs([0.1, 0.2, -0.3]), 0, 'the float residue the helper removes');
  assert.ok(fs([-0.05, 0.03, 0.01, 0.01]) < 0, 'a residue below zero');
  // +0.01 and -0.01 rupee (1 paisa = 1e-9 Cr): the float sum, bit for bit, keeps its sign
  for (const [xs, sign] of [[[0.1, 0.2, -0.299999999], 1], [[0.1, 0.2, -0.300000001], -1]] as const) {
    assert.equal(mt([...xs]), fs([...xs]));
    assert.equal(Math.sign(mt([...xs])), sign);
  }
  // amendment 1: not paise rounded part by part: two parts of 0.004 rupee (0.4 paisa each) total 0.8 paisa, not 0
  assert.equal(mt([4e-10, 4e-10]), 8e-10);
  // a float sum whose sign disagrees with the rounded total gives the rounded total (1 paisa)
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
test('moneyTotal on 20,000 holdings at 2, 3 and 6 decimals: wrong 0 times in 300 books summing to 0, +1 and -1 paisa', () => {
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

test('S3 (sub-paise parts, true total -0.002 rupee): the screen gives the zero sentence and no absurd figure', async () => {
  const m = await run(exact([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })], [1000000.006, 1999999.996, -3000000.004], [1e6, 1e6, 1e6], false), I2());
  for (const [k, o] of m) {
    const s = o.vm.scopes.find((x: any) => x.key === k) ?? o.vm.scopes[0];
    assert.ok([ZERO_TOTAL_NOTE].includes(s.coverageText), k);
    assert.equal(count([JSON.stringify(o.vm.scopes)], 'below zero'), 0, k);
    assert.equal(texts(o).filter((t) => ABSURD.test(t)).length, 0, k);
    // EXPECTED GAP (FOR THE MODERATOR, outside this piece's files): the reconciliation (engine/validate/reconcile.ts,
    // tolerance 1e-12 Cr) compares the total of 0 with the holdings' own float sum (-2e-10 Cr) and refuses both exports.
    assert.equal(o.errors.length, 2, k);
    for (const e of o.errors) assert.match(e, /is not the sum of its holdings/);
  }
});

// Books in which no summed total is zero to the paisa: every output byte-identical to the base 168ada7 (W-153 changes nothing).
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  "Zp family": { deck: "94f8f976b4b23a882d8b0239b7a2bc34526beb69c956a3f6879b376db4f33c97", book: "ec95f02559cfb11d9569ab140645c995c340765afe97c50eaa45c096fad207a7", vm: "c4de5a3a1d6333af08cd4f7e1fdb6454c5910d873ad8839c3de8ac3cdf1be681" },
  "Zp client:cl_c8532b731408": { deck: "c33df09c4c652f729f5050083faa0e5a7018789386eea96750057d367643c906", book: "372f13a50423197375368be26d376ee3a9486214734008d12783065b04dcc305", vm: "c4de5a3a1d6333af08cd4f7e1fdb6454c5910d873ad8839c3de8ac3cdf1be681" },
  "Zp advisor:ds_e7fb841f7877": { deck: "eb8fc0f76148c51e8eb57e2be422e536452a905bc9a89fcdcb54f8016b8c110c", book: "93e37917d3092b22b421356882696cea4c127154bc11f6811d77838e68207926", vm: "c4de5a3a1d6333af08cd4f7e1fdb6454c5910d873ad8839c3de8ac3cdf1be681" },
  "Zm family": { deck: "63c5b71540364be9d76a8179e0f3489594f220b70a6f0b68708ff20dbd4e2291", book: "5578cd304bb952c1e9b91f1de524262da428c0e499f41a0400ebde73e20de38a", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "Zm client:cl_c8532b731408": { deck: "a936bc9e6873466f27f16f7d837d0bc1dac0e307d7adc1039dc64a4695cd642b", book: "8fdc750f06026d1559c4f05c8ab15222acc79e0a70b1e6ccf7737be44da7b945", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "Zm advisor:ds_e7fb841f7877": { deck: "ba98a4ea00176e28cb91815d512760a3916db44e25b2c6db00746c3e566da604", book: "9935c3c5d9ccc11b30fd99b66366a642ff684b8de79a2bf37aa20b9b8ce3893a", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "Z1r family": { deck: "0180d3d580ecbadf0ec4132ab20a7853c2f7032a989fd094a2b87b10c00d24e9", book: "d90f6c16cd1dbcbc89bbe81391dcac8b28d3c41dba94ff99e6fc876231ae710a", vm: "fd0a99d3d3210277152533817571cfe44feb3f44759b5cfaa2c4845306b59cda" },
  "Z1r client:cl_c8532b731408": { deck: "b8b8eea1740b3ed0917599924b2f6f0e8f4c362b39b8a04fdc582d7a388017e5", book: "f12b2c7b6f93781b24d7bcc4d7d53397fd3c678309d8d2638e19ac17e730d3cd", vm: "fd0a99d3d3210277152533817571cfe44feb3f44759b5cfaa2c4845306b59cda" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "7c27093c187e0615035167b17dda1fe72116ed4c73d7eeca2dd1106b7b2eb56f", book: "73dced1d58902c8daac092aa335bf7625ac05c31ffb482121b24e0cafdb97128", vm: "fd0a99d3d3210277152533817571cfe44feb3f44759b5cfaa2c4845306b59cda" },
  "T3 family": { deck: "f3ccd210947aeae5b1fa450d3f638a11d57fa7cb0cb7f0c4d95b16b47cc9e1c1", book: "634ded0e3c29b500d5886d839d4f9b69c730882c5fd8d877d3dd61b7d3707d83", vm: "3e66a90c301eabf95ed95f4ee9ae3c48778d329b900cb9e63e6c9d66ad81af7c" },
  "T3 client:cl_c8532b731408": { deck: "9bfa8c76c1938602311bda541025e313b656b31f9814d2b09204cf69fc789ce3", book: "20bfa2a0dd5e0f2ec65042f89bbde8e2eb835da2e3ec10b4931af5ed57ea4a1a", vm: "3e66a90c301eabf95ed95f4ee9ae3c48778d329b900cb9e63e6c9d66ad81af7c" },
  "T3 advisor:ds_e7fb841f7877": { deck: "d38af7556aa46396bbb1451ca2b55794d3433a068c02f4e4f56e790d9a9de640", book: "217d2f2f9d34237d559e68112704fb28bfd6bf587a4be4809f393dd27418e82d", vm: "3e66a90c301eabf95ed95f4ee9ae3c48778d329b900cb9e63e6c9d66ad81af7c" },
  "CR12 family": { deck: "ce165e0f10e23f27a89a82897854d03ae1dd2b6ac2f30183ece205edc561ef0f", book: "fa990231880866a2ed306541fe78822a0fb624768859f17e4b3c29315874e4ca", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 client:cl_c8532b731408": { deck: "da5057f91ed323f1dfd897e5921a318ef27009cdfff28dad73ed8da627f0ce95", book: "3291612ae4e0cd6c6fe0a141d79675e09767064d771fef06f04ebfac32515f26", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "57ae6de383800c70c6b3fb372a12c191db2ae7146ea4556c8f6e4bb4faf4c10c", book: "cd325aa8eff4e64dac0da433704cb7d38c3083837c5a4c30724653fdedd6a190", vm: "58011f9387c2c081e538990b650afb43cbfce2c5b27fecfd7e9ddb2fe986a885" },
  "N6 family": { deck: "56ba4a49570c30735943f0411a1daf2adc3f97eb0199ea381de3452f4787b999", book: "71d9efd6850689ad826970a759032548cc88b90478071ab0597e83ef45fa2f57", vm: "60dd4253a2367f0a29ebf29d7b1f763e12527d88d3339cd1f8d91d86cae32e94" },
  "N6 client:cl_c8532b731408": { deck: "231e12bcfdd264cd0da44d412937ec7efd5d71220f05877f0104cd0a0d4d2b43", book: "da792237082191796c562d91ede0659eebb49011e83315b65cd459c195641862", vm: "60dd4253a2367f0a29ebf29d7b1f763e12527d88d3339cd1f8d91d86cae32e94" },
  "N6 client:cl_033a95d46079": { deck: "354849ef0fec5a230805b015b728fe0cf3761840e02295f722d5b6643d0e07b1", book: "b1f79cb9d5142073b5554367d5fcf1b8d74447ae0b2b1c42f839cc3111bf9831", vm: "60dd4253a2367f0a29ebf29d7b1f763e12527d88d3339cd1f8d91d86cae32e94" },
  "N6 advisor:ds_e7fb841f7877": { deck: "59125318e10dd4734437eec74d8b0bd2c567eb2fe4b9fd0c91c92cfe7f2d4880", book: "151b05ed45cc2e5e387dc7e782480ba191ae53d3759cc28d1925ea6551750fce", vm: "60dd4253a2367f0a29ebf29d7b1f763e12527d88d3339cd1f8d91d86cae32e94" },
  "N7 family": { deck: "f17afd47ec0046675db9ee3fffd2ad4dc45820c52d0b749315f58cbf5965eea1", book: "d422b33e3fdec5be34002a25f05e5ee2b284e1dba75e885a8dc8173360a990e7", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "N7 client:cl_c8532b731408": { deck: "75288f9201ca50f2256952b17354e46ef709b5a1864c02491baccbdc833cb6af", book: "e7348d5c15f48b6af4fb0add3fc9d3487b07e80a63521f911df2cf628f530b95", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
  "N7 advisor:ds_e7fb841f7877": { deck: "7793274a81647f02cd65eabf09c54a99092a61a5ae2c89f7a94e3b8d13801a72", book: "e201a0334fbdbb48d71d9921f155b61b012c0295e246d2c5bb00fa2eea90958b", vm: "c554d520e4e99349fb4f82f204882c44e285378e7e998a563f3d3147e44d4c57" },
};
const PINNED_W115A: Record<string, string> = {
  "F01-no-fund-matched": "f50d24e6bb5d4ed6900e6383f01b630f07f68e9761e053315acfeacdbf97e99a",
  "F02-only-pms": "aba7dfa855133d7fd450ec66dc936aab1e71108d93e6ef18614b685b3a5e73d4",
  "F03-only-shares": "4008ad5dfbb1e705411225e7c67f538ce113ebcbeb77d70bdf943a1bea247e1b",
  "F04-one-holding": "0105059a3d183ca53727e4254bd425e71175f6a46418b1bdd76a2e49a974b937",
  "F05-two-matched-overlap": "350a8aaaf431449d4c86fda459714ed28c7d5dfeb0b5f24d87253f630141f12a",
  "F06-no-benchmark": "95c4a496f0b3b5369315f78b587705a0222fd4ef8797a8e14ebe736f60b360d2",
  "F07-stale-monitors": "2bdcd0aaad9effeee292dac923e976654d2a24eefd78fea134bf4807f81c166a",
  "F08-refused-monitor": "2d4fb3e0fac9abf960a89481b2e157b61bd257932f7071fd2bd5241c36009a32",
  "F09-no-monitors": "0c233916ea225c61fdf39db4164c1dba876606d3624540381b0c661eaf2daab7",
  "F10-aif-mf-house-cap": "65041d78d6781edd54e34c13c19d456dc687da266293fa93c4b0285ca43e388a",
  "F11-synthetic-book-pack-scope": "a58f487c37cc2b728f8548f1810c959a73522e7a00337bd3ce08c0ad6213444d",
  "F12-two-families-zulu": "74d031b1b5371bab7e7b08a642c0b8c2f693c2f1c7767e1aabf345a340fea72c",
  "F13-debt-only-invented": "5fcd85c7fabbb97f87776df86c928af57264ee2463c6e11f8c6738d976dc7296",
  "F14-gold-and-cash": "9043d41cef9b14be9ce764417387358c20c4bc81d741163cf9404a91700225d6",
  "F15-perf06-shares-missing": "115823f24a506b8eab46a487e92380a93f0641ec1b4ec2910e5e739d48044c50",
  "F16-shares-partial-lookthrough": "5b2084572b43401c57527d770d768d44a86ddc89ea7214a0415bb174b31ce610",
  "F17-shares-three-sectors": "4101089207a4a4de040ba0a64ebfa39db83257abb6c690c6a0664d90f6a6d711",
  "F18-low-coverage-many-houses": "39b0d16106f89b2d4d4790a0e585fa89b615462bc431d7d7bbd858a753f3a63f",
  "family-a-all-classes": "7df65eb8f22d8df15e3845b7d4a64ea29d7ab7a26716f0e0ee13422e84541353",
  "family-a-fifty": "bbc84fdffda822b6112f3e03ffbcabdd7d9a0b56152cfc906757e0a65c464055",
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
