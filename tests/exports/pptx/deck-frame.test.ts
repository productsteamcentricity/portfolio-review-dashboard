// covers: E-73 E-74 E-138 U-45 U-46 U-68 REQ-048 AC-20 M9a
// The deck frame, part 1 (deck-design-system.md §1, §4, §6; Q-32, Q-40): the slide plan per mode with hand-written known
// answers, the picker view-model and the selection rules, and a deck of cover and dividers read back from its XML:
// slide count and order, every text run as text (AC-20), fonts and colours as the tokens say, objects inside x 13 to 947
// and above the footnote line (y 495) except the footer chrome and the lower-right logo of a placeholder slide.
// Synthetic names only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDeckManifest, type DeckFacts, REASON_EMPTY_SECTION, REASON_NOT_STATED } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildPicker, NOTHING_SELECTED, REASON_NO_SLIDE_ON, REASON_NOT_BUILT, REASON_OFF_BY_DEFAULT, resolveSelection, tickedToggles } from '../../../app/src/exports/pptx/deck-picker.ts';
import { buildDeckFromIds, type ContentRenderer } from '../../../app/src/exports/pptx/frame-build.ts';
import { chromeSlide } from '../../../app/src/exports/pptx/chrome.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { NOW, pngDataUri } from './sample-vm.ts';

const NS = REASON_NOT_STATED;
const EMPTY = REASON_EMPTY_SECTION;

const data: DeckFacts['data'] = {
  'C-04': { present: false, reason: 'No market update pages in the folder' },
  'C-07': { present: true },
  'C-15:current': { present: true },
  'C-16:current': { present: false, reason: 'No debt look-through in this review' },
  'C-20:current': { present: true },
  'C-22': { present: true },
};

/** [id, section, data present, reason], written out by hand from the owner's slide order (CR-0035; it replaces the order of
 * design system section 6, Q-32 and Q-40, and the places W-211, W-232, CR-0020 gave their slides) and the facts above. */
const PU = 'portfolio-overview'; // the key of "Portfolio Update"
const HA = 'holdings-performance'; // the key of "Portfolio Holdings & Analytics"
const RO: Array<[string, string, boolean, string | null]> = [
  ['C-56', 'opening', true, null], ['C-01', 'opening', true, null], // CR-0062: the logo page
  ['C-03:market-update', 'market-update', false, EMPTY], ['C-04', 'market-update', false, 'No market update pages in the folder'],
  ['C-03:portfolio-overview', PU, true, null], ['C-07', PU, true, null], ['C-08', PU, true, null], ['C-09', PU, false, NS], ['C-18', PU, false, NS],
  ['C-10', PU, false, NS], ['C-11', PU, false, NS], ['C-12', PU, true, null], // W-180: C-12 'always' (manifest)
  ['C-45', PU, false, NS], ['C-24', PU, false, NS], ['C-19', PU, false, NS], ['C-20:current', PU, true, null],
  ['C-44', PU, false, NS], ['C-52', PU, false, NS], ['C-13', PU, false, NS], ['C-14', PU, false, NS],
  ['C-03:holdings-performance', HA, true, null], ['C-21', HA, true, null], ['C-51', HA, false, NS], ['C-15:current', HA, true, null], ['C-50', HA, false, NS],
  ['C-16:current', HA, false, 'No debt look-through in this review'], ['C-48', HA, false, NS], ['C-17:current', HA, false, NS],
  ['C-54', HA, false, NS], ['C-49', HA, false, NS], ['C-42', HA, false, NS], ['C-43', HA, false, NS],
  ['C-34', 'taxation', false, NS], ['C-35', 'taxation', false, NS], ['C-36', 'taxation', false, NS], ['C-37', 'taxation', false, NS], ['C-38', 'taxation', false, NS],
  ['C-03:annexure', 'annexure', true, null], ['C-22', 'annexure', true, null], ['C-25', 'annexure', true, null], ['C-47', 'annexure', false, NS],
  ['C-41', 'annexure', false, NS], ['C-24:tree', 'annexure', false, NS], ['C-53', 'annexure', false, NS],
  ['C-05', 'closing', true, null], ['C-06', 'closing', true, null],
];

/** In Rebalancing mode the section "rebalancing" sits between holdings and taxation, with C-27 and C-30 stated present; the
 * proposed funds' performance (C-23) follows C-22 in the annexure, in this mode only. */
const RB_SECTION: Array<[string, string, boolean, string | null]> = [
  ['C-03:rebalancing', 'rebalancing', true, null], ['C-54:pre', 'rebalancing', false, NS], ['C-27', 'rebalancing', true, null], ['C-39', 'rebalancing', false, NS], ['C-32', 'rebalancing', false, NS], ['C-54:post', 'rebalancing', false, NS], ['C-55', 'rebalancing', false, NS], // CR-0063: C-39 straight after Portfolio Actions; CR-0067: C-32 after it
  ['C-15:post', 'rebalancing', false, NS], ['C-16:post', 'rebalancing', false, NS], ['C-17:post', 'rebalancing', false, NS],
  ['C-20:proposed', 'rebalancing', false, NS], ['C-30', 'rebalancing', true, null],
  ['C-31', 'rebalancing', false, NS], ['C-33', 'rebalancing', false, NS],
  ['C-28', 'rebalancing', false, NS], ['C-29', 'rebalancing', false, NS], ['C-40', 'rebalancing', false, NS], ['C-26', 'rebalancing', false, NS],
];

/** The analyst toggles, off by default (CR-0035, D285), by hand: every slide the owner's order does not name. */
// The CIO pages C-46 to C-53 follow their own lines' ticks.
const OFF = ['C-09', 'C-12', 'C-20:current', 'C-42', 'C-43',
  'C-20:proposed', 'C-30', 'C-31', 'C-33', 'C-28', 'C-29', 'C-40', 'C-26', // CR-0063, CR-0067: C-39 and C-32 are no toggles
  'C-34', 'C-35', 'C-36', 'C-37', 'C-38', 'C-25', 'C-41', 'C-24:tree',
  'C-47', 'C-48', 'C-49']; // CR-0047

const rows = (m: ReturnType<typeof buildDeckManifest>): Array<[string, string, boolean, string | null]> => m.slides.map((s) => [s.id, s.section, s.dataPresent, s.reason]);

test('the plan for Review Only: the exact ordered list, absent slides listed with their reasons', () => {
  const m = buildDeckManifest({ mode: 'RO', data });
  assert.deepEqual(rows(m), RO);
  assert.deepEqual(m.slides.map((s) => s.position), RO.map((_, i) => i + 1));
  assert.deepEqual(m.sections.filter((s) => s.hasContent).map((s) => s.id), ['portfolio-overview', 'holdings-performance', 'annexure']);
  assert.deepEqual(m.sections.filter((s) => !s.hasContent).map((s) => s.id), ['opening', 'market-update', 'taxation', 'closing']);
  assert.deepEqual(m.sections.map((s) => s.title), ['Opening', 'Market Update', 'Portfolio Update', 'Portfolio Holdings & Analytics', 'Taxation', 'Annexure', 'Closing']);
  // The cover, title, disclaimer and thank-you slides carry no data rule, so 'opening' and 'closing' have no content slide.
});

test('the plan for Rebalancing: Review Only plus the rebalancing section after Holdings and performance', () => {
  const m = buildDeckManifest({ mode: 'RB', data: { ...data, 'C-27': { present: true }, 'C-30': { present: true } } });
  const at = RO.findIndex((r) => r[1] === 'taxation');
  const c22 = RO.findIndex((r) => r[0] === 'C-22') + 1;
  assert.deepEqual(rows(m), [...RO.slice(0, at), ...RB_SECTION, ...RO.slice(at, c22), ['C-23', 'annexure', false, NS], ...RO.slice(c22)]);
  assert.equal(m.sections.find((s) => s.id === 'rebalancing')!.title, 'Rebalancing Opportunities');
});

test('CR-0035: the slides off by default; a tick adds one to the full deck and to its section; a divider never stands alone', () => {
  const ids = ['C-04', 'C-21', 'C-23', 'C-25', 'C-26', 'C-27', 'C-34', 'C-49'];
  const has = Object.fromEntries(ids.map((id) => [id, { present: true as const }]));
  const m = buildDeckManifest({ mode: 'RB', data: has, rendered: ids });
  assert.deepEqual(m.slides.filter((s) => !s.byDefault).map((s) => s.id).sort(), [...OFF].sort());
  const full = resolveSelection(m, { scope: 'full' });
  assert.deepEqual(full.ids, ['C-56', 'C-01', 'C-03:market-update', 'C-04', 'C-03:holdings-performance', 'C-21', 'C-03:rebalancing', 'C-27', 'C-03:annexure', 'C-23', 'C-05', 'C-06']);
  assert.deepEqual(full.left.filter((l) => l.reason === REASON_OFF_BY_DEFAULT).map((l) => l.id), ['C-49', 'C-26', 'C-34', 'C-25'], 'never dropped silently');
  const picks = [...buildPicker(m).defaultSelection, 'C-26', 'C-34'];
  assert.deepEqual(tickedToggles(m, picks), ['C-26', 'C-34']);
  assert.deepEqual(tickedToggles(m, null), []);
  assert.deepEqual(resolveSelection(m, { scope: 'full', include: ['C-26', 'C-34'] }).ids.filter((id) => !full.ids.includes(id)), ['C-26', 'C-34']);
  // A section: its default slides, with the ticked ones; one of toggles only gives them all.
  assert.deepEqual(resolveSelection(m, { scope: 'section', sectionId: 'rebalancing' }).ids, ['C-27', 'C-05']);
  assert.deepEqual(resolveSelection(m, { scope: 'section', sectionId: 'rebalancing', include: ['C-26'] }).ids, ['C-27', 'C-26', 'C-05']);
  assert.deepEqual(resolveSelection(m, { scope: 'section', sectionId: 'taxation' }).ids, ['C-34', 'C-05']);
  // Review Only never plans C-23, and an annexure with toggles only has no divider in the full deck.
  const ro = buildDeckManifest({ mode: 'RO', data: has, rendered: ids });
  assert.equal(ro.slides.some((s) => s.id === 'C-23'), false);
  const left = resolveSelection(ro, { scope: 'full' });
  assert.equal(left.ids.includes('C-03:annexure'), false);
  assert.deepEqual(left.left.find((l) => l.id === 'C-03:annexure'), { id: 'C-03:annexure', reason: REASON_NO_SLIDE_ON });
});

test('a slide with no statement is absent with a reason, never present; an empty reason is replaced', () => {
  const m = buildDeckManifest({ mode: 'RO', data: { 'C-13': { present: false, reason: '  ' } } });
  const c13 = m.slides.find((s) => s.id === 'C-13');
  assert.equal(c13?.dataPresent, false);
  assert.equal(c13?.reason, NS);
  assert.throws(() => buildDeckManifest({ mode: 'XX' as 'RO', data: {} }), /unknown deck mode/);
});

// The picker and selection tests below fix the renderer list at M1.4's (C-08), so the Q-40 rules are checked on a
// known list; the registered list (manifest.ts RENDERED_COMPONENTS) is checked in deck-frame-2.test.ts (e).
const M14: readonly string[] = ['C-08'];

test('the picker: groups by section, defaults, counts, unavailable entries with reasons', () => {
  const p = buildPicker(buildDeckManifest({ mode: 'RO', data, rendered: M14 }));
  assert.equal(p.groups.length, 7);
  const g = (id: string) => p.groups.find((x) => x.sectionId === id)!;
  // Built today: C-56, C-01, C-03, C-05, C-06 and C-08. Present but not built: C-07, C-15, C-20, C-21, C-22, C-25.
  const holdings = g('holdings-performance');
  assert.deepEqual(holdings.entries.map((e) => [e.id, e.state, e.reason]), [
    ['C-03:holdings-performance', 'unavailable', 'No slide of the section can be produced yet'],
    ['C-21', 'unavailable', REASON_NOT_BUILT],
    ['C-51', 'unavailable', NS], ['C-15:current', 'unavailable', REASON_NOT_BUILT], ['C-50', 'unavailable', NS],
    ['C-16:current', 'unavailable', 'No debt look-through in this review'], ['C-48', 'unavailable', NS], ['C-17:current', 'unavailable', NS],
    ['C-54', 'unavailable', NS], ['C-49', 'unavailable', NS], ['C-42', 'unavailable', NS], ['C-43', 'unavailable', NS],
  ]);
  const overview = g('portfolio-overview');
  assert.deepEqual(overview.entries.map((e) => [e.id, e.state, e.selectedByDefault]), [
    ['C-03:portfolio-overview', 'automatic', false], ['C-07', 'unavailable', false], ['C-08', 'selectable', true],
    ...['C-09', 'C-18', 'C-10', 'C-11', 'C-12', 'C-45', 'C-24', 'C-19', 'C-20:current', 'C-44', 'C-52', 'C-13', 'C-14'].map((id) => [id, 'unavailable', false]),
  ]);
  assert.deepEqual(overview.counts, { selectable: 1, always: 0, automatic: 1, unavailable: 14, selectedByDefault: 1 });
  assert.deepEqual(g('market-update').entries.map((e) => e.reason), [EMPTY, 'No market update pages in the folder']);
  assert.deepEqual(g('closing').entries.map((e) => [e.id, e.state, e.reason]), [['C-05', 'always', null], ['C-06', 'selectable', null]]);
  // CR-0042: the cover is the one title page.
  assert.deepEqual(p.defaultSelection, ['C-56', 'C-01', 'C-08', 'C-06']);
  // CR-0062: the logo page is offered before the cover, ticked as the cover is.
  assert.deepEqual(g('opening').entries.map((e) => [e.id, e.title, e.state, e.selectedByDefault]), [['C-56', 'Logo page', 'selectable', true], ['C-01', 'Cover', 'selectable', true]]);
  // 4 selectable, 1 always (the disclaimer), 1 automatic (the overview divider), the rest unavailable.
  assert.deepEqual(p.totals, { slides: RO.length, selectable: 4, unavailable: RO.length - 6, selectedByDefault: 4 });
  assert.deepEqual(p.downloads, [{ sectionId: 'portfolio-overview', title: 'Portfolio Update', slideIds: ['C-08'] }]);
});

test('selection under the Q-40 default rules', () => {
  const m = buildDeckManifest({ mode: 'RO', data, rendered: M14 });
  // Full deck: what can be produced now, in order; every other slide is reported with its reason.
  const full = resolveSelection(m, { scope: 'full' });
  assert.deepEqual(full.ids, ['C-56', 'C-01', 'C-03:portfolio-overview', 'C-08', 'C-05', 'C-06']);
  assert.equal(full.left.length, RO.length - 6);
  assert.deepEqual(full.left.find((l) => l.id === 'C-22'), { id: 'C-22', reason: REASON_NOT_BUILT });
  // Picked deck: the pick, its divider and the disclaimer (always).
  const pick = resolveSelection(m, { scope: 'picked', ids: ['C-08', 'C-09', 'C-03:annexure', 'C-99'] });
  assert.deepEqual(pick.ids, ['C-03:portfolio-overview', 'C-08', 'C-05']);
  assert.deepEqual(pick.left, [{ id: 'C-09', reason: NS }, { id: 'C-03:annexure', reason: 'Follows the rules, not the picks' }, { id: 'C-99', reason: 'Not a slide of this deck' }]);
  assert.deepEqual(pick.missingRequired, []);
  assert.equal(pick.empty, null);
  assert.equal(resolveSelection(m, { scope: 'picked', ids: [] }).empty, NOTHING_SELECTED);
  // Single section: content and the disclaimer, no divider.
  assert.deepEqual(resolveSelection(m, { scope: 'section', sectionId: 'portfolio-overview' }).ids, ['C-08', 'C-05']);
  assert.match(resolveSelection(m, { scope: 'section', sectionId: 'closing' }).empty ?? '', /no download of its own/);
  assert.equal(resolveSelection(m, { scope: 'section', sectionId: 'taxation' }).empty, NOTHING_SELECTED);
  assert.match(resolveSelection(m, { scope: 'section', sectionId: 'nope' }).empty ?? '', /No section/);
});

test('two sections never put a divider beside a divider: a divider needs a producible slide', () => {
  const m = buildDeckManifest({ mode: 'RB', data: { 'C-27': { present: true } }, rendered: M14 });
  // Rebalancing has data (C-27) but no renderer: its divider is not offered, so no divider ends the deck.
  const full = resolveSelection(m, { scope: 'full' });
  assert.ok(!full.ids.includes('C-03:rebalancing'));
  assert.deepEqual(full.ids, ['C-56', 'C-01', 'C-03:portfolio-overview', 'C-08', 'C-05', 'C-06']);
});

// ---------------------------------------------------------------------------------------------------------------
// The generated deck

const lib = loadPptxGenJS();
const LOGO = { dataUri: pngDataUri(400, 100), widthPx: 400, heightPx: 100 };
const MARKER = 'Preview build, not for client use';
/** A synthetic content renderer for the tests: one native slide in the standard chrome. */
const synth: ContentRenderer = (pptx, s, ctx) => {
  chromeSlide(pptx, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
  return { pages: 1, charts: [] };
};
const CONTENT = { 'C-04': synth, 'C-08': synth, 'C-21': synth, 'C-15': synth, 'C-27': synth, 'C-25': synth };
const opts = (over: Partial<Parameters<typeof buildDeckFromIds>[2]> = {}) => ({
  title: 'Synthetic Family Portfolio review', logo: LOGO, mode: 'preview' as 'final' | 'preview', previewMarker: MARKER, now: NOW,
  disclaimer: null, content: CONTENT, ...over,
});

/** Every divider can be built: each of the five sections with a divider has a producible content slide. */
const FULL_FACTS: DeckFacts = {
  mode: 'RB', rendered: ['C-04', 'C-08', 'C-15', 'C-21', 'C-27', 'C-25'],
  data: { 'C-04': { present: true }, 'C-27': { present: true }, 'C-15:current': { present: true } },
};
const FRAME_IDS = ['C-01', 'C-03:market-update', 'C-03:portfolio-overview', 'C-03:holdings-performance', 'C-03:rebalancing', 'C-03:annexure'];
const IDS = [...FRAME_IDS, 'C-04', 'C-08', 'C-15:current', 'C-21', 'C-27', 'C-25', 'C-05', 'C-06'];
const TITLES = ['Market Update', 'Portfolio Update', 'Portfolio Holdings & Analytics', 'Rebalancing Opportunities', 'Annexure']; // CR-0035: the owner's words
/** The deck order of IDS: the plan's positions, not the order of IDS. */
const ORDER = ['C-01', 'C-03:market-update', 'C-04', 'C-03:portfolio-overview', 'C-08', 'C-03:holdings-performance', 'C-21', 'C-15:current', 'C-03:rebalancing', 'C-27', 'C-03:annexure', 'C-25', 'C-05', 'C-06'];

const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 0.05, `${what}: ${a} is not ${b}`);
const FRAME_NAMES = /^(C-0[1236] |chrome footer band|chrome preview marker|placeholder logo)/;
/** The cover's name in these tests, invented. */
const COVER = { name: 'Sample Family', asOnDay: ymdToDay(2031, 3, 5) };

async function frame(over = {}): Promise<{ bytes: Uint8Array; slides: Slide[]; build: Awaited<ReturnType<typeof buildDeckFromIds>> }> {
  const m = buildDeckManifest(FULL_FACTS);
  const build = await buildDeckFromIds(m, IDS, opts(over), lib);
  const inv = await slideInventory(build.bytes, lib.JSZip);
  return { bytes: build.bytes, slides: inv.slides, build };
}
const at = (slides: Slide[], id: string): Slide => slides[ORDER.indexOf(id)] as Slide;

test('a deck of the cover, five dividers, their content, disclaimer and closing: count, order, text, fonts, colours', async () => {
  const { slides, build } = await frame();
  assert.equal(build.slides, 14);
  assert.deepEqual(build.built, ORDER);
  assert.equal(slides.length, 14);
  // Cover (CR-0037): a white ground, three circles, the bar and the band; one text box, no name line without a name.
  const cover = slides[0] as Slide;
  assert.doesNotMatch(cover.xml, /<p:bg>/);
  assert.deepEqual(['gold circle', 'tan circle', 'white circle', 'bar'].map((n) => cover.shapes.find((s) => s.name === `C-01 ${n}`)!.geom), ['ellipse', 'ellipse', 'ellipse', 'rect']);
  const text = cover.shapes.find((s) => s.name === 'C-01 cover text')!;
  assert.deepEqual(text.runs.filter((r) => r.text.trim() !== '').map((r) => [r.text, r.size, r.font, r.colour, r.bold]), [['PORTFOLIO REVIEW', 44, 'Cambria', '000000', true]]);
  assert.equal(cover.shapes.filter((s) => s.hasText && s.text.trim() !== '' && s.name !== 'chrome preview marker').length, 1, 'one text box');
  // Dividers: white ground, the title bold black in plan order (53 pt, the two long ones 40 pt), the logo at the upper right.
  FRAME_IDS.slice(1).forEach((id, i) => {
    const s = at(slides, id);
    const t = s.shapes.find((x) => x.name === 'C-03 divider title')!;
    assert.equal(t.text, TITLES[i]);
    assert.deepEqual(t.runs.map((r) => [r.size, r.font, r.colour, r.bold]), [[TITLES[i]!.length > 20 ? 40 : 53, 'Cambria', '000000', true]]);
    // The client divider's artwork as editable shapes (grey disc, gold ring, thin line) and its black band, y 475 to 540.
    assert.deepEqual(['C-03 circle', 'C-03 ring', 'C-03 line', 'chrome footer band'].map((n) => s.shapes.find((x) => x.name === n)!.fill), ['F5F5F5', 'C69958', '000000', '000000']);
    const band = s.shapes.find((x) => x.name === 'chrome footer band')!;
    near(band.y, 475, 'band top');
    near(band.h, 65, 'band height');
    const logo = s.shapes.find((x) => x.name === 'placeholder logo')!;
    // CR-0062: 400 x 100 px in the cover's place for the logo (2.02 x 0.44 in from 11.21, 0.215): 0.44 in high, 1.76 in wide, on the
    // white ground: no plate, no filled shape and no text box behind it; the thin line starts under it.
    near(logo.h, 0.44 * 72, 'logo height');
    near(logo.w, 1.76 * 72, 'logo width');
    assert.equal(s.shapes.some((x) => x.name === 'C-03 logo plate'), false, 'no plate');
    const touches = (o: { x: number; y: number; w: number; h: number }): boolean => o.x < logo.x + logo.w && o.x + o.w > logo.x && o.y < logo.y + logo.h && o.y + o.h > logo.y;
    assert.deepEqual(s.shapes.filter((x) => x !== logo && touches(x)).map((x) => x.name), [], 'nothing lies under or over the logo');
    assert.ok(s.shapes.find((x) => x.name === 'C-03 line')!.y >= logo.y + logo.h, 'the thin line starts under the logo');
  });
});

test('AC-20: every text object is text; no picture but the logo; the preview marker is on every slide', async () => {
  const { slides } = await frame();
  for (const s of slides) {
    const pics = s.shapes.filter((x) => x.kind === 'picture');
    assert.ok(pics.every((p) => p.name === 'placeholder logo' || p.name === 'chrome logo' || p.name === 'C-06 photograph')); // D207
    assert.deepEqual(s.shapes.filter((x) => x.hasText && x.text !== '').length > 0, true);
    const marker = s.shapes.find((x) => x.name === 'chrome preview marker')!;
    assert.equal(marker.text, MARKER);
    assert.deepEqual(marker.runs.map((r) => [r.size, r.font, r.colour, r.italic]), [[8, 'Cambria', 'FFFFFF', true]]);
    assert.equal(s.shapes.find((x) => x.name === 'chrome footer band')!.fill, '000000');
    assert.equal(s.tables.length + s.charts.length, 0);
  }
  const release = await frame({ mode: 'final', previewMarker: null, disclaimer: { text: 'Synthetic approved text.', source: null } });
  for (const s of release.slides) assert.ok(!s.shapes.some((x) => x.name === 'chrome preview marker'));
});

test('the cover with a name and a date: the name in capitals 28 pt bold centred, the date 16 pt bold italic at the right; each only when given (CR-0037)', async () => {
  const lines = async (cover: { name: string | null; asOnDay: number | null }) => (at((await frame({ cover })).slides, 'C-01').shapes.find((x) => x.name === 'C-01 cover text')!).runs
    .filter((r) => r.text.trim() !== '').map((r) => [r.text, r.size, r.bold, r.italic ?? false]);
  const title = ['PORTFOLIO REVIEW', 44, true, false];
  const date = ['5 March, 2031', 16, true, true];
  assert.deepEqual(await lines(COVER), [title, ['SAMPLE FAMILY', 28, true, false], date]);
  assert.deepEqual(await lines({ ...COVER, name: null }), [title, date], 'no name chosen: no name line, never a guessed one');
  assert.deepEqual(await lines({ ...COVER, asOnDay: null }), [title, ['SAMPLE FAMILY', 28, true, false]], 'no date set: never today');
  const xml = at((await frame({ cover: COVER })).slides, 'C-01').xml;
  assert.deepEqual([...xml.matchAll(/<a:pPr[^>]*algn="(\w+)"/g)].map((m) => m[1]).filter((x) => x === 'r').length > 0, true, 'the date is right aligned');
});

test('the cover, the dividers and the closing slide stand at the measured places (inches, within 0.02)', async () => {
  const { slides } = await frame({ cover: COVER });
  const box = (id: string, name: string): number[] => { const o = at(slides, id).shapes.find((x) => x.name === name)!; return [o.x, o.y, o.w, o.h].map((v) => v / 72); };
  const same = (id: string, name: string, want: number[]): void => box(id, name).forEach((v, i) => assert.ok(Math.abs(v - want[i]!) <= 0.02, `${id} ${name}: ${box(id, name)} is not ${want}`));
  same('C-01', 'C-01 gold circle', [-1.35, 0.45, 6.31, 6.31]);
  same('C-01', 'C-01 tan circle', [-1.63, -1.56, 4.46, 4.46]);
  same('C-01', 'C-01 white circle', [-0.63, -0.56, 2.46, 2.46]);
  same('C-01', 'C-01 bar', [13.01, 0.76, 0.06, 5.84]);
  const [x, y, w, h] = box('C-01', 'C-01 cover text') as [number, number, number, number];
  assert.ok(Math.abs(x - 5.1) <= 0.02 && Math.abs(w - 7.5) <= 0.02 && Math.abs(y + h / 2 - 3.75) <= 0.02, 'the text box has the measured width and centre');
  same('C-03:annexure', 'C-03 line', [12.32, 0.76, 0.04, 5.84]); // CR-0062: from under the logo, as the cover's bar
  same('C-06', 'C-06 photograph', [0, 0.215, 8.34, 7.09]);
  // nothing of the frame but the cover's circles, which run off the slide as the client's do, leaves the slide
  for (const id of ['C-01', ...FRAME_IDS.slice(1), 'C-06']) for (const o of at(slides, id).shapes) {
    assert.match(o.name, FRAME_NAMES);
    if (!/^C-01 \w+ circle$/.test(o.name)) assert.ok(o.x >= -0.05 && o.y >= -0.05 && o.x + o.w <= 960.1 && o.y + o.h <= 540.05, `${id} ${o.name}`);
  }
});

test('the file: title property, theme fonts, Cambria only, tokens only, no en or em dash', async () => {
  const { bytes, slides } = await frame();
  const inv = await slideInventory(bytes, lib.JSZip);
  assert.equal(inv.core.title, 'Synthetic Family Portfolio review');
  assert.deepEqual(inv.themeFonts, { major: 'Cambria', minor: 'Cambria' });
  for (const s of slides) for (const o of s.shapes) {
    for (const r of o.runs) { assert.equal(r.font, 'Cambria'); assert.doesNotMatch(r.text, /[\u2013\u2014]/); }
  }
});

test('the builder refuses what the plan cannot produce, a deck with no content, a missing renderer and bad inputs', async () => {
  const m = buildDeckManifest(FULL_FACTS);
  await assert.rejects(buildDeckFromIds(m, ['C-01', 'C-05'], opts(), lib), /nothing selected/);
  await assert.rejects(buildDeckFromIds(m, ['C-01', 'C-03:observations', 'C-25', 'C-05'], opts(), lib), /not a slide of this deck/);
  await assert.rejects(buildDeckFromIds(m, ['C-25', 'C-05'], opts({ content: {} }), lib), /no renderer supplied for C-25/);
  // A divider whose section has no slide in this build would stand alone.
  await assert.rejects(buildDeckFromIds(m, ['C-03:annexure', 'C-08', 'C-05'], opts(), lib), /C-03:annexure would stand alone/);
  await assert.rejects(buildDeckFromIds(m, IDS, opts({ logo: { ...LOGO, dataUri: '/etc/logo.png' } }), lib), /PNG or JPEG data URI/);
  await assert.rejects(buildDeckFromIds(m, IDS, opts({ logo: { ...LOGO, darkUri: 'x' } }), lib), /PNG or JPEG data URI/);
});

test('a title with markup characters and control characters stays one editable text run', async () => {
  const m = buildDeckManifest(FULL_FACTS);
  const { bytes } = await buildDeckFromIds(m, ['C-01', 'C-25', 'C-05'], opts({ cover: { name: 'A & b <C> \u0001 "D"', asOnDay: null } }), lib);
  const s = (await slideInventory(bytes, lib.JSZip)).slides[0]!;
  assert.deepEqual(s.shapes.find((o) => o.name === 'C-01 cover text')!.runs.map((r) => r.text).filter((t) => t.trim() !== ''), ['PORTFOLIO REVIEW', 'A & B <C>  "D"']);
});

test('deterministic: two builds of the same plan, options and clock are byte-identical', async () => {
  const a = await frame();
  const b = await frame();
  assert.equal(a.bytes.length, b.bytes.length);
  assert.ok(Buffer.from(a.bytes).equals(Buffer.from(b.bytes)));
});
