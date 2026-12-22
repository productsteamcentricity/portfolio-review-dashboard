// covers: E-138 DA-02 BR-9.7 AC-20
// W-120: the title slide C-02, right after the cover. Decision D35 (the Moderator's decision under the owner's delegation
// of 10 Dec 2026, he can overturn it): the report name "Portfolio Review" (the cover's default text; no review mode on a
// slide, D7), the family label as the review bar prints it, the date line "Portfolio as on <date>" (the analyst-set as-on
// date of the review, the phrase the other slides print); a missing label or date draws no box. Known answers by hand:
//   - 54 pt x 1.2 = 64.8 pt a line; the family box is 5 lines = 324 pt high; 28 pt x 1.2 = 33.6, the 34 pt boxes;
//   - "W" is 961.43/1000 em bold: 54 pt -> 51.917 pt; 10 W = 519.17, 9 W = 467.25, a space 11.89: two words never share a
//     767 pt line, so the 40-character label of four words (10, 9, 9, 9) takes 4 lines;
//   - "%" is 975.59/1000 em: 15 of them = 790.2 > 767, so they break 14 + 1; the label below takes 5 lines (the most a
//     checkLabel-valid label can take, C02_FAMILY_LINES).
// Synthetic labels only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildDeckFromIds, type ContentRenderer } from '../../../app/src/exports/pptx/frame-build.ts';
import { chromeSlide } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { lintText } from '../../../app/src/exports/pptx/text-lint.ts';
import { COVER_DEFAULT_TEXT } from '../../../app/src/exports/pptx/components/C-01-cover.ts';
import { observationLead } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { C02_FAMILY_LINES, C02_LAYOUT, C02_NAMES, C02_SIZES, c02DateLine, c02Plan, c02Text } from '../../../app/src/exports/pptx/components/C-02-title.ts';
import { checkLabel, DEFAULT_FAMILY_LABEL, MAX_LABEL_LENGTH } from '../../../app/src/views/labels.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { NOW, pngDataUri } from './sample-vm.ts';

const lib = loadPptxGenJS();
const MARKER = 'Preview build, not for client use';
const LOGO = { dataUri: pngDataUri(400, 100), widthPx: 400, heightPx: 100 };
const LABEL = 'Synthetic Family Label';
const AS_ON = '30 Sep 2026';
const W40 = 'WWWWWWWWWW WWWWWWWWW WWWWWWWWW WWWWWWWWW';
const P40 = '% % % % %%%%%%%%%% %%%%% %%%%%%%%%%%%%%%';
const synth: ContentRenderer = (pptx, s, ctx) => {
  chromeSlide(pptx, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
  return { pages: 1, charts: [] };
};
const IDS = ['C-01', 'C-02', 'C-03:portfolio-overview', 'C-08', 'C-05', 'C-06'];
type Title = { familyLabel: string | null; asOnText: string | null; scopeLabel?: string | null; scopeWord?: string | null } | undefined;

async function build(titleSlide: Title, over: { logo?: typeof LOGO | null; mode?: 'RO' | 'RB' } = {}): Promise<{ bytes: Uint8Array; slides: Slide[]; built: string[]; first: number[] }> {
  const m = buildDeckManifest({ mode: over.mode ?? 'RO', data: {}, rendered: ['C-08'] });
  const out = await buildDeckFromIds(m, IDS, {
    title: 'Synthetic Family Portfolio review', logo: over.logo === undefined ? LOGO : over.logo, artwork: null, coverText: null,
    mode: 'preview', previewMarker: MARKER, disclaimer: null, content: { 'C-08': synth }, now: NOW,
    ...(titleSlide === undefined ? {} : { titleSlide }),
  }, lib);
  const inv = await slideInventory(out.bytes, lib.JSZip);
  return { bytes: out.bytes, slides: inv.slides, built: out.built, first: out.numbering.map((n) => n.first) };
}
/** The title slide's text boxes (marker aside) as [name, text, size, bold, font, colour] per run. */
const runs = (s: Slide) => s.shapes.filter((x) => x.name.startsWith('C-02 ') && x.hasText)
  .flatMap((x) => x.runs.map((r) => [x.name, r.text, r.size, r.bold, r.font, r.colour]));
const names = (s: Slide) => s.shapes.map((x) => x.name);
/** A box's [x, y, w, h] in pt, to 0.1 pt. */
const geoOf = (s: Slide, n: string) => { const x = s.shapes.find((o) => o.name === n)!; return [x.x, x.y, x.w, x.h].map((v) => Math.round(v * 10) / 10); };

describe('C-02 the words (D35) in the five cases', () => {
  test('(a) label and date present: report name 28, family label 54, date line 28, bold Cambria ink; inventory and order', async () => {
    const { slides, built, first } = await build({ familyLabel: LABEL, asOnText: AS_ON });
    assert.deepEqual(built, IDS);
    assert.deepEqual(first, [1, 2, 3, 4, 5, 6], 'the title slide is slide 2; every later slide one further than without it');
    const s = slides[1]!;
    assert.deepEqual(names(s), ['chrome footer band', 'placeholder logo', 'C-02 ring', 'C-02 report name', 'C-02 family label', 'C-02 date', 'C-02 rule', 'chrome preview marker']); // CR-0022: the band and the logo are the layout's, under the slide's own
    assert.deepEqual(runs(s), [
      ['C-02 report name', 'Portfolio Review', 28, true, 'Cambria', '000000'],
      ['C-02 family label', LABEL, 54, true, 'Cambria', '000000'],
      ['C-02 date', 'Portfolio as on 30 Sep 2026', 28, true, 'Cambria', '000000'],
    ]);
    assert.equal(COVER_DEFAULT_TEXT, 'Portfolio Review');
    assert.match(s.xml, /<p:bg>[\s\S]*?<a:srgbClr val="FFFFFF"\/>/);
    assert.deepEqual(s.shapes.find((x) => x.name === C02_NAMES.ring)!.line, { width: 4, colour: 'C69958' });
    assert.equal(s.shapes.find((x) => x.name === C02_NAMES.rule)!.fill, 'BD9568');
    assert.equal(s.shapes.find((x) => x.name === 'chrome preview marker')!.text, MARKER);
    // The declared layout, read back (pt): x 180, w 767; 52+34, 94+324, 426+34; rule 468+3.6 (D207: 20 pt higher, above the black band at y 475).
    const geo = (n: string) => { const x = s.shapes.find((o) => o.name === n)!; return [x.x, x.y, x.w, x.h].map((v) => Math.round(v * 10) / 10); };
    assert.deepEqual([geo(C02_NAMES.report), geo(C02_NAMES.family), geo(C02_NAMES.date), geo(C02_NAMES.rule), geo(C02_NAMES.ring)],
      [[180, 52, 767, 34], [180, 94, 767, 324], [180, 426, 767, 34], [180, 468, 120, 3.6], [40, 190, 110, 110]]);
    assert.equal(s.shapes.find((x) => x.name === C02_NAMES.family)!.anchor, 'ctr');
  });

  test('(b) a 40-character label of wide letters: 4 lines measured, inside its 5-line box; the 5-line worst case also fits', async () => {
    assert.equal([...W40].length, MAX_LABEL_LENGTH);
    assert.equal([...P40].length, MAX_LABEL_LENGTH);
    assert.ok(checkLabel(W40).ok && checkLabel(P40).ok);
    const w = C02_LAYOUT.family.w;
    assert.equal(cambria.lines(W40, 54, true, w), 4);
    assert.equal(cambria.lines(P40, 54, true, w), 5);
    assert.equal(C02_FAMILY_LINES, 5);
    assert.ok(Math.abs(C02_LAYOUT.family.h - 5 * 54 * 1.2) < 1e-9);
    for (const label of [W40, P40]) {
      const { slides } = await build({ familyLabel: label, asOnText: AS_ON });
      const box = slides[1]!.shapes.find((x) => x.name === C02_NAMES.family)!;
      assert.equal(box.text, label, 'the whole label, no cut');
      assert.deepEqual(box.runs.map((r) => r.size), [54], 'no shrink, no smaller fallback size');
      assert.ok(cambria.lines(label, 54, true, box.w) * 54 * 1.2 <= box.h + 0.05, `${label}: inside its box`);
    }
    // 41 characters fail checkLabel: a direct caller's error, refused (never an analyst's path: the editor stops it).
    await assert.rejects(build({ familyLabel: `${W40}W`, asOnText: AS_ON }), /C-02: the family label is refused: A label has at most 40 characters/);
  });

  test('(c) label missing: no family box (null, empty or blank; W-118a D44: or the default word "Family"); the date moves up', async () => {
    for (const familyLabel of [null, '', '   ', DEFAULT_FAMILY_LABEL, '  Family ']) {
      const { slides } = await build({ familyLabel, asOnText: AS_ON });
      assert.deepEqual(runs(slides[1]!).map((r) => [r[0], r[1]]), [['C-02 report name', 'Portfolio Review'], ['C-02 date', 'Portfolio as on 30 Sep 2026']]);
      assert.ok(!names(slides[1]!).includes(C02_NAMES.family));
      // W-118a (D44, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the boxes flow
      // from y 94. Date box 1 line x 33.6 = 33.6; rule 94 + 33.6 + 8 = 135.6.
      assert.deepEqual([geoOf(slides[1]!, C02_NAMES.date), geoOf(slides[1]!, C02_NAMES.rule)], [[180, 94, 767, 33.6], [180, 135.6, 120, 3.6]]);
    }
  });

  test('(d) date missing: no date box, never a dash or today\'s date', async () => {
    for (const asOnText of [null, '']) {
      const { slides } = await build({ familyLabel: LABEL, asOnText });
      assert.deepEqual(runs(slides[1]!).map((r) => [r[0], r[1]]), [['C-02 report name', 'Portfolio Review'], ['C-02 family label', LABEL]]);
      assert.doesNotMatch(slides[1]!.xml, /Portfolio as on|[–—]/);
    }
  });

  test('(e) both missing, and no title input at all: the report name only', async () => {
    for (const t of [{ familyLabel: null, asOnText: null }, undefined] as Title[]) {
      const { slides } = await build(t);
      assert.deepEqual(runs(slides[1]!).map((r) => [r[0], r[1]]), [['C-02 report name', 'Portfolio Review']]);
      assert.deepEqual(names(slides[1]!), ['chrome footer band', 'placeholder logo', 'C-02 ring', 'C-02 report name', 'C-02 rule', 'chrome preview marker']); // CR-0022: the band and the logo are the layout's, under the slide's own
      // W-118a: no label and no date: the rule 8 pt under the report name (86 + 8 = 94).
      assert.deepEqual(geoOf(slides[1]!, C02_NAMES.rule), [180, 94, 120, 3.6]);
    }
  });
});

describe('C-02 sources, mode, scope, logo, hostile labels, lint, determinism', () => {
  test('the date line is the other slides\' phrase (C-13 observationLead), without its full stop', () => {
    assert.equal(c02DateLine(AS_ON), 'Portfolio as on 30 Sep 2026');
    assert.equal(`${c02DateLine(AS_ON)}.`, observationLead('Family', AS_ON)[1]);
    assert.deepEqual(c02Text({ familyLabel: LABEL, asOnText: AS_ON }), { report: 'Portfolio Review', family: LABEL, scope: null, date: 'Portfolio as on 30 Sep 2026' });
  });

  test('D7: no mode on the title slide; a With Rebalancing plan prints the same report name', async () => {
    const ro = await build({ familyLabel: LABEL, asOnText: AS_ON });
    const rb = await build({ familyLabel: LABEL, asOnText: AS_ON }, { mode: 'RB' });
    for (const d of [ro, rb]) assert.doesNotMatch(d.slides[1]!.xml, /Review Only|With Rebalancing|reviewMode/);
    assert.deepEqual(runs(rb.slides[1]!), runs(ro.slides[1]!));
    assert.equal(rb.slides[1]!.xml, ro.slides[1]!.xml);
  });

  test('W-118a: at family scope (scope label null, empty or absent) a typed label keeps the W-120 slide byte for byte', async () => {
    const a = await build({ familyLabel: LABEL, asOnText: AS_ON });
    for (const scopeLabel of [null, '', '  ']) {
      const b = await build({ familyLabel: LABEL, asOnText: AS_ON, scopeLabel, scopeWord: null });
      assert.ok(Buffer.from(b.bytes).equals(Buffer.from(a.bytes)));
    }
  });

  test('logo lower right with its aspect (the analyst\'s choice); no logo chosen, no picture', async () => {
    const { slides } = await build({ familyLabel: LABEL, asOnText: AS_ON });
    const logo = slides[1]!.shapes.find((x) => x.name === 'placeholder logo')!;
    // 400 x 100 px into 178.8 x 38.9: scale 0.389, 155.6 x 38.9, right edge 946.8, bottom 520.
    for (const [v, k] of [[logo.x + logo.w, 946.8], [logo.y + logo.h, 520], [logo.w, 155.6], [logo.h, 38.9]] as const) assert.ok(Math.abs(v - k) <= 0.05, `${v} vs ${k}`);
    const none = await build({ familyLabel: LABEL, asOnText: AS_ON }, { logo: null });
    assert.equal(none.slides[1]!.shapes.filter((x) => x.kind === 'picture').length, 0);
  });

  test('hostile labels print as text; a control character is refused (checkLabel)', async () => {
    for (const label of ['<b>', '=x', 'A & B "C"']) {
      const { slides } = await build({ familyLabel: label, asOnText: AS_ON });
      assert.equal(slides[1]!.shapes.find((x) => x.name === C02_NAMES.family)!.text, label);
    }
    await assert.rejects(build({ familyLabel: 'Synthetic\u0001Label', asOnText: AS_ON }), /control character/);
    await assert.rejects(build({ familyLabel: 'Synthetic – Label', asOnText: AS_ON }), /en or em dash/);
  });

  test('the deck text lint passes; the declared sizes are tokens; two builds are byte-identical', async () => {
    const a = await build({ familyLabel: W40, asOnText: AS_ON });
    const b = await build({ familyLabel: W40, asOnText: AS_ON });
    assert.deepEqual(lintText(a.slides[1]!.shapes.filter((x) => x.hasText).map((x) => ({ text: x.text, context: 'text' as const }))), []);
    assert.deepEqual(C02_SIZES.roles, { 'C-02 report name': 'titleSlideReport', 'C-02 family label': 'titleSlideName', 'C-02 date': 'titleSlideReport' });
    assert.ok(Buffer.from(a.bytes).equals(Buffer.from(b.bytes)));
  });
});

// W-118a: the scope on the title slide and the normalised label. Decisions D44, D55 and D58, each the Moderator's decision
// under the owner's delegation of 10 Dec 2026 (he can overturn it), none the owner's ruling. Known answers by hand:
//   - the flow: boxes from y 94 (the report name 52 + 34, then 8 pt); family n lines x 64.8, then 8; the date box
//     (scope lines s + the date line) x 33.6, then 8; the rule 3.6 high ends by y 475. With the date:
//     64.8n + 33.6(s + 1) <= 361.4 when a label is printed, 33.6(s + 1) <= 369.4 when none: no label s <= 9; n = 1 s <= 7;
//     n = 2 s <= 5; n = 3 s <= 3; n = 4 s <= 2; n = 5 never beside a scope line;
//   - "Client: " + "Synthetic Holder" x k (one space between) measures 7 lines at k = 20, 8 at k = 22, 9 at k = 25, 10 at k = 28.
describe('W-118a: the scope line (D55), the fallbacks (D55, D58), D44 and the normalised label', () => {
  const SCOPE = 'Client: Sample Client A';
  const holder = (k: number) => `Client: ${Array.from({ length: k }, () => 'Synthetic Holder').join(' ')}`;
  const plan = (t: NonNullable<Title>) => c02Plan({ scopeWord: null, ...t }, cambria);

  test('client scope, label typed: the label box (1 line) then the date box (scope line, then the date line); the rule under them', async () => {
    const { slides } = await build({ familyLabel: LABEL, asOnText: AS_ON, scopeLabel: SCOPE, scopeWord: 'Client 1' });
    const s = slides[1]!;
    assert.deepEqual(names(s), ['chrome footer band', 'placeholder logo', 'C-02 ring', 'C-02 report name', 'C-02 family label', 'C-02 date', 'C-02 rule', 'chrome preview marker']); // CR-0022: the band and the logo are the layout's, under the slide's own
    assert.deepEqual(runs(s), [
      ['C-02 report name', 'Portfolio Review', 28, true, 'Cambria', '000000'],
      ['C-02 family label', LABEL, 54, true, 'Cambria', '000000'],
      ['C-02 date', SCOPE, 28, true, 'Cambria', '000000'],
      ['C-02 date', 'Portfolio as on 30 Sep 2026', 28, true, 'Cambria', '000000'],
    ]);
    const date = s.shapes.find((x) => x.name === C02_NAMES.date)!;
    assert.equal(date.paragraphs, 2);
    assert.equal(date.text, `${SCOPE}\nPortfolio as on 30 Sep 2026`, 'the label itself, no full stop, no new word');
    // 94 + 64.8 = 158.8, + 8 = 166.8; date 2 x 33.6 = 67.2 -> 234, + 8 = 242.
    assert.deepEqual([geoOf(s, C02_NAMES.report), geoOf(s, C02_NAMES.family), geoOf(s, C02_NAMES.date), geoOf(s, C02_NAMES.rule)],
      [[180, 52, 767, 34], [180, 94, 767, 64.8], [180, 166.8, 767, 67.2], [180, 242, 120, 3.6]]);
    assert.equal(s.shapes.find((x) => x.name === C02_NAMES.family)!.anchor, 't');
    assert.equal(s.shapes.filter((x) => x.hasText).length, 4, 'text-box budget 4 holds: no new box');
  });

  test('client scope, no label (the default word): the date box at 94 with the scope line first; adviser the same', async () => {
    for (const [scopeLabel, scopeWord] of [[SCOPE, 'Client 1'], ['Adviser: Sample Adviser B', 'Adviser 2']] as const) {
      const { slides } = await build({ familyLabel: DEFAULT_FAMILY_LABEL, asOnText: AS_ON, scopeLabel, scopeWord });
      const s = slides[1]!;
      assert.deepEqual(runs(s).map((r) => [r[0], r[1]]), [['C-02 report name', 'Portfolio Review'], ['C-02 date', scopeLabel], ['C-02 date', 'Portfolio as on 30 Sep 2026']]);
      assert.deepEqual([geoOf(s, C02_NAMES.date), geoOf(s, C02_NAMES.rule)], [[180, 94, 767, 67.2], [180, 169.2, 120, 3.6]]);
      assert.doesNotMatch(s.xml, /<a:t>[^<]*Family/, "no stray word Family (the font attribute pitchFamily aside)");
    }
    // No date (not reachable from the screen): the scope line alone, one paragraph.
    const { slides } = await build({ familyLabel: null, asOnText: null, scopeLabel: SCOPE });
    assert.deepEqual(runs(slides[1]!).map((r) => [r[0], r[1]]), [['C-02 report name', 'Portfolio Review'], ['C-02 date', SCOPE]]);
  });

  test('D55: a family label that cannot fit beside the scope line is left out; the deck is made (P40, 5 lines; LABEL beside 8 lines)', async () => {
    assert.equal(cambria.lines(P40, 54, true, 767), 5);
    const p = plan({ familyLabel: P40, asOnText: AS_ON, scopeLabel: SCOPE });
    assert.deepEqual([p.family, p.dateLines, p.fallback], [null, [SCOPE, 'Portfolio as on 30 Sep 2026'], { familyLeftOut: true, scopeWord: false }]);
    const { slides } = await build({ familyLabel: P40, asOnText: AS_ON, scopeLabel: SCOPE, scopeWord: 'Client 1' });
    assert.ok(!names(slides[1]!).includes(C02_NAMES.family));
    // W40 (4 lines) fits beside a 2-line scope (s <= 2), not beside a 3-line one.
    assert.equal(cambria.lines(W40, 54, true, 767), 4);
    assert.equal(cambria.lines(holder(5), 28, true, 767), 2);
    assert.equal(plan({ familyLabel: W40, asOnText: AS_ON, scopeLabel: holder(5) }).family, W40);
    assert.equal(cambria.lines(holder(8), 28, true, 767), 3);
    assert.equal(plan({ familyLabel: W40, asOnText: AS_ON, scopeLabel: holder(8) }).family, null);
    // LABEL (1 line): kept beside 7 scope lines, left out beside 8.
    assert.deepEqual([cambria.lines(holder(20), 28, true, 767), cambria.lines(holder(22), 28, true, 767)], [7, 8]);
    assert.equal(plan({ familyLabel: LABEL, asOnText: AS_ON, scopeLabel: holder(20) }).family, LABEL);
    const left = plan({ familyLabel: LABEL, asOnText: AS_ON, scopeLabel: holder(22) });
    assert.deepEqual([left.family, left.dateLines[0], left.fallback.familyLeftOut], [null, holder(22), true]);
  });

  test('D58: a scope label too long even alone prints the position word; never a throw, whatever the length', async () => {
    assert.deepEqual([cambria.lines(holder(25), 28, true, 767), cambria.lines(holder(28), 28, true, 767)], [9, 10]);
    // 9 lines + the date: 94 + 10 x 33.6 = 430, + 8 = 438: kept, the rule ends at 441.6.
    const nine = plan({ familyLabel: null, asOnText: AS_ON, scopeLabel: holder(25) });
    assert.deepEqual([nine.dateLines[0], nine.boxes.date!.h, nine.boxes.rule.y, nine.fallback.scopeWord], [holder(25), 336, 438, false]);
    // 10 lines: 94 + 11 x 33.6 + 8 + 3.6 = 475.2 > 475: the position word, and a typed label fits beside it again.
    const ten = plan({ familyLabel: LABEL, asOnText: AS_ON, scopeLabel: holder(28), scopeWord: 'Client 1' });
    assert.deepEqual([ten.family, ten.dateLines, ten.fallback], [LABEL, ['Client 1', 'Portfolio as on 30 Sep 2026'], { familyLeftOut: false, scopeWord: true }]);
    const { slides } = await build({ familyLabel: LABEL, asOnText: AS_ON, scopeLabel: holder(28), scopeWord: 'Client 1' });
    assert.equal(slides[1]!.shapes.find((x) => x.name === C02_NAMES.date)!.text, 'Client 1\nPortfolio as on 30 Sep 2026');
    assert.doesNotMatch(slides[1]!.xml, /Synthetic Holder/);
    // Very long labels (a base-file cell has no length limit) and no position word: no scope line, never a throw.
    for (const k of [60, 300, 2000]) {
      const p = plan({ familyLabel: P40, asOnText: AS_ON, scopeLabel: holder(k), scopeWord: k === 2000 ? null : 'Adviser 2' });
      assert.deepEqual(p.dateLines, k === 2000 ? ['Portfolio as on 30 Sep 2026'] : ['Adviser 2', 'Portfolio as on 30 Sep 2026']);
      await build({ familyLabel: P40, asOnText: AS_ON, scopeLabel: holder(k), scopeWord: k === 2000 ? null : 'Adviser 2' });
    }
    // A word wider than the box (no space to break at) is measured by characters: still no throw.
    await build({ familyLabel: null, asOnText: AS_ON, scopeLabel: 'X'.repeat(5000), scopeWord: 'Client 1' });
  });

  test('every kept box holds its measured text at its declared size, the rule ends by y 475 (all cases above)', () => {
    const cases: NonNullable<Title>[] = [];
    for (const familyLabel of [null, 'Family', LABEL, W40, P40]) for (const scopeLabel of [null, SCOPE, holder(5), holder(8), holder(20), holder(25), holder(28)]) for (const asOnText of [AS_ON, null]) cases.push({ familyLabel, asOnText, scopeLabel, scopeWord: 'Client 1' });
    for (const t of cases) {
      const p = plan(t);
      if (p.boxes.family) assert.ok(cambria.lines(p.family!, 54, true, 767) * 64.8 <= p.boxes.family.h + 0.05, JSON.stringify(t));
      if (p.boxes.date) assert.ok(p.dateLines.reduce((n, x) => n + cambria.lines(x, 28, true, 767), 0) * 33.6 <= p.boxes.date.h + 0.05, JSON.stringify(t));
      assert.ok(p.boxes.rule.y + p.boxes.rule.h <= 475 + 1e-9, JSON.stringify(t));
      if (p.fixed) assert.deepEqual([p.boxes.family, p.boxes.rule], [C02_LAYOUT.family, C02_LAYOUT.rule]);
    }
  });

  test('D44 is exact: checkLabel(label).label === "Family" draws no box; "family" in lower case is printed (fixed layout)', async () => {
    assert.equal(c02Text({ familyLabel: ' Family  ', asOnText: AS_ON }).family, null);
    for (const label of ['family', 'FAMILY', 'Family A']) {
      const { slides } = await build({ familyLabel: label, asOnText: AS_ON });
      assert.equal(slides[1]!.shapes.find((x) => x.name === C02_NAMES.family)!.text, label);
      assert.deepEqual(geoOf(slides[1]!, C02_NAMES.date), [180, 426, 767, 34], 'a typed label at family scope: the fixed W-120 layout');
    }
  });

  test('the normalised label (ticket check 13, amendment 2): inputs that measured more than 5 lines raw now print checkLabel\'s form', async () => {
    const run120 = P40.replace(' ', ' '.repeat(120));
    const lead200 = `${' '.repeat(200)}${P40}`;
    // The raw strings measure 6 and 8 lines: the W-120 code measured the raw label and threw "needs more than 5 lines".
    assert.deepEqual([cambria.lines(run120, 54, true, 767), cambria.lines(lead200, 54, true, 767)], [6, 8]);
    for (const raw of [run120, lead200]) {
      const c = checkLabel(raw);
      assert.ok(c.ok && c.label === P40);
      assert.equal(c02Text({ familyLabel: raw, asOnText: AS_ON }).family, P40);
      const { slides } = await build({ familyLabel: raw, asOnText: AS_ON });
      assert.equal(slides[1]!.shapes.find((x) => x.name === C02_NAMES.family)!.text, P40);
    }
    // Doubled spaces collapse too.
    assert.equal(c02Text({ familyLabel: 'Synthetic  Family   Label', asOnText: AS_ON }).family, LABEL);
  });

  test('hostile scope labels print as text, XML-escaped once; the scope line passes the text lint', async () => {
    const hostile = 'Client: <b> & "Q" \'R\'';
    const { slides } = await build({ familyLabel: LABEL, asOnText: AS_ON, scopeLabel: hostile, scopeWord: 'Client 1' });
    const s = slides[1]!;
    assert.equal(s.shapes.find((x) => x.name === C02_NAMES.date)!.text, `${hostile}\nPortfolio as on 30 Sep 2026`);
    assert.ok(s.xml.includes('Client: &lt;b&gt; &amp; '), 'escaped once');
    assert.doesNotMatch(s.xml, /&amp;amp;|&amp;lt;/);
    assert.deepEqual(lintText(s.shapes.filter((x) => x.hasText).map((x) => ({ text: x.text, context: 'text' as const }))), []);
  });
});
