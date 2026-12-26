// covers: C-05 E-73 E-111
// W-166: slide C-05 carries the approved disclaimer (the live deck's text, the owner's ruling) as native text, its three
// paragraphs apart, in every deck the app makes; the one text lives in config/disclaimer.json; the release guard and the
// placeholder remain only as the refusal for a missing text.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import config from '../../../app/src/config/disclaimer.json' with { type: 'json' };
import { createStore, type Store } from '../../../app/src/ui/store.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { fixtureById, nodeWiring, type NodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { APPROVED_DISCLAIMER } from '../../../app/src/exports/pptx/screen-deck.ts';
import {
  C05_LAYOUT, C05_NAMES, DISCLAIMER_PLACEHOLDER, DISCLAIMER_PLACEHOLDER_MARKER, disclaimerGuard, renderC05,
} from '../../../app/src/exports/pptx/components/C-05-disclaimer.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { deckOf, MARKER } from './sheet-deck.ts';
import { pngDataUri } from './sample-vm.ts';

const lib = loadPptxGenJS();
const DASH = String.fromCharCode(0x2013);

// The approved text, written out here a second time (the live deck's wording; D196's two differences).
const P1 = 'This material is intended for informational purposes only and does not constitute investment advice or a research report as defined under the SEBI (Research Analyst) Regulations, 2014. The views expressed are not tailored to any specific investor(s). Past performance is not indicative of future results. Investment products and market outlooks are subject to risks, including potential loss of principal. Investors should independently evaluate all information and consult their financial advisor before making any investment decisions. Data and information used in this post are sourced on as is basis from publicly available information and third-party reports/sites. Centricity (including its affiliates, directors, and employees) assumes no liability for any loss arising from the use of this material. Centricity Group operates through its respective registered entities: '
  + `AMFI (ARN: 189274) ${DASH} Centricity Financial Distribution Pvt. Ltd. | APMI (APRN: 00803) ${DASH} Centricity Financial Distribution Pvt. Ltd. | PMS (Registration No.: INP000010007) ${DASH} Centricity Portfolio Managers Private Ltd. | RIA (Registration No.: INA000018559) ${DASH} Centricity Advisory Services Pvt. Ltd. | RA (Registration No.: INH000029102) ${DASH} Centricity Securities Private Limited.`;
const P2 = 'Centricity Advisory Services Private Limited | Registered Office: 203B, 2nd Floor, Tower B, Global Business Park, DLF QE, Gurgaon, Haryana, India, 122002';
const P3 = 'CIN: U67190HR2022PTC104568 | SEBI Registered Investment Adviser No. INA000018559';

describe('W-166: the text in its one home', () => {
  test('word for word against the copy written out in this test', () => {
    assert.deepEqual(config.paragraphs, [P1, P2, P3]);
    assert.equal(APPROVED_DISCLAIMER.text, [P1, P2, P3].join('\n'));
    assert.equal(APPROVED_DISCLAIMER.source, null);
    assert.equal(config.inUse, true);
  });

  test('each registration number by its form: INA, INP and INH followed by nine digits; the adviser number is the same in both places', () => {
    const all = config.paragraphs.join('\n');
    const numbers = [...all.matchAll(/\b(IN[A-Z])(\d+)\b/g)].map((m) => [m[1], m[2]!.length]);
    assert.deepEqual(numbers, [['INP', 9], ['INA', 9], ['INH', 9], ['INA', 9]]);
    assert.equal(all.match(/INA\d{9}/g)!.length, 2);
    assert.equal(new Set(all.match(/INA\d{9}/g)).size, 1);
    assert.equal(all.match(/INP\d{9}/g)!.length, 1);
    assert.equal(all.match(/INH\d{9}/g)!.length, 1);
  });

  test('one space on each side of every bar; the en dash only where the live text has it', () => {
    const all = config.paragraphs.join('\n');
    assert.equal(all.match(/\|/g)!.length, all.match(/ \| /g)!.length);
    assert.equal(all.match(new RegExp(String.fromCharCode(0x2013), 'g'))!.length, 5);
    assert.ok(!all.includes(String.fromCharCode(0x2014)));
  });
});

/** The paragraphs as the slide prints them: no long dash (CR-0035's rule), an empty line after the first (CR-0037). */
const PRINTED = [P1, '', P2, P3].map((t) => t.replace(/[\u2013\u2014]/g, '-'));

describe('W-166: the slide', () => {
  test('native, editable text: the three paragraphs apart, centred, at 14 pt as the live slide (D207), inside its box, none shrunk, at every logo', async () => {
    const logos = [null, { dataUri: pngDataUri(400, 100), widthPx: 400, heightPx: 100 }, { dataUri: pngDataUri(100, 400), widthPx: 100, heightPx: 400 }, { dataUri: pngDataUri(1000, 100), widthPx: 1000, heightPx: 100 }];
    for (const logo of logos) {
      assert.equal(disclaimerGuard(APPROVED_DISCLAIMER, true, cambria), null, 'the text fits its box by the measure');
      const { inv } = await deckOf((p) => renderC05(p, { disclaimer: APPROVED_DISCLAIMER, logo, previewMarker: MARKER }));
      const box = inv.slides[0]!.shapes.find((o) => o.name === C05_NAMES.text)!;
      assert.ok(box, 'the text box');
      assert.equal(box.hasText, true);
      assert.deepEqual(box.text.split('\n'), PRINTED);
      assert.equal(box.paragraphs, 4, 'an empty line after the first paragraph, as the client deck (CR-0037)');
      assert.ok(box.runs.every((r) => r.size === typeSize('disclaimer') && r.font === 'Cambria'));
      assert.ok(!inv.slides[0]!.shapes.some((o) => o.name === C05_NAMES.placeholder));
      assert.ok(box.x >= 13 - 0.05 && box.x + box.w <= 947 + 0.05 && box.y + box.h <= 495 + 0.05);
      assert.match(inv.slides[0]!.xml, /algn="ctr"/);
      assert.doesNotMatch(inv.slides[0]!.xml, /normAutofit|spAutoFit/);
      // The lines by the measure, with the gaps, inside the body box.
      const size = typeSize('disclaimer');
      const lines = PRINTED.reduce((n, t) => n + Math.max(1, cambria.lines(t, size, false, C05_LAYOUT.body.w)), 0);
      assert.ok(lines * size * C05_LAYOUT.lineFactor <= C05_LAYOUT.body.h, `${lines} lines`);
      const frame = inv.slides[0]!.shapes.find((o) => o.name === C05_NAMES.frame)!;
      [frame.x, frame.y, frame.w, frame.h].forEach((v, i) => assert.ok(Math.abs(v / 72 - [0.4, 1.07, 12.64, 3.63][i]!) <= 0.02, `the measured frame: ${v / 72}`));
      assert.ok(box.text.includes('INA000018559'), 'the registration number');
      assert.ok(!inv.slides[0]!.shapes.some((o) => o.text.includes(DISCLAIMER_PLACEHOLDER_MARKER)));
    }
  });

  test('the refusal for a missing text stays: a release deck without text is refused, a preview shows the placeholder', async () => {
    assert.match(disclaimerGuard(null, true, cambria) ?? '', /final deck is refused/);
    assert.match(disclaimerGuard({ text: DISCLAIMER_PLACEHOLDER, source: null }, true, cambria) ?? '', /final deck is refused/);
    assert.equal(disclaimerGuard(null, false, cambria), null);
    const { inv } = await deckOf((p) => renderC05(p, { disclaimer: null, logo: null, previewMarker: MARKER }));
    assert.ok(inv.slides[0]!.shapes.some((o) => o.name === C05_NAMES.placeholder));
  });
});

describe('W-166: the screen', () => {
  test('"Disclaimer in use" says the disclaimer is in use in the deck and shows all three paragraphs; no M11 tag, no override control', async () => {
    const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
    const mod = await loadTsx(path.resolve('app/src/ui/components/disclaimer.tsx'));
    const r = render((mod['Disclaimer'] as () => unknown)());
    assert.ok(r.text.includes('Disclaimer in use'));
    assert.ok(r.text.includes(config.text));
    for (const p of [P1, P2, P3]) assert.ok(r.text.includes(p));
    assert.doesNotMatch(r.text, /M11|not available|NOT AVAILABLE/);
    assert.ok(!r.elements.some((e) => /^(input|textarea|button|select)/.test(e)));
  });
});

describe('W-166: every deck the app makes', () => {
  const AS_ON = ymdToDay(2026, 9, 30);
  function storeOf(id: string): { store: Store; w: NodeWiring } {
    const w = nodeWiring();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
    const f = fixtureById(id);
    store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: f.bytes });
    for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON });
    acknowledgeAllCatalogue(store);
    assert.equal(store.get().upload.stage, 'review');
    return { store, w };
  }

  test('a full, a picked and a section deck at family, client and adviser scope: all three paragraphs on the disclaimer slide, no placeholder anywhere', async () => {
    const { store, w } = storeOf('family-a');
    const keys = store.get().lookthrough.result!.scopes.map((x) => x.basis.key);
    const scopes = ['family', keys.find((k) => k.startsWith('client:'))!, keys.find((k) => k.startsWith('advisor:'))!];
    let decks = 0;
    for (const key of scopes) {
      assert.ok(key);
      store.dispatch({ type: 'scope-picked', key });
      for (const id of ['C-01', 'C-02', 'C-07', 'C-09', 'C-10', 'C-11', 'C-13', 'C-24', 'C-22', 'C-06']) store.dispatch({ type: 'deck-pick', id, on: false });
      store.dispatch({ type: 'deck-pick', id: 'C-08', on: true });
      for (const download of [{ kind: 'full' as const }, { kind: 'picked' as const }, { kind: 'section' as const, sectionId: 'portfolio-overview' }]) {
        const out = await store.exportFrameDeck(download);
        assert.ok(out.kind === 'deck', `${key} ${download.kind}`);
        if (out.kind !== 'deck') continue;
        const slides = (await slideInventory(w.last.pptx!.bytes, lib.JSZip)).slides;
        assert.ok(out.slideIds.includes('C-05'), 'the disclaimer slide is in the deck');
        const boxes = slides.flatMap((s) => s.shapes.filter((o) => o.name === C05_NAMES.text));
        assert.equal(boxes.length, 1, 'one disclaimer slide');
        const box = boxes[0];
        assert.ok(box, `${key} ${download.kind}: the disclaimer text box`);
        assert.deepEqual(box!.text.split('\n'), PRINTED, `${key} ${download.kind}`);
        for (const s of slides) {
          assert.ok(!s.xml.includes(DISCLAIMER_PLACEHOLDER_MARKER), 'no placeholder');
          assert.ok(!s.shapes.some((o) => o.name === C05_NAMES.placeholder));
        }
        decks++;
      }
    }
    assert.equal(decks, 9);
  });
});
