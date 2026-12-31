// covers: E-21 E-12 U-48 AC-19
// W-153: a total whose parts cancel exactly is zero everywhere it is summed (engine/aggregate/sum.ts moneyTotal: the parts
// summed once more, Neumaier-compensated; 0 only when that total is float noise, within 2 EPSILON of the parts' sizes, and
// rounds to 0 paise; never -0; a real remainder, however small, is kept bit for bit). The Moderator's decisions D149 (2),
// D152 (F2, F5), D153 (6), D160 and D162 (which corrects D154 (1)), under the owner's delegation of 10 Dec 2026 (he can
// overturn them), with ticket check 28's binding amendments. Synthetic, invented names only. Hand figures: 10 + 20 - 30
// lakh cancels exactly (float +5.55e-17 Cr): 0; -5 + 3 + 1 + 1 lakh (float -2.78e-17 Cr): 0; 10,00,000.006 +
// 19,99,999.996 - 30,00,000.004 rupees is a real -0.002 rupee: kept, as at the base; +-0.01 and +-0.001 rupee: kept.
// CR-0062 (W-288): every deck and workbook digest below is re-taken once from this head, in both zones, the same values in both. A deck moves by
// its section dividers (the logo on the white ground with no plate, the thin line from under it); where it is built with a logo, by the logo
// page before the cover; and where tables now share a slide at the floor for a table (Holdings, Performance Sheet), by those slides and the
// page numbers after them. A workbook moves by its Audit Log line on the deck (its size, digest and slides).
// CR-0068 (W-295): the deck and workbook digests below that moved are re-taken once from this head, in both zones, the same values in both, each deck compared
// slide by slide with main 88af98b7. A deck moves by its Portfolio Cost slides: each line under its own class, "Not given" for a fee that is not on
// record, and the share of the value the total covers. Of the 20 deck-scan families, family-a-all-classes also by "Not classified" on the slides that
// name a class and by two notes of IPS Compliance, and family-a-fifty by one such note and by one Portfolio Cost page more (a heading and a subtotal for each class).
// A workbook moves by its Audit Log line on the deck (its size, digest and slides).
// The join of the deck's pieces (W-305: CR-0061, CR-0064, CR-0065, CR-0068, CR-0077): the deck and workbook digests below that moved are re-taken once
// from the joined head, in both zones, the same values in both. A deck moves by its Review Snapshot and Portfolio Observations (CR-0061: the points of the
// Snapshot, no "Refer to" after an observation; CR-0064: a sentence names a fund without its plan and option, and a fund of funds keeps its name); by the
// Market Update's last slide, Portfolio Analytics and the tables whose header keeps room at the end of its lines (CR-0065); by the lines CR-0068
// reworded ("Not classified" and the notes its record lists); where it has a plan, by the one line of a scheme held in two plans and the fund houses
// after the plan (CR-0064) and by the returns of a Direct plan the plan buys (CR-0077); and by the page numbers after a slide that is no longer there.
// A workbook moves by its Audit Log line on the deck (its size, digest and slides) and by the sheets that carry the same words and lines. The decks
// were not compared part by part with the base: the causes are the ones the five records name. No section 4 (vm) digest was changed by hand.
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
  assert.ok(m.get(keyOf(m, 'client:'))!.deck.some((x) => x.endsWith('table: Grand Total |  |  | 0.00 | 30.00 | 30.00 | 100.00% | 11.70%* | 9.67%* | NA'))); // CR-0085: (12 + 12 + 11.11) / 3 and (10 + 10 + 9) / 3; the transactions cover 2 of 3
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
// CR-0057 (W-283): the digests below that moved are re-taken once from this head, compared with main's part by part: in
// the 117 decks (1,761 slides) C-07 in every one, C-44 in 102, C-16 in one, C-54 added to 39 and C-46 gone from two; in the 97 workbooks
// Read Me and Controls, the Audit Log and, in 82, Portfolio Observations. Page numbers aside, no other slide, layout or sheet moved, and
// no view-model of section 4.
// CR-0058 (W-284): every deck and workbook digest below is re-taken once from this head. Decks: the Review Snapshot (a mix outside its range at the foot, no card),
// Contributors and Laggards (its basis), the Portfolio Observations (one advice on a gap) and Observations (taller boxes, the same words). Workbooks: Equity Analytics (the row of the largest
// companies together and the note on what is left out), that advice, and the deck's digest in the Audit Log. No view-model of section 4 moved.
// CR-0085 (W-318): the deck and workbook digests of the three tables below that moved are re-taken once from this head, in both zones: the total rows of the
// Portfolio Holdings slides and client sheets that were NA are averages marked (w), and the caption says so. The deck-scan families were compared part by part
// with 714be1e7 (two-plans-no-direct-unchanged.test.ts); this file's own books were not, their cause is the same. No section 4 (vm) digest moves.
// The January join (W-319: CR-0069, CR-0072, CR-0073, CR-0075, KI-599): the deck and workbook digests below that moved are re-taken once from the joined head, in both zones.
// Compared part by part with 05224ccb on the 20 deck-scan families, the two-families fixture, a book with a plan and the 188 books by scope of the w144b and w153 tests: a deck
// moves by Contributors and Laggards (the order of its foot, "since purchase", no contributor at 0.00 or less, the note on a fund in both lists), by the header word "Unrealised"
// and the caption of Portfolio Holdings, by the same word on Taxation and, on family-a-fifty, by two SIFs counted as SIFs on the Performance Sheet (KI-599). A workbook moves by its
// client sheets, Fund IRR and the Audit Log line on the deck. No printed figure of a row that stays differs; the contribution of a fund in several folios is its allocation times the XIRR
// of its row (CR-0072, section 3), which moves one cell of the parity book family-a (cio-batch4-step2-pins.json) at the ninth decimal.
// The section 4 (vm) digests move by the keys of the lines, the basis of a list, those words and the lines that are no longer contributors (CR-0072): compared field by field.
// W-323 (CR-0086): the deck and workbook digests below that moved are re-taken once from this head, in both zones. Compared part by part with d7161b45 on 14 books and
// settings with the marks and notes set aside: the mark of a note is "*" alone, the notes say in words what they are about, a client's sheet has "XIRR by category". No figure moved.
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "468c740263105af2b4ef21a4be8723d602829d9db816e5bdcc69157f3e05a402", book: "5eb2277631327eab0b561ba75fbb18376b01a696d78f3563c278d71b21b0a3eb", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "09b5a1134c770a1f110f1c11957b81b5f03c6562f6de9f6cdb901e00853760c1", book: "4b3a7ceda4f4e7595e8171d5c582e20a46f45cba94024f5b7368c40cab20a89f", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "c4e521140813b25064680293830c3d7dc3cf7087de5546341dbb851ec479a8fb", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "B16 family": { errors: 0, deck: "80106cc13715f05570f4249fc8959d9b0922c1f313f94344efa00a45f968f30c", book: "691ef288d46a84f5693d23dfb1d10bd9a150ec2c01c78e8efeecbe87117ea246", vm: "498db3bf528356620aa8a8f6cd515601fd6c2af95ba0ff6b05a5b8374d82cdbc" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "6d372220e17452d3643e769c7c9a4eccf1c44d8364fa6aa657dff7e86e799a27", book: "ab70c418e04be4d9ef5fd874c945af10e1eb2cd91e7dc4de8a052444ea0c616d", vm: "498db3bf528356620aa8a8f6cd515601fd6c2af95ba0ff6b05a5b8374d82cdbc" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "a6049a8735855beb2ef8250b50b0eedbe21d9d0b7a4d0ec4f4736998fa6011c6", book: "ae965a007d64fe49f514a27dfa41c3762f42abc642406fc8256c5c5c81211dbc", vm: "498db3bf528356620aa8a8f6cd515601fd6c2af95ba0ff6b05a5b8374d82cdbc" },
  "B18 family": { errors: 0, deck: "eca0a1fc2d3448839b70b357319732094133c78aa9ed28a55c845106f3730006", book: "7512491e7a0cb9e5c1014a7c44df8c4df47f5a42b7e96cea5a4cae891c985c7c", vm: "5b67332c35f24e882d2e33076d1716eab6457fdfb3c2c8e17d54991abad11ec4" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "7bf7f5629330df26b48acd99338e4a0b323096673f39f1dc4c94c1ef25bcc2e0", book: "f5fe4821f7101d7e18dd2f9b8976be799d8e9e1111c3a73b2b9f4b89fa0c5200", vm: "5b67332c35f24e882d2e33076d1716eab6457fdfb3c2c8e17d54991abad11ec4" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "35f721d9fb31e93ba0bc8271588ff12832e948aa38c99d2d86d2cf356423333e", book: "17fbb1d3e717d2fde00ecfaa9e68ffdfc2282a482697ff0e23389bd581e50d7e", vm: "5b67332c35f24e882d2e33076d1716eab6457fdfb3c2c8e17d54991abad11ec4" },
  "P001 family": { errors: 0, deck: "9ce952fff7b963ce0c2c809b52b2c57a7c923921258bf99b3e11e21ba2df7d52", book: "d3d85e3b23cddc5285acb9268c30451c6c0ab59aa52e3914866f20d39daecd13", vm: "0f3a7f504a12fbdf13421edd79d8da29cd75a07bac64d1d7c5f2033d407fad20" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "32c7cca195b58ff5cd7cdfa786852a3b0cc2e653529fe1a0bd77f7275fd28f92", book: "cb90d9df9121b7fc19636e5008f43ac0e03c928849826487ea90d29d633282ca", vm: "0f3a7f504a12fbdf13421edd79d8da29cd75a07bac64d1d7c5f2033d407fad20" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "2cee1a7d9b03bd66e9892e6d89544b8ea10ba81adcd9cb6636be42bfff2d3a8f", book: "9de3eaf78dbe1218cb1ea261ec180303debab8c672db5f2f468867e7c940b225", vm: "0f3a7f504a12fbdf13421edd79d8da29cd75a07bac64d1d7c5f2033d407fad20" },
  "M001 family": { errors: 0, deck: "468c740263105af2b4ef21a4be8723d602829d9db816e5bdcc69157f3e05a402", book: "4c648296dea3813749f9e39275e38ec3f66e800c55bddf72f99120d554f3dce7", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "09b5a1134c770a1f110f1c11957b81b5f03c6562f6de9f6cdb901e00853760c1", book: "1ee517675baee83a15bbf192521e14c01315a3b4015cb6f54bdc70d82d0875b5", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "af1dd71481fd4da4fedc21d06b1ed476b2af9aa9fd95fabe36c6c86a750d7205", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "HR1 family": { errors: 0, deck: "454be9222155b68022b5241c25c447c64aa88740b0c3b809d9e8d2f6ffe99667", book: "9fce5943b2df2f9ae7c4c335db21680133b358cdbf88156565820c49755d25eb", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "2a1a39befc9d3dff8935b82ae8dc149e73f907ae8af9d3bdfecfb9037d41717b", book: "afaf2b93f76cc1cfe2e7d58696e8af019eefc0ae211e9d739c2079fb859233b9", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "4152bc452bbeab7677bf63966504412a2e910ea664a623a56a302a6e564dc3a5", book: "685fc2bb1fe147e62ca6d56d36e52d7cf8cfb0f7d0267818424f5034ae0a61df", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "40bd90fa589b4f851a8c96613c72a55174e21c9ff5549b83f60814067829dd95", book: "b5e0b42e35352fe1b74ea8638bcb4d3dc64ad7b95a5e548e46228f5fea8c90bb", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8ac8dabee50651dec9690aba62358df27568a8bd50e5fe70c180a44dd9087b29", book: "d94b073c241b9159ef632ba73e604502ea66e75d689f18d5f4468225540b2408", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR2 family": { errors: 0, deck: "6aa0690e071aef68f0e880da5863e6f49e9be937324bdcf3ccaf636b93fc8943", book: "3a48ee49d82633b9236fa6409855c95b2707cbde4f6933a1a850249192d78c11", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "9e5cb5f6006839ad2b9df0b17c3473592e3b684340c73845a647b4e334bbde54", book: "1b30a605937f2e64f08790a1d2396827fecfe890d01985830440124207bf4e82", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "79e9ebc1db16f112d8a31863625a7e3d41998d628acf08e519d6eef1441c782f", book: "45199fd3407ba596939e10901b283d9ab2beaa62bcf7b35e87f735887e134a3b", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "d36bfc9b75bafb704c1b7705f914a4f2b186238442094f935542ab36c3e879eb", book: "75615f9bbc59d11b9e012baf89b8d0967ea86e9f461f27ea756e1eddc249b9e6", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "72d9498f5644008acf676840fb6df84c6a4bd17df5275bdd17b6d958f34d630f", book: "4ad9552142637f24309ffb05e59cdf630ad27eb23e86e7b785dcf13f1ee2e2e9", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR3 family": { errors: 0, deck: "50ef88ce97b393aa9eb12929048ff1fdaadf0b59f56074efa7836be3d67b670b", book: "26cd911a9bb423b03355a5fb53ce8a8e4d0ed4638524d146b7a7aa7368ed5c99", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "de66bb4af21a2882731965d3f27f2c114cb26671d9977bd70e048f212d02ed28", book: "f7f86a388d520ce1b06979a62b4cad9f44ba7da669350af68d24076f27c63026", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "9572c377d2f8ba7bc86f0575f945430a6f5c02919350e790ec2f26bf24aa30d7", book: "daab558f131694a38f66207964bf8e332aa5463c9cd77a6ddc7766e03e460d02", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "67c3c873e3a23f5167494d0a7d56ca008b55afe216937a3de4cca2fd4b2ffaae", book: "0c092e5f9dd12f5e0dae457e0fe9aed0be13333874c312bcd3352dfda28fd30a", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8ad6f90f288cf48d6e30e76772631b24f07f9c6327455ccfddc0104cb02ba165", book: "5b7a300e8ab4edcf1228541006d7cd3fc39e0da8105b09ce39ecd1441a20919a", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR4 family": { errors: 0, deck: "d02ae8f46733d6308f691f8b32014634a3e166444eba3d45a372a59128d5261d", book: "f33a05acbd119230ae4ff8a022a6f902cf0eeda2d18bde1e71371a66a9e310de", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "7bb5290cf380074f31b54766cbf9d2ead2af0a18d57471cb215594779b5ce667", book: "aea3c54424f10cfd9ad6be2cd2805462973b5cd0ff276ab3309afd2085bcaaa5", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "af50075346e152d3fc9890c7eba0254270e95da747e4917ea72bba15ee0127c3", book: "14d05339e36c1c1cb4bdc521ff31dc23e4469c9b5d465cc81306db8cd00a3836", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "f6c3b8fb76e3313a7a21c32230a300cbb6272e98bec279f7935c33de2991a09e", book: "0f3e20367129f9fdfe279490f776d78e2bd1af153b4237c5c96266c529d941a5", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "17f13b4714ccfbc78687714e47a7afc5ecb3fe0e6d050ba76ac5d284fbb3d00f", book: "e1925c918bf2c70ac3c6a5d276fea64bf6855c31761c9ed988f49960581bea80", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HL1 family": { errors: 0, deck: "b30b526dac8c1d565cd47bd1cf07e36db7447c8686157963720a3b8d52fa45cf", book: "d1fe51899d05beb92de67ded73789da68890850ea2c95e9fb87c45b939b0ba93", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "2a1a39befc9d3dff8935b82ae8dc149e73f907ae8af9d3bdfecfb9037d41717b", book: "16aec459ba8552db306e521b5e8a628c09669e34fcd74b0fd3bb9a2bc93275a6", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "4152bc452bbeab7677bf63966504412a2e910ea664a623a56a302a6e564dc3a5", book: "27ded3d1150a0b32bbab2b5bce3ae0c0c4535cd4edcca5ea929a9494a899b94a", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "40bd90fa589b4f851a8c96613c72a55174e21c9ff5549b83f60814067829dd95", book: "9433bc62e34cd50167d3a7577a673eebda8ca7e814197175f333fa43f2c008c0", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8ac8dabee50651dec9690aba62358df27568a8bd50e5fe70c180a44dd9087b29", book: "466ac44dc1c31c41fde314e75649a32a23a3e14ed46bd29467af3d06cc37aff6", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL2 family": { errors: 0, deck: "cc7368f5b561fb2ac8fd09211d87b2d4de9a1f0755e29d4428f83e0b1de84d28", book: "b3532d43d17920a34566a28830cb07eba3d13f11d1f701a144a84f9c206c269c", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "9e5cb5f6006839ad2b9df0b17c3473592e3b684340c73845a647b4e334bbde54", book: "4fcba032e3c28b6ecb211d9159618c81705c74f22c780979259e56dba4737109", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "79e9ebc1db16f112d8a31863625a7e3d41998d628acf08e519d6eef1441c782f", book: "709420f07b8b80de95c287315f6b9ccaba400bf2fe781c3e93116095339760fa", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "d36bfc9b75bafb704c1b7705f914a4f2b186238442094f935542ab36c3e879eb", book: "705d9d37cf312a535d5bda8dcf401c5f475b89ac3382e808c85e8d1b411616cb", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "72d9498f5644008acf676840fb6df84c6a4bd17df5275bdd17b6d958f34d630f", book: "8cd303ad73372c9c5b3668cf95cb618cef2ae08e6692e0033328cbb07f468d09", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL3 family": { errors: 0, deck: "9e0a2f1855b00bee974831e99741b31203b94f8079097ad8ec0927535104dc75", book: "115a0affd614b6b8a6b31e2ac616c18851456f9181f7a3ddadf6c252d61d742a", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "2b41c1a65ca706a49acbda1dacbbbdea17a0494f2c08d28671575fe443c10b23", book: "f6d5d33f96b14961308cd15c8bd4769ea40bc3c414f08d20ace38aa0bd99f634", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "bba52795c747a406fcd52ad046b9817386a6c04f87a3f9038985a9ce473ec778", book: "59bf971277ffb5c17799a6e6b9d7dd67ad3839b10a75588505038607242c2848", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "f032ff74285c995a5795bd37dd7d1cb4493f33876b500ce6056180c0eae96756", book: "7100ab501d7a45b3f9d6f45672a2567bdf0d9ac4d35b4670241fc85917583fa3", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "49e12d8ef81d08f5828ae0ced418b4f23c2b01e54148a31e6560b2139acc3fe0", book: "d38d8b0a74c9fde9711af934a4c025937aff578adb7f8cf13de8965f94d51b37", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL4 family": { errors: 0, deck: "4222f5f8d13e061c37e210bb6be7664d1c415944aa6140e738c96d36ca1b2762", book: "ecd00b92250f238f87ce6275c2f4dd5634c73ab496134660722a022308c527ab", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "7bb5290cf380074f31b54766cbf9d2ead2af0a18d57471cb215594779b5ce667", book: "1cbec5127086636e6eaabe02bd3848caf6b61a16114e776bdafd5d2e0e86fc7b", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "af50075346e152d3fc9890c7eba0254270e95da747e4917ea72bba15ee0127c3", book: "a95fbcb5d2907f8f68d74efc7b3da4e32d7298372feb2b6ccbc92fa3c6a66a58", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "f6c3b8fb76e3313a7a21c32230a300cbb6272e98bec279f7935c33de2991a09e", book: "ae430d36ec0b13ac8bd5dfb38005e305d7174996c1032196b225ebf01b5cdbcf", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "17f13b4714ccfbc78687714e47a7afc5ecb3fe0e6d050ba76ac5d284fbb3d00f", book: "9d9c7c9127ec9f0a0ec8cb7762f03b4c420cb5ee6bc761fc2a23d44cb72d71f0", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HC1 family": { errors: 0, deck: "07989c8671ad5c13ba7c7dd51e3b89141be0391d44866b32246de2a557994ede", book: "a14b0a103903514dffec96ce3ab7c15f80b96f523a694cfbfd6f85e8be757601", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "248a650ef54d7c28b326ca69b4dee60ddc28004b2a6a2a5ea7db06e045cc6a83", book: "db8783ac9b06de0c7e9e6282c3c919dcd1a8bb383300883d18d0eeae7b939973", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "4ddadc10e8771960ccd6670395a91f16016ecfd420003042850fdb98dc8ea4b5", book: "465050ec7e9ffc1c5acecce44386da850a4f709a04f16576729f6d4131412e62", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "7327b62d0f3e7b41910ad0cfd840c53af023afaa9b28e26ae8ac415069161a35", book: "ac15602db6aecbf5b716e88aee8b9c2fd172b55239c6d02861665d6d6f643544", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "acdbe5896ec4358628978777b149fe6cb7ed8597d587fb8492942df4b06de012", book: "55ecd75e1d324dc809b355be437c2c11750eb8a4154d2fa6a9aa7504b318a237", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC2 family": { errors: 0, deck: "0d7cfdb5c9838de3f662f539109cc4eabad4b41cf9a8e6218f416f99477652dd", book: "a6a4b31c6b6e59d8935c99716a147111845e3682004d22f41b8a2e92a4422173", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "7d3c406b59cef3d901eb55a65dc6bfcf77d31e70542bba93eccefd148e39b25b", book: "af6993ca7e03f368c56ff716ec3e3a83bccd36750b17831ab835bf2572716602", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "66ec938f2821a24f2474e9703d5c77d602bcd5eaa4df30ceffe5e8bf2bc2504b", book: "0fdc2862dc42309b3091bcc55fa7ca272e17cdd9318807c88ff8181cb71b55b3", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "0d76b48eeb51515c7d43d9855eee08a267863f10ecfd77c72be0416764cb7610", book: "635327dcd2ca20889b088969aa910133a6e6e0619a5776f2be91cc0fdb6acf37", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "e2c4ce72fa72637643b1ce06b5d2a4376667ce00c9b551fb29ade43181ebbc87", book: "fb9b96ca8074f04bf185f6a9162ade903e9d190026d8b7d03116e0c869abdb7c", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC3 family": { errors: 0, deck: "a1f0d8371030cd65b1b6e08fdfea93c5be24328ddca6f6956ac70f85e3e929d1", book: "4db074121eb71cbdb80afb506b03cb37a4b6cbb993193d06038e1c428dc0e79c", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "72ed311f083fb951d77f8cc3ae34def4652b97a8d8139f1e8eb786b408b32633", book: "d2defd64093f4f1cb1848394ed02a9ea973fc9fdbf8c35079a79e0f1acdfbb1b", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "5aba33a346518eb9a6ef101b872711947752fa68ed17f79b11f3afac26ce3fa8", book: "f9f0b21f363c8bc5e36d9a9d9b460bfeba090a4dca2467dab323bb6f60c4c469", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "caa518fbbff0607c5d18d289649dc47cf63c3dd80fa89e691d922d63bcd70a5e", book: "dda4598b2a4ab6b8560c3bb88bd8be57d75438088c23a26a4e6533e76710ea13", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "bc75ea5733de1b4f0af0bf5049422b3467637a8eac2ee2dbe0e5c46b28f0f889", book: "0d1c9a11e7ae91b7625471c71ffe618407bd13f9540b75b891e5e83fb8fc722c", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC4 family": { errors: 0, deck: "829979d65838a9d2153c800a7f3737ab139291ea1d940f62de58292cd8f35262", book: "d9da0c13818f3ab594b6c5a027d61fd8db6458e360d568a9565452bb74ae7b07", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "848d04a2ad2ff74fcd6b10dc7024dae4c23344e73de0a957158ea189d113f0c0", book: "89eedcefa3ee4303951b0abda7a33130fc4e87a2701ab66a9f6b4b2612e79059", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "c5a4d288707aa082fa83750de852d0e5f775d84aef9340b21cd7883037994105", book: "f1eff62af89cb66f4c56c3f0f92111f490583e6d6bbd9d7991b39459272faf45", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "2e10a78844858ca7779c0cf67bbc48c820a4c5de66066f241b6db8439ca9eb6f", book: "d033ddd22131c3373cb5c1675227a2a4648e6d5c6c14fa63fb4382bea7500e9a", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "fa9095b30bb93a28c14be2f2d98c0d5d6d68c27a2af80f970bee1401ab96358b", book: "83d4afb87286abc8984e5d58cf3d01eb91d87262a5caa1ea6af2e6aa19c7ee1e", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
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
  "Zp family": { deck: "31de15d5fb1f394688a3ad2166b5cee311a5d00c3675f8ae51731fe31887576d", book: "a2bfb8af8d342535e7bb1cfed4ff7746ceed3119c90ec98427dbf6fbefed56f1", vm: "ef12b50ce94e88e14813a9568e0e128808a123635b79c69fab12f6204f7bf5df" },
  "Zp client:cl_c8532b731408": { deck: "9330f2ddb176d8cf65a39d31e222e8612d5ea973ddc6e109a075fb6816404e99", book: "515d4be9aaf508ba50c3c77a49b07b73f2d2793392aeaf34c22ee4fc567164c2", vm: "ef12b50ce94e88e14813a9568e0e128808a123635b79c69fab12f6204f7bf5df" },
  "Zp advisor:ds_e7fb841f7877": { deck: "7af175ab06e3db0e432cbe671d83f2cc71f30aa18579a912719c8d9c0f14cc72", book: "6690c60e8a2cef9bf079c1c9d58d0942d57b0b2da60872501382d3b1b69057ab", vm: "ef12b50ce94e88e14813a9568e0e128808a123635b79c69fab12f6204f7bf5df" },
  "Zm family": { deck: "468c740263105af2b4ef21a4be8723d602829d9db816e5bdcc69157f3e05a402", book: "a211342604b5134845a0e416e5b8bd1527f851801ad46308e5614b370d6d5660", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm client:cl_c8532b731408": { deck: "09b5a1134c770a1f110f1c11957b81b5f03c6562f6de9f6cdb901e00853760c1", book: "db17fec9dd32a629c5b37d3d7fd359453f360c194b9a44f8f01a769a37676c12", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm advisor:ds_e7fb841f7877": { deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "709dcc6f540fda558ed57f63da234717428b91eecd5682178efe4055c07346bc", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Z1r family": { deck: "6cb2543f59aa3ab5cdcdae00c7ffaefabc31189b36ce0522ac330d20ba2e420c", book: "6255517b07b2e1dd773e483591d4382854339e8734cd00854e5b370b4fe9e022", vm: "8ac38c9cc461221a7cdf1a515ced68afb5dcbe3e0d99990c4dbd0ed7c640ca10" },
  "Z1r client:cl_c8532b731408": { deck: "493b8fab93bc9a6a9a08601cb75309af4aff2d8cf321d17e4751fd436f2230de", book: "ac4303f7076899d565d3a18a08c3790c90f5eecc791c0fed9174fe8b9ca7da5a", vm: "8ac38c9cc461221a7cdf1a515ced68afb5dcbe3e0d99990c4dbd0ed7c640ca10" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "f69c1662269b00206ee868d71dc1a5c927dbd6cd1cf3af96a0784fb5de0e6530", book: "71f84c6e2027b27fb3c5244562e0b6d4035493eb281484f6e9302ce6d09810af", vm: "8ac38c9cc461221a7cdf1a515ced68afb5dcbe3e0d99990c4dbd0ed7c640ca10" },
  "T3 family": { deck: "14d392494baed6efe6ce42115799629f6f2ac2b11395a382fa83fb85e2c25048", book: "15f7559839053de5b440b36ee9acf11f4be04b413c0b7435505bfaf39d53d527", vm: "060cec1e7669ad6dcf8d9e5fdd8bca8b9b35e3fc9556c4f76ac98ce3949e631d" },
  "T3 client:cl_c8532b731408": { deck: "786d1883b5d133d399c86f4f01334294f9f58631e2a06649259822aa0054e4fc", book: "a6c4f7622851eb79c6a82508c4342434418e123fc34857ef6c8617f2114481aa", vm: "060cec1e7669ad6dcf8d9e5fdd8bca8b9b35e3fc9556c4f76ac98ce3949e631d" },
  "T3 advisor:ds_e7fb841f7877": { deck: "cfae3a397cfe2fe5d55f8cda8140ca1cb0d24f81d9ca4ee26bc810f6ffab5762", book: "b84a1939dde009e3d7cef7ef9ce67bcf20c103ee57f6ceee7e7ec19f5e3b4925", vm: "060cec1e7669ad6dcf8d9e5fdd8bca8b9b35e3fc9556c4f76ac98ce3949e631d" },
  "CR12 family": { deck: "977b6de0a73f272161d3ed267410aaa586bc19cd8eb0098145cb0bdce4deb075", book: "4adb7dc85b339949e47288bae1ff9fd692fb7a1a3871d695ce90d01b69b1b47a", vm: "e4b888e6ea5921f833711a5c83656d470e2ab5db74fb54cba86aba21f04cbbc4" },
  "CR12 client:cl_c8532b731408": { deck: "8301281745dad560761f6ef2642cb6aaa537f155d5135ae69a7274867ff3be59", book: "3376bcc322ccb3c1626345b6e8139c2be3f5cdaf1a85d8db366671debcfc60de", vm: "e4b888e6ea5921f833711a5c83656d470e2ab5db74fb54cba86aba21f04cbbc4" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "8c8a30663a7620cac0dc9b340f1ec49cf614c66e5d04154e43a55279cbb7d90e", book: "f998bed8d03f0a7c5e486c7c34583e63d47c43293cf1ec23734bc6c5dabba178", vm: "e4b888e6ea5921f833711a5c83656d470e2ab5db74fb54cba86aba21f04cbbc4" },
  "N6 family": { deck: "b1079c1a92b22ba007b9dfc35e49cb68bb5345cea2c723a5bfaf5682c71284ff", book: "7ef0c17576faa82ae541458d3bec5b360b7ce44a02eacd707ab0e701110e71a6", vm: "f5683818d8c9630ed16f241f1fc452fbb67f72784034749ce251eaf7eb9679b7" },
  "N6 client:cl_c8532b731408": { deck: "93264e609efd1cf993c91177c45cbb191ac6a090fa1afdb7940769436ac6ef2c", book: "44c07ef5b333be33b3aef5a5af77f7e827f4d5aa808c0162d0f8a244e313073e", vm: "f5683818d8c9630ed16f241f1fc452fbb67f72784034749ce251eaf7eb9679b7" },
  "N6 client:cl_033a95d46079": { deck: "7b3badb3660dc17aebb903c0c1a7ff49ede97b7df67d42cbc0dd573cda0bc65a", book: "cd476b70f4ef254de584fea22b2c21ef957a782ad2009f8e01a55124b593c2ce", vm: "f5683818d8c9630ed16f241f1fc452fbb67f72784034749ce251eaf7eb9679b7" },
  "N6 advisor:ds_e7fb841f7877": { deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "9b1218678901e80a6ffa21aab0834bda254b64f4674063819754762487f59f3a", vm: "f5683818d8c9630ed16f241f1fc452fbb67f72784034749ce251eaf7eb9679b7" },
  "N7 family": { deck: "8b2bd92a2a455b78837241e436701d64106b020f44880cb28e145e4d5aadbdd1", book: "bbad3cc478baac21db97d2c35ebe6c68ecb323f546facfcb636d9b5ac438f685", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 client:cl_c8532b731408": { deck: "f18c255193f0bef5b1b3d9739937f638868e0de03440f328651f91904668e5b7", book: "a7d42780b4f6300343eb1f6c25890a2938ae10a93429cc21adb2324730483cdb", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 advisor:ds_e7fb841f7877": { deck: "3ac3d17121ea70ccb897495ce92790a91e7983027cf65fd1f7e2692bd725f1a6", book: "080199d98eeeed937f4a4fc49927a4bca17b5f5e1cafc831c33730d4957d9c8f", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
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
  "F01-no-fund-matched": "9a63c80f6adca82dbe8fef11edf3ad9d539ed9c2549c79e0e5d7a6dd843e4e35",
  "F02-only-pms": "cb8f9692280a853d7e7ed0ca1ebb1b53525508f8ae8f1e784e613420fcdf5503",
  "F03-only-shares": "30d87077516f5ea7710e2856f967642f240dfb2f130ce98d250e73ea5b1d2b5d",
  "F04-one-holding": "54052795a421fe63e2e05caa00b6c9fb94aa26dcf562a5b8217382020ab81fbd",
  "F05-two-matched-overlap": "2e305907852c6e2f76f39b8b21a7ae5e1ce5225e65522a7a0686a7c4aaefe2d4",
  "F06-no-benchmark": "45689d56542fa47b7ab211e091143c74e80cc320f5f2914493379ef7d9618279",
  "F07-stale-monitors": "ea2582f0bfb84948c3804b8d8cafeb629b14d7803b32eb1ac84e92d815ae5cf4",
  "F08-refused-monitor": "a6db574ff0d045bb120f1bf525c653f3ff43ca61764e0d34ecd1faa115afc670",
  "F09-no-monitors": "35dfeb2eb76fa95b86aabe251a10ec81448ad21aba677b8f7b6654c02566320a",
  // CR-0040: re-pinned from the printed values; the causes are listed in two-plans-no-direct-unchanged.test.ts
  "F10-aif-mf-house-cap": "26a7ffa3f525bedbb8a6d9b12cf030ddc9600bb03e2cd46aafe7b44491a19d79",
  "F11-synthetic-book-pack-scope": "35446f2cafb7dc981fb4934bbc2c99c0ff56f9a144a042524c05d7fa7347c4d6",
  "F12-two-families-zulu": "baaa0d70a8928f26b8707d7ff7abda5a5fb55b3c7d005190cceaa5f5217431fa",
  "F13-debt-only-invented": "8cd92b0d6f85bd8ade528563de850605f98625c81708f387c709f38942e5ebc0",
  // CR-0044: F14 alone moves; the cause is listed in two-plans-no-direct-unchanged.test.ts
  "F14-gold-and-cash": "6c07fceb0bf0d6330de6e0573f0d1de902859849d9b64b49a53553f02e553f10",
  "F15-perf06-shares-missing": "ca3e465be82b865a71b8c0c59985fff790208665154477c49664d41721af473d",
  "F16-shares-partial-lookthrough": "400794c6e26199db65a445c22b255d2f80e4941366adccfe09726051f8e171b9",
  "F17-shares-three-sectors": "c4247ed085aa2ee561b82b0304810717ff9b5c5c6958e5c14dd1fa64f213f4ab",
  "F18-low-coverage-many-houses": "98ea39edb0d721e589904e32ef26d024eaea0eee1e6405e7d83798c5755e0ecc",
  // CR-0040, review round 4: Treasury Bills are in the issuer table of this deck's DEBT ANALYTICS slide again (KI-577), every other slide equal
  "family-a-all-classes": "ac9201381111274b12809f62c66f0a0a9d29bcd29cdfaafb19e103f87ee5a50e",
  "family-a-fifty": "401ef671ae96cb95b16288101756948553f2e4ce67f2334b5300f7e3f51fd20b",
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
