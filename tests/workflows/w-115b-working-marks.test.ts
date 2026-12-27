// covers: W-115b
// W-115b: no working mark, owner reference, parity row or decision id on a slide or notes page of the client deck; the screen and
// the workbook keep every line. The owner's ruling 24 of 10 Dec 2026 ("Remove them now"); the Moderator's decisions D27, D102,
// D103 E11, D111, D113, D122, D123, D126 under the owner's delegation of 10 Dec 2026 (he can overturn each); ticket check 21
// amendments 1 to 7. The scan's ASSERTED_W115B forms catch each planted form on a slide and on a notes page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSERTED_W115B, scanDeck } from '../helpers/deck-engine-text-scan.ts';
import { ABSENT_W115B, families, familiesW115b, fullDeckOf, missingOf, notOnDeck, presentAll, PRESENT_W115B, sectorFaults } from '../helpers/w115a-families.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { DECK_NOTE_FORMS, deckCardNoteForm, deckDataQuality, deckLeftOutReason, LINT_NOT_READY } from '../../app/src/exports/pptx/deck-reasons.ts';
import { CATEGORY_INDEX_DEFAULT, PROXY_DEFAULT } from '../../app/src/observations/rules/div-08.ts';
import { diagnosisWithheldLine, fundWeightsLine } from '../../app/src/observations/rules/div-03.ts';
import { WORDING_AWAITING_OWNER } from '../../app/src/observations/compose.ts';
import type { AppState } from '../../app/src/ui/store.ts';
import { LT_DECK, LT_NOTES } from '../../app/src/views/lookthrough.ts';

const wanted = new Set(Object.keys(PRESENT_W115B));
const fams = [...families().filter((f) => wanted.has(f.id)), ...familiesW115b()];

for (const f of fams) {
  test(`${f.id}: no mark, owner reference or decision id on any slide or notes page; the deck forms printed`, async () => {
    let state!: AppState;
    const { bytes, names } = await fullDeckOf(f, (store) => { state = store.get(); });
    const r = await scanDeck(bytes, names);
    assert.deepEqual(r.hits.map((h) => `${h.form} | ${h.part} | ${h.match} | ${h.text.slice(0, 200)}`), [], `${f.id}: asserted forms`);
    assert.deepEqual(notOnDeck(r.texts), [], `${f.id}: a line about what was not tested or not printed (CR-0041, D332)`);
    const all = r.texts.map((x) => x.text).join('\n');
    assert.deepEqual(missingOf(all, [...(f.id.startsWith('B0') ? [] : presentAll(f.id)), ...(PRESENT_W115B[f.id] ?? [])]), [], `${f.id}: required sentences the deck lacks`);
    assert.deepEqual(sectorFaults(r.texts, state), [], `${f.id}: the sectors the Snapshot names (CR-0041, D334)`);
    for (const s of ABSENT_W115B) assert.ok(!all.includes(s), `${f.id}: "${s}" is not printed`);
    // amendments 4 and 6 put the company lead of B01 on C-15's speaker notes; CR-0038: those notes are empty and the lead is nowhere
    if (f.id === 'B01-hybrid-zero-lines') {
      const notes = r.texts.filter((x) => x.part.includes('notesSlides')).map((x) => x.text).join('\n');
      assert.ok(!notes.includes(LT_DECK.companiesLead), 'no company lead on a notes page');
    }
  });
}

const PLANTED: Readonly<Record<string, readonly string[]>> = {
  mark: ['The base is a house default here.', 'Wording not yet confirmed by the owner.', 'See KI-342 for it.', 'Asked as (Q46) today.', 'The Moderator decided it.'],
  'decision-id': ['Names in order (D11).', 'See the caveat (E-142).', 'As decided (OD-4).'],
  owner: ['The owner ruled it so.'],
  'parity row': ['Kept as is (parity row E-35).'],
  'the live page': ['Counted as the live page does.'],
  'a default': ['The three buckets are a default.', 'The base is a default value.', 'Two defaults awaiting review.'],
  // W-115d1b (ticket item B11): the bare decision ids
  'decision-id-bare': ['As Set 56 has it.', 'Per D126 it holds.'],
};

test('the scan asserts each W-115b form on a slide and on a notes page; "In default" and a name are exempt, and the disclaimer on slide C-05 of the full deck raises nothing (W-166)', async () => {
  const f = families()[0]!;
  const { bytes, names } = await fullDeckOf(f);
  assert.deepEqual((await scanDeck(bytes, names)).hits, []);
  assert.deepEqual(Object.keys(PLANTED).sort(), ASSERTED_W115B.map((a) => a.id).sort(), 'planted texts for every W-115b form');
  const legal = ['Of which in default', 'In default', 'Vela owner Trust Fund holds it.'];
  const JSZip = loadPptxGenJS().JSZip as unknown as { loadAsync(b: Uint8Array): Promise<{ file(n: string): { async(t: 'string'): Promise<string> } | null; file(n: string, d: string): void; generateAsync(o: { type: 'uint8array' }): Promise<Uint8Array> }> };
  const zip = await JSZip.loadAsync(bytes);
  const paras = [...Object.values(PLANTED).flat(), ...legal].map((t) => `<a:p><a:r><a:t>${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a:t></a:r></a:p>`).join('');
  const parts = ['ppt/slides/slide3.xml', 'ppt/notesSlides/notesSlide3.xml'];
  for (const part of parts) {
    const xml = await zip.file(part)!.async('string');
    const at = xml.indexOf('</p:txBody>');
    assert.ok(at > 0, `${part} has a text body`);
    zip.file(part, xml.slice(0, at) + paras + xml.slice(at));
  }
  const r = await scanDeck(await zip.generateAsync({ type: 'uint8array' }), [...names, 'Vela owner Trust Fund']);
  for (const [form, texts] of Object.entries(PLANTED)) for (const text of texts) for (const part of parts) {
    assert.ok(r.hits.some((h) => h.form === form && h.part === part && h.text === text), `${form} caught in ${part}: ${text}`);
  }
  for (const text of legal) assert.ok(!r.hits.some((h) => h.text === text), `legal: ${text}`);
  // every hit is a planted text
  const planted = new Set(Object.values(PLANTED).flat());
  assert.deepEqual(r.hits.filter((h) => !planted.has(h.text)), []);
});

test('card notes: one list by equality; DIV-03 rebuilt from its evidence; the withheld diagnosis never printed (D126 (1))', () => {
  assert.deepEqual(DECK_NOTE_FORMS.map(([e]) => e), [CATEGORY_INDEX_DEFAULT, PROXY_DEFAULT]);
  assert.equal(deckCardNoteForm({ ruleId: 'DIV-08' }, CATEGORY_INDEX_DEFAULT), 'The category index is the index of the category\'s documented benchmark.');
  assert.equal(deckCardNoteForm({ ruleId: 'DIV-09' }, PROXY_DEFAULT), 'The proxy fund is the index fund or ETF of that index with the largest AUM in the month\'s fund data.');
  // a line that differs by one character is not on the list: printed as it is (and the scan would catch a mark)
  assert.equal(deckCardNoteForm({ ruleId: 'DIV-08' }, `${CATEGORY_INDEX_DEFAULT} `), `${CATEGORY_INDEX_DEFAULT} `);
  const a = { label: 'Vela Alpha\nFund', weightPct: 16.666, passive: null }, b = { label: 'Vela Beta Fund', weightPct: 66.6667, passive: false };
  const ev = [
    { metric: 'overlap.pairs[0,1].pct', value: 88, unit: 'pct' }, { metric: 'overlap.funds[0].label', value: a.label, unit: 'label' },
    { metric: 'overlap.funds[1].label', value: b.label, unit: 'label' }, { metric: 'overlap.funds[0].weightPct', value: a.weightPct, unit: 'pct' },
    { metric: 'overlap.funds[1].weightPct', value: b.weightPct, unit: 'pct' }, { metric: 'overlap.funds[0].passive', value: 'not known', unit: 'label' },
    { metric: 'overlap.funds[1].passive', value: 'active', unit: 'label' },
  ] as never;
  const card = fundWeightsLine(a, b, 'card');
  assert.equal(card, 'Fund weights: Vela Alpha Fund 16.67%, Vela Beta Fund 66.67% of the scope\'s market value.');
  assert.equal(deckCardNoteForm({ ruleId: 'DIV-03', evidence: ev }, card), 'Fund weights: Vela Alpha Fund 16.67%, Vela Beta Fund 66.67% of the portfolio\'s market value.');
  const diag = diagnosisWithheldLine(a, b)!;
  assert.ok(diag.startsWith('Diagnosis withheld (wording not settled): the app cannot tell whether Vela Alpha Fund is passive'));
  assert.equal(deckCardNoteForm({ ruleId: 'DIV-03', evidence: ev }, diag), null);
  // R5 (a fund known passive): the same rebuild, no line printed
  const evP = (ev as Array<{ metric: string; value: unknown }>).map((e) => (e.metric === 'overlap.funds[0].passive' ? { ...e, value: 'passive' } : e)) as never;
  const diagP = diagnosisWithheldLine({ ...a, passive: true }, b)!;
  assert.ok(diagP.includes('by the app\'s word test'));
  assert.equal(deckCardNoteForm({ ruleId: 'DIV-03', evidence: evP }, diagP), null);
  // the whole data-quality text of a DIV-03 card: the Compared line stays, the weights without the mark, no diagnosis
  const dq = deckDataQuality({ ruleId: 'DIV-03', dataQuality: { status: 'OK', notes: [] } as never, evidence: ev }, ['Compared: the 2 funds with a company list.', card, diag]);
  assert.equal(dq, 'Compared: the 2 funds with a company list. Fund weights: Vela Alpha Fund 16.67%, Vela Beta Fund 66.67% of the portfolio\'s market value.');
  // D123 (1): the composer's left-out reason loses its mark
  // W-115d1b re-pin (the Moderator's decision D145 (1); ticket item B9): "every part withheld"
  assert.equal(deckLeftOutReason(WORDING_AWAITING_OWNER), 'every part withheld');
});

test('the look-through deck forms state the same method as the screen\'s line, without the mark, ruling date or parity row', () => {
  const strip = (s: string) => s.replace(/,? as the live page does \(parity row E-35, kept as is\)/, '');
  assert.equal(LT_DECK.positions, strip(LT_NOTES.positions));
  assert.equal(LT_NOTES.positions.includes('parity row'), true, 'the screen keeps its line');
});

// TC-11 amendment 7 (deferred by W-115a1): the decks the node wiring builds directly (the Office acceptance's overview decks,
// AC-20) carry none of the W-115b forms either
test('the node wiring\'s direct decks (the acceptance decks) carry no mark, owner reference or decision id', async () => {
  const { acceptanceFiles } = await import('../helpers/node-wiring.ts');
  const ids = new Set(ASSERTED_W115B.map((a) => a.id));
  const { pptx } = await acceptanceFiles();
  assert.ok(pptx.length > 0);
  for (const d of pptx as Array<{ id: string; bytes: Uint8Array }>) {
    const r = await scanDeck(d.bytes);
    assert.deepEqual(r.hits.filter((h) => ids.has(h.form)).map((h) => `${d.id} | ${h.form} | ${h.text.slice(0, 160)}`), []);
  }
});
