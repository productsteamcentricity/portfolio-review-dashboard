// covers: E-132 PERF-07
// W-108d (ticket check 28, amendment 6; D153 (1) and D154, the Moderator's decisions under the owner's delegation of 10
// Dec 2026, he can overturn them): books with NO Direct-plan holding are byte-identical. Two hash pins, the same in
// Asia/Kolkata and UTC, taken on the base main cb04820 and unchanged by W-108d: (1) the full deck of every family of the
// permanent deck scan (helpers/w115a-families.ts), hashed one by one and the list hashed once; (2) the two-families
// fixture (ZULU and YANKEE: base file, external IRR, both monitors) deck and workbook. A later piece that changes one of
// these outputs on purpose re-pins here and says why. Re-pinned once, when the client-wording piece (no pointer to the
// review screen on a slide) merged: its wording moves these decks; the new values were taken on that piece alone and on
// the merge of the two, in both time zones, and are equal. Re-pinned by W-115d1b (one voice on the client slides, the
// Moderator's decisions D148, D150, D151, D155): its wording moves these decks, and the workbooks through their Audit Log line.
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
const W115A_DECKS = '54ae37b1ae632b3479c857ceef9bfb0813ae7fc38cfaf144e45b4a674f2cb1fb';
const TWO_FAMILIES = [
  'pptx 2700db733f5ec2e034f4e815bb88de27433f39597515f653cfcba12dd8f3b44c xlsx 663c3fe2297da611e8cbf005b2368eebe4916c340ea92a886060db33a85a05c2',
  'pptx 1e6b63e534e186ff499e9daefaa7eb366a08738096f888177bd8cdc486972a61 xlsx 1755bf40f752dc2ee3c812d1b8af6497df1bc4b20073fd44c080a35173b6039e',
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
