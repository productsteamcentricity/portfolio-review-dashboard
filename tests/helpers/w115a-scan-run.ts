// W-115a1: the body shared by the two workflow files of the permanent deck scan (w-115a-engine-text-1 / -2): each family's
// full deck through the real store, scanned (zero asserted hits on every slide and notes page, the SWOT slide included since
// W-115a2), each decided plain sentence present.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countsByForm, scanDeck } from './deck-engine-text-scan.ts';
import { families, fullDeckOf, missingOf, notOnDeck, overlapFaults, PRESENT, presentAll, sectorFaults, type Fam } from './w115a-families.ts';
import type { AppState } from '../../app/src/ui/store.ts';

export function scanFamilies(pick: (f: Fam, i: number) => boolean): void {
  for (const f of families().filter(pick)) {
    test(`${f.id}: no engine text on any slide or notes page (C-14 included, W-115a2), the plain sentences present`, async () => {
      let state!: AppState;
      const { bytes, names } = await fullDeckOf(f, (store) => { state = store.get(); });
      const r = await scanDeck(bytes, names);
      assert.deepEqual(r.hits.map((h) => `${h.form} | ${h.part} | ${h.match} | ${h.text.slice(0, 200)}`), [], `${f.id}: asserted forms on the deck`);
      assert.deepEqual(notOnDeck(r.texts), [], `${f.id}: a line about what was not tested or not printed (CR-0041, D332)`);
      const all = r.texts.map((x) => x.text).join('\n');
      assert.deepEqual(missingOf(all, [...presentAll(f.id), ...(PRESENT[f.id] ?? [])]), [], `${f.id}: required sentences the deck lacks`);
      assert.deepEqual([...sectorFaults(r.texts, state), ...overlapFaults(r.texts)], [], `${f.id}: the Snapshot's sectors and overlap (CR-0041, D334)`);
      console.log(`# W-115a1 ${f.id}: texts ${r.texts.length}; asserted hits 0; C-14 hits ${r.c14.length}; reported ${JSON.stringify(countsByForm(r.reported))}`);
    });
  }
}
