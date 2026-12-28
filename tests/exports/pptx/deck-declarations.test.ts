// covers: AC-20 BR-9.1 BR-14.1
// W-109a: what the deck already draws, declared (decisions D9 and D10, the Moderator's decisions under the owner's
// delegation of 10 Dec 2026, he can overturn them; no slide changes). Known answers by hand:
//   - docProps/app.xml: PptxGenJS lists Arial and Calibri as the fonts used (heading pair "Fonts Used" 2, titles of parts
//     2 + 1 theme + N slides); after postprocessDeck it lists Cambria alone ("Fonts Used" 1, titles of parts N + 2), for a
//     deck of any kind, and a hostile title or cover text never reaches it; a part of another shape is left as it is;
//   - the divider and closing titles at dividerTitle (40 pt), the sizes
//     the components drew as constants before;
//   - C-13's bullets of each driver (risk, return, both), sized to the page since CR-0049; the AC-20 decks draw only risk.
// Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { appFontsUsed, postprocessDeck } from '../../../app/src/exports/pptx/postprocess.ts';
import { chromeSlide, FONT, typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { buildDeckManifest, type DeckFacts } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildDeckFromIds, type ContentRenderer } from '../../../app/src/exports/pptx/frame-build.ts';
import { C13_FIT, renderC13 } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { faultLines, packageFaults, readPackage } from '../../helpers/pptx-package.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { NOW } from './sample-vm.ts';
import { deckOf, MARKER } from './sheet-deck.ts';
import { composition, vmOf } from './obs-sample.ts';

const lib = loadPptxGenJS();

/** docProps/app.xml as PptxGenJS writes it for a deck of `n` slides (read from a built deck, whitespace kept). */
const pptxgenApp = (n: number, fonts = '<vt:lpstr>Arial</vt:lpstr>\n\t\t\t<vt:lpstr>Calibri</vt:lpstr>', count = 2): string =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">\n'
  + `\t<Slides>${n}</Slides>\n\t<HeadingPairs>\n\t\t<vt:vector size="6" baseType="variant">\n`
  + `\t\t\t<vt:variant><vt:lpstr>Fonts Used</vt:lpstr></vt:variant>\n\t\t\t<vt:variant><vt:i4>${count}</vt:i4></vt:variant>\n`
  + '\t\t\t<vt:variant><vt:lpstr>Theme</vt:lpstr></vt:variant>\n\t\t\t<vt:variant><vt:i4>1</vt:i4></vt:variant>\n'
  + `\t\t\t<vt:variant><vt:lpstr>Slide Titles</vt:lpstr></vt:variant>\n\t\t\t<vt:variant><vt:i4>${n}</vt:i4></vt:variant>\n\t\t</vt:vector>\n\t</HeadingPairs>\n`
  + `\t<TitlesOfParts>\n\t\t<vt:vector size="${count + 1 + n}" baseType="lpstr">\n\t\t\t${fonts}\n\t\t\t<vt:lpstr>Office Theme</vt:lpstr>\n\t\t\t`
  + Array.from({ length: n }, (_x, i) => `<vt:lpstr>Slide ${i + 1}</vt:lpstr>`).join('') + '\n\t\t</vt:vector>\n\t</TitlesOfParts>\n\t<Company>Centricity</Company>\n</Properties>';

describe('W-109a docProps/app.xml: Cambria as the one font used', () => {
  test('known answer: Arial and Calibri (2) become Cambria (1); the titles of parts 2 + 1 + 3 = 6 become 5; nothing else changes', () => {
    const before = pptxgenApp(3);
    const after = appFontsUsed(before, 'Cambria');
    assert.equal(after, pptxgenApp(3, '<vt:lpstr>Cambria</vt:lpstr>', 1));
    assert.match(after, /<vt:vector size="5" baseType="lpstr">/);
    assert.equal(appFontsUsed(after, 'Cambria'), after, 'a second pass changes nothing');
    assert.equal(FONT, 'Cambria');
  });

  test('a part of another shape is left as it is; the font name is escaped', () => {
    const noFonts = pptxgenApp(2).replace('Fonts Used', 'Something Else');
    assert.equal(appFontsUsed(noFonts, 'Cambria'), noFonts);
    const badSum = pptxgenApp(2).replace('<vt:vector size="5" baseType="lpstr">', '<vt:vector size="7" baseType="lpstr">');
    assert.equal(appFontsUsed(badSum, 'Cambria'), badSum, 'counts that do not add up');
    const none = '<?xml version="1.0"?><Properties><Slides>1</Slides></Properties>';
    assert.equal(appFontsUsed(none, 'Cambria'), none);
    assert.match(appFontsUsed(pptxgenApp(1), 'A&B <C>'), /<vt:lpstr>A&amp;B &lt;C&gt;<\/vt:lpstr>/);
  });

  test('a built deck with a hostile title and cover text: app.xml names only Cambria and no label; the package is well formed', async () => {
    const hostile = '=Family <b>&"\'\u0001 Calibri';
    const synth: ContentRenderer = (pptx, s, ctx) => {
      chromeSlide(pptx, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
      return { pages: 1, charts: [] };
    };
    const facts: DeckFacts = { mode: 'RO', rendered: ['C-08'], data: {} };
    const build = await buildDeckFromIds(buildDeckManifest(facts), ['C-01', 'C-03:portfolio-overview', 'C-08', 'C-05', 'C-06'], {
      title: hostile, logo: null, cover: { name: hostile, asOnDay: null }, closingText: hostile, mode: 'preview', previewMarker: MARKER, now: NOW, disclaimer: null, content: { 'C-08': synth },
    }, lib);
    const pkg = readPackage(build.bytes);
    assert.deepEqual(faultLines(packageFaults(pkg)), []);
    const app = pkg.text('docProps/app.xml');
    assert.match(app, /<vt:variant><vt:lpstr>Fonts Used<\/vt:lpstr><\/vt:variant>\s*<vt:variant><vt:i4>1<\/vt:i4><\/vt:variant>/);
    assert.match(app, new RegExp(`<vt:vector size="${build.slides + 2}" baseType="lpstr">\\s*<vt:lpstr>Cambria</vt:lpstr>\\s*<vt:lpstr>Office Theme</vt:lpstr>`));
    assert.ok(!/Arial|Calibri|Family|&amp;|&lt;b/.test(app), app);
    // The sizes the frame draws, read from the tokens (CR-0037): 44 and 28 pt on the cover, 53 pt on a short divider title, 70 pt at the close.
    const inv = await slideInventory(build.bytes, lib.JSZip as never);
    const sizesOf = (name: string) => [...new Set(inv.slides.flatMap((s) => s.shapes.filter((x) => x.name === name).flatMap((x) => x.runs.map((r) => r.size))))];
    assert.deepEqual([typeSize('coverTitle'), typeSize('coverName'), typeSize('dividerTitleLarge'), typeSize('closingText')], [44, 28, 53, 70]);
    assert.deepEqual(sizesOf('C-01 cover text'), [44, 28]);
    assert.deepEqual(sizesOf('C-03 divider title'), [53]);
    assert.deepEqual(sizesOf('C-06 closing text'), [70]);
  });

  test('a package without docProps/app.xml: nothing is added and nothing fails', async () => {
    const pptx = new lib.PptxGenJS();
    pptx.addSlide().addText('x', { x: 1, y: 1, w: 1, h: 1, fontFace: FONT, fontSize: 9 });
    const raw = new Uint8Array(await pptx.write({ outputType: 'uint8array' }) as ArrayBuffer);
    const z = await lib.JSZip.loadAsync(raw);
    z.remove('docProps/app.xml');
    const out = await postprocessDeck(await z.generateAsync({ type: 'uint8array' }), { now: NOW(), charts: [] }, lib.JSZip);
    const pkg = readPackage(out);
    assert.ok(!pkg.parts.includes('docProps/app.xml'));
    assert.ok(pkg.parts.includes('docProps/core.xml'));
  });
});

describe('W-109a C-13 sizes: the bullets of every driver', () => {
  test('risk, return and both bullets at one size on a page, from the body size (9 pt) to C13_FIT.max, their headings larger by C13_FIT.heading (CR-0049; before it, D9: always 9 pt)', async () => {
    const vm = vmOf(composition([{ ruleId: 'CON-01' }, { ruleId: 'PERF-06', driver: 'return' }, { ruleId: 'REB-01', driver: 'both' }]));
    const { inv } = await deckOf((pptx) => renderC13(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' }));
    const drawn = new Set<string>();
    for (const s of inv.slides) {
      const sizes = new Set<number>();
      for (const sh of s.shapes) {
        if (/^C-13 \w+ heading$/.test(sh.name)) for (const r of sh.runs) sizes.add(r.size! - C13_FIT.heading);
        if (!/^C-13 \w+ bullets$/.test(sh.name)) continue;
        drawn.add(sh.name);
        const body = sh.runs.filter((r) => !(r.italic && r.colour === '6B6B6B'));
        assert.ok(body.length > 0, sh.name);
        for (const r of body) sizes.add(r.size!);
      }
      assert.equal(sizes.size, 1, [...sizes].join(', '));
      const [size] = [...sizes];
      assert.ok(size! >= typeSize('body') && size! <= C13_FIT.max, `${size} pt`);
    }
    assert.deepEqual([...drawn].sort(), ['C-13 both bullets', 'C-13 return bullets', 'C-13 risk bullets']);
  });
});
