// covers: U-54 AC-19 E-75 KI-008
// Hostile strings (U-54, "Escaping") end to end: one synthetic family whose holding, client and adviser (the Distributor Name
// column) names carry formula starts, markup, quotes, a 300-character name, a name of spaces only, a right-to-left mark and an
// emoji, a newline and a tab, with a family label and a client label typed by the analyst; through the real store to the
// screen's view-models, the full deck of the picker (client scope, so the holdings slide is drawn), section 2's slide and the
// workbook (tests/helpers/full-review.ts). Every Office part is parsed as XML (tests/helpers/xlsx-read.ts parseXml, which
// throws on a malformed document); nothing is opened by Excel or PowerPoint.
//
// The documents' words, docs/new-build/05-feature-parity-matrix.md:
//   "| U-54 | Escaping | Preact plus invariant | `integration/hostile-strings.test.ts` | correction (KI-008) | not started |"
// The project's rule for a text cell (app/src/exports/xlsx/spec.ts CellSpec, writer.ts line 22 QUOTE_PREFIX_RE): "A string is
// always written as an inline string, never as a formula; one that starts with = + - @, a tab or a carriage return also gets
// quotePrefix, so Excel keeps it as text when the cell is edited." This test asserts that exact rule on every string cell.
// Synthetic names only (every one carries "EXT"); nothing is pinned of a generated sentence.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { walk } from '../helpers/two-families.ts';
import { parseXml, readXlsx } from '../helpers/xlsx-read.ts';
import { unzip, partText } from '../helpers/unzip.ts';
import { checkLabel, fileSlug } from '../../app/src/views/labels.ts';
import { baseWith, badSeen, runFamily, seenOf } from '../helpers/full-review.ts';

/** writer.ts line 22: the starts that get quotePrefix. */
const QUOTE_PREFIX = /^[=+\-@\t\r]/;
const LONG_CLIENT = `EXT ${'L'.repeat(296)}`;
const LONG_NAME = `EXT Long ${'N'.repeat(291)}`;
const RTL_EMOJI = 'EXT ‏ RTL ‮ Fund \u{1F600}';
const NEWLINE_TAB = 'EXT Line\nBreak\tTab Fund';
const FORMULA_CLIENT = '=EXT Client Formula';
const MARKUP_CLIENT = '<EXT & "Client"> O\'Brien';
/** A label with a tab or a line break is refused by the store (views/labels.ts checkLabel, CONTROL_RE): the typed label has the
 * path and reserved characters only, and the refused one is checked on its own (last test). */
const FAMILY_LABEL = '=EXT/Family\\..:*?"<>|';
const REFUSED_LABEL = 'EXT Family\nTwo\tTab';
const CLIENT_LABEL = '@EXT Label';

const h = (name: string, client: string, dist: string, mv: number): BookRow =>
  bookRow({ name, client, dist, asset: 'Equity', mv, invested: Math.round(mv * 0.8), folio: `EXT-${mv}` });
const BOOK: BookRow[] = [
  h('=SUM(1,2) EXT Fund', FORMULA_CLIENT, '@EXT Adviser', 1100000),
  h('+EXT Plus Fund', FORMULA_CLIENT, '+EXT Adviser', 1200000),
  h('-EXT Minus Fund', FORMULA_CLIENT, '-EXT Adviser', 1300000),
  h('@EXT At Fund', FORMULA_CLIENT, '=EXT Adviser', 1400000),
  h('<script>EXT</script> & Co Fund', MARKUP_CLIENT, 'EXT <Adviser> & Sons', 1500000),
  h('EXT "Quoted" Fund\'s', MARKUP_CLIENT, 'EXT Adviser\'s "Desk"', 1600000),
  h(LONG_NAME, LONG_CLIENT, 'EXT Adviser', 1700000),
  h('     ', LONG_CLIENT, 'EXT Adviser', 1800000),
  h(RTL_EMOJI, '   ', 'EXT Adviser \u{1F600}', 1900000),
  h(NEWLINE_TAB, FORMULA_CLIENT, 'EXT\tAdviser\nTwo', 2000000),
];
/** The non-blank names of the file, as each must reach the reader. */
const HOSTILE = [FORMULA_CLIENT, MARKUP_CLIENT, LONG_CLIENT, '=SUM(1,2) EXT Fund', '+EXT Plus Fund', '-EXT Minus Fund', '@EXT At Fund',
  '<script>EXT</script> & Co Fund', 'EXT "Quoted" Fund\'s', LONG_NAME, '@EXT Adviser', '+EXT Adviser', '-EXT Adviser', '=EXT Adviser', 'EXT <Adviser> & Sons'];

describe('U-54 hostile strings through the whole review', () => {
  const run = runFamily({
    baseName: 'ext-hostile.xlsx', base: baseWith(BOOK), familyLabel: FAMILY_LABEL,
    clientLabels: { [MARKUP_CLIENT]: CLIENT_LABEL }, scopeClient: FORMULA_CLIENT, workbookAtFamily: true, // W-118b2: the workbook of every name is the family's
  });

  test('no exception anywhere: the review, the full deck, section 2\'s slide and the workbook are made', async () => {
    const r = await run;
    assert.equal(r.state.upload.stage, 'review');
    assert.equal(r.state.vm!.meta.familyLabel, FAMILY_LABEL);
    assert.ok(r.fullInv.slides.length > 0 && r.slideInv.slides.length > 0);
  });

  test('the workbook writes no formula from a name: every string cell is an inline string, quotePrefix exactly when it starts with = + - @, tab or return', async () => {
    const r = await run;
    const wb = readXlsx(r.files.book.bytes);
    let strings = 0;
    let quoted = 0;
    const seen = new Set<string>();
    for (const s of wb.sheets) {
      for (const c of s.cells.values()) {
        if (c.f !== null) {
          assert.ok(!/EXT|SUM\(1,2\)|script/.test(c.f), `${s.name}!${c.ref}: a formula carries a name: ${c.f}`);
          continue;
        }
        if (typeof c.v !== 'string') continue;
        strings += 1;
        assert.equal(c.t, 'inlineStr', `${s.name}!${c.ref} is an inline string`);
        const starts = QUOTE_PREFIX.test(c.v);
        assert.equal(wb.styles!.xfs[c.s]!.quotePrefix, starts, `${s.name}!${c.ref} quotePrefix ${starts}: ${JSON.stringify(c.v.slice(0, 60))}`);
        if (starts) quoted += 1;
        for (const t of HOSTILE) if (c.v === t) seen.add(t);
      }
    }
    assert.ok(strings > 100 && quoted >= 8, `${strings} string cells, ${quoted} with quotePrefix`);
    assert.deepEqual(HOSTILE.filter((t) => !seen.has(t)), [], 'every hostile name is a cell of its own, as text');
    // the family label and the client label typed by the analyst are text cells too
    assert.ok(r.book.cells.some((c) => c.v === FAMILY_LABEL), 'the family label is a cell');
    assert.ok(r.book.cells.some((c) => c.v === CLIENT_LABEL), 'the client label is a cell');
  });

  test('the decks\' chart workbooks hold no formula with a name; every slide shows the names as text', async () => {
    const r = await run;
    for (const d of [r.full, r.slide]) for (const [n, b] of Object.entries(d.embedded)) for (const [p, t] of Object.entries(b.parts)) {
      for (const m of t.matchAll(/<f[ >][^<]*<\/f>/g)) assert.ok(!/EXT/.test(m[0]), `${n} ${p}: ${m[0]}`);
    }
    const tableText = r.fullInv.slides.flatMap((s) => s.tables.flatMap((t) => t.rows.flatMap((x) => x.cells.map((c) => c.text))));
    for (const t of ['=SUM(1,2) EXT Fund', '+EXT Plus Fund', '-EXT Minus Fund', '@EXT At Fund']) assert.ok(tableText.includes(t), `the holdings slide shows ${t}`);
  });

  test('every part of the full deck, the slide, their chart workbooks and the workbook is well-formed XML', async () => {
    const r = await run;
    let parts = 0;
    for (const bytes of [r.files.full.bytes, r.files.slide.bytes, r.files.book.bytes]) {
      const z = unzip(bytes);
      for (const n of z.files.keys()) {
        if (/\.(xml|rels)$/i.test(n)) { assert.doesNotThrow(() => parseXml(partText(z, n)), n); parts += 1; }
        if (/\.xlsx$/i.test(n)) {
          const e = unzip(z.files.get(n)!);
          for (const m of e.files.keys()) if (/\.(xml|rels)$/i.test(m)) { assert.doesNotThrow(() => parseXml(partText(e, m)), `${n}>${m}`); parts += 1; }
        }
      }
    }
    assert.ok(parts > 50, `${parts} parts parsed`);
    for (const t of Object.values(r.full.parts).concat(Object.values(r.book.parts))) assert.ok(!t.includes('<script>'), 'no markup unescaped');
  });

  test('the screen\'s view-models carry each name as text, unescaped; nothing forbidden is seen', async () => {
    const r = await run;
    const texts = new Set(walk(r.screen).map((e) => e.text));
    for (const t of HOSTILE) assert.ok(texts.has(t), `the screen holds ${JSON.stringify(t.slice(0, 40))} as text`);
    assert.ok(![...texts].some((t) => /&lt;|&amp;|&quot;|&#/.test(t)), 'no name is escaped in a view-model (the page escapes when it renders)');
    assert.deepEqual(badSeen(seenOf(r)), [], 'no forbidden text'); // W-106 (KI-436): the Audit Log prints no "null" key
  });

  test('the names with a right-to-left mark, an emoji, a newline and a tab, and the blank names: today\'s reading', async () => {
    const r = await run;
    const names = r.state.review!.holdings.map((x) => x.instrumentName);
    const clients = r.state.review!.clients.map((x) => x.label);
    // what the reader of the base file keeps of each (asserted as it is today)
    assert.ok(names.includes(RTL_EMOJI), 'the right-to-left mark and the emoji are kept');
    assert.ok(names.some((n) => n.startsWith('EXT Line') && n.endsWith('Tab Fund')), 'the newline and tab name is a holding');
    assert.ok(!names.some((n) => n.trim() === ''), 'no holding is named with spaces only');
    assert.ok(!clients.some((c) => c.trim() === ''), 'no client is named with spaces only');
    assert.ok(clients.includes(LONG_CLIENT), 'the 300-character client name is kept whole');
    assert.ok(names.includes(LONG_NAME), 'the 300-character holding name is kept whole');
    // The holding named with spaces only is a row without an Instrument Name: skipped, listed with its row and reason, in no
    // total. By hand (rupees): 11 + 12 + 13 + 14 + 15 + 16 + 17 + 19 + 20 = 137 lakh = 1.37 Cr (its 18 lakh left out: 1.55 Cr
    // would be wrong). The client named with spaces only is a holding "without a client".
    const rep = r.screen['s1ImportReport'] as { skipped: Array<{ reason: string; rows: number[]; withAmount: number }> };
    assert.deepEqual(rep.skipped.map((s) => [s.reason, s.rows, s.withAmount]), [['no-instrument-name', [9], 1]]);
    const t = r.state.review!.totals;
    assert.ok(t.cmv.kind === 'value' && Math.abs(t.cmv.v - 1.37) < 1e-9, `total CMV ${JSON.stringify(t.cmv)}`);
    assert.deepEqual([t.counts.included, t.counts.excluded, t.counts.withoutClient, t.counts.clients], [9, 0, 1, 3]);
  });

  test('the download file names carry no path separator, reserved character or control character', async () => {
    const r = await run;
    for (const f of [r.files.full, r.files.slide, r.files.book]) {
      assert.ok(!/[/\\:*?"<>|]/.test(f.fileName), `reserved character in ${JSON.stringify(f.fileName)}`);
      assert.ok(!/[\u0000-\u001f\u007f]/.test(f.fileName), `control character in ${JSON.stringify(f.fileName)}`);
      assert.ok(f.fileName.length > 0 && f.fileName.length <= 255, f.fileName);
      assert.ok(f.fileName.startsWith(`${fileSlug(FAMILY_LABEL)}_`), f.fileName);
    }
    assert.equal(fileSlug(FAMILY_LABEL), 'EXT_Family');
    // a label with a line break or a tab is refused with its reason; the family label stays as it was
    const refused = checkLabel(REFUSED_LABEL);
    assert.equal(refused.ok, false);
    assert.ok(!refused.ok && /tab|line break/.test(refused.reason));
  });
});
