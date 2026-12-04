// covers: E-126 AC-16 M10 D-026
// The absence messages and the status line of the MF Screener data pack (W-45; architecture §6.9; 08 §5.5
// screener-absent.test.ts): with no pack, the slot of section 1 and section 5 carry the one sentence that names the pack
// and the slot, from one view function; the review bar's line (the §6.9 "sidebar" line, D-037) shows "not loaded", or the
// cycle date with "validated pack", "not in the published manifest" or the not-checked words marked as a default awaiting
// the owner. STALE DATA is not computed (Q-21 and the reference vintage are not in the code): only the cycle date, and the
// slot says why. Synthetic packs only; no pack figure in any of the words.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ABSENCE_SENTENCE, NO_SCREENER, NOT_CHECKED_TEXT, STALE_NOT_AVAILABLE, cycleText, screenerAbsence, screenerSlotView, screenerStatusLine,
  type ScreenerState,
} from '../../../app/src/views/screener-slot.ts';
import { intakeScreenerPack } from '../../../app/src/services/screener-intake.ts';
import { createScreenerStore, memoryBackend, type StoredPackMeta } from '../../../app/src/services/screener-store.ts';
import type { PackDeps } from '../../../app/src/ingest/screener-pack/types.ts';
import { sha256Hex } from '../../../app/src/services/sha256.ts';
import { fixedClock } from '../../../app/src/services/clock.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { makeScreenerPack, screenerPackFiles } from '../../fixtures/make-screener-pack.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const deps: PackDeps = { JSZip: loadPptxGenJS().JSZip as unknown as PackDeps['JSZip'], sha256: sha256Hex };
const EXPECTED = 'MF Screener data pack not loaded: scores, ranks and Screener ratios are not shown. Load it in the "MF Screener data pack" slot of section 1, Uploads and inputs.';

/** The slot's state after offering `packs` in turn, as the page store keeps it. */
async function after(...packs: Uint8Array[]): Promise<ScreenerState> {
  const store = createScreenerStore(memoryBackend(), { now: fixedClock('2026-12-04T10:00:00Z'), sha256: sha256Hex });
  let last: ScreenerState['last'] = null;
  for (const p of packs) last = await intakeScreenerPack(p, 'pack.zip', deps, store);
  return { ...NO_SCREENER, last, stored: await store.state() };
}

describe('the absence sentence (one view function for every screen that needs the pack)', () => {
  test('not loaded: the §6.9 sentence naming the slot, on the slot and for section 5', async () => {
    const s = await after();
    assert.equal(screenerAbsence(s), EXPECTED);
    assert.ok(EXPECTED.startsWith(ABSENCE_SENTENCE));
    assert.equal(screenerSlotView(s).absence, EXPECTED);
    assert.equal(screenerStatusLine(s).text, 'MF Screener data: not loaded');
    assert.equal(screenerSlotView(s).chip, 'Not loaded');
  });

  test('loaded: no absence sentence anywhere', async () => {
    const s = await after(makeScreenerPack({ cycle: '2026-10-15', monthEnds: ['2026-09-30'] }));
    assert.equal(screenerAbsence(s), null);
    assert.equal(screenerSlotView(s).absence, null);
  });

  test('refused (no pack before): the sentence stays', async () => {
    const s = await after(makeScreenerPack({ cycle: '2026-10-15', editManifest: (m) => (m.contract_version = 'pr-datapack-v2') }));
    assert.equal(s.last?.status, 'refused');
    assert.equal(screenerAbsence(s), EXPECTED);
    assert.equal(screenerSlotView(s).chip, 'Refused');
  });

  test('refused while a pack is stored: no absence, the stored pack is named', async () => {
    const s = await after(makeScreenerPack({ cycle: '2026-10-15' }), makeScreenerPack({ cycle: '2026-09-15', monthEnds: ['2026-08-31'] }));
    assert.equal(screenerAbsence(s), null);
    assert.equal(screenerStatusLine(s).text, 'MF Screener data: cycle 15 Oct 2026');
  });

  test('the page reads it from this one function: the slot and section 5', () => {
    for (const f of ['app/src/ui/components/screener-slot.tsx', 'app/src/ui/sections/s5-holdings.tsx']) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      assert.match(src, /screener(Absence|SlotView)\(/, f);
      assert.doesNotMatch(src, /not loaded: scores/, `${f} must not hold its own copy of the sentence`);
    }
  });

  test('before the browser store is read: no claim either way in the status line', () => {
    assert.equal(screenerStatusLine(NO_SCREENER).text, 'MF Screener data: reading this browser\'s storage');
    assert.equal(screenerSlotView(NO_SCREENER).chip, 'Checking this browser');
  });
});

describe('the status line (§6.9 words)', () => {
  const withValidated = async (v: StoredPackMeta['validated']): Promise<ScreenerState> => {
    const s = await after(makeScreenerPack({ cycle: '2026-10-15' }));
    return { ...s, stored: { ...s.stored!, current: { ...s.stored!.current!, validated: v } } };
  };
  test('"MF Screener data: cycle D Mon YYYY" with "validated pack"', async () => {
    const l = screenerStatusLine(await withValidated('in-published-manifest'));
    assert.deepEqual(l, { text: 'MF Screener data: cycle 15 Oct 2026', status: 'validated pack', tone: 'ok' });
  });
  test('"not in the published manifest"', async () => {
    assert.equal(screenerStatusLine(await withValidated('not-in-published-manifest')).status, 'not in the published manifest');
  });
  test('not checked yet (the store\'s state until M11): words marked as a default awaiting the owner', async () => {
    const s = await after(makeScreenerPack({ cycle: '2026-10-15' }));
    assert.equal(s.stored?.current?.validated, 'not-checked');
    const l = screenerStatusLine(s);
    assert.equal(l.status, NOT_CHECKED_TEXT);
    assert.match(l.status ?? '', /default awaiting the owner/);
  });
  test('STALE DATA is not computed: the slot says why, marked as a default', async () => {
    const s = await after(makeScreenerPack({ cycle: '2026-10-15' }));
    assert.equal(screenerSlotView(s).stale, STALE_NOT_AVAILABLE);
    assert.match(STALE_NOT_AVAILABLE, /^STALE DATA: not available\./);
    assert.match(STALE_NOT_AVAILABLE, /default awaiting the owner/);
    assert.doesNotMatch(screenerStatusLine(s).text, /STALE/);
  });
  test('cycle dates read "D Mon YYYY"', () => {
    assert.equal(cycleText('2026-10-15'), '15 Oct 2026');
    assert.equal(cycleText('2026-01-05'), '5 Jan 2026');
  });
});

describe('no pack figure in the slot\'s words (D-026)', () => {
  test('neither the synthetic funds.json scores and ranks nor a fund name appear in any word of the slot or the line', async () => {
    const s = await after(makeScreenerPack({ cycle: '2026-10-15' }), makeScreenerPack({ cycle: '2026-11-15', monthEnds: ['2026-10-31'] }));
    const words = JSON.stringify([screenerSlotView(s), screenerStatusLine(s), screenerAbsence(s)]);
    const funds = JSON.parse(new TextDecoder().decode(screenerPackFiles({ cycle: '2026-11-15', monthEnds: ['2026-10-31'] }).get('funds.json')!)) as { records: Array<Record<string, unknown>> };
    for (const f of funds.records) {
      assert.ok(!words.includes(String(f.fund_name)), 'fund name');
    }
    assert.doesNotMatch(words, /centricity_|score|rank_in/i);
  });
});
