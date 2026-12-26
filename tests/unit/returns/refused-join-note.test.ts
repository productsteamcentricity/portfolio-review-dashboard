// covers: E-27 E-29 OD-4 D11
// Worker piece W-152: a true note for a holding whose IRR join the guard refused. The Moderator's decisions D147, D149 and
// D152 (under the owner's delegation of 10 Dec 2026; he can overturn them) and ticket check 26 (amendments for W-152).
// The join is not changed: a refused holding keeps its base-file XIRR (marked "b"); only its note and the unused IRR
// name's note change. A similar name may be a different fund: no note says the two are one fund. Every name is invented.
// Known answers (365-day year): flows A -1,00,000 on day 0, +1,12,000 on day 365 = 12.00%; flows B -1,00,000, +95,000 =
// -5.00%. Held H 2 Cr (base XIRR 11.11%) and CTRL 1 Cr: H 66.67% x 11.11% = 7.41 pp; CTRL 33.33% x -5.00% = -1.67 pp;
// the family's flows (A under the refused name R, B under CTRL) -2,00,000 in, +2,07,000 out = 3.50%.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { computeScopeReturns, matcherJoin, refusedCandidates } from '../../../app/src/engine/returns/scope.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { irrAggregateFor } from '../../../app/src/engine/returns/irr-aggregate.ts';
import { buildReturnsVM, deckNoteText } from '../../../app/src/views/returns.ts';
import { fundIrrSheet } from '../../../app/src/exports/xlsx/sheets/fund-irr.ts';
import { C24_BASE_MARKER, C24_NAMES, C24_SOURCE_MIXED_REFUSED, renderC24 } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { deckOf } from '../../exports/pptx/sheet-deck.ts';

type Any = any;
const SRC = 'd'.repeat(64);
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2025, 9, 30)!;
const AMC = 'Invented Lyra Mutual Fund';
const H = 'Invented Lyra Flexi Cap Fund - Direct Plan - Growth';
const R = 'Invented Lyra Flexi Cap Fund Direct-Growth (Non-Demat)';
const R2 = 'Invented Lyra Flexi Cap Fund DP - GR';
const H2 = 'Invented Lyra Flexi Cap Fund Direct Growth';
const CTRL = 'Invented Lyra Balanced Advantage Fund - Direct Plan - Growth';
const GILT = 'Invented Lyra Gilt Fund - Direct Plan - Growth';
const OLD = 'Invented Lyra Old Opportunities Fund - Direct Plan - Growth';
const CREDIT = 'Invented Lyra Credit Fund - Direct Plan - Growth';
const CL = 'Invented Client Dev';

function holding(id: string, name: string, cmv: number, x: number, dist: string | null = null): Any {
  return {
    id, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: CL, clientId: 'c',
    distributorLabel: dist, distributorId: dist, accountId: 'ac_c', productLabel: 'Mutual Funds', product: 'Mutual Funds',
    productDefaulted: false, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity', amcLabel: AMC, liquidity: null, folios: [], folioIds: [],
    purchaseDate: missing(STATUS.NOT_AVAILABLE, 'n'), units: missing(STATUS.NOT_AVAILABLE, 'n'), invested: missing(STATUS.NOT_AVAILABLE, 'n'),
    cmv: present(cmv, 'cr', P), fileGain: missing(STATUS.NOT_AVAILABLE, 'n'), xirr: present(x, 'pct', P), bmXirr: missing(STATUS.NOT_AVAILABLE, 'n'),
    holdingDays: missing(STATUS.NOT_AVAILABLE, 'n'), mergeGaps: [], inclusion: { status: 'included' },
  };
}
/** CR-0036: a line is a laggard only behind its benchmark, so a slide that is to print every row gives each holding one. */
const behind = (h: Any, pp: number): Any => ({ ...h, bmXirr: present(h.xirr.v + pp, 'pct', P) });
let row = 1;
function tx(name: string, days: number, amount: number, dist: string | null): Any {
  row += 1;
  return {
    side: 'fund', at: { sourceId: SRC, sheet: 'fund', row }, clientLabel: CL, clientId: 'c', accountLabel: null,
    instrumentName: name, instrument: null, folio: null, folioId: null, assetLabel: 'Equity', productLabel: 'Mutual Funds', categoryLabel: null,
    benchmarkLabel: null, distributorLabel: dist, distributorId: dist, day: D0 + days, dayForm: 'excel-serial', amountRupees: amount,
    price: missing(STATUS.NOT_AVAILABLE, 'n'), typeLabel: null, rowTypeLabel: null, kind: 'untyped', direction: 'unknown',
  };
}
const A = (n: string, d: string | null = null): Any[] => [tx(n, 0, -100000, d), tx(n, 365, 112000, d)];
const B = (n: string, d: string | null = null): Any[] => [tx(n, 0, -100000, d), tx(n, 365, 95000, d)];
const irrOf = (fund: Any[], hasDistributor = false): Any => ({ sourceId: SRC, fund, bench: [], hasDistributor });
const reviewOf = (holdings: Any[], distributors: string[] = []): Any => ({
  clients: [{ id: 'c', label: CL, displayLabel: null }],
  distributors: distributors.map((id) => ({ id, label: `Invented Adviser ${id}` })), holdings, asOn: { kind: 'value', v: D0 + 365 },
});
const r2 = (v: Any): number | null => (v && v.kind === 'value' ? Math.round(v.v * 100) / 100 : null);
const FAMILY: Any = { kind: 'family' };

function vmOf(holdings: Any[], fund: Any[], distributors: string[] = []): { rr: Any; vm: Any; fam: Any; note: (id: string, s?: Any) => string | undefined } {
  const review = reviewOf(holdings, distributors);
  const rr = returnsForReview(review, irrOf(fund, distributors.length > 0));
  const vm: Any = buildReturnsVM(rr, review);
  const fam = vm.scopes.find((s: Any) => s.kind === 'family');
  return { rr, vm, fam, note: (id, s = fam) => s.notes.find((n: Any) => n.id === id)?.text };
}

const REFUSED_ONE = `1 holding of this scope is not matched to the flows the IRR file holds under a similar name, so its contribution uses the base file's XIRR: ${H} (similar name: ${R}).`;
// W-154 (D178): the same note for a refused holding that has no contribution (left out: value not above 0, or no XIRR).
const REFUSED_ONE_NO_CONTRIBUTION = `1 holding of this scope is not matched to the flows the IRR file holds under a similar name: ${H} (similar name: ${R}).`;
const NOT_MATCHED_ONE = `1 instrument has flows and is not matched to a holding; it stays in the since-inception figures: ${R} (${CL}).`;

describe('W-152: a refused join has its own true note (screen, sheet, slide); the join and every figure unchanged', () => {
  const holdings = [holding('hH', H, 2, 11.11), holding('hC', CTRL, 1, 22.22)];
  const fund = [...A(R), ...B(CTRL)];

  test('engine: the refusal is data (refusedJoins, notMatched, refusedFor); the join, the b mark and every figure as before', () => {
    const r = computeScopeReturns(FAMILY, irrOf(fund), holdings, { cover: false }); // the pooling alone: a third of the value has flows (CR-0036)
    assert.deepEqual(r.reconciliation.refusedJoins, [{ holdingId: 'hH', clientId: 'c', irrNames: [R] }]);
    assert.deepEqual(r.reconciliation.notMatched, [{ clientId: 'c', instrumentName: R, flows: 2 }]);
    assert.deepEqual(r.reconciliation.redeemed, []);
    assert.deepEqual(r.reconciliation.holdingsWithoutFlows, ['hH']);
    const node = r.tree.find((n: Any) => n.level === 'instrument' && n.label === R)!;
    assert.equal(node.redeemed, false); assert.deepEqual(node.refusedFor, ['hH']); assert.deepEqual(node.holdingIds, []);
    assert.equal(r.tree.find((n: Any) => n.label === CTRL)!.refusedFor, undefined);
    // the join itself: H joins nothing, CTRL joins its own name
    const join = matcherJoin(holdings, fund);
    assert.deepEqual([join('c' as Any, R), join('c' as Any, CTRL)], [[], ['hC']]);
    const line = (n: string) => r.contributions.rows.find((x: Any) => x.label === n)!;
    assert.equal(r2(line(H).xirr), 11.11); assert.equal(r2(line(H).allocationPct), 66.67); assert.equal(r2(line(H).contributionPp), 7.41);
    assert.equal(r2(line(CTRL).xirr), -5); assert.equal(r2(line(CTRL).contributionPp), -1.67);
    assert.equal(r2(r.fund.xirr), 3.5);
    // a join given by the caller: nothing is computed as refused
    const given = computeScopeReturns(FAMILY, irrOf(fund), holdings, { join: matcherJoin(holdings, fund) });
    assert.deepEqual([given.reconciliation.refusedJoins, given.reconciliation.notMatched, given.reconciliation.redeemed.length], [[], [], 1]);
  });

  test('screen and workbook: the refused-joins and not-matched notes replace the D11 and redeemed notes; no "Redeemed"', () => {
    const { vm, fam, note } = vmOf(holdings, fund);
    assert.equal(note('refused-joins'), REFUSED_ONE);
    assert.equal(note('not-matched'), NOT_MATCHED_ONE);
    assert.equal(note('holdings-without-flows'), undefined); assert.equal(note('redeemed'), undefined);
    assert.equal(fam.tree.find((t: Any) => t.label === R).redeemedText, null);
    const sheet: Any = fundIrrSheet({ record() {} } as Any, vm);
    const col = (h: string) => sheet.columns.findIndex((c: Any) => c.header === h);
    assert.equal(sheet.rows.filter((x: Any) => x[col('Redeemed')]?.v === 'Redeemed').length, 0);
    const texts = sheet.rows.map((x: Any) => x[col('Note')]?.v ?? x[3]?.v).filter((v: Any) => typeof v === 'string');
    assert.ok(JSON.stringify(sheet.rows).includes(REFUSED_ONE.replace(/"/g, '\\"')), texts.join('\n'));
    // the deck's forms: no "(D11)", no "(OD-4)"
    const deck = fam.notes.map((n: Any) => deckNoteText(n));
    // W-163 (D189 U5, U6, U8): "portfolio", "transactions file", "portfolio file"
    assert.ok(deck.includes(REFUSED_ONE.replace(' (D11)', '').replace('of this scope', 'of this portfolio').replace('the IRR file holds', 'the transactions file holds').replace("the base file's XIRR", "the portfolio file's XIRR")), deck.join(' | '));
    assert.ok(deck.includes(NOT_MATCHED_ONE.replace('', '')));
  });

  test('coverage part of the holdings table: its own words, status NOT COMPARABLE as for a redeemed instrument', () => {
    const { rr } = vmOf(holdings, fund);
    const g: Any = irrAggregateFor(rr, 'c' as Any, { holdingIds: ['hH', 'hC'] as Any })!;
    assert.equal(g.fund.kind, 'missing'); assert.equal(g.fund.status, STATUS.NOT_COMPARABLE);
    assert.equal(g.fund.reason, 'XIRR covers 1 of 2 holdings on this line: 1 holding is not matched to the flows the IRR file holds under a similar name; the node also holds 1 instrument not matched to a holding (flows in the IRR file).');
  });

  test('Contributors slide: the b variant and the refused note stay on the face (deck form); the not-matched note goes to the notes page', async () => {
    const { fam } = vmOf(holdings, fund);
    const { inv } = await deckOf((p) => renderC24(p, fam, { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' }));
    const s: Any = inv.slides[0];
    const foot = s.shapes.find((x: Any) => x.name === 'chrome footnote').text.replace(/\s+/g, ' ');
    assert.ok(foot.includes(C24_SOURCE_MIXED_REFUSED), foot);
    // These names are long: beside the protected sentences even one item does not fit the footnote's two lines, so the
    // note keeps its count and names no holding (the count-only rule of W-141b, D114, as for the D11 note); the row stays b.
    assert.ok(foot.includes("1 holding of this portfolio is not matched to the flows the transactions file holds under a similar name, so its contribution uses the portfolio file's XIRR. "), foot);
    assert.ok(String(s.notes).replace(/\s+/g, ' ').includes(NOT_MATCHED_ONE.replace('', '')), String(s.notes));
    const tb = s.tables.find((x: Any) => x.name === C24_NAMES.table('contributors'));
    assert.ok(tb.rows.some((rw: Any) => rw.cells.map((c: Any) => c.text).join(' | ') === `${H} | 2.00 | 66.67% | 11.11%${C24_BASE_MARKER} | 7.41 pp`)); // W-186: with its market value (2 Cr)
  });
});

describe('W-152: the forms of the note (plural, one name for two holdings, both kinds, no candidate)', () => {
  test('two similar names of one holding: "(similar names: A, B)" in the file\'s order; both names not matched', () => {
    const { note } = vmOf([holding('hH', H, 2, 11.11), holding('hC', CTRL, 1, 22.22)], [...A(R), ...A(R2), ...B(CTRL)]);
    assert.equal(note('refused-joins'), `1 holding of this scope is not matched to the flows the IRR file holds under a similar name, so its contribution uses the base file's XIRR: ${H} (similar names: ${R}, ${R2}).`);
    assert.equal(note('not-matched'), `2 instruments have flows and are not matched to a holding; they stay in the since-inception figures: ${R2} (${CL}), ${R} (${CL}).`);
  });
  test('one similar name of two holdings: each holding with its name, the plural form', () => {
    const { note } = vmOf([holding('hH', H, 2, 11.11), holding('h2', H2, 0.5, 11.11), holding('hC', CTRL, 1, 22.22)], [...A(R), ...B(CTRL)]);
    assert.equal(note('refused-joins'), `2 holdings of this scope are not matched to the flows the IRR file holds under a similar name, so their contributions use the base file's XIRR: ${H} (similar name: ${R}), ${H2} (similar name: ${R}).`);
    assert.equal(note('not-matched'), NOT_MATCHED_ONE);
  });
  test('both kinds in one scope: the D11 note keeps the holding with no similar name; a truly redeemed name keeps "Redeemed"', () => {
    const { fam, note } = vmOf([holding('hH', H, 2, 11.11), holding('hG', GILT, 0.5, 7.5), holding('hC', CTRL, 1, 22.22)], [...A(R), ...B(CTRL), ...A(OLD)]);
    assert.equal(note('holdings-without-flows'), `1 holding of this scope has no flow in the transactions file, so its contribution uses the base file's XIRR: ${GILT}.`);
    assert.equal(note('refused-joins'), REFUSED_ONE);
    assert.equal(note('redeemed'), `1 instrument has flows and no current holding; it stays in the since-inception figures: ${OLD} (${CL}).`);
    assert.equal(note('not-matched'), NOT_MATCHED_ONE);
    assert.deepEqual(fam.tree.filter((t: Any) => t.redeemedText !== null).map((t: Any) => t.label), [OLD]);
  });
  test('no similar name at all (K1): the older notes and "Redeemed", word for word', () => {
    const { fam, note } = vmOf([holding('hG', GILT, 2, 7.5), holding('hC', CTRL, 1, 22.22)], [...B(CTRL), ...A(OLD)]);
    assert.equal(note('holdings-without-flows'), `1 holding of this scope has no flow in the transactions file, so its contribution uses the base file's XIRR: ${GILT}.`);
    assert.equal(note('redeemed'), `1 instrument has flows and no current holding; it stays in the since-inception figures: ${OLD} (${CL}).`);
    assert.equal(note('refused-joins'), undefined); assert.equal(note('not-matched'), undefined);
    assert.equal(fam.tree.find((t: Any) => t.label === OLD).redeemedText, 'Redeemed');
  });
});

describe('W-152: scopes (client, adviser, a refused holding outside the scope shown)', () => {
  // H through adviser S, CTRL and every flow through adviser N: N holds the IRR name's flows but not H.
  const holdings = [holding('hH', H, 2, 11.11, 'dS'), holding('hC', CTRL, 1, 22.22, 'dN')];
  const { vm, note } = vmOf(holdings, [...A(R, 'dN'), ...B(CTRL, 'dN')], ['dN', 'dS']);
  const scope = (k: string) => vm.scopes.find((s: Any) => s.key === k);
  test('client scope: the same two notes', () => {
    assert.equal(note('refused-joins', scope('client:c')), REFUSED_ONE);
    assert.equal(note('not-matched', scope('client:c')), NOT_MATCHED_ONE);
  });
  test('adviser N (the flows, not the holding): "not matched to a holding", never "Redeemed", no refused note', () => {
    const n = scope('advisor:dN');
    assert.equal(note('not-matched', n), NOT_MATCHED_ONE);
    assert.equal(note('redeemed', n), undefined); assert.equal(note('refused-joins', n), undefined);
    assert.equal(n.tree.find((t: Any) => t.label === R).redeemedText, null);
  });
  test('adviser S (the holding, not the flows): the refused note names its similar name', () => {
    assert.equal(note('refused-joins', scope('advisor:dS')), REFUSED_ONE);
  });
});

describe('W-152 with D152: a scope whose total market value is at or below zero prints no contribution', () => {
  const holdings = [holding('hH', H, 2, 11.11), holding('hG', GILT, 0.5, 7.5), holding('hC', CTRL, 1, 22.22), holding('hR', CREDIT, -5, 6)];
  test('both notes leave out "so its contribution uses the base file\'s XIRR"; the rest stays', () => {
    const { note } = vmOf(holdings, [...A(R), ...B(CTRL)]);
    assert.equal(note('holdings-without-flows'), `2 holdings of this scope have no flow in the transactions file: ${GILT}, ${CREDIT}.`);
    assert.equal(note('refused-joins'), `1 holding of this scope is not matched to the flows the IRR file holds under a similar name: ${H} (similar name: ${R}).`);
  });
  test('the Contributors slide does not print the sentence that defines a contribution', async () => {
    const { fam } = vmOf(holdings, [...A(R), ...B(CTRL)]);
    assert.equal(fam.contributionBase, 'negative');
    const { inv } = await deckOf((p) => renderC24(p, fam, { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' }));
    for (const s of inv.slides as Any[]) {
      const all = `${s.shapes.map((x: Any) => x.text).join(' ')} ${s.notes}`;
      assert.doesNotMatch(all, /Contribution in percentage points/);
      assert.doesNotMatch(all, /contribution uses/);
    }
  });
  test('a positive scope keeps both (byte for byte as before)', () => {
    const { note } = vmOf([holding('hG', GILT, 2, 7.5), holding('hC', CTRL, 1, 22.22)], B(CTRL));
    assert.match(note('holdings-without-flows')!, /, so its contribution uses the base file's XIRR: /);
  });
});

describe('W-152: six refused holdings on one Contributors slide: protected, shortened, no overflow', () => {
  const names = ['Flexi Cap', 'Focused', 'Value', 'Small Cap', 'Multi Asset', 'Dividend Yield'];
  const holdings = [...names.map((x, i) => behind(holding(`h${i}`, `Invented Lyra ${x} Fund - Direct Plan - Growth`, 6 - i, 11.11), 1 + i)), holding('hC', CTRL, 1, 22.22)];
  const fund = [...names.flatMap((x) => A(`Invented Lyra ${x} Fund Direct-Growth (Non-Demat)`)), ...B(CTRL)];
  test('every b row stays marked; the refused note keeps the count 6 on the face; the slide lays out', async () => {
    const { fam, note } = vmOf(holdings, fund);
    assert.match(note('refused-joins')!, /^6 holdings of this scope are not matched to the flows the IRR file holds under a similar name, so their contributions use the base file's XIRR: /);
    const { inv, result } = await deckOf((p) => renderC24(p, fam, { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' }));
    assert.ok(result.pages >= 1);
    const marked = (inv.slides as Any[]).flatMap((s) => s.tables.flatMap((t: Any) => t.rows.slice(1))).filter((rw: Any) => rw.cells[3].text.endsWith(C24_BASE_MARKER)) /* W-186: the fourth column */;
    assert.ok(marked.length >= 6);
    for (const s of inv.slides as Any[]) {
      const foot = s.shapes.find((x: Any) => x.name === 'chrome footnote').text.replace(/\s+/g, ' ');
      assert.ok(foot.includes(C24_SOURCE_MIXED_REFUSED), foot);
      assert.match(foot, /6 holdings of this portfolio are not matched to the flows the transactions file holds under a similar name, so their contributions use the portfolio file's XIRR(\.|: )/);
      assert.doesNotMatch(foot, /\(D11\)/);
    }
  });
});

describe('W-152, fixed by W-154 (D158 (2), D178): a holding LEFT OUT of the contributions gets no contribution clause', () => {
  // Re-pinned by W-154 (these were EXPECTED GAP pins of W-152): the note said "so its contribution uses the base file's
  // XIRR" of a holding the coverage sentence leaves out. D178: the clause prints only for a holding that has a contribution.
  test('the refused note for a refused holding of market value below zero in a positive scope: no clause', () => {
    const { fam, note } = vmOf([holding('hH', H, -0.5, 11.11), holding('hC', CTRL, 3, 22.22)], [...A(R), ...B(CTRL)]);
    assert.equal(fam.coverageText, 'Contributions cover 1 holding; 1 holding is left out (no XIRR, or no positive market value).');
    assert.equal(note('refused-joins'), REFUSED_ONE_NO_CONTRIBUTION);
  });
  test('the older D11 note for a holding without flows of market value below zero in a positive scope: no clause', () => {
    const { fam, note } = vmOf([holding('hR', CREDIT, -1, 6), holding('hC', CTRL, 3, 22.22)], B(CTRL));
    assert.equal(fam.coverageText, 'Contributions cover 1 holding; 1 holding is left out (no XIRR, or no positive market value).');
    assert.equal(note('holdings-without-flows'), `1 holding of this scope has no flow in the transactions file: ${CREDIT}.`);
  });
});

describe('W-152 fix round (code review F2; D158 (2), (3)): the cases the reviews asked for', () => {
  test('R4b: a held name with no plan beside the exact Direct folio: the refused note names the joined Direct name; no not-matched note, no "Redeemed"', () => {
    const NOPLAN = 'Invented Lyra Midcap Fund - Growth';
    const DIRECT = 'Invented Lyra Midcap Fund - Direct Plan - Growth';
    const { fam, note } = vmOf([holding('hN', NOPLAN, 2, 11.11), holding('hD', DIRECT, 1, 22.22)], B(DIRECT));
    assert.equal(note('refused-joins'), `1 holding of this scope is not matched to the flows the IRR file holds under a similar name, so its contribution uses the base file's XIRR: ${NOPLAN} (similar name: ${DIRECT}).`);
    assert.equal(note('not-matched'), undefined); assert.equal(note('redeemed'), undefined);
    assert.ok(fam.tree.every((t: Any) => t.redeemedText === null));
  });
  test('a different fund as the similar name (Large and Mid Cap held, Mid Cap in the file): refused, never called the same fund', () => {
    const LMC = 'Invented Lyra Large and Mid Cap Fund - Direct Plan - Growth';
    const MC = 'Invented Lyra Mid Cap Fund - Direct Plan - Growth';
    const { note } = vmOf([holding('hL', LMC, 2, 11.11), holding('hC', CTRL, 1, 22.22)], [...A(MC), ...B(CTRL)]);
    assert.equal(note('refused-joins'), `1 holding of this scope is not matched to the flows the IRR file holds under a similar name, so its contribution uses the base file's XIRR: ${LMC} (similar name: ${MC}).`);
    assert.equal(note('not-matched'), `1 instrument has flows and is not matched to a holding; it stays in the since-inception figures: ${MC} (${CL}).`);
    assert.doesNotMatch(note('refused-joins')!, /same fund/);
  });
  test('a similar name whose benchmark flows are not valid: left out of both sides (its own note); the refused note only, no not-matched note', () => {
    const bench = [{ ...tx(R, 0, -100000, null), side: 'bench' }, { ...tx(R, 365, -50000, null), side: 'bench' }];
    const review = reviewOf([holding('hH', H, 2, 11.11), holding('hC', CTRL, 1, 22.22)]);
    const rr = returnsForReview(review, { ...irrOf([...A(R), ...B(CTRL)]), bench });
    const fam: Any = (buildReturnsVM(rr, review) as Any).scopes.find((x: Any) => x.kind === 'family');
    const note = (id: string) => fam.notes.find((n: Any) => n.id === id)?.text;
    assert.equal(note('refused-joins'), REFUSED_ONE);
    assert.equal(note('not-matched'), undefined); assert.equal(note('redeemed'), undefined);
    assert.match(note('invalid-benchmark')!, /^1 instrument is left out of both the fund and the benchmark figures because its benchmark flows are not valid: Invented Lyra Flexi Cap Fund Direct-Growth \(Non-Demat\) /);
  });
  test('W-154 (D158 (2), D178; was an EXPECTED GAP pin): a refused holding with a BLANK base XIRR is left out of the contributions, so its note has no contribution clause', () => {
    const blank = { ...holding('hH', H, 2, 11.11), xirr: missing(STATUS.NOT_AVAILABLE, 'blank in the base file') };
    const { fam, note } = vmOf([blank, holding('hC', CTRL, 1, 22.22)], [...A(R), ...B(CTRL)]);
    assert.equal(fam.coverageText, 'Contributions cover 1 holding; 1 holding is left out (no XIRR, or no positive market value).');
    assert.equal(note('refused-joins'), REFUSED_ONE_NO_CONTRIBUTION);
  });
});

describe('W-152 fix round (D158 (1)): both notes count-only on one Contributors slide', () => {
  // Three refused holdings and three holdings with truly no flows, long names: both notes would print count-only; the b
  // sentence alone stays on the face, both notes go to the slide notes, and the rows keep one page (the base's pages).
  const names = ['Flexi Cap', 'Focused', 'Value'];
  const gone = ['Gilt', 'Credit Risk', 'Dynamic Bond'];
  const holdings = [
    ...names.map((x, i) => holding(`h${i}`, `Invented Lyra ${x} Fund - Direct Plan - Growth`, 6 - 2 * i, 11.11)),
    ...gone.map((x, i) => behind(holding(`g${i}`, `Invented Lyra ${x} Fund - Direct Plan - Growth`, 5 - 2 * i, 7.5), 1 + i)),
    behind(holding('hC', CTRL, 1, 22.22), 1),
  ];
  const fund = [...names.flatMap((x) => A(`Invented Lyra ${x} Fund Direct-Growth (Non-Demat)`)), ...B(CTRL)];
  test('one page; the face keeps the scope label and the b sentence; both count-only notes are on the notes page; every row printed', async () => {
    const { fam } = vmOf(holdings, fund);
    const { inv, result } = await deckOf((p) => renderC24(p, fam, { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' }));
    assert.equal(result.pages, 1);
    const s: Any = inv.slides[0];
    const foot = s.shapes.find((x: Any) => x.name === 'chrome footnote').text.replace(/\s+/g, ' ');
    assert.ok(foot.includes('Family.') && foot.includes(C24_SOURCE_MIXED_REFUSED), foot);
    const notes = String(s.notes).replace(/\s+/g, ' ');
    assert.ok(notes.includes("3 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file's XIRR."), notes);
    assert.ok(notes.includes("3 holdings of this portfolio are not matched to the flows the transactions file holds under a similar name, so their contributions use the portfolio file's XIRR."), notes);
    const rows = s.tables.flatMap((t: Any) => t.rows.slice(1)).map((rw: Any) => rw.cells[0].text);
    for (const h of holdings) assert.ok(rows.includes(h.instrumentName), h.instrumentName);
  });
});

describe('W-152 fix round (code review F3): the refused-candidates step over 240 seeded books', () => {
  // A pin of the step's whole output taken BEFORE the step kept each name's stated features in a map; the same output after.
  test('the output over 240 seeded books is the pinned one', () => {
    let seed = 152;
    const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const houses = ['Invented Lyra', 'Invented Cetus', 'Invented Orion Prime'];
    const schemes = ['Flexi Cap', 'Mid Cap', 'Large and Mid Cap', 'Nifty 50 Index', 'Nifty Next 50 Index', 'Regular Savings', 'Small Cap', 'Value'];
    const plans = [' - Direct Plan - Growth', ' - Regular Plan - Growth', ' Direct-Growth (Non-Demat)', ' DP - GR', ' - Growth', ' - Direct Plan - IDCW', ' Direct Growth'];
    const name = (): string => `${houses[rnd(houses.length)]} ${schemes[rnd(schemes.length)]} Fund${plans[rnd(plans.length)]}`;
    const out: string[] = []; let refused = 0;
    for (let b = 0; b < 240; b++) {
      const hs: Any[] = []; const fund: Any[] = [];
      const nh = 1 + rnd(6), nf = 1 + rnd(6);
      for (let i = 0; i < nh; i++) hs.push({ ...holding(`b${b}h${i}`, name(), 1, 10), amcLabel: rnd(2) ? AMC : null });
      for (let i = 0; i < nf; i++) fund.push(...A(name()));
      const m = refusedCandidates(hs, fund, matcherJoin(hs, fund));
      refused += m.size;
      out.push(JSON.stringify([...m].sort((x, y) => (x[0] < y[0] ? -1 : 1))));
    }
    const hash = createHash('sha256').update(out.join('\n')).digest('hex');
    assert.deepEqual([refused, hash], PINNED_SEEDED);
  });
});
const PINNED_SEEDED: [number, string] = [201, '199b76320943af35799bc2f1add221dcace78a26368a4d0ff44c7b9c9e7aa44b']; // 182 until D198 (KI-519): 19 more refusals, each a name with no plan beside a Direct one
