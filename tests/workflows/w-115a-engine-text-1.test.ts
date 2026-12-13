// covers: W-115a1
// W-115a1: the permanent scan for engine text on the client deck, families F01 to F10 (the inventory of drafter T-22/T-23),
// and the scan's reach: a planted example of each asserted form fails it, on a slide and in the speaker notes. The Moderator's
// decisions D102, D103, D106, D109, D112 and D119 under the owner's delegation of 10 Dec 2026 (he can overturn each).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSERTED, scanDeck } from '../helpers/deck-engine-text-scan.ts';
import { families, fullDeckOf } from '../helpers/w115a-families.ts';
import { scanFamilies } from '../helpers/w115a-scan-run.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';

scanFamilies((_f, i) => i < 10);

/** One planted text a form, each its own paragraph (the form's id names the case). */
const PLANTED: Readonly<Record<string, string>> = {
  status: 'Data quality: NOT APPLICABLE here.', path: 'Read from amc.top2Pct today.', dotted: 'A key quants.somethingNew appears.',
  threshold: 'Below coverage_qualify today.', snake: 'A key next_month appears.', camel: 'A key byFund appears.', 'rule-id': 'CON-04 fired.',
  'not evaluated': 'Overlap: not evaluated.', ', silent': 'DIV-03, silent here.', 'trigger not met': 'The trigger not met here.',
  'gate failed': 'The gate failed here.', fill: 'The fill is missing.', 'optional input': 'An optional input is unused.',
  'not applicable:': 'DIV-03, not applicable: no pair.', 'this build': 'Not written in this build.', '(evaluated: ': 'No finding (evaluated: x).',
  'suppressed by': 'It was suppressed by another.', lint: 'It fails the lint.',
  // W-115a2: the two forms asserted since the SWOT gap closed
  'not tested on this scope': 'CON-01 is not tested on this scope here.', 'section 3': 'It is listed in section 3 of the screen.',
};

test('the scan fails on a planted example of each asserted form, in a slide and in its speaker notes', async () => {
  const f = families()[0]!;
  const { bytes, names } = await fullDeckOf(f);
  assert.deepEqual((await scanDeck(bytes, names)).hits, []);
  assert.deepEqual(Object.keys(PLANTED).sort(), ASSERTED.map((a) => a.id).sort(), 'one planted text for every asserted form');
  const JSZip = loadPptxGenJS().JSZip as unknown as { loadAsync(b: Uint8Array): Promise<{ file(n: string): { async(t: 'string'): Promise<string> } | null; file(n: string, d: string): void; generateAsync(o: { type: 'uint8array' }): Promise<Uint8Array> }> };
  const zip = await JSZip.loadAsync(bytes);
  const paras = Object.values(PLANTED).map((t) => `<a:p><a:r><a:t>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a:t></a:r></a:p>`).join('');
  for (const part of ['ppt/slides/slide3.xml', 'ppt/notesSlides/notesSlide3.xml']) {
    const xml = await zip.file(part)!.async('string');
    const at = xml.indexOf('</p:txBody>');
    assert.ok(at > 0, `${part} has a text body`);
    zip.file(part, xml.slice(0, at) + paras + xml.slice(at));
  }
  const r = await scanDeck(await zip.generateAsync({ type: 'uint8array' }), names);
  for (const [form, text] of Object.entries(PLANTED)) {
    for (const part of ['ppt/slides/slide3.xml', 'ppt/notesSlides/notesSlide3.xml']) {
      assert.ok(r.hits.some((h) => h.form === form && h.part === part && h.text === text), `${form} caught in ${part}`);
    }
  }
  // a rule-id form inside a holding name is a name, never a hit (ticket check 19 amendment 10)
  const nifty = await scanDeck(bytes, [...names, 'Synthetic NIFTY-50 Index Fund']);
  assert.deepEqual(nifty.hits, []);
});
