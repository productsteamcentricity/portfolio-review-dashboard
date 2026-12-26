// covers: W-3 E-58 E-59 KI-001
// W-74b: the upload line on the slides never stops a deck, and names every marked holding in the same file. Synthetic inputs:
// the look-through of tests/exports/xlsx/analytics-sample.ts and the observation sample of tests/exports/pptx/obs-sample.ts,
// with 1, 6 and 60 marked holdings (names made up, some 300 and 1,000 characters long). Known answers: every name is cut to
// 120 code points with its length stated; a slide prints the first five names and "and K more, named in the notes under this
// slide", or the count alone when that does not fit; the speaker notes of that slide then name every holding; the dates
// sentence is on every page; a fund held in two folios is ONE fund; two holdings of one name print "(2 holdings".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { sample } from './xlsx/analytics-sample.ts';
import { debtVM, equityVM, LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_DATES_TEXT, LT_UPLOAD_DATES_TEXT_DECK } from '../../app/src/views/lookthrough.ts';
// W-115d1a re-pin (the Moderator's decisions D148 (6) and D151 under the owner's delegation of 10 Dec 2026; ticket item A6): the
// slides print the deck form of the dates sentence (LT_UPLOAD_DATES_TEXT_*_DECK, no pointer to the screen's section); sheets keep it.
import type { EquityVM, DebtVM } from '../../app/src/views/lookthrough-vm.ts';
import type { OverlapVM } from '../../app/src/views/overlap-vm.ts';
import { NAMED_IN_NOTES, readsLookthrough, uploadDetail, uploadLine, type UploadItem } from '../../app/src/exports/upload-marks.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { buildOverlapVM } from '../../app/src/views/overlap.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { renderC15 } from '../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
import { renderC16 } from '../../app/src/exports/pptx/components/C-16-analytics-debt.ts';
import { c17Capacity, renderC17 } from '../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
import { c07Facts, renderC07 } from '../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { renderC13 } from '../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { renderC14 } from '../../app/src/exports/pptx/components/C-14-swot.ts';
import { RULES } from '../../app/src/observations/rules/index.ts';
import { deckOf, MARKER } from './pptx/sheet-deck.ts';
import { standardVM } from './pptx/sample-vm.ts';
import { composition, vmOf, type Spec } from './pptx/obs-sample.ts';

const S = sample();
const family = S.lt.scopes.find((s) => s.basis.key === 'family')!;
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' };
const long = (i: number, len: number): string => `Scheme ${i + 1} `.padEnd(len, 'x');
const cut = (s: string): string => (Array.from(s).length <= 120 ? s : `${Array.from(s).slice(0, 120).join('')}... (${Array.from(s).length} characters)`);
const names = (n: number, len = 20): string[] => Array.from({ length: n }, (_x, i) => long(i, len));
const contributorsOf = (n: number, len = 20) => names(n, len).map((label, i) => ({ holdingId: `h${i}`, label, uploadMark: LT_UPLOAD_CELL_NO_DATE }));
const onSlide = (sl: { shapes: { name: string; text: string }[] }, id: string): string => sl.shapes.filter((o) => o.name === 'chrome footnote' || o.name === `${id} notes`).map((o) => o.text).join(' ');
/** Every page: the dates sentence and either the five names with "and K more ... notes" or the count alone; the notes name all. */
function assertPages(slides: Array<{ index: number; notes: string; shapes: { name: string; text: string }[] }>, id: string, all: readonly string[]): void {
  assert.ok(slides.length > 0);
  for (const sl of slides) {
    const t = onSlide(sl, id);
    assert.ok(t.includes(LT_UPLOAD_DATES_TEXT_DECK), `${id} slide ${sl.index}: the dates sentence`);
    assert.ok(t.includes('read from an uploaded statement'), `${id} slide ${sl.index}: the line`);
    for (const n of all) assert.ok(!t.includes(n) || Array.from(n).length <= 120, `${id}: no name over 120 code points on the slide`);
    if (all.length > 5 || t.includes(NAMED_IN_NOTES)) {
      assert.ok(t.includes(NAMED_IN_NOTES), `${id} slide ${sl.index}: says the names are in the notes`);
      for (const n of all) assert.ok(sl.notes.includes(cut(n)), `${id} slide ${sl.index}: the notes name ${cut(n).slice(0, 20)}`);
    } else {
      for (const n of all) assert.ok(t.includes(`${cut(n)} (${LT_UPLOAD_CELL_NO_DATE})`), `${id}: ${n.slice(0, 20)} named on the slide`);
    }
  }
}

describe('W-74b the line on the slides', () => {
  for (const [n, len] of [[1, 20], [6, 20], [60, 20], [6, 300], [1, 1000]] as const) {
    test(`C-15 and C-16 with ${n} marked holdings of ${len} characters: their count in a footnote of two lines, no name, no slide notes`, async () => {
      const says = `${n} ${n === 1 ? 'holding is' : 'holdings are'} read from an uploaded statement (date not stated).`;
      const eq: EquityVM = { ...equityVM(family, { unit: 'crore', holdingLabel: S.label }), contributors: contributorsOf(n, len) as never };
      const db: DebtVM = { ...debtVM(family, { unit: 'crore', holdingLabel: S.label }), contributors: contributorsOf(n, len) as never };
      const a = await deckOf((pptx) => renderC15(pptx, eq, opts));
      const b = await deckOf((pptx) => renderC16(pptx, db, opts));
      for (const [d, id] of [[a, 'C-15'], [b, 'C-16']] as const) {
        assert.equal(d.inv.slides.length, 1);
        const t = onSlide(d.inv.slides[0]!, id);
        assert.ok(t.includes(says), t);
        assert.ok(!t.includes('Scheme 1') && d.inv.slides[0]!.notes === '' && cambria.lines(t, 8, false, 931) <= 2, t);
      }
    });

    test(`C-17 with ${n} marked funds of ${len} characters: the count of those the slide shows, in a footnote of two lines`, async () => {
      const o = family.overlap;
      const base = buildOverlapVM({ result: o, selection: selectOverlap(o, { selected: o.funds.map((f) => f.index), thresholdPct: 0 }), holdings: S.review.holdings, unit: 'crore' });
      const m = Math.max(n, 2);
      const pair = base.matrix.cells[0]!.find((c) => c.kind === 'pair')!;
      const self = base.matrix.cells[0]!.find((c) => c.kind === 'self')!;
      const funds = names(m, len).map((label, i) => ({ ...base.funds[0]!, index: i, number: i + 1, label, selected: true }));
      const cells = funds.map((_r, r) => funds.map((_c, c) => (r === c ? { ...self, key: `k${r}.${c}`, row: r, col: c } : { ...pair, key: `k${r}.${c}`, row: r, col: c, figure: { ...pair.figure!, key: `k${r}.${c}` } })));
      const vm: OverlapVM = { ...base, funds, matrix: { fundIndexes: funds.map((f) => f.index), cells }, pairs: [] };
      const uploaded = new Map<number, UploadItem>(funds.slice(0, n).map((f) => [f.index, { ids: [`h${f.index}`], label: f.label, mark: LT_UPLOAD_CELL_NO_DATE }]));
      const { inv } = await deckOf((pptx) => renderC17(pptx, vm, { ...opts, uploaded }));
      const shown = Math.min(n, c17Capacity(cambria));
      assert.equal(inv.slides.length, 1);
      const t = onSlide(inv.slides[0]!, 'C-17');
      assert.ok(t.includes(`${shown} ${shown === 1 ? 'fund is' : 'funds are'} read from an uploaded statement (date not stated).`), t);
      assert.ok(inv.slides[0]!.notes === '' && cambria.lines(t, 8, false, 931) <= 2, t);
    });

    test(`C-07 with ${n} marked holdings of ${len} characters builds, the line on the slide, the notes name all past five`, async () => {
      const eq: EquityVM = { ...equityVM(family, { unit: 'crore', holdingLabel: S.label }), contributors: contributorsOf(n, len) as never };
      const specs: Spec[] = [
        ...Array.from({ length: 5 }, (_x, k): Spec => ({ ruleId: `POS-0${k + 1}`, severity: 'positive' })),
        { ruleId: 'CON-01' }, { ruleId: 'CON-02' }, ...Array.from({ length: 5 }, (_x, k): Spec => ({ ruleId: `ALL-0${k + 1}` })),
      ];
      const c = composition(specs);
      const facts = c07Facts({ overview: standardVM(), scope: 'family', equity: eq });
      const { inv } = await deckOf((pptx) => renderC07(pptx, { vm: vmOf(c), composition: c, facts, rules: RULES }, { ...opts, asOnText: '30 Sep 2026' }));
      assertPages(inv.slides, 'C-07', names(n, len));
    });
  }
});

describe('W-74b counting and names', () => {
  test('a fund held in two folios is one fund: the singular lead', () => {
    const line = uploadLine('overlapSheet', [{ ids: ['p1', 'p2'], label: 'Alpha', mark: LT_UPLOAD_CELL_NO_DATE }]);
    assert.equal(line, `A fund of this sheet is read from an uploaded statement: Alpha (${LT_UPLOAD_CELL_NO_DATE}).`);
  });
  test('two holdings of one name: the name once with "(2 holdings"', () => {
    const line = uploadLine('sheet', [{ ids: ['a'], label: 'Alpha', mark: LT_UPLOAD_CELL_NO_DATE }, { ids: ['b'], label: 'Alpha', mark: LT_UPLOAD_CELL_NO_DATE }])!;
    assert.equal(line, `Holdings in the figures of this sheet are read from an uploaded statement: Alpha (2 holdings, ${LT_UPLOAD_CELL_NO_DATE}).`);
  });
  test('a name over 120 code points is cut, its length stated, never splitting a surrogate pair', () => {
    const emoji = String.fromCodePoint(0x1f600);
    const name = `${'a'.repeat(119)}${emoji}${emoji}tail`;
    const line = uploadLine('sheet', [{ ids: ['a'], label: name, mark: LT_UPLOAD_CELL_NO_DATE }])!;
    assert.ok(line.includes(`${'a'.repeat(119)}${emoji}... (${Array.from(name).length} characters)`), line);
  });
  test('the slide detail: five names and "and K more", the count alone as the pointer, all names for the notes', () => {
    const items = names(7).map((label, i) => ({ ids: [`h${i}`], label, mark: LT_UPLOAD_CELL_NO_DATE }));
    const d = uploadDetail('slide', items)!;
    assert.ok(d.full.includes(`and 2 more, ${NAMED_IN_NOTES}`) && d.full.endsWith(LT_UPLOAD_DATES_TEXT_DECK), d.full);
    assert.equal(d.pointer, `7 holdings in the figures of this slide are read from an uploaded statement (${LT_UPLOAD_CELL_NO_DATE}); they are ${NAMED_IN_NOTES}. ${LT_UPLOAD_DATES_TEXT_DECK}`);
    for (const x of names(7)) assert.ok(d.notes!.includes(x));
    assert.equal(d.notesAlways, true);
    assert.equal(uploadDetail('slide', items.slice(0, 5))!.notesAlways, false);
  });
  test('the rules that read the look-through, by their declared input paths', () => {
    const ids = RULES.filter(readsLookthrough).map((r) => r.id).sort();
    assert.ok(ids.includes('CON-04') && ids.includes('CON-06') && ids.includes('DIV-03'), ids.join(' '));
    assert.ok(!ids.includes('CON-01'), ids.join(' '));
  });
});

describe('W-74b C-13 and C-14', () => {
  const items = [{ ids: ['h1'], label: 'Alpha', mark: LT_UPLOAD_CELL_NO_DATE }];
  const line = `Findings on this slide that use the look-through rest, for this holding, on an uploaded statement: Alpha (${LT_UPLOAD_CELL_NO_DATE}).`;
  const run = (ruleId: string) => {
    const c = composition([{ ruleId, pointers: { T: `A made up pointer of ${ruleId}.` } }, { ruleId: 'CON-01', pointers: { W: 'A made up pointer of CON-01.' } }]);
    return { c, vm: vmOf(c) };
  };
  test('a printed observation of a look-through rule: the line and the dates sentence; none for a rule that does not read it', async () => {
    for (const [ruleId, want] of [['CON-04', true], ['CON-02', false]] as const) {
      const { c, vm } = run(ruleId);
      const upload = { items, readsLookthrough: (id: string) => RULES.some((r) => r.id === id && readsLookthrough(r)) };
      const a = await deckOf((pptx) => renderC13(pptx, vm, { ...opts, asOnText: null, upload }));
      const b = await deckOf((pptx) => renderC14(pptx, { composition: c, vm, rules: RULES }, { ...opts, asOnText: null, upload }));
      for (const [sl, id] of [...a.inv.slides.map((s) => [s, 'C-13'] as const), ...b.inv.slides.map((s) => [s, 'C-14'] as const)]) {
        const t = onSlide(sl, id);
        assert.equal(t.includes(line) && t.includes(LT_UPLOAD_DATES_TEXT_DECK), want, `${ruleId} ${id}: ${t}`);
      }
    }
  });
});

describe('W-74b the workbook: "and K more" only where each of the K is marked on its own row', () => {
  test('Equity Analytics with 7 marked holdings: the note row names five and "and 2 more"; all 7 rows carry the mark', async () => {
    const { equityAnalyticsSheet, LT_SHEET_HEADERS: H } = await import('../../app/src/exports/xlsx/sheets/equity-analytics.ts');
    const lt = structuredClone(S.lt);
    const fam = lt.scopes.find((s) => s.basis.key === 'family')!;
    const c0 = fam.equity.contributors[0]!;
    fam.equity.contributors = Array.from({ length: 7 }, (_x, i) => ({ ...c0, holdingId: `syn${i}` as never, provider: 'soa-upload' as const, asOn: { kind: 'missing', status: 'NOT AVAILABLE', reason: 'no date' } as never }));
    const label = (id: string): string => (id.startsWith('syn') ? `Scheme ${id}` : S.label(id));
    const sh = equityAnalyticsSheet({ result: lt, error: null }, label);
    const col = (h: string) => sh.columns.findIndex((c) => c.header === h);
    const txt = (r: (typeof sh.rows)[number], h: string): string => { const c = r[col(h)]; return c && c.kind === 'str' ? c.v : ''; };
    const row = sh.rows.find((r) => txt(r, H.name) === 'Uploaded statement')!;
    assert.ok(txt(row, H.note).includes(': Scheme syn0 (') && txt(row, H.note).includes(' and 2 more.'), txt(row, H.note));
    const marked = sh.rows.filter((r) => txt(r, H.block) === 'Holding included' && txt(r, H.note) === LT_UPLOAD_CELL_NO_DATE).map((r) => txt(r, H.name));
    assert.deepEqual(marked.sort(), Array.from({ length: 7 }, (_x, i) => `Scheme syn${i}`).sort(), 'each of the seven is marked on its own row');
  });

  test('Overlap: a fund held in two folios is one fund (singular lead, no "2 holdings")', async () => {
    const { overlapSheet, OVERLAP_HEADERS: O } = await import('../../app/src/exports/xlsx/sheets/overlap.ts');
    const lt = structuredClone(S.lt);
    const fam = lt.scopes.find((s) => s.basis.key === 'family')!;
    const f = fam.overlap.funds[0]!;
    Object.assign(f, { provider: 'soa-upload', holdingIds: [...f.holdingIds, 'second-folio' as never], asOn: { kind: 'missing', status: 'NOT AVAILABLE', reason: 'no date' } });
    const sh = overlapSheet({ result: lt, error: null }, S.label);
    const col = (h: string) => sh.columns.findIndex((c) => c.header === h);
    const note = sh.rows.find((r) => { const c = r[col(O.fundA)]; return c && c.kind === 'str' && c.v === 'Uploaded statement'; })!;
    const t = (note[col(O.note)] as { v: string }).v;
    assert.ok(t.startsWith(`A fund of this sheet is read from an uploaded statement: ${f.label} (${LT_UPLOAD_CELL_NO_DATE}).`), t);
  });
});

describe('W-74c: the count line is required content of C-07 (never notes only)', () => {
  test('a sweep of other protected notes from short to over-full: each slide built carries the line on the slide; otherwise C-07 refuses with its own message', async () => {
    const eq: EquityVM = { ...equityVM(family, { unit: 'crore', holdingLabel: S.label }), contributors: contributorsOf(1, 100) as never };
    const specs: Spec[] = [
      ...Array.from({ length: 5 }, (_x, k): Spec => ({ ruleId: `POS-0${k + 1}`, severity: 'positive' })),
      { ruleId: 'CON-01' }, { ruleId: 'CON-02' }, ...Array.from({ length: 5 }, (_x, k): Spec => ({ ruleId: `ALL-0${k + 1}` })),
    ];
    const c = composition(specs);
    const forms = new Set<string>();
    for (let len = 0; len <= 6000; len += 100) {
      const base = c07Facts({ overview: standardVM(), scope: 'family', equity: eq });
      const facts = { ...base, notes: [...base.notes, ...(len > 0 ? [`A made up protected note. `.padEnd(len, 'z') + '.'] : [])] };
      try {
        const { inv } = await deckOf((pptx) => renderC07(pptx, { vm: vmOf(c), composition: c, facts, rules: RULES }, { ...opts, asOnText: '30 Sep 2026' }));
        const sl = inv.slides[0]!;
        assert.ok(/read from an uploaded statement/.test(sl.xml), `${len}: built without the line on the slide`);
        // W-115d1a re-pin (A6): the slide's deck form of the dates sentence
        forms.add(sl.xml.includes('is read from an uploaded client statement') ? 'with dates' : 'count alone');
      } catch (e) {
        assert.match((e as Error).message, /^C-07: (no layout exists|the notes that must stay|the "What is working" card)/, `${len}`);
        forms.add('refused');
      }
    }
    assert.ok(forms.has('refused') && forms.has('with dates'), [...forms].join(', '));
  });
});
