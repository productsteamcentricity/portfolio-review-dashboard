// covers: W-115d1a
// W-115d1a: the last client-deck wording before the release, part one (pointers and untrue sentences). No slide or notes page
// points to the review screen ("section 4", "section 1", "as the screen", "ticked"); "(six rows at most, each family kept)"
// is gone; the fund of negative market value is named on the Review Snapshot (else the Observations slide). The Moderator's
// decisions D148, D150 and D151 under the owner's delegation of 10 Dec 2026 (he can overturn each), ticket check 27's six
// amendments. The screen and the workbook keep their own words (the probe of the report compares them; here the sheet forms
// are asserted unchanged). Synthetic families through the real store (w115a-families.ts fullDeckOf).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { families, fullDeckOf, type Fam } from '../helpers/w115a-families.ts';
import { deckTexts } from '../helpers/deck-engine-text-scan.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import * as TF from '../helpers/two-families.ts';
import { C17_BANDS } from '../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
import { HEAT_BAND_FROM_PCT } from '../../app/src/views/overlap.ts';
import { c13LeftOutSentence } from '../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { CONTINUED_NOT_IN_DECK, CONTINUED_S3 } from '../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { deckLeftOutSentence, negativeMfSentence, whereSentence } from '../../app/src/exports/pptx/deck-reasons.ts';
import {
  LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_DATES_TEXT, LT_UPLOAD_DATES_TEXT_AS_ON, LT_UPLOAD_DATES_TEXT_DECK_OF, LT_UPLOAD_DATES_TEXT_SOME,
  LT_UPLOAD_DATES_TEXT_TYPED, LT_UPLOAD_DATES_TEXT_VALUATION,
} from '../../app/src/views/lookthrough.ts';
import { noneFiredReason, R_C17_SELECTION, R_OBS_NO_TEXT, R_OBS_NONE } from '../../app/src/views/deck-picker-vm.ts';
import { DECK_WHERE, uploadDetail, uploadNotes, UPLOAD_LEADS, type UploadWhere } from '../../app/src/exports/upload-marks.ts';

const C1 = 'Vela Client One', C2 = 'Vela Client Two', ADV = 'Vela Adviser North', ADV2 = 'Vela Adviser South';
const row = (name: string, asset: string, mv: number, o: Record<string, unknown> = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: C1, dist: ADV, ...o } as never);
const MF = TF.MF_NAME, MF2 = TF.MF2_NAME;
const NEG = () => row('Beta Liquid Fund-Reg(G)', 'Debt', -1e6, { amc: 'Vela West Mutual Fund', folio: 'L2', cat: 'Liquid Fund', invested: 1e5 });
const NEG2 = () => row('Gamma Overnight Fund-Reg(G)', 'Debt', -5e5, { amc: 'Vela East Mutual Fund', folio: 'L3', cat: 'Overnight Fund', invested: 1e5 });
const MF1 = () => row(MF, 'Equity', 2e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' });
const F05 = () => [row(MF, 'Equity', 2.5e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' }), row(MF2, 'Equity', 2e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund' }), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1e7, { amc: 'Vela South Mutual Fund', folio: 'M3', cat: 'Flexi Cap Fund' })];
const N05 = () => [row('Choice Nifty 50 Index Fund-Reg(G)', 'Equity', 1e7, { amc: 'Choice Mutual Fund', folio: 'X1', cat: 'Index Fund' }), row('360 ONE ELSS Tax Saver Nifty 50 Index Fund-Reg(G)', 'Equity', 8e6, { amc: '360 ONE Mutual Fund', folio: 'X2', cat: 'ELSS' }), row('Sundaram ELSS Tax Saver Fund-Reg(G)', 'Equity', 7e6, { amc: 'Sundaram Mutual Fund', folio: 'X3', cat: 'ELSS' }), row('Sundaram Flexi Cap Fund-Reg(G)', 'Equity', 6e6, { amc: 'Sundaram Mutual Fund', folio: 'X4', cat: 'Flexi Cap Fund' })];
const byId = (id: string): Fam => families().find((f) => f.id === id)!;
const F15 = () => byId('F15-perf06-shares-missing').book!;

const NEG_TAIL = 'It is counted in the current market value and the asset allocation, and left out of the fund-house shares.';
// W-115d1a fix (the Moderator's decision D155 (F1) under the owner's delegation of 10 Dec 2026; he can overturn it): the scope forms
const NEG_TAIL_CLIENT = 'It is counted in the current market value, and left out of the fund-house shares.';
const NEG_TAIL_ADVISER = 'It is left out of the fund-house shares.';
const POINTER = /\bsection \d+\b|\b(?:as|on|in|of|from) the (?:review )?screen\b|\bof the review\b|\bticked\b|six rows at most|each family kept/i;

type Case = { fam: Fam; on?: Record<string, string[]>; anywhere?: string[]; absent?: string[]; firstOnly?: { title: string; text: string } };
const CASES: Case[] = [
  // A1, A4, A5, amendment 5: F10's full deck (family scope)
  // (the pair's overlap is a figure of the month's data: 43.96% on 31 Oct 2026, 44.29% on 30 Nov 2026 and 47.11% since CR-0040 (one company's partly paid shares are its stock), the sum over common
  // companies of the smaller weight worked from EQUITY_ANALYTICS by a separate script)
  // W-163 fix round (the Moderator's decision D193): the C-07 sentence names how many funds were compared
  { fam: byId('F10-aif-mf-house-cap'), on: { 'REVIEW SNAPSHOT': ['Highest overlap', '47.11%'] /* CR-0050: the closest pair is a measure of the strip */, 'OVERLAP MATRIX': ['Highest overlap among the equity funds: 3P INDIA EQUITY FUND 1 and Aditya Birla SL Large Cap Fund-Reg(G) at 47.11%.', 'Overlap of each pair, % of the fund'] /* CR-0038 */ } },
  // CR-0041: the Review Snapshot holds facts only: a fact not known, a test not run and a finding not printed have no line there
  // A2: the threshold 99%
  // W-163 fix round (D193): the 2 funds of F05 with a company list, all ticked
  { fam: { id: 'K16-f05-threshold-99', book: F05(), thr: 99 }, on: { 'REVIEW SNAPSHOT': ['WHERE THE PORTFOLIO STANDS'] }, absent: ['A dash marks', 'at or above 99.00%'] },
  // A3: one fund ticked (and a picked deck)
  { fam: { id: 'K18-one-fund-picked-c07', book: F05(), sel: [0], picks: ['C-07'] }, on: { 'REVIEW SNAPSHOT': ['WHERE THE PORTFOLIO STANDS'] }, absent: ['A dash marks', 'Highest overlap'] },
  // A6: an uploaded statement with a typed date (the two families), and an adviser scope of it
  { fam: byId('F12-two-families-zulu'), anywhere: [LT_UPLOAD_DATES_TEXT_DECK_OF.get(LT_UPLOAD_DATES_TEXT_TYPED)!], absent: [LT_UPLOAD_DATES_TEXT_TYPED] },
  { fam: { id: 'K11-zulu-adviser-picked-c07', bytes: TF.baseBytes(TF.ZULU), irr: TF.irrBytes(TF.ZULU), soa: TF.statementBytes(TF.ZULU), advisor: 'ZQ1-DIST', picks: ['C-07'] }, anywhere: ['is read from an uploaded statement'] /* CR-0041: counted, with its date */, absent: [LT_UPLOAD_DATES_TEXT_TYPED] },
  // A8 (amendment 3): the 5th attention card left out for room; on C-13 (full deck) / not in this deck (picked without C-13)
  { fam: { id: 'V02-passive-pair', book: [row('Choice Nifty 50 Index Fund-Reg(G)', 'Equity', 2e7, { amc: 'Choice Mutual Fund', folio: 'X1', cat: 'Index Fund' }), row('360 ONE ELSS Tax Saver Nifty 50 Index Fund-Reg(G)', 'Equity', 2e7, { amc: '360 ONE Mutual Fund', folio: 'X2', cat: 'ELSS' }), row(MF, 'Equity', 1e7, { amc: 'Vela North Mutual Fund', folio: 'M1', cat: 'Large Cap Fund' })] }, on: { 'REVIEW SNAPSHOT': ['WHERE THE PORTFOLIO STANDS'] }, absent: ['further finding'] },
  // K04: the attention findings left out for room, picked without C-13. Their number is a fact of the month's data: 7
  // attention findings (CON-01 for the three houses above the cap; DIV-03 for each pair at or above 50%: 100.00, 95.60,
  // 50.58 and 50.56 on 30 Nov 2026, against 100.00 and 98.56 on 31 Oct 2026), 4 on the slide, so 3 further (1 in October).
  { fam: { id: 'K04-n05-picked-c07', book: N05(), picks: ['C-07'] }, on: { 'REVIEW SNAPSHOT': ['WHERE THE PORTFOLIO STANDS'] }, absent: ['further finding', 'not in this deck'] },
  // A11 (amendment 1): the negative fund named on C-07 (K14 now too), else on C-13; nowhere in a deck with neither; plural; scopes
  { fam: { id: 'K14-neg-mf-and-share', book: [row('HDFC Bank', 'Equity', 5e6, { product: 'Direct Equity', folio: 'D1', cat: 'Large Cap' }), NEG()] }, on: { 'REVIEW SNAPSHOT': [`1 mutual-fund holding has a negative market value: Beta Liquid Fund-Reg(G) -10.00 Lakh. ${NEG_TAIL}`] } },
  { fam: { id: 'Z06-negmf-plus-mf', book: [MF1(), NEG()] }, on: { 'REVIEW SNAPSHOT': [`1 mutual-fund holding has a negative market value: Beta Liquid Fund-Reg(G) -0.10 Crore. ${NEG_TAIL}`, '105.26% / -5.26%', '1.90'] } },
  { fam: { id: 'Z01-f15-only-c13', book: F15(), picks: ['C-13'], only: true }, on: { OBSERVATIONS: [`1 mutual-fund holding has a negative market value: Beta Liquid Fund-Reg(G) -10.00 Lakh. ${NEG_TAIL}`] } },
  { fam: { id: 'Z02-f15-only-c08', book: F15(), picks: ['C-08'], only: true }, absent: ['negative market value'] },
  // W-115d1a fix (code review F4; D155 (F3)): Z04 (C-11 + C-13 only), the crowded N11 book with a negative fund (exports), and an
  // Observations slide of two pages (N05 + a negative fund, C-13 only): the sentence on its first page only
  { fam: { id: 'Z04-f15-only-c11-c13', book: F15(), picks: ['C-11', 'C-13'], only: true }, on: { OBSERVATIONS: [`1 mutual-fund holding has a negative market value: Beta Liquid Fund-Reg(G) -10.00 Lakh. ${NEG_TAIL}`] } },
  { fam: { id: 'Z11-n11-plus-negmf', book: [...(byId('F10-aif-mf-house-cap').book as unknown[]), row('Alpha', 'Equity', 2e7, { product: 'PMS', amc: 'Alpha Advisors', folio: 'P1', cat: 'Multi Cap' }), row('HDFC Bank', 'Equity', 1.5e7, { product: 'Direct Equity', folio: 'D1', cat: 'Large Cap' }), row('Alpha Liquid Fund-Reg(G)', 'Debt', 6e6, { amc: 'Vela South Mutual Fund', folio: 'L1', cat: 'Liquid Fund' }), row(MF2, 'Equity', 3e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund' }), ...['Aster', 'Bryony', 'Crocus', 'Dahlia', 'Erica', 'Freesia'].map((h, i) => row(`Orion Invented ${h} Flexi Cap Fund-Reg(G)`, 'Equity', 1.2e6, { amc: `${h} Invented Mutual Fund`, folio: 'H' + i, cat: 'Flexi Cap Fund' })), NEG()], thr: 0 }, on: { 'REVIEW SNAPSHOT': [`Beta Liquid Fund-Reg(G) -0.10 Crore. ${NEG_TAIL}`] } },
  { fam: { id: 'X-n05-neg-c13-only', book: [...N05(), NEG()], picks: ['C-13'], only: true }, firstOnly: { title: 'OBSERVATIONS', text: `1 mutual-fund holding has a negative market value: Beta Liquid Fund-Reg(G) -0.10 Crore. ${NEG_TAIL}` } },
  { fam: { id: 'Z10-two-negmf', book: [MF1(), NEG(), NEG2()] }, on: { 'REVIEW SNAPSHOT': ['2 mutual-fund holdings have a negative market value: Beta Liquid Fund-Reg(G) -0.10; Gamma Overnight Fund-Reg(G) -0.05 Crore. They are counted in the current market value and the asset allocation, and left out of the fund-house shares.'] } },
  { fam: { id: 'Z08-negmf-client-scope', book: [MF1(), NEG(), row(MF2, 'Equity', 1e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund', client: C2, dist: ADV2 })], scopeClient: C1 }, on: { 'REVIEW SNAPSHOT': [`Beta Liquid Fund-Reg(G) -0.10 Crore. ${NEG_TAIL_CLIENT}`, '1.90'] } },
  { fam: { id: 'Z09-negmf-adviser-scope', book: [MF1(), NEG(), row(MF2, 'Equity', 1e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund', client: C2, dist: ADV2 })], advisor: ADV }, on: { 'REVIEW SNAPSHOT': [`Beta Liquid Fund-Reg(G) -0.10 Crore. ${NEG_TAIL_ADVISER}`] } },
];

describe('W-115d1a: the client deck through the real store (pointers and untrue sentences)', () => {
  for (const c of CASES) {
    test(`${c.fam.id}: the after sentences where they print, no pointer to the screen on any slide or notes page`, async () => {
      const { bytes } = await fullDeckOf(c.fam);
      const texts = (await deckTexts(bytes)) as { part: string; text: string }[];
      const byPart = new Map<string, string[]>();
      for (const t of texts) byPart.set(t.part, [...(byPart.get(t.part) ?? []), String(t.text)]);
      const all = texts.map((t) => String(t.text)).join('\n');
      const hits = texts.filter((t) => POINTER.test(String(t.text))).map((t) => `${t.part}: ${String(t.text).slice(0, 160)}`);
      assert.deepEqual(hits, [], `${c.fam.id}: a pointer to the screen`);
      const missing: string[] = []; // all of them in one report (CR-0041)
      for (const [title, want] of Object.entries(c.on ?? {})) {
        const slides = [...byPart.values()].filter((ts) => ts.includes(title));
        assert.ok(slides.length > 0, `${c.fam.id}: no ${title} slide`);
        missing.push(...want.filter((s) => !slides.some((ts) => ts.join(' ').includes(s))).map((s) => `${title}: ${s}`));
      }
      missing.push(...(c.anywhere ?? []).filter((s) => !all.includes(s)));
      assert.deepEqual(missing, [], `${c.fam.id}: required sentences the deck lacks`);
      for (const s of c.absent ?? []) assert.ok(!all.includes(s), `${c.fam.id}: "${s}" must not print`);
      if (c.firstOnly) {
        const num = (p: string) => Number(p.match(/slide(\d+)\.xml$/)?.[1] ?? 1e9);
        const pages = [...byPart.entries()].filter(([p, ts]) => /ppt\/slides\//.test(p) && ts.some((t) => t.startsWith(c.firstOnly!.title)) && !ts.some((t) => t.startsWith('Portfolio at a glance'))).sort((a, b) => num(a[0]) - num(b[0]));
        // W-185: the glance page stands before the findings and is left out here
        assert.ok(pages.length >= 2, `${c.fam.id}: the ${c.firstOnly.title} slide runs to ${pages.length} page(s)`);
        assert.deepEqual(pages.map(([, ts]) => ts.join(' ').includes(c.firstOnly!.text)), pages.map((_x, i) => i === 0), `${c.fam.id}: the first page only`);
      }
      // the negative-value sentence prints once at most (C-07, else C-13)
      assert.ok((all.match(/mutual-fund holdings? (?:has|have) a negative market value/g) ?? []).length <= 1, `${c.fam.id}: once`);
    });
  }
});

describe('W-115d1a: the deck forms, unit level', () => {
  test('amendment 4: each legend label states the cut-offs of HEAT_BAND_FROM_PCT', () => {
    const nums = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
    const [low, med, high, very] = C17_BANDS;
    assert.deepEqual(nums(low.label), [HEAT_BAND_FROM_PCT.medium]);
    assert.deepEqual(nums(med.label), [HEAT_BAND_FROM_PCT.medium, HEAT_BAND_FROM_PCT.high]);
    assert.deepEqual(nums(high.label), [HEAT_BAND_FROM_PCT.high, HEAT_BAND_FROM_PCT['very-high']]);
    assert.deepEqual(nums(very.label), [HEAT_BAND_FROM_PCT['very-high']]);
  });
  test('A7: both continuation notes read " (the full text is not in this deck)"', () => {
    assert.equal(CONTINUED_NOT_IN_DECK, ' (the full text is not in this deck)');
    assert.equal(CONTINUED_S3, CONTINUED_NOT_IN_DECK);
  });
  test('A10 (amendment 2): C-13 adds "full text" to its own count; the shared sentence (C-07) is unchanged', () => {
    const one = [{ ruleId: 'X', reason: 'its text longer than one slide' }];
    assert.equal(c13LeftOutSentence(one), '1 finding is left out of this slide: 1 with its text longer than one slide; its full text is not in this deck.');
    assert.equal(c13LeftOutSentence([...one, { ruleId: 'Y', reason: 'no text' }]), '2 findings are left out of this slide: 1 with its text longer than one slide; 1 with no text; their full texts are not in this deck.');
    assert.equal(deckLeftOutSentence(one, 'this slide'), '1 finding is left out of this slide: 1 with its text longer than one slide.');
    assert.equal(c13LeftOutSentence([]), null);
  });
  test('A11 (amendment 1): the sentence, singular and plural; none without a row', () => {
    assert.equal(negativeMfSentence([{ label: 'Beta', figure: '-10.00' }], 'Lakh'), `1 mutual-fund holding has a negative market value: Beta -10.00 Lakh. ${NEG_TAIL}`);
    assert.equal(negativeMfSentence([{ label: 'Beta', figure: '-0.10' }, { label: 'Gamma', figure: '-0.05' }], 'Crore'), '2 mutual-fund holdings have a negative market value: Beta -0.10; Gamma -0.05 Crore. They are counted in the current market value and the asset allocation, and left out of the fund-house shares.');
    assert.equal(negativeMfSentence([], 'Crore'), null);
    assert.equal(whereSentence(2, null), null);
    // D155 (F1): the scope forms, singular and plural
    assert.equal(negativeMfSentence([{ label: 'Beta', figure: '-0.10' }], 'Crore', 'client'), `1 mutual-fund holding has a negative market value: Beta -0.10 Crore. ${NEG_TAIL_CLIENT}`);
    assert.equal(negativeMfSentence([{ label: 'Beta', figure: '-0.10' }], 'Crore', 'advisor'), `1 mutual-fund holding has a negative market value: Beta -0.10 Crore. ${NEG_TAIL_ADVISER}`);
    assert.equal(negativeMfSentence([{ label: 'Beta', figure: '-0.10' }, { label: 'Gamma', figure: '-0.05' }], 'Crore', 'client'), '2 mutual-fund holdings have a negative market value: Beta -0.10; Gamma -0.05 Crore. They are counted in the current market value, and left out of the fund-house shares.');
    assert.equal(negativeMfSentence([{ label: 'Beta', figure: '-0.10' }, { label: 'Gamma', figure: '-0.05' }], 'Crore', 'advisor'), '2 mutual-fund holdings have a negative market value: Beta -0.10; Gamma -0.05 Crore. They are left out of the fund-house shares.');
    assert.equal(negativeMfSentence([{ label: 'Beta', figure: '-0.10' }, { label: 'Gamma', figure: '-0.05' }], 'Crore', 'family'), negativeMfSentence([{ label: 'Beta', figure: '-0.10' }, { label: 'Gamma', figure: '-0.05' }], 'Crore'));
  });
  test('ticket check 27 amendment 6: the deck picker\'s reasons (the screen\'s words) are those of the base, unchanged by this piece', () => {
    assert.equal(R_OBS_NONE, 'No observation of this scope fired on the data supplied, so there is no observations slide');
    assert.equal(R_OBS_NO_TEXT, 'No fired observation of this scope has a text that can be printed');
    assert.equal(R_C17_SELECTION, 'Fewer than two funds are ticked in the overlap of section 4');
    assert.equal(noneFiredReason({ notFired: [{ outcome: 'silent', ruleId: 'A' }, { outcome: 'not evaluated', ruleId: 'B' }], notTested: [{ ruleId: 'C' }] } as never), 'No observation of this scope fired; of the 3 rules: 1 did not fire, 1 not evaluated, 1 not tested on this scope (section 3 lists them)');
  });
  test('A6: a slide prints the deck form for each of the five sources; a sheet keeps section 4\'s sentence', () => {
    const marks: Record<string, string[]> = {
      none: [LT_UPLOAD_CELL_NO_DATE], typed: ['uploaded statement, 15 Nov 2026'], valuation: ['uploaded statement, 31 Aug 2026 (valuation date in the base file)'],
      'as-on': ['uploaded statement, 30 Sep 2026 (review as-on date)'], some: [LT_UPLOAD_CELL_NO_DATE, 'uploaded statement, 15 Nov 2026'],
    };
    const screenForm: Record<string, string> = { none: LT_UPLOAD_DATES_TEXT, typed: LT_UPLOAD_DATES_TEXT_TYPED, valuation: LT_UPLOAD_DATES_TEXT_VALUATION, 'as-on': LT_UPLOAD_DATES_TEXT_AS_ON, some: LT_UPLOAD_DATES_TEXT_SOME };
    assert.equal(LT_UPLOAD_DATES_TEXT_DECK_OF.size, 5);
    for (const [src, ms] of Object.entries(marks)) {
      const items = ms.map((mark, i) => ({ ids: [`h${i}`], label: `Holding ${i}`, mark }));
      const deck = LT_UPLOAD_DATES_TEXT_DECK_OF.get(screenForm[src]!)!;
      assert.ok(deck && !/section \d/.test(deck) && deck.includes('is read from an uploaded client statement'), src);
      for (const where of Object.keys(UPLOAD_LEADS) as UploadWhere[]) {
        const want = DECK_WHERE.has(where) ? deck : screenForm[src]!;
        if (where === 'sheet' || where === 'overlapSheet') assert.equal(uploadNotes(where, items)[1], want, `${src} ${where}`);
        else assert.equal(uploadDetail(where, items)!.dates, want, `${src} ${where}`);
      }
    }
    assert.deepEqual([...DECK_WHERE].sort(), ['observations', 'overlapSlide', 'slide', 'snapshot']);
  });
});
