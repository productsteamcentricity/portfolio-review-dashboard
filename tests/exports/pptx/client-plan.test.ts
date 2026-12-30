// covers: U-45 U-46 E-73
// CR-0035: the client deck's order (client-plan.ts) over the catalogue of slides (deck-manifest.ts SECTIONS), and the rule that
// the deck of the new dashboard leaves the current dashboard's insights bundle as it is.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CLIENT_PLAN, DECK_ONLY, IN_NO_DECK, TOGGLES, WITH_REBALANCING_ONLY } from '../../../app/src/exports/pptx/client-plan.ts';
import { buildDeckManifest, clientPlanDrift, planDriftRefusal } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildPicker } from '../../../app/src/exports/pptx/deck-picker.ts';
import { SLIDE_MANIFEST } from '../../../app/src/exports/pptx/manifest.ts';
import { REPO } from '../../helpers/pptxgenjs.ts';

test('every slide of the catalogue has one place in the client deck; a lost, a double and an unknown one are named', () => {
  assert.deepEqual(clientPlanDrift(CLIENT_PLAN), []);
  assert.equal(planDriftRefusal(SLIDE_MANIFEST), null);
  const edit = (slides: readonly string[]) => CLIENT_PLAN.map((s) => (s.id === 'market-update' ? { ...s, slides } : s));
  assert.deepEqual(clientPlanDrift(edit([])), ['C-04 has no place in the client deck']);
  assert.deepEqual(clientPlanDrift(edit(['C-04', 'C-04'])), ['C-04 is unknown or has two places in the client deck']);
  assert.deepEqual(clientPlanDrift(edit(['C-04', 'C-99'])), ['C-99 is unknown or has two places in the client deck']);
  assert.deepEqual(clientPlanDrift([...CLIENT_PLAN, { id: 'later', title: 'Later', slides: [] }]), ['section later is not in the deck plan']);
});

test('the lists of toggles and of With Rebalancing slides name slides of the plan, once each', () => {
  const placed = CLIENT_PLAN.flatMap((s) => s.slides);
  for (const list of [TOGGLES, WITH_REBALANCING_ONLY]) {
    assert.deepEqual(list.filter((id) => !placed.includes(id)), []);
    assert.equal(new Set(list).size, list.length);
  }
  const ids = (mode: 'RO' | 'RB'): string[] => buildDeckManifest({ mode, data: {} }).slides.map((s) => s.id);
  assert.deepEqual([ids('RO').includes('C-23'), ids('RB').includes('C-23')], [false, true]);
});

test('CR-0050: one Review Snapshot in both modes: the proposed one of CR-0047 is folded into it, and the other proposed slides stay on by default', () => {
  assert.deepEqual(DECK_ONLY.map((s) => s.id), ['C-56', 'C-54', 'C-54:pre', 'C-54:post', 'C-55'], 'CR-0052 adds the analytics slides, CR-0062 the logo page');
  const catalogue = fs.readFileSync(path.join(REPO, 'app', 'src', 'exports', 'pptx', 'deck-manifest.ts'), 'utf8');
  assert.ok(catalogue.includes("'C-15:post'") && !DECK_ONLY.some((s) => catalogue.includes(`'${s.id}'`)), 'the current dashboard\'s bundle carries that catalogue');
  for (const mode of ['RO', 'RB'] as const) assert.deepEqual(buildDeckManifest({ mode, data: {} }).slides.filter((s) => s.id.startsWith('C-07')).map((s) => s.id), ['C-07']);
  const rb = buildDeckManifest({ mode: 'RB', data: {} }).slides;
  assert.deepEqual(['C-15:post', 'C-16:post', 'C-17:post'].map((id) => rb.find((s) => s.id === id)!.byDefault), [true, true, true]);
});

test('CR-0042: the cover is the one title page: C-02 is in no deck, no toggle, and the picker does not offer it', () => {
  assert.deepEqual(IN_NO_DECK, ['C-02', 'C-46'], 'CR-0052 withdraws C-46');
  for (const id of IN_NO_DECK) assert.ok(![...CLIENT_PLAN.flatMap((s) => s.slides), ...TOGGLES].includes(id), id);
  for (const mode of ['RO', 'RB'] as const) {
    const m = buildDeckManifest({ mode, data: {} });
    assert.ok(!m.slides.some((s) => IN_NO_DECK.includes(s.id)), mode);
    assert.deepEqual(buildPicker(m).groups.find((g) => g.sectionId === 'opening')!.entries.map((e) => e.id), ['C-56', 'C-01'], `${mode}: CR-0062, the logo page before the cover`);
  }
});

test('the current dashboard\'s insights bundle is what app/src builds (the CI step "insights bundle", here so that npm test shows it)', async () => {
  const script = '../../../scripts/build-insights-legacy.mjs';
  const { buildAsset } = (await import(script)) as { buildAsset: () => Promise<{ file: string; sha256: string }> };
  const built = await buildAsset();
  const kept = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'patches', 'assets', 'insights.json'), 'utf8')) as { file: string; sha256: string };
  assert.deepEqual([built.file, built.sha256], [kept.file, kept.sha256], 'a change under app/src reached the current dashboard: keep deck-only values out of the modules it bundles');
});
