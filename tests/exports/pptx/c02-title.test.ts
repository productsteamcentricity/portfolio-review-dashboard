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
import { addChrome } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { lintText } from '../../../app/src/exports/pptx/text-lint.ts';
import { COVER_DEFAULT_TEXT } from '../../../app/src/exports/pptx/components/C-01-cover.ts';
import { C03_LAYOUT } from '../../../app/src/exports/pptx/components/C-03-section-divider.ts';
import { observationLead } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { C02_FAMILY_LINES, C02_LAYOUT, C02_NAMES, C02_SIZES, c02DateLine, c02Text } from '../../../app/src/exports/pptx/components/C-02-title.ts';
import { checkLabel, MAX_LABEL_LENGTH } from '../../../app/src/views/labels.ts';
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
  addChrome(pptx.addSlide(), { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
  return { pages: 1, charts: [] };
};
const IDS = ['C-01', 'C-02', 'C-03:portfolio-overview', 'C-08', 'C-05', 'C-06'];
type Title = { familyLabel: string | null; asOnText: string | null; scopeLabel?: string | null } | undefined;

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

describe('C-02 the words (D35) in the five cases', () => {
  test('(a) label and date present: report name 28, family label 54, date line 28, bold Cambria ink; inventory and order', async () => {
    const { slides, built, first } = await build({ familyLabel: LABEL, asOnText: AS_ON });
    assert.deepEqual(built, IDS);
    assert.deepEqual(first, [1, 2, 3, 4, 5, 6], 'the title slide is slide 2; every later slide one further than without it');
    const s = slides[1]!;
    assert.deepEqual(names(s), ['C-02 ring', 'C-02 report name', 'C-02 family label', 'C-02 date', 'C-02 rule', 'placeholder logo', 'chrome footer band', 'chrome preview marker']);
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
    // The declared layout, read back (pt): x 180, w 767; 72+34, 114+324, 446+34; rule 488+3.6; the ring as C-03's.
    const geo = (n: string) => { const x = s.shapes.find((o) => o.name === n)!; return [x.x, x.y, x.w, x.h].map((v) => Math.round(v * 10) / 10); };
    assert.deepEqual([geo(C02_NAMES.report), geo(C02_NAMES.family), geo(C02_NAMES.date), geo(C02_NAMES.rule), geo(C02_NAMES.ring)],
      [[180, 72, 767, 34], [180, 114, 767, 324], [180, 446, 767, 34], [180, 488, 120, 3.6], [40, 190, 110, 110]]);
    assert.deepEqual(C02_LAYOUT.ring, C03_LAYOUT.ring);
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

  test('(c) label missing: no family box (null, empty or blank)', async () => {
    for (const familyLabel of [null, '', '   ']) {
      const { slides } = await build({ familyLabel, asOnText: AS_ON });
      assert.deepEqual(runs(slides[1]!).map((r) => [r[0], r[1]]), [['C-02 report name', 'Portfolio Review'], ['C-02 date', 'Portfolio as on 30 Sep 2026']]);
      assert.ok(!names(slides[1]!).includes(C02_NAMES.family));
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
      assert.deepEqual(names(slides[1]!), ['C-02 ring', 'C-02 report name', 'C-02 rule', 'placeholder logo', 'chrome footer band', 'chrome preview marker']);
    }
  });
});

describe('C-02 sources, mode, scope, logo, hostile labels, lint, determinism', () => {
  test('the date line is the other slides\' phrase (C-13 observationLead), without its full stop', () => {
    assert.equal(c02DateLine(AS_ON), 'Portfolio as on 30 Sep 2026');
    assert.equal(`${c02DateLine(AS_ON)}.`, observationLead('Family', AS_ON)[1]);
    assert.deepEqual(c02Text({ familyLabel: LABEL, asOnText: AS_ON }), { report: 'Portfolio Review', family: LABEL, date: 'Portfolio as on 30 Sep 2026' });
  });

  test('D7: no mode on the title slide; a With Rebalancing plan prints the same report name', async () => {
    const ro = await build({ familyLabel: LABEL, asOnText: AS_ON });
    const rb = await build({ familyLabel: LABEL, asOnText: AS_ON }, { mode: 'RB' });
    for (const d of [ro, rb]) assert.doesNotMatch(d.slides[1]!.xml, /Review Only|With Rebalancing|reviewMode/);
    assert.deepEqual(runs(rb.slides[1]!), runs(ro.slides[1]!));
    assert.equal(rb.slides[1]!.xml, ro.slides[1]!.xml);
  });

  test('the scope is a hook only (W-118a): accepted, not drawn. EXPECTED GAP (AC-02 "titles carry the scope") for C-02', async () => {
    const a = await build({ familyLabel: LABEL, asOnText: AS_ON });
    const b = await build({ familyLabel: LABEL, asOnText: AS_ON, scopeLabel: 'Client 1' });
    assert.equal(b.slides[1]!.xml, a.slides[1]!.xml);
    assert.doesNotMatch(b.slides[1]!.xml, /Client 1/);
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
