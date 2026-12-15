// covers: E-121 E-40 U-60 M5b W71 DIV-03
// W-71 item 5: slide C-07 and section 3 after DIV-03 is fed, on a synthetic deck through the REAL adapter, rules, composer and
// view-models (views/observations-vm.ts compositionFor; views/overlap.ts as the deck builds the strip's overlap, screen-deck.ts).
// The book (synthetic world of tests/helpers/lookthrough-world.ts), in Crore: Papa 30.00, Quebec 20.00, Delta (debt) 150.00:
// scope 200.00, weights 15.00 and 10.00. The pair's figure is set by hand to each case (the engine's own is 30.00):
//   27.36: DIV-03 evaluated and silent (below 35, D-030); the strip prints "Highest overlap pair 27.36%"; no "not evaluated"
//   41.20: one DIV-03 card (watch: below 50), "41.20%" on the card equal to the strip's figure; no action part in Review Only
//          (the owner's ruling of 10 Dec 2026, "Keep 2 and 3, drop 1 and 4"; W-103): no Action line, no withheld note
//   no look-through: DIV-03 not evaluated with the reason; the strip prints no overlap figure.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { ReviewLookthrough, ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { selectOverlap } from '../../../app/src/engine/overlap.ts';
import { present } from '../../../app/src/engine/value.ts';
import { buildOverlapVM } from '../../../app/src/views/overlap.ts';
import { compositionFor, observationsVM } from '../../../app/src/views/observations-vm.ts';
import { WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { c07Facts, renderC07 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { deckOf, MARKER } from './sheet-deck.ts';
import { standardVM } from './sample-vm.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset: 'Equity', mv: cr * CR, folio: `C${++folio}`, ...over });
const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
const review = reviewOf([row(PAPA, 30), row(QUEBEC, 20), row('Delta Corporate Bond Fund-Reg(G)', 150, { asset: 'Debt' })]);
const LT = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
const AS_OF = '2026-09-30';
const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' };
const PROV = { sources: ['test'], method: 'set by hand for the case' };

/** The look-through with the family's one pair set to `pct` (each case's figure). */
function withPair(pct: number): ReviewLookthrough {
  const scopes = LT.scopes.map((s): ScopeLookthrough => (s.basis.scope.kind !== 'family' ? s : {
    ...s, overlap: { ...s.overlap, pairs: s.overlap.pairs.map((p) => ({ ...p, pct: present(pct, 'pct', PROV) })) },
  }));
  return { ...LT, scopes };
}

async function slideOf(lt: ReviewLookthrough | null) {
  const index = { proxies: [], holdings: review.holdings };
  const { composition } = compositionFor({ result: lt, error: null }, 'family', 'RO', AS_OF, undefined, index);
  const vm = observationsVM(composition, {});
  const fam = lt?.scopes.find((s) => s.basis.scope.kind === 'family') ?? null;
  const overlap = fam ? buildOverlapVM({ result: fam.overlap, selection: selectOverlap(fam.overlap, { selected: [0, 1], thresholdPct: 0 }), holdings: review.holdings }) : null;
  const facts = c07Facts({ overview: standardVM(), scope: 'family', overlap, overlapWhy: fam ? null : 'this page carries no look-through for this scope' });
  const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition, facts, rules: RULES }, opts));
  const s = inv.slides[0]!;
  const rows = s.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text);
  const notes = s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-07 notes').map((o) => o.text).join(' ');
  const f10 = result.facts.find((f) => f.id === 'F10')!;
  const f10Label = s.shapes.find((o) => o.name === 'C-07 F10 label')!.text;
  return { vm, composition, rows, notes, f10, f10Label, all: s.shapes.map((o) => o.text).join(' | ') };
}

describe('W-71 item 5: C-07 and section 3 after the feed', () => {
  test('27.36: DIV-03 evaluated and silent; neither the slide nor section 3 says "not evaluated" for overlap', async () => {
    const x = await slideOf(withPair(27.36));
    assert.deepEqual([x.f10Label, x.f10.text], ['Highest overlap pair', '27.36%']);
    const ol = x.rows.find((r) => r.startsWith('Overlap'))!;
    // W-104a: the owner's ruling 24 of 10 Dec 2026, "Remove them now (Recommended)": no working mark in the row
    // W-107a: the overlap family's neutral fact line is DIV-03's own silent line (the view-model's), in place of "its neutral
    // fact line is not built yet" (the W-107 ticket's exact output)
    // W-115a1 re-pin (D103 E4, D109, ticket check 19 amendment 6): the rule's note as its own sentence, no id, no "silent:"
    assert.equal(ol, 'Overlap: no finding on the data supplied. No pair of the 2 funds with a company list is at or above 35.00%; no holding of a fund expected to hold equity is without one. Some tests of this kind are not yet part of this review.');
    assert.doesNotMatch(x.all, /Overlap: not evaluated|DIV-03, not evaluated|None identified/);
    const line = x.vm.notFired.find((n) => n.ruleId === 'DIV-03')!;
    assert.equal(line.line, 'DIV-03, silent: trigger not met; no pair of the 2 funds with a company list is at or above 35.00%; no holding of a fund expected to hold equity is without one');
  });

  test('41.20: one DIV-03 card, watch; the card\'s 41.20% equals the strip\'s "Highest overlap pair"; no action part (W-103)', async () => {
    const x = await slideOf(withPair(41.2));
    assert.deepEqual([x.f10Label, x.f10.text], ['Highest overlap pair', '41.20%']);
    const cards = x.vm.groups.flatMap((g) => g.items).filter((c) => c.ruleId === 'DIV-03');
    assert.equal(cards.length, 1);
    assert.equal(cards[0]!.severity, 'watch');
    const ev = cards[0]!.parts.find((p) => p.label === 'Evidence')!.text;
    assert.equal(ev, `${PAPA} and ${QUEBEC} share 41.20% of their holdings.`);
    assert.ok(ev.includes(x.f10.text));
    assert.deepEqual(cards[0]!.parts.map((p) => p.label), ['Evidence', 'Diagnosis', 'Implication']);
    assert.ok(cards[0]!.parts.every((p) => p.text !== WORDING_AWAITING_OWNER));
    const ol = x.rows.find((r) => r.includes('share 41.20% of their holdings'))!;
    assert.ok(ol, x.rows.join(' | '));
    // W-104a: the owner's ruling 25 of 10 Dec 2026, "Figures first for DIV-03 (Recommended)": DIV-03 alone prints its
    // Evidence first on C-07 (every other rule keeps the sentence parts first, ruling 21 B)
    assert.equal(ol, `Evidence: ${PAPA} and ${QUEBEC} share 41.20% of their holdings. Diagnosis: Two active fees are being paid for substantially the same portfolio. `
      + `Implication: The second fund adds little diversification.${String.fromCharCode(10)}`
      // W-115a1 re-pin (D103 E6): OK prints no "Data quality" words; the rule's card notes stay (W-115b owns their mark)
      + 'Compared: the 2 funds with a company list. No holding of a fund expected to hold equity is without one. '
      // W-115b re-pin (D102; ticket check 21 amendment 2): the weights line in its deck form, without the working mark
      + `Fund weights: ${PAPA} 15.00%, ${QUEBEC} 10.00% of the portfolio's market value.`);
    assert.ok(!ol.includes('Consolidating'), ol);
    assert.ok(!x.notes.includes('A part of DIV-03 is withheld'), x.notes);
    assert.ok(!x.all.includes(WORDING_AWAITING_OWNER), x.all);
    assert.doesNotMatch(x.all, /DIV-03, not evaluated|Overlap: not evaluated|not produced by any engine/);
  });

  test('no look-through at all: DIV-03 not evaluated with the reason; the strip prints no overlap figure', async () => {
    const x = await slideOf(null);
    assert.equal(x.f10Label, 'Overlap');
    assert.equal(x.f10.text, String.fromCharCode(0x2014));
    const ol = x.rows.find((r) => r.startsWith('Overlap'))!;
    // W-115a1 re-pin (D102, D109, D112): "this page carries no look-through data" is not on the allow-list: the fallback
    assert.equal(ol, 'Overlap: could not be assessed on the data supplied. Some tests of this kind are not yet part of this review.');
    assert.ok(x.notes.includes('A dash marks a fact left blank, this page carries no look-through for this scope: Overlap.'), x.notes);
    assert.doesNotMatch(x.all, /\d+\.\d\d% of their holdings|Highest overlap pair/);
    const line = x.vm.notFired.find((n) => n.ruleId === 'DIV-03')!;
    assert.ok(line.missing.every((m) => m.includes('this page carries no look-through data')), line.missing.join(' | '));
  });
});

describe('W-71b FIX 3: a scope with one fund with equity', () => {
  test('section 3 and the slide\'s overlap row read "not applicable" with the engine\'s reason; no overlap figure', async () => {
    const one = reviewOf([row(PAPA, 1), row('Delta Corporate Bond Fund-Reg(G)', 1, { asset: 'Debt' })]);
    const lt = lookthroughForReview(one, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
    const fam = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
    const { composition } = compositionFor({ result: lt, error: null }, 'family', 'RO', AS_OF, undefined, { proxies: [], holdings: one.holdings });
    const vm = observationsVM(composition, {});
    const facts = c07Facts({ overview: standardVM(), scope: 'family', overlap: null, overlapWhy: `the overlap of this scope is not available: ${fam.overlap.unavailable!.reason}` });
    const { inv } = await deckOf((pptx) => renderC07(pptx, { vm, composition, facts, rules: RULES }, opts));
    const rows = inv.slides[0]!.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text);
    // W-115a1 re-pin (D103 E3: the engine's own reason, on the allow-list; no id; the screen line below is unchanged)
    assert.equal(rows.find((r) => r.startsWith('Overlap')), 'Overlap: could not be assessed: the portfolio holds fewer than two funds with equity. Some tests of this kind are not yet part of this review.');
    assert.equal(vm.notFired.find((n) => n.ruleId === 'DIV-03')!.line, 'DIV-03, not applicable: the scope holds fewer than two funds with equity');
  });
});
