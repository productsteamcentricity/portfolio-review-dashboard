// covers: E-132 PERF-07
// W-108d (ticket check 28, amendment 6; D153 (1) and D154, the Moderator's decisions under the owner's delegation of 10
// Dec 2026, he can overturn them): books with NO Direct-plan holding are byte-identical. Two hash pins, the same in
// Asia/Kolkata and UTC, taken on the base main cb04820 and unchanged by W-108d: (1) the full deck of every family of the
// permanent deck scan (helpers/w115a-families.ts), hashed one by one and the list hashed once; (2) the two-families
// fixture (ZULU and YANKEE: base file, external IRR, both monitors) deck and workbook. A later piece that changes one of
// these outputs on purpose re-pins here and says why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { families, fullDeckOf } from '../helpers/w115a-families.ts';
import * as TF from '../helpers/two-families.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';

const sha = (b: Uint8Array | string): string => createHash('sha256').update(b).digest('hex');
const W115A_DECKS = '9a5c2c05ae464e13154ec7674677a1242b7e5c0aee3ca375524d60e7df6e9d52';
const TWO_FAMILIES = [
  'pptx 4603eaf7e158de620a347d0e33bf6caacce97349a7bba0d873fa08bec201ee3f xlsx c169adfcf902c988a7b9f2094399d637a10698d86e925d9beffb481713faca07',
  'pptx 45a45854d300be6ab0872bff88e6561695e14d7f9f60d322b01a700bcb145460 xlsx 062806e20b795ed4aaadac5feabdebcfb664ef92019bc0379a9465a0d9bce085',
];

async function deckAndBook(f: TF.FamilyDef): Promise<string> {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'f.xlsx', bytes: TF.baseBytes(f) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  store.dispatch({ type: 'irr-picked', fileName: 'ext-irr.xlsx', bytes: TF.irrBytes(f) });
  store.dispatch({ type: 'irr-accept' });
  for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  await store.exportFrameDeck({ kind: 'full' } as never);
  await store.exportWorkbook();
  return saved.map((s) => `${s.kind} ${sha(s.bytes)}`).join(' ');
}

test('W-108d pin 1: the deck-scan families (no Direct-plan holding) give the same decks, byte for byte', async () => {
  const each: string[] = [];
  for (const f of families()) each.push(`${f.id} ${sha((await fullDeckOf(f)).bytes)}`);
  assert.equal(each.length, 20);
  assert.equal(sha(each.join('\n')), W115A_DECKS, each.join('\n'));
});

test('W-108d pin 2: the two-families fixture gives the same deck and workbook, byte for byte', async () => {
  assert.deepEqual([await deckAndBook(TF.ZULU), await deckAndBook(TF.YANKEE)], TWO_FAMILIES);
});
