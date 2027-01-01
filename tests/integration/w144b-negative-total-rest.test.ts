// covers: E-12 E-29 U-48 AC-19
// W-144b: no share of a total at or below zero on the Contributors outputs (screen section 4, slide C-24, the Fund IRR
// sheet) and the scope sentence on the scoped Portfolio Overview sheet. The Moderator's decisions D139, D144, D147 and
// D149 under the owner's delegation of 10 Dec 2026 (he can overturn them), with ticket check 26's binding amendments.
// Synthetic, invented names only. Hand figures: one year 30 Sep 2025 -> 30 Sep 2026 (365 days), -1,00,000 -> +1,12,000
// is an XIRR of 12.00%; -> +95,000 is -5.00%. N7: lines of 10 L, 10 L and -50 L: total -30 L, so 10 / -30 = -33.33% was
// printed before; now no allocation, contribution or role is given. Z2: 30 L (12%), 20 L (-5%), -10 L: total 40 L:
// 75.00% x 12.00% = 9.00 pp, 50.00% x -5.00% = -2.50 pp, unchanged.
// CR-0062 (W-288): every deck and workbook digest below is re-taken once from this head, in both zones, the same values in both. A deck moves by
// its section dividers (the logo on the white ground with no plate, the thin line from under it); where it is built with a logo, by the logo
// page before the cover; and where tables now share a slide at the floor for a table (Holdings, Performance Sheet), by those slides and the
// page numbers after them. A workbook moves by its Audit Log line on the deck (its size, digest and slides).
// CR-0068 (W-295): the deck and workbook digests below that moved are re-taken once from this head, in both zones, the same values in both, each deck compared
// slide by slide with main 88af98b7. A deck moves by its Portfolio Cost slides: each line under its own class, "Not given" for a fee that is not on
// record, and the share of the value the total covers. A workbook moves by its Audit Log line on the deck (its size, digest and slides).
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
import { computeContributions, type ContributionInput } from '../../app/src/engine/returns/contributions.ts';
import { NEGATIVE_TOTAL_NOTE, ZERO_TOTAL_NOTE } from '../../app/src/views/notes.ts';
import { CLIENT_NEGATIVE_TOTAL_NOTE } from '../../app/src/views/holdings.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { STATUS } from '../../app/src/model/status.ts';
import type { HoldingId } from '../../app/src/model/ids.ts';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import * as TF from '../helpers/two-families.ts';
import * as IR from '../fixtures/make-irr-files.ts';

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

const ROLE_WORDS = ['Laggard', 'Contributor;', 'roles', ' pp'];

test('engine: a total below zero or of exactly 0 gives no share, contribution or role; XIRR and coverage stay (N7, Z0, one line)', () => {
  const h = (id: string, cmv: number, xirr: number | null): ContributionInput => ({
    holdingId: id as HoldingId, lineKey: id, label: id, cmvCr: { kind: 'value', v: cmv, unit: 'cr' } as never,
    xirrPct: xirr === null ? { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no XIRR' } as never : { kind: 'value', v: xirr, unit: 'pct' } as never,
  });
  const n7 = computeContributions([h('a', 0.1, 12), h('b', 0.1, 12), h('c', -0.5, 11.11)]);
  assert.equal(n7.base, 'negative');
  assert.deepEqual([n7.contributors, n7.laggards, n7.drags, n7.allNegative], [[], [], [], false]);
  assert.deepEqual([n7.coverage.included, n7.coverage.excluded], [2, 1]);
  for (const r of n7.rows) {
    assert.equal(r.xirr.kind === 'value' && Math.round(r.xirr.v * 1e9) / 1e9, 12);
    for (const v of [r.allocationPct, r.contributionPp]) {
      assert.equal(v.kind, 'missing');
      assert.equal(v.kind === 'missing' && v.status, STATUS.NOT_APPLICABLE);
      assert.equal(v.kind === 'missing' && v.reason, 'the total market value is below zero');
    }
  }
  const z0 = computeContributions([h('a', 0.15, 12), h('b', 0.15, 12), h('c', -0.3, 11.11)]);
  assert.equal(z0.base, 'zero');
  assert.deepEqual([z0.contributors, z0.laggards, z0.drags], [[], [], []]);
  assert.equal(z0.rows[0]!.allocationPct.kind === 'missing' && z0.rows[0]!.allocationPct.reason, 'the total market value is 0');
  // a one-line scope below zero with a negative XIRR: no Contributor and no drag
  const one = computeContributions([h('a', 0.1, -5), h('c', -0.3, 11.11)]);
  assert.deepEqual([one.base, one.contributors, one.drags, one.laggards], ['negative', [], [], []]);
  // every line without an XIRR at a total below zero: no throw, no line
  const none = computeContributions([h('a', 0.1, null), h('c', -0.5, null)]);
  assert.deepEqual([none.base, none.rows.length, none.coverage.included], ['negative', 0, 0]);
  // a positive total with a negative line (Z2) is unchanged: 75.00% / 9.00 pp and 50.00% / -2.50 pp
  const z2 = computeContributions([h('a', 0.3, 12), h('b', 0.2, -5), h('c', -0.1, 11.11)]);
  assert.equal(z2.base, 'positive');
  const by = new Map(z2.rows.map((r) => [r.key, r]));
  const v = (x: { kind: string; v?: number }): number => Math.round((x.v as number) * 1e6) / 1e6;
  assert.deepEqual([v(by.get('a')!.allocationPct as never), v(by.get('a')!.contributionPp as never), v(by.get('b')!.allocationPct as never), v(by.get('b')!.contributionPp as never)], [75, 9, 50, -2.5]);
  assert.deepEqual([z2.contributors, z2.drags], [['a', 'b'], ['b']]); // as today: the top five of two lines
});

// W-153 flipped the two EXPECTED GAP tests of this file (the Moderator's decisions D149 (2), D152 (F2) and D154 (1) under the
// owner's delegation of 10 Dec 2026, he can overturn them; ticket check 28 amendment 5): a total that is zero to the
// paisa is exactly 0 (engine/aggregate/sum.ts moneyTotal), whatever the sign of its float residue.
test('W-153 (was EXPECTED GAP, D149 (2)): a total that is zero only through rounding of its parts is zero: no share, contribution or role', () => {
  const h = (id: string, cmv: number): ContributionInput => ({ holdingId: id as HoldingId, lineKey: id, label: id, cmvCr: { kind: 'value', v: cmv, unit: 'cr' } as never, xirrPct: { kind: 'value', v: 12, unit: 'pct' } as never });
  // Z1: 10 + 20 - 30 lakh (float sum +5.55e-17 Cr); Z3n: -5 + 3 + 1 + 1 lakh (float sum -2.78e-17 Cr, the residue below zero)
  for (const parts of [[0.1, 0.2, -0.3], [-0.05, 0.03, 0.01, 0.01]]) {
    const z = computeContributions(parts.map((v, i) => h(String.fromCharCode(97 + i), v)));
    assert.equal(z.base, 'zero', String(parts));
    assert.deepEqual([z.contributors, z.laggards, z.drags], [[], [], []]);
    assert.ok(z.rows.length > 0);
    for (const r of z.rows) {
      const a = r.allocationPct;
      assert.equal(a.kind, 'missing');
      assert.equal(a.kind === 'missing' && a.status, STATUS.NOT_APPLICABLE);
      assert.equal(a.kind === 'missing' && a.reason, 'the total market value is 0');
      assert.equal(r.contributionPp.kind, 'missing');
    }
  }
});

test('N7 (family = one client below zero): screen, C-24 and the Fund IRR sheet give the sentence and no share, role or point', async () => {
  const m = await run(baseWith([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 1e6, { folio: 'Z5' }), row(CR, -5e6, { folio: 'Z4', ...debt })]), irrOf([[C, CTRL, 'A'], [C, FX, 'A']]));
  const fam = m.get('family')!;
  const s = scopeVM(fam, 'family');
  assert.equal(s.lists.length, 1);
  assert.equal(s.lists[0].id, 'contributors');
  assert.equal(s.lists[0].emptyText, NEGATIVE_TOTAL_NOTE);
  assert.equal(s.coverageText, NEGATIVE_TOTAL_NOTE);
  assert.equal(s.lines.length, 0);
  assert.equal(s.notes.filter((n: any) => /total market value/.test(n.text)).length, 0, 'no dash note for the rows');
  // CR-0036, item 8: a total is NA where the share its transactions cover cannot be measured, as the client sheet's Grand Total is
  assert.deepEqual([s.headline.fund.display.text, s.headline.fund.value.reason?.includes('cannot be measured')], ['—', true], 'the scope XIRR follows the cover rule');
  assert.ok([...fam.book].some(([, v]) => /^Not calculated from transactions for .*Grand Total: .*cannot be measured\.$/.test(v)), 'the client sheet says the same: its Grand Total is an average (CR-0085)');
  const cl = scopeVM(fam, 'client');
  assert.equal(cl.coverageText, CLIENT_NEGATIVE_TOTAL_NOTE, 'a client scope takes the client sentence');
  const c24 = fam.deck.filter((x) => x.startsWith('CONTRIBUTORS AND LAGGARDS'));
  assert.equal(count(c24, NEGATIVE_TOTAL_NOTE), 2, 'C-24: the empty list and the footnote');
  for (const w of [...ROLE_WORDS, '-33.33%', 'Laggards:', 'Drags:']) assert.equal(count(c24, w), 0, w);
  const fundIrr = [...fam.book].filter(([at]) => at.startsWith('Fund IRR!')).map(([, v]) => v);
  // once per scope block of the sheet: the family and the adviser (the whole family) and the client
  assert.equal(count(fundIrr, NEGATIVE_TOTAL_NOTE), 2);
  assert.equal(count(fundIrr, CLIENT_NEGATIVE_TOTAL_NOTE), 1);
  for (const w of ['Laggard', 'Contributor', '-33.33', '-4']) assert.equal(fundIrr.filter((v) => v === w || v.startsWith(`${w};`)).length, 0, w);
});

test('N6 (family -10 L): the losing client gets the client sentence; the client of +10 L keeps 100.00% and 12.00 pp', async () => {
  const m = await run(baseWith([row(CTRL, 1e6, { folio: 'Z2' }), row(CR, -3e6, { folio: 'Z4', ...debt }), row(FX, 1e6, { folio: 'Z5', client: C2 })]), irrOf([[C, CTRL, 'B'], [C2, FX, 'A']]));
  const vm = m.get('family')!.vm;
  const scopes = vm.scopes.filter((x: any) => x.kind === 'client');
  const neg = scopes.find((x: any) => x.coverageText === CLIENT_NEGATIVE_TOTAL_NOTE);
  const pos = scopes.find((x: any) => x !== neg);
  assert.ok(neg && pos);
  assert.equal(neg.lines.length, 0);
  assert.equal(pos.lines.length, 1);
  assert.deepEqual([pos.lines[0].allocation.display.text, pos.lines[0].contribution.display.text, pos.lines[0].roleText], ['100.00%', '12.00 pp', 'Contributor']);
  assert.equal(scopeVM(m.get('family')!, 'family').coverageText, NEGATIVE_TOTAL_NOTE);
  for (const [, o] of m) for (const w of ['-100.00%', '-50.00%', '+5.00 pp', '-12.00 pp']) assert.equal(count(o.deck, w), 0, w);
});

test('Z0 (total exactly 0, D147 (2)): the zero sentence in one list and in place of the coverage sentence', async () => {
  const m = await run(baseWith([row(CTRL, 1.5e6, { folio: 'Z2' }), row(FX, 1.5e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })]), irrOf([[C, CTRL, 'A'], [C, FX, 'A']]));
  const s = scopeVM(m.get('family')!, 'family');
  assert.deepEqual([s.lists.length, s.lists[0].emptyText, s.coverageText, s.lines.length], [1, ZERO_TOTAL_NOTE, ZERO_TOTAL_NOTE, 0]);
  assert.equal(count(m.get('family')!.deck.filter((x) => x.startsWith('CONTRIBUTORS')), '0.00%'), 0);
});

test('Portfolio Overview sheet: an adviser below zero takes NOT APPLICABLE and the sentence; a client below zero its sentence (A1, B1)', async () => {
  const m = await run(baseWith([row(CTRL, 1e7, { folio: 'Z2' }), row(CR, -3e6, { folio: 'Z4', client: C2, dist: S, ...debt })]), irrOf([[C, CTRL, 'A']]));
  const advisers = [...m.keys()].filter((k) => k.startsWith('advisor:')).map((k) => m.get(k)!.book);
  const negA = advisers.find((b) => b.get('Portfolio Overview!R4C3') === '-30')!;
  const posA = advisers.find((b) => b !== negA)!;
  assert.equal(negA.get('Portfolio Overview!R4C5'), '% CMV: NOT APPLICABLE');
  assert.equal(negA.get('Portfolio Overview!R5C5'), NEGATIVE_TOTAL_NOTE);
  assert.equal(posA.get('Portfolio Overview!R5C5'), undefined);
  const clients = [...m.keys()].filter((k) => k.startsWith('client:')).map((k) => m.get(k)!.book);
  const negC = clients.find((b) => b.get('Portfolio Overview!R5C5') === '-30')!;
  assert.deepEqual([negC.get('Portfolio Overview!R5C9'), negC.get('Portfolio Overview!R6C9')], ['% CMV: NOT APPLICABLE', CLIENT_NEGATIVE_TOTAL_NOTE]);
  assert.equal(count([...clients.find((b) => b !== negC)!.values()], CLIENT_NEGATIVE_TOTAL_NOTE), 0);
  // the family scope's own sheets are not this piece's: the sentence count there is unchanged (0: the family is positive)
  assert.equal(count([...m.get('family')!.book].filter(([at]) => at.startsWith('Portfolio Overview!')).map(([, v]) => v), NEGATIVE_TOTAL_NOTE), 0);
});

test('Portfolio Overview sheet: adviser = family below zero (A1b), a positive adviser with a negative line (A2), zero (A3), -0.004 L (A4)', async () => {
  const a1b = await run(baseWith([row(FX, 0, { folio: 'Z1', invested: 1e5 }), row(CR, -3e6, { folio: 'Z4', client: C2, ...debt }), row(CTRL, 0, { folio: 'Z2', invested: 1e5 })]), irrOf([[C, CTRL, 'A']]));
  const b1 = a1b.get(keyOf(a1b, 'advisor:'))!.book;
  assert.deepEqual([b1.get('Portfolio Overview!R4C5'), b1.get('Portfolio Overview!R5C5')], ['% CMV: NOT APPLICABLE', NEGATIVE_TOTAL_NOTE]);
  const a2 = await run(baseWith([row(CTRL, 1e7, { folio: 'Z2' }), row(CR, -3e6, { folio: 'Z4', client: C2, ...debt })]), irrOf([[C, CTRL, 'A']]));
  const b2 = a2.get(keyOf(a2, 'advisor:'))!.book;
  assert.deepEqual([b2.get('Portfolio Overview!R4C5'), b2.get('Portfolio Overview!R5C5')], ['% CMV: INSUFFICIENT EVIDENCE', undefined]);
  const a3 = await run(baseWith([row(CTRL, 5e6, { folio: 'Z2' }), row(FX, 3e6, { folio: 'Z5', client: C2, dist: S }), row(CR, -3e6, { folio: 'Z4', client: C2, dist: S, ...debt })]), irrOf([[C, CTRL, 'A'], [C2, FX, 'A']]));
  // W-153 re-pin (ticket check 28 amendment 3, D153 (6) as D154 corrects it: the Moderator's decisions under the owner's
  // delegation of 10 Dec 2026): the adviser at exactly 0 (30 - 30 L) now takes NOT APPLICABLE and the zero sentence (was:
  // INSUFFICIENT EVIDENCE and no sentence); the positive adviser (50 L) is unchanged.
  const a3b = [...a3.keys()].filter((x) => x.startsWith('advisor:')).map((k) => a3.get(k)!.book);
  const a3z = a3b.find((b) => b.get('Portfolio Overview!R4C3') === '0')!;
  assert.deepEqual([a3z.get('Portfolio Overview!R4C5'), a3z.get('Portfolio Overview!R5C5')], ['% CMV: NOT APPLICABLE', ZERO_TOTAL_NOTE]);
  assert.deepEqual(a3b.filter((b) => b !== a3z).map((b) => [b.get('Portfolio Overview!R4C3'), b.get('Portfolio Overview!R5C5')]), [['50', undefined]]);
  const a4 = await run(baseWith([row(CTRL, 5e6, { folio: 'Z2' }), row(FX, 1e6, { folio: 'Z5', client: C2, dist: S }), row(CR, -1000400, { folio: 'Z4', client: C2, dist: S, ...debt })]), irrOf([[C, CTRL, 'A'], [C2, FX, 'A']]));
  const tiny = [...a4.keys()].filter((x) => x.startsWith('advisor:')).map((k) => a4.get(k)!.book).find((b) => (b.get('Portfolio Overview!R4C3') ?? '').startsWith('-0.00'))!;
  assert.deepEqual([tiny.get('Portfolio Overview!R4C5'), tiny.get('Portfolio Overview!R5C5')], ['% CMV: NOT APPLICABLE', NEGATIVE_TOTAL_NOTE]);
});

test('W-153 (was EXPECTED GAP, D149 (2)): a float zero total (10 + 20 - 30 lakh, and -5 + 3 + 1 + 1 lakh) exports and reads as Z0', async () => {
  const z0 = await run(baseWith([row(CTRL, 1.5e6, { folio: 'Z2' }), row(FX, 1.5e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })]), irrOf([[C, CTRL, 'A'], [C, FX, 'A']]));
  const z1 = await run(baseWith([row(CTRL, 1e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -3e6, { folio: 'Z4', ...debt })]), irrOf([[C, CTRL, 'A'], [C, FX, 'A']]));
  const z3n = await run(baseWith([row(CR, -5e5, { folio: 'Z4', ...debt }), row(CTRL, 3e5, { folio: 'Z2' }), row(FX, 1e5, { folio: 'Z5' }), row('Invented Lyra Gilt Fund - Direct Plan - Growth', 1e5, { folio: 'Z1' })]), irrOf([[C, CTRL, 'A'], [C, FX, 'A']]));
  const texts = (o: Out): string[] => [...o.deck, ...o.book.values(), JSON.stringify(o.vm.scopes)];
  for (const [id, m] of [['Z1', z1], ['Z3n', z3n]] as const) {
    assert.deepEqual([...m.keys()].length, [...z0.keys()].length, id);
    for (const [k, o] of m) {
      assert.deepEqual(o.errors, [], `${id} ${k}: both exports go through`);
      const ref = z0.get(k)!;
      assert.equal(count(texts(o), ZERO_TOTAL_NOTE), count(texts(ref), ZERO_TOTAL_NOTE), `${id} ${k}: the zero sentence where Z0 prints it`);
      assert.ok(count(texts(o), ZERO_TOTAL_NOTE) > 0, `${id} ${k}`);
      for (const w of ['below zero', 'add up to']) assert.equal(count(texts(o), w), 0, `${id} ${k}: ${w}`);
      assert.equal(texts(o).filter((t) => /\d{1,3}(,\d{2,3}){4,}(\.\d+)?%/.test(t)).length, 0, `${id} ${k}: no absurd share`);
    }
    const s = scopeVM(m.get('family')!, 'family');
    assert.deepEqual([s.lists.length, s.lists[0].emptyText, s.coverageText, s.lines.length], [1, ZERO_TOTAL_NOTE, ZERO_TOTAL_NOTE, 0], id);
  }
});

// Protection books (amendment 6): positive totals that LOAD AN IRR FILE, every output byte-identical to the base 5a04a48.
// W-115d1a re-pin (the Moderator's decisions D148, D151 and D155 under the owner's delegation of 10 Dec 2026): the deck bytes change
// with the client-deck wording (Z2: the negative fund named on the Review Snapshot, the overlap lines; ZULU: the overlap lines and the
// slide form of the upload dates sentence); the workbook bytes change only through its Audit Log line, which records the deck's bytes
// and SHA-256 (the deck is exported first); every section 4 view-model hash (vm) is unchanged. W-115d1b re-pin (the Moderator's
// decisions D148, D150, D151 and D155): the deck's one-voice words (status rows, dash notes, upload line); the workbook through
// its Audit Log line only; vm unchanged. ZULU re-pinned by the November 2026 data refresh (the data blocks as on 30 Nov
// 2026; no code change): the decks print the month's dates and figures ("Equity analytics as on 30 Nov 2026", market-
// cap, sector, company and overlap shares, the PERF-06 lines); with the October data at the same code the old values
// are reproduced.
// Its workbook moves with the figures and its Audit Log line; Z2 (invented names only) and every vm are unchanged.
// ZULU re-pinned by W-156 (the Moderator's decision D163 (4)(a)): its Review Snapshot's counted fallback reads "Concentration:
// 1 test could not be assessed on the data supplied."; the workbook moves only through its Audit Log line (the deck's bytes
// and SHA-256); vm unchanged; every other part byte-identical (unzipped and diffed against the base 7c4e30c).
// W-154 re-pin of Z2 (the Moderator's decision D178 under the owner's delegation of 10 Dec 2026; he can overturn it): its
// Credit holding (-10 L, no flows) is left out of the contributions, so the D11 note loses "so its contribution uses the
// base file's XIRR (D11)" on the family, client and adviser scopes (vm: that text and `noContribution: true` only), on
// the Contributors slide and in the Fund IRR sheet (book, with its Audit Log line). ZULU (every holding without flows
// contributes) is unchanged by W-154.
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
// CR-0017 (the owner, 16 Dec 2026): re-pinned after comparing every file of base 275c91c and the head part by part and cell by
// cell: only the words about the average yield and duration on the debt analytics change (hybrids counted at their debt share),
// and the workbook's Audit Log line about the deck; no figure moves.
// The owner's ruling of 17 Dec 2026 (arbitrage funds in the debt averages as on the live page): re-pinned after comparing every file
// with the base cell by cell: only the note of the average yield and duration changes ("shares held against futures ... are not in
// it"), and the workbook's Audit Log line about the deck; no figure moves.
// The December 2026 data refresh (CR-0018: MF and SIF as on 15 Dec, PMS and AIF as on 30 Nov 2026): re-pinned after comparing every
// file with the base's: the new code with the November data gives the old values; every text that moves is a figure, a date, a name
// or a category of the data, or the PMS and AIF tables' own date, row notes and benchmark line.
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
// by W-205 (the page texts of review V-192 and CIO-E2, and its round 2, D246); no section 4 (vm) hash moves. W-223 (CIO
// pages round 7): the two workbooks move through their CIO pages sheets; no deck and no section 4 (vm) hash moves.
// W-226 (round 3 of the four supporting CIO pages): re-pinned. Every workbook moves: the four supporting page sheets have 16
// value columns (was 11) and the tracking table its peer-status and peer columns; the merged stage 2 calculations move them too
// (the bases and lines of the debt and tracking tables). Decks move only where the merged stage 2 calculations change a C-46 to
// C-48 slide (already at the merge, before W-226's own code); no section 4 (vm) hash moves.
// W-230 (the merges of the CIO pages round 7 and of main with CR-0021, CR-0023, CR-0024 and CR-0026): re-pinned from the
// printed values; decks and workbooks move with the merged code; no section 4 (vm) hash moves.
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
// W-246 (CR-0028 and its round 2, KI-535): re-pinned from the printed values. The decks move by their holdings slides (C-21:
// a row of several holdings is the XIRR of the pooled transactions of its holdings whose own flows give a rate, else a dash
// with the reason) and the workbooks by their client holdings sheets and Observations sheet (SWOT S6, O9) and by the Audit
// Log lines that carry the earlier exports' digests; no section 4 (vm) digest moves.
// Round 3 (the owner's ruling of 23 Dec 2026, "Keep the Grand Total as it is today"): re-pinned again from the printed values.
// The Grand Total cells are main's; the asset and product rows (the sleeve rule) and the captions keep these off main's digests.
// Compared part by part on family-a: only the holdings slides, the client sheets and the Audit Log's digest lines move.
// CR-0035 (W-259, the client-ready deck, batch 1): re-pinned from the printed values. The decks move by their order, their
// dividers and the size and paging of the holdings and performance tables (C-21, C-22, C-23), the workbooks by the Audit Log line that
// carries the deck's size and digest. Compared slide by slide with main 28ecd9a7 on the deck-scan families and the three deck books: every
// other slide's text, figures, places and notes are equal, and so is every table row; no section 4 (vm) digest moves.
// W-260 (CR-0036): re-pinned from the printed values: the laggards are ranked against the benchmark (the fund behind its own is one),
// the cost, the fund-house cap, the Grand Total and the labels follow the change record; compared line by line on six books.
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
// CR-0043 at the merge of main ff544ad5 (CR-0041): re-pinned from the printed values on top of it. Compared with that main on the deck books, no
// figure changes value; a workbook moves by the Audit Log line on its deck and, with a large company, by the two observations of D339.
// CR-0043 (W-267, the rebalancing views and the layout follow-ups): re-pinned from the printed values. The decks move by the layout and words
// of the slides CR-0043 lists; the workbooks by the Audit Log line that carries the deck's size and digest. On the four deck books, compared
// cell by cell with main d95c44eb, no figure changes value or goes; the added ones are 2Y returns. No section 4 (vm) digest moves.
// CR-0041 re-took the digests that moved: the words of the commentary slides, of the workbook's Portfolio Observations and Observations
// sheets and of the cost note. No figure moved.
// CR-0047 (W-271): Z2 re-pinned from the printed values: its deck moves by the words "On the return since purchase (XIRR)" on the Review
// Snapshot and the periods named in the Observations, its workbook by the Audit Log line that carries the deck's size and digest; its section 4 (vm) digest does not move.
// CR-0049 (W-274, the text pages use their page): re-pinned from the printed values at the merge with CR-0048. Compared part
// by part with that head on the 20 deck-scan families and the two-families fixture: 119 of 505 slides move (C-07, C-13, C-17 to C-20, C-22, C-45), all
// with the same text, and no other part; each workbook moves by one cell, the Audit Log line that carries the deck's size and digest. No section 4 (vm)
// digest moves.
// CR-0057 (W-283): the digests below that moved are re-taken once from this head, compared with main's part by part: in
// the two decks (51 slides) C-07 and C-44, and C-54 added; in the two workbooks Read Me and Controls, Portfolio Observations and the
// Audit Log. Page numbers aside, no other slide, layout or sheet moved, and no view-model of section 4.
// CR-0058 (W-284): every deck and workbook digest below is re-taken once from this head. Decks: the Review Snapshot (a mix outside its range at the foot, no card),
// Contributors and Laggards (its basis), the Portfolio Observations (one advice on a gap) and Observations (taller boxes, the same words). Workbooks: Equity Analytics (the row of the largest
// companies together and the note on what is left out), that advice, and the deck's digest in the Audit Log. No view-model of section 4 moved.
// CR-0085 (W-318): the deck and workbook digests below that moved are re-taken once from this head, in both zones. Compared part by part with 714be1e7 on the 20
// deck-scan families and the two-families fixture: each deck moves by its Portfolio Holdings slides alone (the total rows that were NA are averages marked (w), and
// the caption says so; F04-one-holding by the caption only), each workbook by its client sheets and the Audit Log line on the deck. No section 4 (vm) digest moves.
// The January join (W-319: CR-0069, CR-0072, CR-0073, CR-0075, KI-599): the deck and workbook digests below that moved are re-taken once from the joined head, in both zones.
// Compared part by part with 05224ccb on the 20 deck-scan families, the two-families fixture, a book with a plan and the 188 books by scope of the w144b and w153 tests: a deck
// moves by Contributors and Laggards (the order of its foot, "since purchase", no contributor at 0.00 or less, the note on a fund in both lists), by the header word "Unrealised"
// and the caption of Portfolio Holdings, by the same word on Taxation and, on family-a-fifty, by two SIFs counted as SIFs on the Performance Sheet (KI-599). A workbook moves by its
// client sheets, Fund IRR and the Audit Log line on the deck. No printed figure of a row that stays differs; the contribution of a fund in several folios is its allocation times the XIRR
// of its row (CR-0072, section 3), which moves one cell of the parity book family-a (cio-batch4-step2-pins.json) at the ninth decimal.
// The section 4 (vm) digests move by the keys of the lines, the basis of a list, those words and the lines that are no longer contributors (CR-0072): compared field by field.
// CR-0076 on the January join (W-321): the workbook digests below that moved are re-taken once from the joined head, in both zones: the sentence on how a hybrid fund is measured
// (Overlap sheet) loses "or arbitrage" (D495). With the old sentence put back every digest of before stood, in both zones, so nothing else moved.
// W-323 (CR-0086): the deck and workbook digests below that moved are re-taken once from this head, in both zones. Compared part by part with d7161b45 on 14 books and
// settings with the marks and notes set aside: the mark of a note is "*" alone, the notes say in words what they are about, a client's sheet has "XIRR by category". No figure moved.
// W-328 (CR-0087): the deck and workbook digests below that moved are re-taken once from this head, in both zones. With three things put back in memory alone (the SWOT's clause on
// market-cap risk, the sentence on transactions in no row, the mark of rows that share a figure) every digest of before stood, so nothing else moved.
const PINNED: Record<string, { deck: string; book: string; vm: string }> = {
  Z2: { deck: '94279ed25877ab861f1151a51a234a41772851b18e0763987a53df38e12c304b', book: 'c3909b27a842f872a8de01d02775dac215e65e0299faa25b579926c213381646', vm: '53aaa96dfa23f1407b7d1382cafa9ffe8a015052081f3650962b675fe2e493ef' },
  // CR-0040: re-pinned from the printed values; the causes are listed in two-plans-no-direct-unchanged.test.ts
  ZULU: { deck: '49315bb4c6b0a656b79744fb631fd597aa291e4cc66fdd6aa401a940a8ff041a', book: '972d6143c6be2d791906358389491fda00dcdbb64f93d397395d5db625d8beb6', vm: 'f9f83c5286311ae95174225f6da4b6fd1b6936b1a764d6400ff290588d975e4e' },
};
test('protection: Z2 and the two-families IRR fixture give the same deck, workbook and section 4 bytes as the base', async () => {
  const books: Record<string, Map<string, Out>> = {
    Z2: await run(baseWith([row(CTRL, 3e6, { folio: 'Z2' }), row(FX, 2e6, { folio: 'Z5' }), row(CR, -1e6, { folio: 'Z4', ...debt })]), irrOf([[C, CTRL, 'A'], [C, FX, 'B']])),
    ZULU: await run(TF.baseBytes(TF.ZULU), TF.irrBytes(TF.ZULU)),
  };
  const got: Record<string, { deck: string; book: string; vm: string }> = {};
  for (const [id, m] of Object.entries(books)) {
    const f = m.get('family')!;
    got[id] = { deck: sha(f.deckBytes!), book: sha(f.bookBytes!), vm: createHash('sha256').update(JSON.stringify(f.vm.scopes, withoutNotRanked)).digest('hex') };
  }
  if (process.env.W144B_PRINT) console.log(JSON.stringify(got));
  assert.deepEqual(got, PINNED);
  const z2 = scopeVM(books.Z2!.get('family')!, 'family');
  assert.deepEqual(z2.lines.map((l: any) => [l.allocation.display.text, l.xirr.display.text, l.contribution.display.text, l.roleText]), [['75.00%', '12.00%', '9.00 pp', 'Contributor'], ['50.00%', '-5.00%', '-2.50 pp', 'Laggard; drag']]); // CR-0072: what takes away is no contributor
});
