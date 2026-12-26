// covers: E-73 U-35
// The permanent scan of a client deck's text (w-115a, w-115b) on a WITH REBALANCING deck: family-a with the AI Analyst's draft
// applied as the plan. No engine text, decision id or working mark on any slide or notes page, and no long dash inside a
// sentence or a title (D-029); the approved disclaimer (C-05) keeps its own punctuation.
import { tickEverySlide } from '../helpers/every-slide.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { familyAWithPack } from '../helpers/ai-analyst.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { scanDeck } from '../helpers/deck-engine-text-scan.ts';
import { slideProse } from '../../app/src/exports/pptx/prose.ts';

test('a With Rebalancing deck: no engine text, no decision id, no long dash inside a sentence', async () => {
  const w = nodeWiring();
  const store = await familyAWithPack(w);
  store.applyAiDraft();
  store.dispatch({ type: 'plan-cash', on: true });
  store.dispatch({ type: 'review-mode', mode: 'RB' });
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.ok(out.kind === 'deck');
  for (const id of ['C-27', 'C-28', 'C-29', 'C-40']) assert.ok(out.slideIds.includes(id), `${id} is in the deck`);
  const r = await scanDeck(w.last.pptx!.bytes, store.get().review!.holdings.map((h) => h.instrumentName));
  assert.deepEqual(r.hits.map((h) => `${h.form} | ${h.part} | ${h.match} | ${h.text.slice(0, 160)}`), []);
  const dashed = r.texts.filter((t) => /\S\s+[—–]\s+\S|\d%?–\d/.test(t.text) && !/Registration No\./.test(t.text)).map((t) => `${t.part} | ${t.text.slice(0, 160)}`);
  assert.deepEqual(dashed, []);
});

test('slideProse: dashes, ranges and dates in words; the missing-value marker and a "$" stay', () => {
  assert.equal(slideProse('12.50% — a gap of -0.50pp; the 2–10% band (since 2026-01-31)'), '12.50%, a gap of -0.50pp; the 2 to 10% band (since 31 Jan 2026)');
  assert.equal(slideProse('—'), '—');
  assert.equal(slideProse('Fund $& – Series II'), 'Fund $&, Series II');
});
