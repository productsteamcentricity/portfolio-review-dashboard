// covers: E-29 D11
// Worker piece W-154 (the mixed words are D185's, which replace D178's): the clause "so its contribution uses the base file's XIRR" only where the holding has a
// contribution. The Moderator's decisions D158 (2) and D178 (under the owner's delegation of 10 Dec 2026; he can overturn
// them) and ticket check 29 (amendments for W-154). Per note (the D11 note and the refused-joins note), holding by
// holding and scope by scope, from data: a holding has a contribution when it is in some contributions row's holdingIds
// AND the scope's total market value is above zero. All of the note's holdings: the clause as before, the note object
// unchanged (no new key). None: no clause (`noContribution`, D152's form). Some (always two holdings or more, so always
// plural): ", so any contribution they have uses the base file's XIRR (D11)"; the deck leaves out " (D11)".
// Every figure, count, role, b mark and the coverage sentence are unchanged. Every name is invented.
// Known answers (365-day year): flows A -1,00,000 on day 0, +1,12,000 on day 365 = 12.00%; flows B -1,00,000, +95,000 =
// -5.00%. G5: Gilt +20 L (0.2 Cr, base XIRR 7.5%), Credit -10 L, CTRL +30 L (joined, -5%): total 0.4 Cr; Gilt 50% x 7.5%
// = 3.75 pp; CTRL 75% x -5% = -3.75 pp; Credit left out; coverage "2 holdings; 1 holding is left out".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import {
  buildReturnsVM, contributionFormOf, deckNoteText, holdingsWithoutFlowsText, refusedJoinsText,
} from '../../../app/src/views/returns.ts';
import { fundIrrSheet } from '../../../app/src/exports/xlsx/sheets/fund-irr.ts';
import { C24_BASE_MARKER, C24_SOURCE_MIXED_REFUSED, renderC24 } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { deckOf } from '../../exports/pptx/sheet-deck.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const SRC = 'd'.repeat(64);
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2025, 9, 30)!;
const AMC = 'Invented Lyra Mutual Fund';
const CLIENTS: Record<string, string> = { a: 'Invented Client Dev', b: 'Invented Client Esha' };
const H = 'Invented Lyra Flexi Cap Fund - Direct Plan - Growth';
const R = 'Invented Lyra Flexi Cap Fund Direct-Growth (Non-Demat)';
const V = 'Invented Lyra Value Fund - Direct Plan - Growth';
const VR = 'Invented Lyra Value Fund DP - GR';
const CTRL = 'Invented Lyra Balanced Advantage Fund - Direct Plan - Growth';
const GILT = 'Invented Lyra Gilt Fund - Direct Plan - Growth';
const CREDIT = 'Invented Lyra Credit Fund - Direct Plan - Growth';
const opts = { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' };

type Opt = { client?: string; dist?: string | null; xirr?: number | null };
function holding(id: string, name: string, cmv: number, x: number, o: Opt = {}): Any {
  const client = o.client ?? 'a';
  const dist = o.dist ?? null;
  return {
    id, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: CLIENTS[client], clientId: client,
    distributorLabel: dist === null ? null : `Invented Adviser ${dist}`, distributorId: dist, accountId: `ac_${client}`, productLabel: 'Mutual Funds', product: 'Mutual Funds',
    productDefaulted: false, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity', amcLabel: AMC, liquidity: null, folios: [], folioIds: [],
    purchaseDate: missing(STATUS.NOT_AVAILABLE, 'n'), units: missing(STATUS.NOT_AVAILABLE, 'n'), invested: missing(STATUS.NOT_AVAILABLE, 'n'),
    cmv: present(cmv, 'cr', P), fileGain: missing(STATUS.NOT_AVAILABLE, 'n'),
    xirr: o.xirr === null ? missing(STATUS.NOT_AVAILABLE, 'blank in the base file') : present(x, 'pct', P), bmXirr: missing(STATUS.NOT_AVAILABLE, 'n'),
    holdingDays: missing(STATUS.NOT_AVAILABLE, 'n'), mergeGaps: [], inclusion: { status: 'included' },
  };
}
let row = 1;
function tx(name: string, days: number, amount: number, client = 'a', dist: string | null = null): Any {
  row += 1;
  return {
    side: 'fund', at: { sourceId: SRC, sheet: 'fund', row }, clientLabel: CLIENTS[client], clientId: client, accountLabel: null,
    instrumentName: name, instrument: null, folio: null, folioId: null, assetLabel: 'Equity', productLabel: 'Mutual Funds', categoryLabel: null,
    benchmarkLabel: null, distributorLabel: dist === null ? null : `Invented Adviser ${dist}`, distributorId: dist, day: D0 + days, dayForm: 'excel-serial', amountRupees: amount,
    price: missing(STATUS.NOT_AVAILABLE, 'n'), typeLabel: null, rowTypeLabel: null, kind: 'untyped', direction: 'unknown',
  };
}
const A = (n: string, c = 'a', d: string | null = null): Any[] => [tx(n, 0, -100000, c, d), tx(n, 365, 112000, c, d)];
const B = (n: string, c = 'a', d: string | null = null): Any[] => [tx(n, 0, -100000, c, d), tx(n, 365, 95000, c, d)];

function vmOf(holdings: Any[], fund: Any[], distributors: string[] = []): { vm: Any; scope: (k?: string) => Any; note: (id: string, k?: string) => Any } {
  const clients = [...new Set(holdings.map((h) => h.clientId as string))].map((id) => ({ id, label: CLIENTS[id], displayLabel: null }));
  const review: Any = {
    clients, distributors: distributors.map((id) => ({ id, label: `Invented Adviser ${id}` })), holdings, asOn: { kind: 'value', v: D0 + 365 },
  };
  const rr = returnsForReview(review, { sourceId: SRC, fund, bench: [], hasDistributor: distributors.length > 0 } as Any);
  const vm: Any = buildReturnsVM(rr, review);
  const scope = (k = 'family') => (k === 'family' ? vm.scopes.find((s: Any) => s.kind === 'family') : vm.scopes.find((s: Any) => s.key === k));
  return { vm, scope, note: (id, k) => scope(k).notes.find((n: Any) => n.id === id) };
}
const text = (n: Any): string | undefined => n?.text;

const D11_NONE = (names: string[]) => `${names.length === 1 ? '1 holding of this scope has' : `${names.length} holdings of this scope have`} no flow in the transactions file: ${names.join(', ')}.`;
const D11_ALL = (names: string[]) => names.length === 1
  ? `1 holding of this scope has no flow in the transactions file, so its contribution uses the base file's XIRR (D11): ${names[0]}.`
  : `${names.length} holdings of this scope have no flow in the transactions file, so their contributions use the base file's XIRR (D11): ${names.join(', ')}.`;
const D11_SOME = (names: string[]) => `${names.length} holdings of this scope have no flow in the transactions file, so any contribution they have uses the base file's XIRR (D11): ${names.join(', ')}.`;
const REF = (h: string, r: string) => `${h} (similar name: ${r})`;
/** W-163 (D189 U5, U6, U8): a note as a client slide prints it: without " (D11)", "portfolio" for "scope", "portfolio file", "transactions file". */
const DECK = (t: string): string => t.replace(' (D11)', '').replace('of this scope', 'of this portfolio').replace("the base file's XIRR", "the portfolio file's XIRR").replace('the IRR file holds', 'the transactions file holds');
const REF_NONE = (items: string[]) => `${items.length === 1 ? '1 holding of this scope is' : `${items.length} holdings of this scope are`} not matched to the flows the IRR file holds under a similar name: ${items.join(', ')}.`;
const REF_ALL1 = (item: string) => `1 holding of this scope is not matched to the flows the IRR file holds under a similar name, so its contribution uses the base file's XIRR (D11): ${item}.`;
const REF_SOME = (items: string[]) => `${items.length} holdings of this scope are not matched to the flows the IRR file holds under a similar name, so any contribution they have uses the base file's XIRR (D11): ${items.join(', ')}.`;
const LEFT_OUT_1 = (n: number) => `Contributions cover ${n === 1 ? '1 holding' : `${n} holdings`}; 1 holding is left out (no XIRR, or no positive market value).`;

describe('W-154: the text builders (D178 words; k-largest and count-only forms)', () => {
  test('mixed form is plural in every form; deck form drops " (D11)"; count-only keeps the clause', () => {
    const names = ['Gilt', 'Credit', 'Liquid'];
    assert.equal(holdingsWithoutFlowsText(names, 3, { contribution: 'some' }), "3 holdings of this scope have no flow in the transactions file, so any contribution they have uses the base file's XIRR (D11): Gilt, Credit, Liquid.");
    assert.equal(holdingsWithoutFlowsText(names, 1, { contribution: 'some', deck: true, order: ['Liquid', 'Gilt', 'Credit'] }), "3 holdings of this portfolio have no flow in the transactions file, so any contribution they have uses the portfolio file's XIRR: Liquid and 2 other holdings.");
    assert.equal(holdingsWithoutFlowsText(names, 1, { contribution: 'some', deck: true, countOnly: true }), "3 holdings of this portfolio have no flow in the transactions file, so any contribution they have uses the portfolio file's XIRR.");
    assert.equal(refusedJoinsText(['X (similar name: Y)', 'Z (similar name: W)'], 2, { contribution: 'some', deck: true }), "2 holdings of this portfolio are not matched to the flows the transactions file holds under a similar name, so any contribution they have uses the portfolio file's XIRR: X (similar name: Y), Z (similar name: W).");
    // noContribution wins over a stray contribution mark (never both on a note as built)
    assert.equal(holdingsWithoutFlowsText(['Gilt'], 1, { noContribution: true, contribution: 'some' }), '1 holding of this scope has no flow in the transactions file: Gilt.');
  });
});

describe('W-154: D11 note, one positive family scope (G1, G2, G8, K1, -0.00001 Cr, G5, G7)', () => {
  const ctrl = (cmv = 0.3) => holding('hC', CTRL, cmv, 22.22);
  const cases: Array<[string, Any]> = [
    ['G1 value below zero (-10 L)', holding('hR', CREDIT, -0.1, 6)],
    ['G2 blank base XIRR, positive value', holding('hR', CREDIT, 0.2, 6, { xirr: null })],
    ['G8 value exactly 0', holding('hR', CREDIT, 0, 6)],
    ['K1 value -100 rupees', holding('hR', CREDIT, -0.000001, 6)],
    ['value -0.00001 Cr', holding('hR', CREDIT, -0.00001, 6)],
  ];
  for (const [name, h] of cases) {
    test(`${name}: left out, so no clause on screen, sheet and deck; coverage unchanged`, () => {
      const { scope, note } = vmOf([h, ctrl()], B(CTRL));
      assert.equal(scope().coverageText, LEFT_OUT_1(1));
      const n = note('holdings-without-flows');
      assert.equal(n.text, D11_NONE([CREDIT]));
      assert.equal(n.noContribution, true); assert.equal(n.contribution, undefined);
      assert.equal(deckNoteText(n), DECK(D11_NONE([CREDIT])));
    });
  }
  test('G5 mixed (Gilt +20 L contributes, Credit -10 L left out): "any contribution they have", plural; deck without " (D11)"; figures unchanged', () => {
    const { scope, note } = vmOf([holding('hG', GILT, 0.2, 7.5), holding('hR', CREDIT, -0.1, 6), holding('hC', CTRL, 0.3, 22.22)], B(CTRL));
    const s = scope();
    assert.equal(s.coverageText, LEFT_OUT_1(2));
    const n = note('holdings-without-flows');
    assert.equal(n.text, D11_SOME([GILT, CREDIT]));
    assert.equal(n.contribution, 'some'); assert.equal(n.noContribution, undefined);
    assert.deepEqual(contributionFormOf(n), { contribution: 'some' });
    assert.equal(deckNoteText(n), DECK(D11_SOME([GILT, CREDIT])));
    const gilt = s.lines.find((l: Any) => l.label === GILT);
    assert.equal(gilt.contribution.display.text, '3.75 pp');
    assert.equal(s.lines.find((l: Any) => l.label === CREDIT), undefined);
  });
  test('G7 control (every holding without flows contributes): text and note OBJECT as on the base (no new key)', () => {
    const { note } = vmOf([holding('hG', GILT, 0.2, 7.5), holding('hC', CTRL, 0.1, 22.22)], B(CTRL));
    const n = note('holdings-without-flows');
    assert.deepEqual(Object.keys(n).sort(), ['id', 'largestFirst', 'names', 'text']);
    assert.deepEqual(n, { id: 'holdings-without-flows', text: D11_ALL([GILT]), names: [GILT], largestFirst: [GILT] });
    assert.deepEqual(contributionFormOf(n), {});
  });
  test('amendment 4 (a): a holding WITH flows left out (joined, value below zero) beside a contributing D11 holding: the D11 note is byte-identical', () => {
    const { scope, note } = vmOf([holding('hG', GILT, 0.2, 7.5), holding('hC', CTRL, -0.05, 22.22), holding('hV', V, 0.3, 9)], [...B(CTRL), ...A(V)]);
    assert.equal(scope().coverageText, LEFT_OUT_1(2));
    assert.deepEqual(note('holdings-without-flows'), { id: 'holdings-without-flows', text: D11_ALL([GILT]), names: [GILT], largestFirst: [GILT] });
  });
});

describe('W-154: refused-joins note (G3, G4, G6) and the two notes side by side (K2 and the reverse)', () => {
  test('G3 refused holding at -5 L: no clause; G4 refused holding with blank XIRR: no clause', () => {
    const g3 = vmOf([holding('hH', H, -0.05, 11.11), holding('hC', CTRL, 0.3, 22.22)], [...A(R), ...B(CTRL)]);
    assert.equal(text(g3.note('refused-joins')), REF_NONE([REF(H, R)]));
    const g4 = vmOf([holding('hH', H, 0.2, 11.11, { xirr: null }), holding('hC', CTRL, 0.1, 22.22)], [...A(R), ...B(CTRL)]);
    assert.equal(text(g4.note('refused-joins')), REF_NONE([REF(H, R)]));
    assert.equal(g4.note('refused-joins').noContribution, true);
  });
  test('G6 mixed refused (Flexi Cap contributes, Value -5 L left out): "any contribution they have"; lines and d11Lines unchanged', () => {
    const { note } = vmOf([holding('hH', H, 0.2, 11.11), holding('hV', V, -0.05, 9), holding('hC', CTRL, 0.3, 22.22)], [...A(R), ...A(VR), ...B(CTRL)]);
    const n = note('refused-joins');
    assert.equal(n.text, REF_SOME([REF(H, R), REF(V, VR)]));
    assert.equal(n.contribution, 'some');
    assert.deepEqual(n.lines, [H.toLowerCase()]); assert.deepEqual(n.d11Lines, []);
    assert.equal(deckNoteText(n), DECK(REF_SOME([REF(H, R), REF(V, VR)])));
  });
  test('K2: a D11 holding left out (blank XIRR) beside a refused holding that contributes; and the reverse', () => {
    const k2 = vmOf([holding('hG', GILT, 0.1, 7.5, { xirr: null }), holding('hH', H, 0.2, 11.11), holding('hC', CTRL, 0.1, 22.22)], [...A(R), ...B(CTRL)]);
    assert.equal(text(k2.note('holdings-without-flows')), D11_NONE([GILT]));
    assert.equal(text(k2.note('refused-joins')), REF_ALL1(REF(H, R)));
    assert.equal(k2.note('refused-joins').contribution, undefined); assert.equal(k2.note('refused-joins').noContribution, undefined);
    const rev = vmOf([holding('hG', GILT, 0.1, 7.5), holding('hH', H, -0.2, 11.11), holding('hC', CTRL, 0.3, 22.22)], [...A(R), ...B(CTRL)]);
    assert.equal(text(rev.note('holdings-without-flows')), D11_ALL([GILT]));
    assert.equal(text(rev.note('refused-joins')), REF_NONE([REF(H, R)]));
  });
});

describe('W-154: per scope (G9, G10, amendment 4 (b), client positive inside a negative family, adviser scope)', () => {
  test('G9: Credit -10 L (client a), Gilt +10 L (client b), no flows: family mixed; client a none; client b the full clause', () => {
    const { note, scope } = vmOf([holding('hR', CREDIT, -0.1, 6), holding('hC', CTRL, 0.3, 22.22), holding('hG', GILT, 0.1, 7.5, { client: 'b' })], B(CTRL));
    assert.equal(text(note('holdings-without-flows')), D11_SOME([CREDIT, GILT]));
    assert.equal(text(note('holdings-without-flows', 'client:a')), D11_NONE([CREDIT]));
    assert.equal(text(note('holdings-without-flows', 'client:b')), D11_ALL([GILT]));
    assert.equal(scope('client:b').notes.find((n: Any) => n.id === 'holdings-without-flows').contribution, undefined);
  });
  test('G10: a scope total below zero keeps D152 as on the base (noContribution, no new key)', () => {
    const { note, scope } = vmOf([holding('hR', CREDIT, -0.5, 6), holding('hC', CTRL, 0.1, 22.22), holding('hG', GILT, 0.1, 7.5)], B(CTRL));
    assert.equal(scope().contributionBase, 'negative');
    assert.deepEqual(note('holdings-without-flows'), { id: 'holdings-without-flows', text: D11_NONE([CREDIT, GILT]), names: [CREDIT, GILT], largestFirst: [GILT, CREDIT], noContribution: true });
  });
  test('amendment 4 (b): one instrument held by two clients, both without flows, a at -2 L and b at +10 L: family mixed (by holding, not by line)', () => {
    const { note, scope } = vmOf([holding('hA', GILT, -0.02, 7.5), holding('hC', CTRL, 0.3, 22.22), holding('hB', GILT, 0.1, 7.5, { client: 'b' })], B(CTRL));
    assert.ok(scope().lines.some((l: Any) => l.label === GILT));
    assert.equal(text(note('holdings-without-flows')), D11_SOME([GILT, GILT]));
    assert.equal(text(note('holdings-without-flows', 'client:a')), D11_NONE([GILT]));
    assert.equal(text(note('holdings-without-flows', 'client:b')), D11_ALL([GILT]));
  });
  test('client positive inside a negative family: family D152 (no clause), the positive client keeps the clause', () => {
    const { note, scope } = vmOf([holding('hR', CREDIT, -0.6, 6), holding('hC', CTRL, 0.1, 22.22), holding('hG', GILT, 0.1, 7.5, { client: 'b' })], B(CTRL));
    assert.equal(scope().contributionBase, 'negative');
    assert.equal(text(note('holdings-without-flows')), D11_NONE([CREDIT, GILT]));
    assert.equal(text(note('holdings-without-flows', 'client:b')), D11_ALL([GILT]));
    assert.equal(scope('client:a').contributionBase, 'negative');
    assert.equal(text(note('holdings-without-flows', 'client:a')), D11_NONE([CREDIT]));
  });
  test('an adviser scope holding only the left-out holding: no clause; the other adviser keeps it', () => {
    const { note } = vmOf([holding('hR', CREDIT, -0.1, 6, { dist: 'dS' }), holding('hG', GILT, 0.1, 7.5, { dist: 'dN' }), holding('hC', CTRL, 0.3, 22.22, { dist: 'dN' })], B(CTRL, 'a', 'dN'), ['dN', 'dS']);
    assert.equal(text(note('holdings-without-flows')), D11_SOME([CREDIT, GILT]));
    assert.equal(text(note('holdings-without-flows', 'advisor:dS')), D11_NONE([CREDIT]));
    assert.equal(text(note('holdings-without-flows', 'advisor:dN')), D11_ALL([GILT]));
  });
});

describe('W-154: the Fund IRR sheet prints the screen note (with "(D11)")', () => {
  test('G5 mixed and G1 none: the sheet cell is the screen text', () => {
    for (const [hs, want] of [
      [[holding('hG', GILT, 0.2, 7.5), holding('hR', CREDIT, -0.1, 6), holding('hC', CTRL, 0.3, 22.22)], D11_SOME([GILT, CREDIT])],
      [[holding('hR', CREDIT, -0.1, 6), holding('hC', CTRL, 0.3, 22.22)], D11_NONE([CREDIT])],
    ] as Array<[Any[], string]>) {
      const { vm } = vmOf(hs, B(CTRL));
      const sheet: Any = fundIrrSheet({ record() {} } as Any, vm);
      const cells = sheet.rows.flatMap((r: Any) => r.map((c: Any) => c?.v)).filter((v: Any) => typeof v === 'string');
      assert.ok(cells.includes(want), cells.join('\n'));
      assert.ok(!cells.some((v: string) => v.includes('contribution uses') && v.includes(CREDIT) && !v.includes(GILT)));
    }
  });
});

describe('W-154: the Contributors slide (C-24): face, notes, k-largest and count-only forms; pages as on the base', () => {
  const face = (s: Any) => s.shapes.find((x: Any) => x.name === 'chrome footnote').text.replace(/\s+/g, ' ');
  const notesOf = (s: Any) => String(s.notes).replace(/\s+/g, ' ');
  test('G5 mixed with short names: the face carries the full deck form of the mixed note; the b row stays marked', async () => {
    const { scope } = vmOf([holding('hG', 'Invented Gilt', 0.2, 7.5), holding('hR', 'Invented Credit', -0.1, 6), holding('hC', 'Invented Ctrl', 0.3, 22.22)], B('Invented Ctrl'));
    const { inv, result } = await deckOf((p) => renderC24(p, scope(), opts));
    assert.equal(result.pages, 1);
    const all = `${face(inv.slides[0])} ${notesOf(inv.slides[0])}`;
    assert.ok(all.includes("2 holdings of this portfolio have no flow in the transactions file, so any contribution they have uses the portfolio file's XIRR: Invented Gilt, Invented Credit."), all);
    assert.doesNotMatch(all, /\(D11\)/);
    assert.ok(inv.slides[0].tables.some((t: Any) => t.rows.some((rw: Any) => rw.cells[3]?.text === `7.50%${C24_BASE_MARKER}` /* W-186: XIRR is the fourth column */)));
  });
  test('(i) 6 refused + 3 left out on one C-24: the refused note is mixed in its shortened form; pages as on the base (1)', async () => {
    const names = ['Flexi Cap', 'Focused', 'Value', 'Small Cap', 'Multi Asset', 'Dividend Yield', 'Large Cap', 'Mid Cap', 'ELSS'];
    const holdings = [...names.map((x, i) => holding(`h${i}`, `Invented Lyra ${x} Fund - Direct Plan - Growth`, i < 6 ? 9 - i : -0.5, 11.11)), holding('hC', CTRL, 1, 22.22)];
    const fund = [...names.flatMap((x) => A(`Invented Lyra ${x} Fund Direct-Growth (Non-Demat)`)), ...B(CTRL)];
    const { scope, note } = vmOf(holdings, fund);
    assert.equal(note('refused-joins').contribution, 'some');
    assert.match(text(note('refused-joins'))!, /^9 holdings of this scope are not matched to the flows the IRR file holds under a similar name, so any contribution they have uses the base file's XIRR \(D11\): /);
    const { inv, result } = await deckOf((p) => renderC24(p, scope(), opts));
    assert.equal(result.pages, 1);
    const s = inv.slides[0];
    assert.ok(face(s).includes('Family.'), face(s));
    assert.ok(face(s).includes(C24_SOURCE_MIXED_REFUSED), face(s));
    const all = `${face(s)} ${notesOf(s)}`;
    assert.match(all, /9 holdings of this portfolio are not matched to the flows the transactions file holds under a similar name, so any contribution they have uses the portfolio file's XIRR(\.| ?: )/);
    assert.doesNotMatch(all, /\(D11\)/);
  });
  test('(ii) D158 (1) 3+3 book with one holding of each list at -1 Cr: both notes mixed and count-only on the notes page; 1 page; scope label on the face', async () => {
    const names = ['Flexi Cap', 'Focused', 'Value'];
    const gone = ['Gilt', 'Liquid', 'Overnight'];
    const holdings = [
      ...names.map((x, i) => holding(`h${i}`, `Invented Lyra ${x} Fund - Direct Plan - Growth`, i === 2 ? -1 : 6 - 2 * i, 11.11)),
      ...gone.map((x, i) => holding(`g${i}`, `Invented Lyra ${x} Fund - Direct Plan - Growth`, i === 2 ? -1 : 5 - 2 * i, 7.5)),
      holding('hC', CTRL, 1, 22.22),
    ];
    const fund = [...names.flatMap((x) => A(`Invented Lyra ${x} Fund Direct-Growth (Non-Demat)`)), ...B(CTRL)];
    const { scope, note } = vmOf(holdings, fund);
    assert.equal(note('refused-joins').contribution, 'some'); assert.equal(note('holdings-without-flows').contribution, 'some');
    const { inv, result } = await deckOf((p) => renderC24(p, scope(), opts));
    assert.equal(result.pages, 1);
    const s = inv.slides[0];
    assert.ok(face(s).includes('Family.') && face(s).includes(C24_SOURCE_MIXED_REFUSED), face(s));
    assert.ok(notesOf(s).includes("3 holdings of this portfolio have no flow in the transactions file, so any contribution they have uses the portfolio file's XIRR."), notesOf(s));
    assert.ok(notesOf(s).includes("3 holdings of this portfolio are not matched to the flows the transactions file holds under a similar name, so any contribution they have uses the portfolio file's XIRR."), notesOf(s));
  });
  test('G1 none on the slide: no "contribution uses" of the left-out holding anywhere', async () => {
    const { scope } = vmOf([holding('hR', 'Invented Credit', -0.1, 6), holding('hG', 'Invented Gilt', 0.2, 7.5, { xirr: null }), holding('hC', 'Invented Ctrl', 0.3, 22.22)], B('Invented Ctrl'));
    const { inv } = await deckOf((p) => renderC24(p, scope(), opts));
    for (const s of inv.slides as Any[]) assert.doesNotMatch(`${face(s)} ${notesOf(s)}`, /contributions? uses?|contribution they have/);
  });
});

describe('W-154 (ticket check 29, amendment 6; D185; W-163, D192): K3 keeps the base\'s page and k, the scope label moves to the notes', () => {
  // TC-29's book K3: three holdings without flows (two contribute, one left out at -2 L) beside a joined control. With
  // D178's longer "where given" clause the scope label went to the slide notes (then an EXPECTED GAP); D185's shorter
  // clause keeps the base's face: one page, k = 2, "Family." on the face as on the base 7c4e30c.
  // W-163 (D192, accepted by the Moderator under the owner's delegation): the longer words "portfolio file" move the label
  // "Family." from the face to the slide's notes (D114's mechanism); page, k = 2, the true count 3 and the note's names stay.
  const DB = 'Invented Orion Dynamic Bond Fund - Direct Plan - Growth';
  test('K3 mixed D11 note shortened to k = 2 on one page; "Family." on the notes page (W-163, D192)', async () => {
    const { scope } = vmOf([holding('hD', DB, 0.1, 11.11), holding('hG', GILT, 0.05, 11.11), holding('hR', CREDIT, -0.02, 11.11), holding('hC', CTRL, 0.1, 22.22)], B(CTRL));
    const { inv, result } = await deckOf((p) => renderC24(p, scope(), opts));
    assert.equal(result.pages, 1);
    const s: Any = inv.slides[0];
    const face = s.shapes.find((x: Any) => x.name === 'chrome footnote').text.replace(/\s+/g, ' ');
    const notes = String(s.notes).replace(/\s+/g, ' ');
    assert.ok(face.includes(`3 holdings of this portfolio have no flow in the transactions file, so any contribution they have uses the portfolio file's XIRR: ${DB}, ${GILT} and 1 other holding.`), face);
    assert.ok(face.startsWith('Portfolio as on 30 Sep 2026. Contribution in percentage points'), face);
    assert.ok(!face.includes('Family.'), face);
    assert.ok(notes.startsWith('Family. Contributions cover 3 holdings; 1 holding is left out'), notes);
  });
});

describe('W-154 (code review V-168a, follow-up 1): one line holding two holdings that both contribute', () => {
  test('Gilt without flows held by two clients, +10 L each, in a positive family: the note is the base object (no new key), every holding of the line counted', () => {
    const { note, scope } = vmOf([holding('hA', GILT, 0.1, 7.5), holding('hC', CTRL, 0.3, 22.22), holding('hB', GILT, 0.1, 7.5, { client: 'b' })], B(CTRL));
    const line = scope().lines.find((l: Any) => l.label === GILT);
    assert.ok(line !== undefined);
    assert.deepEqual(note('holdings-without-flows'), { id: 'holdings-without-flows', text: D11_ALL([GILT, GILT]), names: [GILT, GILT], largestFirst: [GILT, GILT] });
    assert.deepEqual(note('holdings-without-flows', 'client:a'), { id: 'holdings-without-flows', text: D11_ALL([GILT]), names: [GILT], largestFirst: [GILT] });
    assert.deepEqual(note('holdings-without-flows', 'client:b'), { id: 'holdings-without-flows', text: D11_ALL([GILT]), names: [GILT], largestFirst: [GILT] });
  });
});
