// covers: W-115a2
// W-115a2: the SWOT slide (C-14) inside the permanent deck scan. A planted example of every asserted form fails the scan on the
// C-14 slide AND on its speaker-notes page (the gap W-115a1 left open is closed: C-14's hits are asserted, not set apart).
// The Moderator's decisions D102, D103, D106, D109 and D119 under the owner's delegation of 10 Dec 2026 (he can overturn each).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSERTED, deckTexts, scanDeck } from '../helpers/deck-engine-text-scan.ts';
import { families, fullDeckOf } from '../helpers/w115a-families.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';

/** One planted text a form, as the base printed it on C-14 where it did (the SWOT's own engine text before W-115a2). */
const PLANTED: Readonly<Record<string, string>> = {
  status: 'Data quality: NOT APPLICABLE here.', path: 'Read from amc.top2Pct today.', dotted: 'A key quants.somethingNew appears.',
  threshold: 'Below coverage_qualify today.', snake: 'A key next_month appears.', camel: 'A key byFund appears.',
  'rule-id': 'Weaknesses, the rules that feed it and did not fire: did not fire: PERF-07.',
  'not evaluated': 'Weaknesses: not evaluated: PERF-10.', ', silent': 'DIV-03, silent here.', 'trigger not met': 'The trigger not met here.',
  'gate failed': 'The gate failed here.', fill: 'The fill is missing.', 'optional input': 'An optional input is unused.',
  'not applicable:': 'Opportunities, the rules that feed it and did not fire: not applicable: DIV-03.',
  'this build': 'Strengths: no rule of this build feeds this quadrant.', '(evaluated: ': 'No finding (evaluated: x).',
  'suppressed by': 'It was suppressed by another.', lint: '1 pointer is left out: not passing the deck text lint.',
  'not tested on this scope': 'Weaknesses: not tested on this scope: CON-01.', 'section 3': 'They are listed in section 3 of the screen.',
};

test('C-14: F16\'s SWOT slide and notes carry no asserted form; each planted form is caught there, on the slide and in its notes', async () => {
  const f = families().find((x) => x.id === 'F16-shares-partial-lookthrough')!;
  const { bytes, names } = await fullDeckOf(f);
  const clean = await scanDeck(bytes, names);
  assert.deepEqual(clean.hits, [], 'no asserted form on the deck, C-14 included');
  const swot = (await deckTexts(bytes)).filter((x) => x.c14);
  // W-185 (D211 (e)): C-14 is the live page's SWOT; its footnote says what the boxes rest on
  assert.ok(swot.some((x) => x.text.includes('The four boxes rest on')), 'the SWOT footnote is on C-14');
  const slide = swot[0]!.slide;
  assert.deepEqual(Object.keys(PLANTED).sort(), ASSERTED.map((a) => a.id).sort(), 'one planted text for every asserted form');
  const JSZip = loadPptxGenJS().JSZip as unknown as { loadAsync(b: Uint8Array): Promise<{ file(n: string): { async(t: 'string'): Promise<string> } | null; file(n: string, d: string): void; generateAsync(o: { type: 'uint8array' }): Promise<Uint8Array> }> };
  const zip = await JSZip.loadAsync(bytes);
  const rels = await zip.file(`ppt/slides/_rels/slide${slide}.xml.rels`)!.async('string');
  const notes = `ppt/notesSlides/${/Target="\.\.\/notesSlides\/([^"]+)"/.exec(rels)![1]}`;
  const parts = [`ppt/slides/slide${slide}.xml`, notes];
  const paras = Object.values(PLANTED).map((t) => `<a:p><a:r><a:t>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a:t></a:r></a:p>`).join('');
  for (const part of parts) {
    const xml = await zip.file(part)!.async('string');
    const at = xml.indexOf('</p:txBody>');
    assert.ok(at > 0, `${part} has a text body`);
    zip.file(part, xml.slice(0, at) + paras + xml.slice(at));
  }
  const r = await scanDeck(await zip.generateAsync({ type: 'uint8array' }), names);
  for (const [form, text] of Object.entries(PLANTED)) {
    for (const part of parts) {
      assert.ok(r.hits.some((h) => h.form === form && h.part === part && h.text === text), `${form} caught in ${part}`);
      assert.ok(r.c14.some((h) => h.form === form && h.part === part && h.text === text), `${form} counted for C-14 in ${part}`);
    }
  }
});
