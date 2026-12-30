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
  assert.ok(m.get(keyOf(m, 'client:'))!.deck.some((x) => x.endsWith('table: Grand Total |  |  | 0.00 | 30.00 | 30.00 | 100.00% | 11.70% (w) | 9.67% (w) | NA'))); // CR-0085: (12 + 12 + 11.11) / 3 and (10 + 10 + 9) / 3; the transactions cover 2 of 3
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
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "55bca42a67cf62416f274282ceb2623690299db232eaeb3926b0daa8c18c65fa", book: "1b539bf9642e34b36bc3f773f5e96936745b2a8f7e204c0fc33fb43ee658c2a4", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "dc2a52ae0e5f90aec33adab4302810da79f6c222f50cd459f167009102bddfd0", book: "b5d3696e1bbc5ac73c4d453196f196e76d25091c025c61355f81bb6b9b7a6cb3", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "da57177447e7a48c4d20e6151eed13bf0ecdc5b9be52a26e96858c0e1d4a66d3", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "B16 family": { errors: 0, deck: "452a44eda47cd958bb2c0490d6baeaa9f31550a84bd190473812b8850d4e82a6", book: "2c3db65b3a92e40f74b83df77129e97e93eb3ee1d9bffeeee7945c8450210aa1", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "1e51eeb1dd7d3571a5338d34187ac16b1dfb8efc5d7001efc1cd807341306e2b", book: "65220197d67a8edc48f68e9362cf0034af88d10140e2b92281c3605f961ae542", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "adefe16d952abad799a6a020faea8fb3b463236b5113f7eb651cfaf278562fda", book: "07ad97fed3c8b9280b133a8a953f66b8676df865ffbdd62e08aabe6c64155182", vm: "625d4acd53506c78ab9fddaffd53774f798c099fcb319d572bcd20fb67c1018f" },
  "B18 family": { errors: 0, deck: "f5ead8bf31bff62c07623ed04bacc656642648154f3f4b24957ac9050cf338c8", book: "964ddb6773d1fc59bcd6634ce853d07ccf4da30d5fbcd313a80630deb5ca8cb3", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "2ddc7de75cb8c15cbb36b8a1e293270062ec2e9b0d24fb7f0670e93832377d70", book: "c4914abfe8cdd0b1da2c1c0bb193f5b9d38dc5d317cfce3d1772b7f124908720", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "0967bfea4c1c105e80259aa032153d2f97b9f872474f69cef73c2f4aace02170", book: "3b2973f8a3e83644490c370518b8a4e5c16258f8fa8230ed2e9f719d751d4221", vm: "9a1e4c816f40bbf331258d63fa2d8ee83468553f3fb4dfb70d6539597b49dbb4" },
  "P001 family": { errors: 0, deck: "34cdf0e07c786a71ea87f7e56d4789d268c0de2868211c0e42538265915d990e", book: "31da1b0a202fb1338aa7465b4ae8dbfe48f0852e70fdbc2bd736a1b1a749fbd1", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "81be21a5a76ddf2c40b0d1e969fcbc825075bef96daee2a8d6266cf34105f2f9", book: "5f393c0ed62abefe87bae5ad97b8c9b4e799e6078114c6909abda774010b859a", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "ddc5fc1ada944be9a54d795d70fe12de288608f0be04038f71c8ae661dcb5c59", book: "823d1dc858fc2ae8b0675c3ad1e5794d8a8427d96ae89eec491618b63bf505a7", vm: "b4604a323eb77bdcb8dbcc1999245884dc23f0a7b303d9d27375292a789aeb86" },
  "M001 family": { errors: 0, deck: "55bca42a67cf62416f274282ceb2623690299db232eaeb3926b0daa8c18c65fa", book: "1bfd1984ff1eceb42278efe6a342c31a1950482e4e09b773ec9c092b87eea414", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "dc2a52ae0e5f90aec33adab4302810da79f6c222f50cd459f167009102bddfd0", book: "ca8a89f9ffa07ce2db4bc8b83ac31fa21567c6fecc1aefe3f79493347e08ec84", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "2f8a6c69f8c26fb23aa4b2b803e8f89e01188ca45aea11f4c5558befd9274444", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "HR1 family": { errors: 0, deck: "05a30cc97dab9d93bcf2a0b7d73f5a8a4544d69b318c57f426528cec315376e8", book: "5857d5517eb1a5bca859a31e1634a42d1b6ed4353b0a5ee580628181ea594021", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "cd82b60aef436fb6d61be54d1f0e7a8fe2d668bcc216d64e3c61455bbbcdb1e2", book: "6ddbf07d0f60e7b3e772aefcf2600ef5a70d09d26f2f04e910d6eb95cdd8dedf", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "895536e117b5b1daa60a874bd5f736c651f2ef58a0aab489b12cb257fa0f5cd1", book: "e235e23cf52f3b1c496de4a895ccb2feaaf210eb2758db4c3f30b5b0648c0f20", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "83680eea0c787ee1593fb7e27ed024148155d8bd63997c0d3849e37064f06812", book: "aa1d979686f68dc104c854780502c277b163526b98f2826bc7a3eadf995a42a4", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "98b7a8c8eb5d5209d9685875c1237a14813754a25a41f82dda93c9801cbdd5c5", book: "37c22b5e1d0ff4ca73be5d6681f430de5bee8bdf2991bad3bced09796d7db730", vm: "843b2d0ba970fc740b5683477cb7b2204efc3e4e46b64816bdcb17d00f6cfd7b" },
  "HR2 family": { errors: 0, deck: "c27a1cbe4cd7d717603249d2ab3b7c134e6565767a59d1d5865a3eba1dca6a94", book: "5b172724d5951e73d8e12903ce126ea5eea7add4e023d2f1fbcf07195ed06e3a", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "c0455d3792de7cb42e8fde123ec0b837b8f032da8d44f54c4d4379e9d8aa23c3", book: "fa6c0087a03076bb768712e5f627b0ef3830dc91a3a42ca0077307a65b9c05c1", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "7411ef0923710f8beb85119d197364e254967cdcc1eb143fcb008894b64b0c25", book: "d05498c5711fa88ec483619c18f8f8bc97f96e4ef1852ba827378767cd31b47c", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "42444ca28314ca8e29ac3e615a4004d1faa6627112ad9e1565283a22c37af8d5", book: "28031a2f26d26dda22545f451ff181dbbd6545e99b8b7682a3c58b285c4df7fb", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "09e8de82b913f2fc7d33f463245272e3da8094877746971caf66a05a69a70ad0", book: "ccbeee63604bc1f2b0c9415b3a6175357e012a0b22952e04c93d49ef717ecfcb", vm: "b584995ad3c21a15a6d88418d89e39e49f3e7b48bff601bde18b72a3d2b9ada7" },
  "HR3 family": { errors: 0, deck: "b3f0051c890664ca812b4d4cdf50b1fd5784a67ad31a8ec72be9d5c040ae4464", book: "925cfd8b1b1dbd35d10902e21f69903a312c45d24b6d1be7413d1f49749c52bc", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "a56d382fb5aff94115229261ac07e0dd384faab5378600d424bca3713a09f6a7", book: "02144b75058fa56ef9540d2bf9c86f50de89c30482de1cecda7f0f437c0fce60", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "d66c5ce448dfb2543dd1f111d37697ac6decbb6c30204b63c22811d09259d43d", book: "3fa288875c7cb226ab24f9f9db492bda5895f4b0541faa23e7eccbb3dae683f6", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "f98f9e63bc76e4c63cedf150861087634cf2d7ef7ee30aba2f03d8f3f541d81d", book: "3a81bc2e147bf97a00a68ac9d900df6922313520c43557d409556fac19dec3b3", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "c0b2b2fe74ef432b09a1c1c05a9b56858a5ea732c630c0433936568c5094e6fd", book: "1795a31fc03847f64b5b7ec1d579887a1d4c7efc25a8abe86699913fab067905", vm: "5877572dd558aaa87d972be5fec5a9a68b5e9bf263d86b72a4db49040529be7a" },
  "HR4 family": { errors: 0, deck: "915e56b918c61ac0e5c9b2df9560db544a973a9121b4e359d4a7ec4d1cd2ba81", book: "2b68e6ec2389846e9fb37a5d0c575b74bf52c655ea35de66bf5bcbbd3efcad3f", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "a50343db8f21ab8f76f4fef60d5024b4328e8a6995d76ac1811d309e02f8ef61", book: "f84cd98011fdb2a61e24201373607acfce6ba6178e0b3e1bc15d29ebde9b4eea", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "ad4338913fa4949623f8fd3bb4f8c8fe65c715df4768c46f3e26de6efc3c1712", book: "b8a45f0e4c26086faeaa62772072d61e76c6d4c88cd5ccc3f2fffe86d9637e21", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "7a81e01b1fc502e5c4e74aa5eb08037c8689a9537e42d7ff5aa61fcadb359c8e", book: "fa83b28201442887271781f43be9d83be226d72fa1b616f58c3386b8c796827c", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "f03d878bb121a00a7d9cdf19c4d842f46dbf3c422e40835c3de82fb7e35e0336", book: "b16d65bd9389ac701cb196a557da74b69eaca68597fa7189303705542d66970b", vm: "ef5dbfc2b23ca125bd8b2c1b919365028b8dcc9d002ec8af926ac733d7a2cb20" },
  "HL1 family": { errors: 0, deck: "3c06cdbd56d2f6ddbb83ca7f1761734107334af5cdf0f6171a42f6c62c709841", book: "8a37192ac5982322ea5fe70199ef74cdd43e4469a1a231bb35c2d416e4baf278", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "cd82b60aef436fb6d61be54d1f0e7a8fe2d668bcc216d64e3c61455bbbcdb1e2", book: "e10acd91c1d0fb52d07fe2b7284285a60eda08ae9e3165755e2725a5ab79622a", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "895536e117b5b1daa60a874bd5f736c651f2ef58a0aab489b12cb257fa0f5cd1", book: "a48991993b90b839f120a0f9d696914cebe5701257493192240271cae316f07f", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "83680eea0c787ee1593fb7e27ed024148155d8bd63997c0d3849e37064f06812", book: "7a69529e66f669928d7a833607d2c17a821f42b2e4f39a619e23b581b4fe4f1a", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "98b7a8c8eb5d5209d9685875c1237a14813754a25a41f82dda93c9801cbdd5c5", book: "5f046ee7133997ae026e3ec8a1cc9ddac09758f2249675e5de34f4f7c6a22ad8", vm: "8317939736a87671b3f3a10691f9f2d62bf33281840c71d3b04596c068723f5e" },
  "HL2 family": { errors: 0, deck: "1ad08b86e82bfddb02664da662fedfe0b92b7e2075545bbeb8255947bae35559", book: "9d883e4ee3b173ef0bbaee1e4c2f9a362915eb939ba4831106ba640fc293ef15", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "c0455d3792de7cb42e8fde123ec0b837b8f032da8d44f54c4d4379e9d8aa23c3", book: "0125392f5a6d7009ff407d8433f0c1dc66ec268b00831078a0ea476682108e41", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "7411ef0923710f8beb85119d197364e254967cdcc1eb143fcb008894b64b0c25", book: "cd13a17222b6288f55be593f0f48a704b45ccc4fc46d80946675c718e5adafcc", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "42444ca28314ca8e29ac3e615a4004d1faa6627112ad9e1565283a22c37af8d5", book: "f912da3f0ef2858c5c5dd4e8be034f84a86b4bad023f17730a73eaef926b4fd3", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "09e8de82b913f2fc7d33f463245272e3da8094877746971caf66a05a69a70ad0", book: "0fb1ecaca8228dc02b4fe881d71684f8b00a0c832e61b0e05e5a04b553506ea6", vm: "c68f9cefc606907ca77d4cd8981aa141d09da3f656cc2c4ba9fd4cb54b297901" },
  "HL3 family": { errors: 0, deck: "61b4c2c2d6356eec03a58a094e22ec373a6b5c068554a764291f284bed77fbb6", book: "a88a0c0f6976b82fac0c7a64c58442430577f3703a5b4d9ef4dbfcc1d9c44078", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "262c4b74cc49adf7bc08b772e75797526c1d9483fc0d0e7b8db6c0d36de079ba", book: "43684c4fff4ca96a194030d0b894a7094fbdec6a3bbad8c1b11d9799ecc7d48c", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "261f0932c864781de8b2486cf3c97cc9c111f3fbdcf5a0b82b04d5eb5ca03464", book: "7d744aa21ac6128a0ca120b2cc9c207bf7f97b810fdba970f8b22cb8c5283b06", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "b4d6ad100bab80ec136f58e778ef3507d752b0e80f884f1593ff93bd94a3d30d", book: "1eb20822396fa4a3c30b629138bb23031bb902e3d7fc4d522aaf761be55300d1", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "4eef38f25e64a0d4c7bf93ad3821fa648b806191833f39bbbf1260a3c9eca0bc", book: "30eb34118fceb3def7282a6ad79ed6ae07bc6b9018b10dfba8b5e7fdfc28a2f2", vm: "c5f0710ae994e6d36718a6563ead858209bea74a3bcbf08e5eecbef45ffc3188" },
  "HL4 family": { errors: 0, deck: "45083cd770e31eab33f5a8603ea557b41f819b75023c26b463a5ae4d2ff6e637", book: "a21914b5728e50ff7d9aeb6c2ada35ef6d789c4d6da8dce1edab13d2b259c35b", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "a50343db8f21ab8f76f4fef60d5024b4328e8a6995d76ac1811d309e02f8ef61", book: "d7e59fa5354838e6618cc74dd2b070bb7ea2c42157fed3f4e104aa60de9473d3", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "ad4338913fa4949623f8fd3bb4f8c8fe65c715df4768c46f3e26de6efc3c1712", book: "301efefbf5f6479673b15f6f8df7f79ad91767c0c05aa497d1f5d412282ec16e", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "7a81e01b1fc502e5c4e74aa5eb08037c8689a9537e42d7ff5aa61fcadb359c8e", book: "d5cfe7fa83e6c9ebac59b660f17e73e88247f69149bc663b2065e1e54ad024e9", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "f03d878bb121a00a7d9cdf19c4d842f46dbf3c422e40835c3de82fb7e35e0336", book: "d85fa14db522f7813af15721ff33ee4a6e32f3322c700dbc22ccdc6b96519449", vm: "465e87c17cf6c00df7ca614fd501434bc0688352f7c69aefb86a7e35da0054e9" },
  "HC1 family": { errors: 0, deck: "eb875e2464e388183cc8e228e017e87afc36ce715b41935e0726866a0d10d2b2", book: "fc85379cbdef7e9483681a31948eb1e5abcfd6389d029ab50fd3dad3f772625e", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "b6fb8d18fcd45562ee36fedcd74ea596b73713902dd6e20865cf00b5aaed9d0a", book: "e7b4db20a62bc50920e4a039aaf8e0b5f5e4dacdaac016a5c8519a5bee25e017", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "b6231b943eb536acbf2b2b18eed2c6c99986cd6a36ec35034b26004ef6931ba7", book: "8c9c437d2a0d74fa5b3fb06227bc3c2b73538780557263f5bee250f4b00326c5", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "3205feadb0aeeef3a6931b99d8f2be090a0f6321aca1e0246881601583289163", book: "81b031653678265caefe3c3bbbf23c933a14809345d9df527e5c68e4c76681b7", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "f8d0ee86ca74b425034d983fc77e5f7ab1113b3f32de3928d4b24bcd0f25631f", book: "feaf8e403043187447848f8e415eeed2d1e1715548059a8af538882e57acee65", vm: "ea8145cb47c02dcad88a4dfb60c02780bb57e3da415891ab8d72d6057208fb50" },
  "HC2 family": { errors: 0, deck: "8e9bb1c010a27693e19e638b6b773fdae35945b3064caf46621ed683a5e55a64", book: "35541d21b5cdc630191bf8ab0472b8f2ae51b0e59d16483020b4b3292def4130", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "49df8800f3e636523e3bea683ee5956bcae5c1ece62f37ebb5d2b26322106805", book: "e053c170aa8f020ff3cdd3d47142d6f263a98b47118b4c5878abd2b210d1ba6a", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "a9449ae80ce8942d09494cb77180977154057de34bb1f863231ce342922d039a", book: "47422e982f1817855644a823b60a65e891c59cb982394acae3e71b8aecd5264b", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "678d85f6ea581210d6b60ef0ccb0ec0b5d9d910ab5c450b74916a520a6ccceac", book: "5cafc5642195199ba1691ccf9590d77b10c212626d808f01d68f9d346480cdee", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "4d4bcabcf14607fe594d3e822dba7c28d3998bf08012e573682ea9073be97701", book: "553cbf4affe29a3087b42155b2adbd0e85686cfc5a41767f6d8bacb6173027e8", vm: "0f7cd6f9802303c78f86eb0024c5d9a36ac9609e9e7eea20da408736ba24261e" },
  "HC3 family": { errors: 0, deck: "9192847beb77948d03d731f721eaff3b42a1f20e1fdca979a9ea09bc5e4d0372", book: "6453515db083506672a7f33e2f1a1aec9d2ff10b720299b1d3d0a7ee844fd0b5", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "3d7c8612736c53d35c94cb5d1d16aac10a5ba0fcb0b99eddf0403fc0d2b49575", book: "b57e97db3a5030b4b825ab3f7fd486fcb3cf707397a0722610c4b4021f397fef", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "97eeb6129bb05ca6d90612b3fd15d76cf18467123449d492785e7333540c98c8", book: "533e3762a189fdddd724bbe640c1a76f3c963524cb1d4ebfde146de3256d3c42", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "59d3318e350ca6e6e37d10ee14fa2208a332f0e9c9e64b5e4eaea9fd99af348c", book: "4016e20bdc4ae16ab228834d3873fb0c907d223e4eff3c93811bb2716ac58b3b", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "d22cb9961649d9a3cbeb4b4468b8df0449375b10d982d5a4a7e76a04eeeb628c", book: "86e02b82c34220b04f431ffbfdeb9eb090f45061ab4929fcac18563cb39754e6", vm: "d1b99060f9320a0ed93a3b9a92c781ecb44b98b0b9d042e8be899dfcee626227" },
  "HC4 family": { errors: 0, deck: "7be4928c2a601a8bc09970a261623b94a614521abc948796b42d33b63b2ac472", book: "9eb735fe140e640319da86c06eb7448e3014fd886f7de2c85225025934940988", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "c3f37308522d9614e6a759e442a894ddaa14046d7a22c387202b5dce839a1b2d", book: "acd5b2bfa5d07b579be12e784f9c6dcf875cfb3f1ced25a256447323a1ae5162", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "4811137133b7d71ad99a7393dd44a4881d5a6f3ed1d609ca6b5ca52db475c137", book: "1b405c49a1c8cde3ed36d92bd1c5a504e72fa7d5f4b434658fc574bee8e8ca0c", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "0d0940349289b4bd303ee4de41359907fb35d4cc1d7e39345527bf000f7664d5", book: "f6a1c5ed0165d2706810836fa5bc55d41969dfa572824fcbd233efcca60f5d01", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "7f6920cb975beca0f54520cfcd2bfca33aee58dd207479c48fdb4a9e269a5edf", book: "830c9821c8759312c7cb918eb4c27666b9382f62446e7cf922aa8536ef013dae", vm: "74371589d737c2969e2ac3057b7d07c7a7987238294b32308a407c08baf90764" },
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
  "Zp family": { deck: "f446b09df8f3b7bbb4a8e088c197b87eeb21531b9beeb827767b93e36fddbd10", book: "1b29e8234497df319546e86be248b407423f189d7595ade41c0f1fc59e737780", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp client:cl_c8532b731408": { deck: "5c5b32e54174e50fa4c86eb31d483df12d1b5e2aa233178d094f3e5471679b6b", book: "efb2a2650237afeeef76a72f55823069db1da061ba3dbf7b0264d6119f854aa5", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zp advisor:ds_e7fb841f7877": { deck: "2c72815d9218505f013559c56662fe1bcc0efb9238d55822560774db68afeb9a", book: "ec046e8e3fd7dc2c493524dbff9140fea9b5e6335c16502c89c09c3028e4ba3e", vm: "fb121f889fb21562d31f56fe1f10e2872f5ed914adec9e0b4438a186a9764a8e" },
  "Zm family": { deck: "55bca42a67cf62416f274282ceb2623690299db232eaeb3926b0daa8c18c65fa", book: "c7c85141397ba0cd5205f869aa1f947a8bb7f6d49b81071c05ef1c7db7d11aca", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm client:cl_c8532b731408": { deck: "dc2a52ae0e5f90aec33adab4302810da79f6c222f50cd459f167009102bddfd0", book: "beb97ecbd4aa063afae27408c6d877e3621dc680817e4a76af2d3f1fe5b53cfc", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm advisor:ds_e7fb841f7877": { deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "b90a459d1e1d791344152c5b2471b2fd55a570a457df5fed53e94c27264b650b", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Z1r family": { deck: "b31788cd5c611698adde18c0c131d136440164695988211823a599a8bec1601f", book: "07e749ecb5bd1ba82cfe2e71b9a5efde916ace2c44e081fa89bcf78f0c7da8a5", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r client:cl_c8532b731408": { deck: "450c2bb534ff3382bf21f52f68de00aaa65abd1bb2eb73164a0a3908c1d4bacc", book: "ee5092f2cda5574809993267749490a426e3730e794820c2c0cb4a68513fbcbd", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "929ab127a6b620645e1aec7ea6a45d7027d2b8b5c37e979900b0c2d53115b65e", book: "510f12ad5fc21cda8823461ea7286fa0a42e4bfb536b5736a6eb1dd4e5ae3587", vm: "2ac6549b4dddb860ea434ad3624a128d6dba82f97dd780ea913add99d835e601" },
  "T3 family": { deck: "efebcfa76b109586e1901ad8a4344badeaaa7c56209c944286b818a32cc08382", book: "5f0e34e7ffa6794fb223a7a9effb440d23c7c1a7b269f49b1034fc55e90ee626", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 client:cl_c8532b731408": { deck: "494517310df1885da38ab205452db9ace41d9fc04d548aaad4e0e20b879fee1a", book: "acc8ddf2c6119279bbcecc05ef635a4a89d342d35cd98e4cd048ebc132f37db2", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "T3 advisor:ds_e7fb841f7877": { deck: "3ff5fefb8d215557a8560e0fe9ab4c3ef681ae50648bd9f63ec0332f8005afa4", book: "9ce7155c056b7b9e889642789db09c02f3dd5ef1bc48b0aa099d13d6e7bca2ac", vm: "f45ccc6c35518dbe2c71a95a9b0f6d76d0e7764103f1ee1ca30783db4b9547e7" },
  "CR12 family": { deck: "f144acd2eb045712e7fadfb557e0d5cbdb85df01fae8728ffff572909cade43d", book: "d23513b1c1e38d83dd44a14b02c6f1161ee0b83be7aa08dd3eac99c647ccbc88", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 client:cl_c8532b731408": { deck: "785145fb67847ac22b7b45ab635db09b4b3e3e2316c8781c6965985161eaa2ad", book: "84a3533961217d4f95eaab8952516445a9fa56480ce34ffbf009620856655b3c", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "1d22625cf6e9d69e1b9ea2ea4c948ad35b839a6f7d047d1c731621d441d3a8ff", book: "a383669ae51ed40625a8d65278a0503c168828a28ea9921aa503ea40c47e3d69", vm: "84036d3cefa1ac75cee6233c2c245e462b9479c5ecff8b40f4f0e335a1f3ee94" },
  "N6 family": { deck: "00ea8569076c415debbb032778e2178a0da0aba00cd28dff87d72b7caae70c66", book: "13937f8fb49135fa5549ce8bd67c4389a1edaf9cf4793d17f5b886662daa528a", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_c8532b731408": { deck: "83bdb6eff905672ea1ebd6131a58da9c711f9f227d6d06bcd10c64220b9a7cc8", book: "362ef4827de0ab6c3357e34924bb804f7a48b6c9a68164d150f66255f79ba313", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 client:cl_033a95d46079": { deck: "311688a57d2a9069fd36a04c8867cd27145e1aaa93fe3f922b9906d3cb311c0a", book: "3dbbd601189db8cfc2f23406c4c95bec6e2f5c37ed497e6452ab85166b5bb4b3", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N6 advisor:ds_e7fb841f7877": { deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "1c00693a455ddd7c502e8e5deec557e71d226ef4cb3eb899f6e2c6395748c874", vm: "fc6a59f5ed5f81e9346eacc7dbcd97f743c2065f98d44081133d00b7113e12d6" },
  "N7 family": { deck: "d806c2c980507822817da15d40e5f998ab80434c56ba617f4c3aac32ed278ba9", book: "6b91d8eb69e93efd5bc5776f65e64813c8ff2e0ff4cc56920253d95894be2e21", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 client:cl_c8532b731408": { deck: "1d1d3599de63d93ab2fe802def659e5d1ae7534d28818b9923756608553f6893", book: "f1cd29845c586c2364c2374de07edc659157df9fcd5bd3518cbd1280572937c0", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 advisor:ds_e7fb841f7877": { deck: "3ac3d17121ea70ccb897495ce92790a91e7983027cf65fd1f7e2692bd725f1a6", book: "6537fb8e4715942e7274c224f653d1290c4dc161d991e58ff44e885d70341877", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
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
  "F01-no-fund-matched": "816c5e25bad93e5139e821e9783410770af49b6a8229d6999ad3bad2eebc4a0e",
  "F02-only-pms": "da3a6f5e866eb296fe45637acff4e4d88e94fe123b9e0d8eb2ff2fb91d397ebd",
  "F03-only-shares": "23c055a598e97a61b1173ff33ad101bb042d567a2a266cb1d17f2a055723d76e",
  "F04-one-holding": "bf3e0eb2fbbf4727b419d9a9854bc87cc5f6061149e0cbc469aa5ae20840b556",
  "F05-two-matched-overlap": "7dbc7a1b9caf6541b64b9a9ced30e976a38d6b3dec15dd342f6de58e23f56465",
  "F06-no-benchmark": "3c39a1385ce2711060736eb8592ddeb0ddb0d08ae81466b6e83492c12a511fbb",
  "F07-stale-monitors": "3672806ea2353c8893244d578cd9aeb402aac5d8ca9771a17293c36d9a148753",
  "F08-refused-monitor": "c64b42558cbcce8f25eb1da46799ef57ac4605ae4ff7c36aa974cf3631cfe36f",
  "F09-no-monitors": "f67ae5d4481a93f1025fcc5a797447c3e02d4480eaba850359512deccc16e021",
  // CR-0040: re-pinned from the printed values; the causes are listed in two-plans-no-direct-unchanged.test.ts
  "F10-aif-mf-house-cap": "614caafe990d89af9c9f55b4b65251e841001cbcb3a7eeec195106c112fd9424",
  "F11-synthetic-book-pack-scope": "bf2327bcc16ffbd6e260739a82379b83683634e7d2b4419c3f91da60a74f3103",
  "F12-two-families-zulu": "ec1bb2e401886fc4f53b40a596af7c290b55435c8d0c9eb697a587b1c56c1a22",
  "F13-debt-only-invented": "c79b1bdc13a33f3549573703f657b5566fce05d511b91427bf4e4ec5a882b97f",
  // CR-0044: F14 alone moves; the cause is listed in two-plans-no-direct-unchanged.test.ts
  "F14-gold-and-cash": "a07997bb999256d8f976b628467a569bf59d3a5525125694bff3e5fedb28490d",
  "F15-perf06-shares-missing": "819a812d25086340178457d76067df23f6afd78c96cca42f4652ee799deaeb39",
  "F16-shares-partial-lookthrough": "bbde5bec41309913578229ae9d8022f81d17b8f2b4e369bffc9d3369a1a2eb3f",
  "F17-shares-three-sectors": "d2ddd0712bda5343200f296008f0e94d23030cecfa3f91b6bf14052189ef8ae9",
  "F18-low-coverage-many-houses": "886b11be844f2265f6616ab5fa36805b88221def118edff3a04afde1e2d5b21b",
  // CR-0040, review round 4: Treasury Bills are in the issuer table of this deck's DEBT ANALYTICS slide again (KI-577), every other slide equal
  "family-a-all-classes": "025a6ab1c15eb80854f7347154ff0a7ca29a7f4baaa49938b545d3be63405987",
  "family-a-fifty": "80a1d60e0f7cb048d4c18cc59cc1bbaca060e6142dbb442cfa4dcc63818f5f90",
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
