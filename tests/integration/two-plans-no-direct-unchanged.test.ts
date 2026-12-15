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
// Re-pinned by the November 2026 data refresh (the data blocks as on 30 Nov 2026; no code change): the decks print the
// month's dates and figures ("Equity analytics as on 30 Nov 2026", market-cap, sector, company and overlap shares, the
// PERF-06 lines); with the October data at the same code the old values are reproduced.
// The workbooks move with the figures and through their Audit Log line. The decks of F01 to F03, F06, F11, F13 and F15
// to F18 do not move.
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
// W-163 (the Moderator's decisions D189 and D191 under the owner's delegation of 10 Dec 2026; he can overturn them): re-pinned
// after an unhashed dump of base e0de82f and the head (slides, notes pages, workbook cells): the decks move by the decided
// slide words only (sentences move between the footnote and the on-slide notes box; no page, row or name list moves), the
// workbooks only through their Audit Log lines on the deck (its bytes and SHA-256).
const W115A_DECKS = 'ae760f52947bf4205bb3facd436e1dd8763c393cd37a33c5634a28016442fe84';
// Re-pinned by W-156 (the Moderator's decision D163 (4)(a)): on the Review Snapshot of ZULU and YANKEE the counted fallback
// reads "Concentration: 1 test could not be assessed on the data supplied." (was "Concentration: could not be assessed ...");
// the workbooks move only through their Audit Log line (the deck's bytes and SHA-256). Every other part of both files is
// byte-identical (unzipped and diffed, base 7c4e30c against the head); the same values in Asia/Kolkata and UTC.
const TWO_FAMILIES = [
  'pptx 6149d67f0bb2a2b8c93d457cf2540c9734ec6d9cadd600929fdf72e95e856636 xlsx cdba8d654dbab2a5cd6fab678d61b730ac0e6a9cbcff03c343a5daaf0aa58288',
  'pptx e4c4c589fdf0c27243b1bb312dc8039eafbcbf29ebbbf26d1f45d2368463b8d8 xlsx 8f7577ba390af524c01cebc81061099349ab32e6dd94b460fc9bd29396c744cb',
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
