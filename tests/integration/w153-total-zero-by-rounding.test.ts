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
// The January join (W-319: CR-0069, CR-0072, CR-0073, CR-0075, KI-599): the deck and workbook digests below that moved are re-taken once from the joined head, in both zones.
// Compared part by part with 05224ccb on the 20 deck-scan families, the two-families fixture, a book with a plan and the 188 books by scope of the w144b and w153 tests: a deck
// moves by Contributors and Laggards (the order of its foot, "since purchase", no contributor at 0.00 or less, the note on a fund in both lists), by the header word "Unrealised"
// and the caption of Portfolio Holdings, by the same word on Taxation and, on family-a-fifty, by two SIFs counted as SIFs on the Performance Sheet (KI-599). A workbook moves by its
// client sheets, Fund IRR and the Audit Log line on the deck. No printed figure of a row that stays differs; the contribution of a fund in several folios is its allocation times the XIRR
// of its row (CR-0072, section 3), which moves one cell of the parity book family-a (cio-batch4-step2-pins.json) at the ninth decimal.
// The section 4 (vm) digests move by the keys of the lines, the basis of a list, those words and the lines that are no longer contributors (CR-0072): compared field by field.
const PINNED_REAL: Record<string, { errors: number; deck: string; book: string; vm: string }> = {
  "S3 family": { errors: 0, deck: "ee5f7c480ebb80edf200e3f6ce84dda7ea59173e2e9ae15f2463e9e6fdb76ca9", book: "def88e1fefd43f16cf2d6fc540857926f4ad3c959bb98594caa758f822a0edb0", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 client:cl_c8532b731408": { errors: 0, deck: "411c394888788bf7fc383601ba8d71bcb1a4405d731b150477a43821aefd29b5", book: "e6c6196874cfde04e4c14ffe21f8e3297d953b182cd68a49eb0b97a356aa7660", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "S3 advisor:ds_e7fb841f7877": { errors: 0, deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "081f019c16c51ae1af1da6c1afaf7bbfa97b443f11ab705099525e793122c3c4", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "B16 family": { errors: 0, deck: "93d604e5fd93a3116c18d886b2d1efa520959ae5af54657fdeb6e3bdef11b025", book: "8c0b1f9d2ccae3f380e9c31c96ddba465035b6e9034b071e3951a7c47fa0829e", vm: "498db3bf528356620aa8a8f6cd515601fd6c2af95ba0ff6b05a5b8374d82cdbc" },
  "B16 client:cl_c8532b731408": { errors: 0, deck: "b5444b79b9e0c1098a6a9fb510c627cf62346b40b3b3fd2b01077a0a5c4ff656", book: "b611bfde13bfa934e17588f63c7e6dc95fdee55cbaa312b84a9175cc659e663e", vm: "498db3bf528356620aa8a8f6cd515601fd6c2af95ba0ff6b05a5b8374d82cdbc" },
  "B16 advisor:ds_e7fb841f7877": { errors: 0, deck: "a6049a8735855beb2ef8250b50b0eedbe21d9d0b7a4d0ec4f4736998fa6011c6", book: "c1b22a1f76db7911cec1050b9587f5ef79cf388aa880e6c95169bcd0dc744a65", vm: "498db3bf528356620aa8a8f6cd515601fd6c2af95ba0ff6b05a5b8374d82cdbc" },
  "B18 family": { errors: 0, deck: "70c9425e5de23004fe11e41e9d30d10d31970d3c4f9475aac918321abfc3e51b", book: "9b555e8daafad14833ac05f49fb3f60d9a2d3167d2ea88c8cb243e7435c650ea", vm: "5b67332c35f24e882d2e33076d1716eab6457fdfb3c2c8e17d54991abad11ec4" },
  "B18 client:cl_c8532b731408": { errors: 0, deck: "7536efd0cbf46bb73edad1de1498a1950fbb5dd8c511c7ce26b18bd798f77170", book: "45aea22804df577ddc49d29bee89fd83934b2602d2fe36d0c2b77ddd42a4a519", vm: "5b67332c35f24e882d2e33076d1716eab6457fdfb3c2c8e17d54991abad11ec4" },
  "B18 advisor:ds_e7fb841f7877": { errors: 0, deck: "35f721d9fb31e93ba0bc8271588ff12832e948aa38c99d2d86d2cf356423333e", book: "a958652d0fac643c1036d81c2370fe2d6df96d5b83f1657f213bd17b216b7ea5", vm: "5b67332c35f24e882d2e33076d1716eab6457fdfb3c2c8e17d54991abad11ec4" },
  "P001 family": { errors: 0, deck: "e4097de2581669f2270ce4d4879a3be11c999d5d7837ba2ba792d3ce70a5746d", book: "d5209047e47286cac4deb7805d9e66a4952ed8cab058695fedc11c0b94177785", vm: "0f3a7f504a12fbdf13421edd79d8da29cd75a07bac64d1d7c5f2033d407fad20" },
  "P001 client:cl_c8532b731408": { errors: 0, deck: "86995cc809f4392649e9488338e258bcdc63c0ee05630e266558e8394af3048b", book: "585c92d01019cfacf2d84a053c29d9f429a5be09b1add7a5f165c274d73e744c", vm: "0f3a7f504a12fbdf13421edd79d8da29cd75a07bac64d1d7c5f2033d407fad20" },
  "P001 advisor:ds_e7fb841f7877": { errors: 0, deck: "2cee1a7d9b03bd66e9892e6d89544b8ea10ba81adcd9cb6636be42bfff2d3a8f", book: "7403950f1eff10294f7392a753700d42421efb03702255379c7659df0c1a9d78", vm: "0f3a7f504a12fbdf13421edd79d8da29cd75a07bac64d1d7c5f2033d407fad20" },
  "M001 family": { errors: 0, deck: "ee5f7c480ebb80edf200e3f6ce84dda7ea59173e2e9ae15f2463e9e6fdb76ca9", book: "94da087dbcf77332f7625695ef20e2d580dac6072ced78de0707b0a481f9b009", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 client:cl_c8532b731408": { errors: 0, deck: "411c394888788bf7fc383601ba8d71bcb1a4405d731b150477a43821aefd29b5", book: "f3ea1f9dc83b108919d784434336c3feffdfa476995a6fa3f03727f8e1a6a986", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "M001 advisor:ds_e7fb841f7877": { errors: 0, deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "fb4e6e259d0659d178ae86d493ccca4a3e9958deb17940198c9fc5f6ed3f8dfb", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "HR1 family": { errors: 0, deck: "6dcc344abe42dacec16b92b7871b200def39be04edbb7963cf9c41f123c8cfcf", book: "ad3e67040064d6f79f986203ed2c496b16d74dc145516a0c3fd9c901d9765e82", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR1 client:cl_c8532b731408": { errors: 0, deck: "5c925a3bd33555510423d4dca4e81677423f78436395b464f3b4bad17b45cf5e", book: "f03f9fa8209cb221787702b1060a78421f556579ac479e8267c58efc517687b2", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR1 client:cl_033a95d46079": { errors: 0, deck: "c2a234d6c1c2323dc62adf014be9a4840269422eddad20019b90e75f275421f7", book: "8ea8d9b55aebc60c1126e68f3091e7f3591745796ce10bf7d0cddf0522a0a7aa", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR1 advisor:ds_e7fb841f7877": { errors: 0, deck: "40bd90fa589b4f851a8c96613c72a55174e21c9ff5549b83f60814067829dd95", book: "b120eaaff86be0cf884779b3b8d5519245914de447fafa82285164487dc9b342", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8ac8dabee50651dec9690aba62358df27568a8bd50e5fe70c180a44dd9087b29", book: "85db568b41645281d1a0d2516b47d3244c58edb590f14d9bddfb42aa4d287e67", vm: "2691fcf90ae6f928a912d72741f0a9e8f5dad55f911f57946292f3292a2eb871" },
  "HR2 family": { errors: 0, deck: "b51c0d6ddaa089803d0bf97917f47b17e08e1133ebf65f9d4244d7e6453fa256", book: "9580ea0a3746b6847c0f3f962e46a181837841bca838b69064b9a4841c4b3023", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR2 client:cl_c8532b731408": { errors: 0, deck: "6c3b97ba6c1f51e45e15af4435d275d64cff93b1291d57fa738d40561c764fd6", book: "030aea21c0342a5fb2a2f3d5b31f49fffb1097d17b52debb439d151319a44261", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR2 client:cl_033a95d46079": { errors: 0, deck: "97e358cd5ad45447b53549a7d379dbd50485a3bfb0a16e39e252807c756664e1", book: "fc7684e63a12fb3369176d390a20cd2ca1d1f11eb1e53dd715514de7f04e59b5", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR2 advisor:ds_e7fb841f7877": { errors: 0, deck: "d36bfc9b75bafb704c1b7705f914a4f2b186238442094f935542ab36c3e879eb", book: "a7be60a5a841778dc3f8d544580edcb28c56e1c3b2448d57498a01390f925689", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "72d9498f5644008acf676840fb6df84c6a4bd17df5275bdd17b6d958f34d630f", book: "63a56d6454126836e125e569be396707aa781f2b2b2117a2d69d9d3185850725", vm: "1290287f4d58d80d431c384e2f3ffaeed22673b1e826431c8bd1348411a1b4f5" },
  "HR3 family": { errors: 0, deck: "c29107cc39b5ff3004d19c35f50de35673cb5d148cacb47ef096679994601930", book: "dd1024eda95a926d611629ce95c53b794d7642e6254b039eebc39377b398650a", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR3 client:cl_c8532b731408": { errors: 0, deck: "6cec394b4bd86c93fd088e9476426daef638fdbbd562e4b110d8d0e9442e95d2", book: "c189d20e6bb4739ed9650b345e9492b27ba0c564caf65b99d35cd1c54f18b467", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR3 client:cl_033a95d46079": { errors: 0, deck: "b94c48f8c3efc0a9332b4929c2f72e0e37d38c38dc461997bafc916647dbb441", book: "fa7b4139ee6579060071057a3c4b2448c0a97292eaa2badb113e0eb1e16cf4c5", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR3 advisor:ds_e7fb841f7877": { errors: 0, deck: "67c3c873e3a23f5167494d0a7d56ca008b55afe216937a3de4cca2fd4b2ffaae", book: "9757b30204d27b531c6c85b580b7f7e740044292b2b0db4efb70e73a88dc0dc4", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8ad6f90f288cf48d6e30e76772631b24f07f9c6327455ccfddc0104cb02ba165", book: "291390614ead4f96027989344677d7d39c414e697bf0a477d0b155d2e501983c", vm: "e044389b142f4e4fc84e1f780a9e8c09a7b28cd7ca1160a0dc3ba4a5de51ff61" },
  "HR4 family": { errors: 0, deck: "7cc151c87d2257cca71b49c15ccb15682e01dbe1acefad4ab3d7603236fdbdd9", book: "f354f746329c9a7729404d799d45727b228b53871cdd8cd1f763e3949866e179", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HR4 client:cl_c8532b731408": { errors: 0, deck: "ff296f72f8deb79f6766b9863afab64edcd74dddb0124b73f08099f130cc9b16", book: "7c146c7b03fc43b2cfdcf8dc75d5f0e65a17e463dd5719371ba3f9a3d36d84a8", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HR4 client:cl_033a95d46079": { errors: 0, deck: "349e04dd6aa2ba3f66bdb346d952398ac22ea697e3c0b23307d1545d224345a8", book: "10b3d2f1bfa0bdeb732959d9f0c7615bb495a98382d9812d7ede5d9a6ee891ef", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HR4 advisor:ds_e7fb841f7877": { errors: 0, deck: "f6c3b8fb76e3313a7a21c32230a300cbb6272e98bec279f7935c33de2991a09e", book: "eec58c45e8fc2a155d141f142b27c320849ccce24516b1ab4173aa0c1d569fc7", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HR4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "17f13b4714ccfbc78687714e47a7afc5ecb3fe0e6d050ba76ac5d284fbb3d00f", book: "a3af9b4c3f1f5216505fe154f9ffb35833156f42afbf9a198e5b0ace84f4663a", vm: "ad2e64fe04155eea4c1e287f3ca7f68f2c4c7d0f00a296b3a868d35ddba5661e" },
  "HL1 family": { errors: 0, deck: "ccddd7a06ac73c3dfd8ae133aff8445a325e6ecb32251d2264318744e81b0915", book: "cfbdc89f4c2685b554bcdab42b391e729338e324a97c2c6c1af7b664091fb269", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL1 client:cl_c8532b731408": { errors: 0, deck: "5c925a3bd33555510423d4dca4e81677423f78436395b464f3b4bad17b45cf5e", book: "50a005c71291df00a5e084f9441fc0f11a2a1c4fac1312c1f342cddcf0082141", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL1 client:cl_033a95d46079": { errors: 0, deck: "c2a234d6c1c2323dc62adf014be9a4840269422eddad20019b90e75f275421f7", book: "c9692568f2095df38f006c8cf445222d8285e9777d6136b17d160b9b3f46bfa8", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL1 advisor:ds_e7fb841f7877": { errors: 0, deck: "40bd90fa589b4f851a8c96613c72a55174e21c9ff5549b83f60814067829dd95", book: "00c53fb67d7464e916315a36bb6644e446e26fb2e2b08f8de122d8cdf776d83a", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "8ac8dabee50651dec9690aba62358df27568a8bd50e5fe70c180a44dd9087b29", book: "03b7f566be2c18aefe502d24fb4caabd68e5dc8c5486e3bbb83065ff0fa302f0", vm: "0ca21a1761055763c1f3fe60985bc40d240a2d4d3cfc0d7328fb54a398057e88" },
  "HL2 family": { errors: 0, deck: "2a1d496dc2b4a448fa1f345b73056a84bf7dd31a0aa93e5bfc7b97bc297f3467", book: "0f6ded4220316663d5f33ad87937401801158068c47eb7bdc11f1d4cf19d8bf1", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL2 client:cl_c8532b731408": { errors: 0, deck: "6c3b97ba6c1f51e45e15af4435d275d64cff93b1291d57fa738d40561c764fd6", book: "c6e68e43319e4e76f922c0b06be22a9fc1fcfc4849a24284c72c3e615ac2d7c1", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL2 client:cl_033a95d46079": { errors: 0, deck: "97e358cd5ad45447b53549a7d379dbd50485a3bfb0a16e39e252807c756664e1", book: "fd6b8c1dafdb7e4bb749da698dda38d22d77bd42bd865a767f51fc8c49b973fc", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL2 advisor:ds_e7fb841f7877": { errors: 0, deck: "d36bfc9b75bafb704c1b7705f914a4f2b186238442094f935542ab36c3e879eb", book: "174090ee7f5247b64d6ccb2224bbc8d0f58f5ddd6ae928b8a908aa6db0c6cb73", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "72d9498f5644008acf676840fb6df84c6a4bd17df5275bdd17b6d958f34d630f", book: "7af96585e32426b76a8eb8cf60c5b9c7166ad5aea1420fa69ee55e40ceacb488", vm: "36e84fb5144fa35ebbff9173685839154c044572cdc7d3bbbc0a1b533d7b32b1" },
  "HL3 family": { errors: 0, deck: "0d4774191f4e941bc41237959879651dc0f91fce6ede9c7a6d3251726bb583a9", book: "41b20066ffa142e0fb5c3470ebb5d6239bf60543b748ac49cd200e19dcb87363", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL3 client:cl_c8532b731408": { errors: 0, deck: "153ffe0b46dddfbe0ded5297a539d4a2de58961baadd03c9c5aaa90788888b4b", book: "915a660efbacf55e6b3195dbe8b054fe08c778d33022b7061c66f29b1466c082", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL3 client:cl_033a95d46079": { errors: 0, deck: "fa139a1e85c403c1f9e2fce4a0a45dc68ab906c9511d218688f4acb44b142d99", book: "d083b237ed237acdfcbe869fc34f5b431dafabeb92012bdb55919d5642676d5b", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL3 advisor:ds_e7fb841f7877": { errors: 0, deck: "f032ff74285c995a5795bd37dd7d1cb4493f33876b500ce6056180c0eae96756", book: "32ce242bc996069a91b286600129b63f1e4a76b6c6237b4a6a92d87a80abc0ec", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "49e12d8ef81d08f5828ae0ced418b4f23c2b01e54148a31e6560b2139acc3fe0", book: "2e7d9fb3e7bfbd92e8df37f72788da7c7376538da676472b85be20154900f8bf", vm: "a28e5793f70bbef88c80364763e42784d11cd6c67638ece28c29615ebd1266a0" },
  "HL4 family": { errors: 0, deck: "610cb54965e7adbc153460f05c54ae67530e66df7f5ecf6eabdafa6ae6c6003c", book: "c1a2baa104969788225635ec036df38ee1eba619ac579dbe94b9aa53d6f74a5f", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HL4 client:cl_c8532b731408": { errors: 0, deck: "ff296f72f8deb79f6766b9863afab64edcd74dddb0124b73f08099f130cc9b16", book: "5c2d32218552748461fc59f064f56d53aa8f666d19130cf0c31aa17c5615db68", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HL4 client:cl_033a95d46079": { errors: 0, deck: "349e04dd6aa2ba3f66bdb346d952398ac22ea697e3c0b23307d1545d224345a8", book: "2c785897bcddc2919cc3efb46e67fda0f1f5553ee6971732229e1c51425d5080", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HL4 advisor:ds_e7fb841f7877": { errors: 0, deck: "f6c3b8fb76e3313a7a21c32230a300cbb6272e98bec279f7935c33de2991a09e", book: "6362a3fe218455963c0bc1e751197bd9b00dda9861c02468246fb5211dff7d27", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HL4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "17f13b4714ccfbc78687714e47a7afc5ecb3fe0e6d050ba76ac5d284fbb3d00f", book: "a8f7ec83799c814dbff633595476a8f69ea24b49c938fad0ca46e97ab73229f4", vm: "cb9dff3da7f604f082e0565e2a0e435305979d0a5987b48280ea429968044efc" },
  "HC1 family": { errors: 0, deck: "1b12a109ce971b219126671d04538edb0ac1cd6bd792dbadacfa6c9a3e0acc90", book: "6e248fbca40d7ce004692d4ab98c69e19ac5e61f11cb36d514576e0bc21ccd22", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC1 client:cl_c8532b731408": { errors: 0, deck: "dad3c9376126b63108390db46f45d6c85d225222c6b2f30014495467fc12668d", book: "bf9bb7f6ba0218402fc723f29f59187f084065cf100188375fcb172e9971d103", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC1 client:cl_033a95d46079": { errors: 0, deck: "4bbf3b2b00d1e1fd4cd4ee59fce5ffe03aa6630e456a11c3a7069b5065b949ac", book: "f083474b9b8739922ad453e52284e5e416b43429c6c2a985fab82400a71db3e8", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC1 advisor:ds_e7fb841f7877": { errors: 0, deck: "7327b62d0f3e7b41910ad0cfd840c53af023afaa9b28e26ae8ac415069161a35", book: "9fcd9ba9c8e7f1920688f518f4b67c7a1ab5f0137837c823c363d7e53aec5570", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC1 advisor:ds_e6b73a6a2535": { errors: 0, deck: "acdbe5896ec4358628978777b149fe6cb7ed8597d587fb8492942df4b06de012", book: "c4f4e19e5389d333f0aad008da7ff2af0cdb10d60fd24224752d5abad56497e7", vm: "b9b38a7b8eb56b27149ddddf75fff26acd9cfd42a6ec4f53521609694a9085e1" },
  "HC2 family": { errors: 0, deck: "919d73cd5ae4f99aa5543f3ca3158ac8765c2c3766123c72f3bf264a3796eb20", book: "4b816b42a23bdda544f1752b3d3ea0cdbc6fcb50427c33de26dbc063b2b410b3", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC2 client:cl_c8532b731408": { errors: 0, deck: "5b294a8542646a1af22dec2b3bb9714e004f4199e572dead0b04229a1528caf8", book: "a58817b972bc6204c570f875d94ecd4977fd11a7e6c5021083d4e7e1b2eb86a2", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC2 client:cl_033a95d46079": { errors: 0, deck: "8325a5983bbf99351ca057012ea863efc8bc7f93058f501f6620191fdc263d11", book: "a403ca5860cafe615b9098b8a08f7ad75e57b777771adf78f41d24adaef04e0e", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC2 advisor:ds_e7fb841f7877": { errors: 0, deck: "0d76b48eeb51515c7d43d9855eee08a267863f10ecfd77c72be0416764cb7610", book: "7b51b4922ae3a7cbcb7811e38726c8a87fc6ca348af30449637d8598b2d32d5b", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC2 advisor:ds_e6b73a6a2535": { errors: 0, deck: "e2c4ce72fa72637643b1ce06b5d2a4376667ce00c9b551fb29ade43181ebbc87", book: "7b246bb1cf09e1dd9a43264a6e603c2117eac44c7ffd2ad84a9e5b80dc5ed890", vm: "50eebecbe80602342b18942659f55482efefedf80e7671934b0d92ed9b69adcf" },
  "HC3 family": { errors: 0, deck: "2daacdae5463b70e09dab5d828e1e1088e1c6ee32cec278a1160eba48be5ba99", book: "9b36844d25b574e1364561e9f2e6a495128ac5a68e0fdf367eafd00774bc120f", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC3 client:cl_c8532b731408": { errors: 0, deck: "f9e490e7cfb2523a75de2009c439ff6219a4eae6d96875cc43131089ca190aff", book: "23ad57f16d7644c9ce6cd52b847b5dd06dcafa98f71a22ccdd9e225b7a9e787f", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC3 client:cl_033a95d46079": { errors: 0, deck: "7f78cc6708bd5e1ed22d08b446bcd149b662a2433c3a032856324a9c805fd589", book: "0617d5aa105aa5879e7765861852a0f60a90323b1414e0461db3c695d6e1aaf7", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC3 advisor:ds_e7fb841f7877": { errors: 0, deck: "caa518fbbff0607c5d18d289649dc47cf63c3dd80fa89e691d922d63bcd70a5e", book: "19b6d391fbca8d36ed23b2284ba18d932a6c44ce49edced73259823c3446b5b7", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC3 advisor:ds_e6b73a6a2535": { errors: 0, deck: "bc75ea5733de1b4f0af0bf5049422b3467637a8eac2ee2dbe0e5c46b28f0f889", book: "7a01c9340292b2a850dac7eb2805142e5190183c1416ed4024bfbfe3741067ad", vm: "cf06afe0d283a5de3117fd3cafa6af9e2da0ef65ed7bb5f3442d470e729284d4" },
  "HC4 family": { errors: 0, deck: "b42f742dd327786633ed8880c14443859b14d1bb5f773bb6d6ec1e161e0a7b98", book: "c45a444c666ec0861ea5dd9d4d616e2cad5d4e27177d78e33f95a1f9728b4f1b", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
  "HC4 client:cl_c8532b731408": { errors: 0, deck: "5407c94cc8bd2cb22b2e9ce6e53cb1fb9a5b969834cd4bed9cee819bdd1f21a7", book: "a1bfd7509987128e58b5b3c040c90a87db62e51466ff581843be0c9382c02c18", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
  "HC4 client:cl_033a95d46079": { errors: 0, deck: "3309ef21152ffcff06135283530fcf38dd7ec470197e935f4f91cc91907fc5b9", book: "33aa8d30d3c971e09c6e4bee0b049a132463b490a2f60955e3bea1fd0d95053b", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
  "HC4 advisor:ds_e7fb841f7877": { errors: 0, deck: "2e10a78844858ca7779c0cf67bbc48c820a4c5de66066f241b6db8439ca9eb6f", book: "18f4e590c7b76041009d5cfd317f6281de619ec92ca172cad3ec6a040808d05f", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
  "HC4 advisor:ds_e6b73a6a2535": { errors: 0, deck: "fa9095b30bb93a28c14be2f2d98c0d5d6d68c27a2af80f970bee1401ab96358b", book: "976086144e2147cc977536ba820a86519dda0a22c25a009bcf4c2f3eecc97c1b", vm: "af5f1c603d17de76a79f0437889d60d711d447bb4b3e64fdb864e3ad82d6641d" },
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
  "Zp family": { deck: "44b151f78d950d61008b574d5d08d2c05e6d5844976ab12dd8e8c20f48cdd9aa", book: "3146657d7cc65254007218235a89e240f56f49c2ed92a20cc4edc119308b6457", vm: "ef12b50ce94e88e14813a9568e0e128808a123635b79c69fab12f6204f7bf5df" },
  "Zp client:cl_c8532b731408": { deck: "a50abc9d593ccc42a70b56807005889f3d51260d7040cfbd54280e880bbfd191", book: "19b30234bad31c91de7211566fe26157fff23a90781c00f6f9d64b5135a5916b", vm: "ef12b50ce94e88e14813a9568e0e128808a123635b79c69fab12f6204f7bf5df" },
  "Zp advisor:ds_e7fb841f7877": { deck: "7af175ab06e3db0e432cbe671d83f2cc71f30aa18579a912719c8d9c0f14cc72", book: "44697eee095d01207d15ea771b8299e7fedda03c2307dbb1f49a2a89d3879b97", vm: "ef12b50ce94e88e14813a9568e0e128808a123635b79c69fab12f6204f7bf5df" },
  "Zm family": { deck: "ee5f7c480ebb80edf200e3f6ce84dda7ea59173e2e9ae15f2463e9e6fdb76ca9", book: "94536940ea4577d9090434e2e9de906be632831aca43ff755cb7ecc5fb9bb0ca", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm client:cl_c8532b731408": { deck: "411c394888788bf7fc383601ba8d71bcb1a4405d731b150477a43821aefd29b5", book: "0fc7802e36c03836230689713b5db4aa58e6ff063d09e3f40a266c6ae88db6fe", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Zm advisor:ds_e7fb841f7877": { deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "0cc05abdea4e9cc1fae595efc259d8472ce40298db10bbf95137e6dddc4836f4", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "Z1r family": { deck: "927ebf845a11e2eea6e9f6d4f1a3f7583dcad3ee643afea8fae17c9d6c1741e3", book: "178af4cef96ea61cff5285409f7be6c59e021cb6b9763b8051f7e6f6bb9a8597", vm: "8ac38c9cc461221a7cdf1a515ced68afb5dcbe3e0d99990c4dbd0ed7c640ca10" },
  "Z1r client:cl_c8532b731408": { deck: "0d394129095df0e75e40f8a778d59319e87f1d2993395a2a64d797ada8f7dc49", book: "98476e7d91c273ddeb8b06a8aa7bd3b1605c23bc4308608d7f5bb2911c4f64ba", vm: "8ac38c9cc461221a7cdf1a515ced68afb5dcbe3e0d99990c4dbd0ed7c640ca10" },
  "Z1r advisor:ds_e7fb841f7877": { deck: "f69c1662269b00206ee868d71dc1a5c927dbd6cd1cf3af96a0784fb5de0e6530", book: "3f67127590a1adf676fbdfd450b020d4078e2cd842e225b4abff9c0b28c2f180", vm: "8ac38c9cc461221a7cdf1a515ced68afb5dcbe3e0d99990c4dbd0ed7c640ca10" },
  "T3 family": { deck: "bffbff45952d1ca898aba9d4686e77d6a7ab2ce1ad279d082dce3230f379154a", book: "a5ed2f4add7679d6490f8380f4c88894dd4fdd507ceab46969aa17b5a37e9ba7", vm: "060cec1e7669ad6dcf8d9e5fdd8bca8b9b35e3fc9556c4f76ac98ce3949e631d" },
  "T3 client:cl_c8532b731408": { deck: "3f72443bdae8885da3d8b80a32047ee64e26588312a111db5bf71aa2722532b5", book: "e8cb6096fd972af14fb71a6a60628c5a1ed6a9853322dffecb8581b4f728a0ed", vm: "060cec1e7669ad6dcf8d9e5fdd8bca8b9b35e3fc9556c4f76ac98ce3949e631d" },
  "T3 advisor:ds_e7fb841f7877": { deck: "cfae3a397cfe2fe5d55f8cda8140ca1cb0d24f81d9ca4ee26bc810f6ffab5762", book: "63b1b119fda172747e5bcf09b264bf1f023cd9f1f68eec18934c7f324ad10fc7", vm: "060cec1e7669ad6dcf8d9e5fdd8bca8b9b35e3fc9556c4f76ac98ce3949e631d" },
  "CR12 family": { deck: "1e7a9da59c86c3059a3aebe9b3404d7d533e74358ea56d01be5fe8bf816d5f58", book: "ffeeb5335be597d8d046fb060858d07c467bc0f60895668a10bf80669754ec5d", vm: "e4b888e6ea5921f833711a5c83656d470e2ab5db74fb54cba86aba21f04cbbc4" },
  "CR12 client:cl_c8532b731408": { deck: "8a930d90e44959b4df04b59140d719e77275f0446b92d394171b8bf996b2df37", book: "acfee991289c0d4003fc6cc60e246121ca3da1efa697379ad34aafcc0b175cd8", vm: "e4b888e6ea5921f833711a5c83656d470e2ab5db74fb54cba86aba21f04cbbc4" },
  "CR12 advisor:ds_e7fb841f7877": { deck: "8c8a30663a7620cac0dc9b340f1ec49cf614c66e5d04154e43a55279cbb7d90e", book: "09151ca800efe7e89b36b0b8fc0246575c232067ee14caf2040ca4b97a64e7fe", vm: "e4b888e6ea5921f833711a5c83656d470e2ab5db74fb54cba86aba21f04cbbc4" },
  "N6 family": { deck: "6f87b19d92f3b87cfc9fe52b5c68385cb16c254e7c7888a133e2c54fdfdf67f5", book: "758a20f04d140201eab7267f5f5820a187b98b315c993f25591734c308a58d85", vm: "f5683818d8c9630ed16f241f1fc452fbb67f72784034749ce251eaf7eb9679b7" },
  "N6 client:cl_c8532b731408": { deck: "6dde12191fc2863da09d7bdcb2ffc837a88e9031497a0485322f3369dcbd2c58", book: "32d804ce95af0c7ce11e0f192ed9f44ad96b18152095eb78966a122b0a6aa4fa", vm: "f5683818d8c9630ed16f241f1fc452fbb67f72784034749ce251eaf7eb9679b7" },
  "N6 client:cl_033a95d46079": { deck: "eb4cd3e4b35345617de7db005f0601df876e7ceb671548434042f2644f7fe564", book: "ac091a37260972ed678201f933b2f4a0d9feb63ac1446f2c8e1e33b25330e659", vm: "f5683818d8c9630ed16f241f1fc452fbb67f72784034749ce251eaf7eb9679b7" },
  "N6 advisor:ds_e7fb841f7877": { deck: "7c89bdaf8742a981ad103271d3dbcacece53b7155c9cb4440dbef217563fec65", book: "4c05182ee3fcde46fb40046221373aeccdfec426041eb451d5947740e557fc8f", vm: "f5683818d8c9630ed16f241f1fc452fbb67f72784034749ce251eaf7eb9679b7" },
  "N7 family": { deck: "3e4edf1be55e99a4d619740c77f1e957a7b626bd9ba6c4d496e5fb1dee0dbe42", book: "d90558f5786d1b4927d18b7ab393151650923e0b3e96a8177bb4c3babdf16e2b", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 client:cl_c8532b731408": { deck: "2817a8055854d2b942377187f7c8f0afd5f6a95521288594ff8eb78bdaffb4de", book: "86faeb81ab070ad2f6e86747f438953a14b118e7d7bbabd03be5609916b125d2", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
  "N7 advisor:ds_e7fb841f7877": { deck: "3ac3d17121ea70ccb897495ce92790a91e7983027cf65fd1f7e2692bd725f1a6", book: "66c79df292ddfd1465154bdadf1b8ec358bcd2695cc30463b3c24b38b6272c40", vm: "5a5c15c408aea03fbb6fedc9a4d1cdeb12aab377398886ca92bf9462697a9739" },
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
  "F01-no-fund-matched": "d24e4f479016626d3c7cb6c6dc863855e9c151ac94ff7015d2e1a869becb0f2f",
  "F02-only-pms": "5ecd1623a0144262b131d70b3cad30b1ca328a241217a9d6fe5b25f64d91acd2",
  "F03-only-shares": "41fffc8983e6bddb5de91ac6649c232784ba68ddeb4a2a52c2adc6b1bb11509d",
  "F04-one-holding": "99772d567952cb1c9c8d9d0949abf36187c3a06dd8b96076cf0a3c69773fd34f",
  "F05-two-matched-overlap": "498a350a50c1c0ddc34f595bb6b02bba4ef65c1b3fd181f056e250d710c3290e",
  "F06-no-benchmark": "a326180cb0e437591d21ee5fb532f7e48ed13493eec1465e65950cf07a28b1fb",
  "F07-stale-monitors": "75ad69667dec8220dd4e31aa55ded83c447673df006df0a3836b4dc4afe9b360",
  "F08-refused-monitor": "4e3d12c0b17a167d5fc9e7abe573a5c293773795e4b3f760eda62811ec0aae4c",
  "F09-no-monitors": "ed132075c59e7707d09eebbd24ddeb5404caf68ebd0b505a152fc35fe4e6b7b3",
  // CR-0040: re-pinned from the printed values; the causes are listed in two-plans-no-direct-unchanged.test.ts
  "F10-aif-mf-house-cap": "c9b017f35ae15792d7e42b7ca9a77d8f4e00609ac65677ae7efc40fa841add2e",
  "F11-synthetic-book-pack-scope": "c16ae50ceae4001a15f7e21ddc5793ed1b7f1dbae702ce5117b9b9a7906d6c5f",
  "F12-two-families-zulu": "e63ac0c04598fe6dfc51c4917440872b07513353f0bc3a8cb71f371a4a7f7009",
  "F13-debt-only-invented": "f7a81702273cb90396fefd845beb71d6560b66be0268c8bc13d6251c3eca20c8",
  // CR-0044: F14 alone moves; the cause is listed in two-plans-no-direct-unchanged.test.ts
  "F14-gold-and-cash": "b0bc3950f314397c2f3a211ad74d985dcc8fd82d871f654dc434168f5fc49cfe",
  "F15-perf06-shares-missing": "cc0addab7424c031b9017c4b6cf2635deac4c030446e9f529521b2b24a1a3398",
  "F16-shares-partial-lookthrough": "e2373e10c09489a11fe9a4a2253709a7097208cb284b2faa6cc929b1d3751b69",
  "F17-shares-three-sectors": "c6eeee510f3afc433f50603b048f87e93fd9b566aea6ecff058dc49d673cd25e",
  "F18-low-coverage-many-houses": "60723891d83a0f918b0fcd58ef02d7a2f602e3cc7c2de6f269409a0d5d9f2818",
  // CR-0040, review round 4: Treasury Bills are in the issuer table of this deck's DEBT ANALYTICS slide again (KI-577), every other slide equal
  "family-a-all-classes": "3a292546bb38cef244ba18122ebb438d174c8d431436ee0c06b7886b260730e2",
  "family-a-fifty": "4ab1df5452bfb085e45f3567ffd5dfa3a45c5d0aeb4f226fb68e7711bd6df03b",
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
