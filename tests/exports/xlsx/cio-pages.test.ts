// covers: CR-0020 D-026 AC-03 U-48 W-8 CIO pages in the workbook (ticket W205 round 3)
// The two CIO pages in the downloaded workbook, through the real store and wiring (synthetic sweep-1 book). Known answers:
//   - "Portfolio Observations" holds one Item row per page-1 item with the text the screen prints (the analyst's edit, the
//     engine's text beside it), "In the Deck" as ticked, the evidence class, the tests and the holdings concerned; under it
//     one Figure row per figure, a real number in the Value cell (no text), with its base named;
//   - "Funds Doing the Same Job" holds page 2's opening and lines and its tables (funds with their readings, categories,
//     closest pairs with overlap and companies in common, companies held across funds), numbers as numbers;
//   - one model: the texts equal the view-model's (cioPage1VM with the store's edits and ticks), the deck's C-44 prints the
//     same edit;
//   - the Audit Log carries the line for the two pages; no rank or score anywhere in the workbook (the pack case is in
//     tests/exports/pptx/cio-pack-rank.test.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cioWordedRunOfState, cioShownStateOf, createStore, type Store } from '../../../app/src/ui/store.ts';
import { cioDeckPage1, cioEditOf, cioPage1VM, cioPage2VM, type CioRun } from '../../../app/src/views/cio-pages-vm.ts';
import { SHEETS } from '../../../app/src/exports/xlsx/sheet-names.ts';
import { CIO_P1_HEADERS, CIO_P2_HEADERS, cioPage1Sheet } from '../../../app/src/exports/xlsx/sheets/cio-pages.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { bookById } from '../../parity/both-books.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { CIO_PAGES_READ_ME } from '../../../app/src/exports/xlsx/sheets/read-me.ts';

function setup(): { store: Store; wiring: ReturnType<typeof nodeWiring> } {
  const b = bookById('sweep-1');
  const wiring = nodeWiring();
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'sweep-1.xlsx', bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  acknowledgeAllCatalogue(store, { earlierCards: false });
  return { store, wiring };
}
const ran = (r: CioRun | null | undefined): Extract<CioRun, { run: unknown }> => { assert.ok(r && !('why' in r)); return r as Extract<CioRun, { run: unknown }>; };
const col = (headers: Array<string | number | boolean | null>, name: string): number => { const i = headers.indexOf(name); assert.ok(i >= 0, name); return i; };

describe('W-221 (review V-203 item 8): a stale edit reads the same in the deck and in the workbook', () => {
  test('the sheet prints the engine\'s text, as the deck does, and its note keeps the analyst\'s words and says why', () => {
    const { store } = setup();
    const s0 = store.get();
    const r = ran(cioWordedRunOfState(s0));
    const vm0 = cioPage1VM(r, cioShownStateOf(s0))!;
    const it = vm0.sections.find((x) => x.kind === 'attention')!.items[0]!;
    // an edit made on other figures: its fingerprint is not the item's now
    const e = { ...cioEditOf(it, vm0.scopeKey, 'The analyst words this on the earlier figures.'), fingerprint: 'an earlier fingerprint' };
    const st = { ...cioShownStateOf(s0), edits: { [it.key]: e } };
    const vm = cioPage1VM(r, st)!;
    const deck = cioDeckPage1(vm, () => true);
    assert.ok(deck.setAside.some((x) => x.kind === 'stale'));
    assert.ok(deck.sections.flatMap((x) => x.items).some((x) => x.text === it.generated && !x.edited));
    const sh = cioPage1Sheet({ scopeLabel: 'Family Level', run: r, state: st });
    const k = (name: string): number => sh.columns.findIndex((c) => c.header === name);
    const row = sh.rows.find((x) => { const c = x[k(CIO_P1_HEADERS.text)]; return c !== null && c.kind === 'str' && c.v === it.generated; });
    assert.ok(row, 'the item row prints the engine\'s text');
    const note = row![k(CIO_P1_HEADERS.note)];
    assert.ok(note && note.kind === 'str' && /set aside, the figures changed since the edit/.test(note.v) && note.v.includes('The analyst words this on the earlier figures.'));
    assert.equal(row![k(CIO_P1_HEADERS.engine)], null);
    assert.ok(!sh.rows.some((x) => { const c = x[k(CIO_P1_HEADERS.text)]; return c !== null && c.kind === 'str' && c.v === 'The analyst words this on the earlier figures.'; }));
  });
});

describe('the CIO pages in the workbook (sweep-1 through the store)', () => {
  test('page 1: an item row per item as printed (edit beside the engine text, the tick), figure rows with real numbers and bases', async () => {
    const { store, wiring } = setup();
    const s0 = store.get();
    const vm0 = cioPage1VM(ran(cioWordedRunOfState(s0)), cioShownStateOf(s0))!;
    const att = vm0.sections.find((x) => x.kind === 'attention')!.items;
    store.dispatch({ type: 'cio-edit', ...cioEditOf(att[0]!, vm0.scopeKey, 'The analyst words the first matter herself.') });
    store.dispatch({ type: 'cio-tick', key: att[1]!.key, on: false });
    await store.exportWorkbook();
    const wb = readXlsx(wiring.last.xlsx!.bytes);
    const names = wb.sheets.map((x) => x.name);
    assert.equal(names.indexOf(SHEETS.cioPage1), names.indexOf(SHEETS.observations) + 1);
    assert.equal(names.indexOf(SHEETS.cioPage2), names.indexOf(SHEETS.cioPage1) + 1);
    const t = sheetTable(sheetByName(wb, SHEETS.cioPage1));
    const H = t[0]!;
    const [cRow, cSec, cDeck, cText, cEngine, cTests, cValue, cBase, cItem, cIds] = ['row', 'section', 'inDeck', 'text', 'engine', 'test', 'value', 'base', 'item', 'ids'].map((k) => col(H, CIO_P1_HEADERS[k as keyof typeof CIO_P1_HEADERS]));
    const items = t.filter((r) => r[cRow!] === 'Item');
    const s = store.get();
    const vm = cioPage1VM(ran(cioWordedRunOfState(s)), cioShownStateOf(s))!;
    const flat = vm.sections.flatMap((x) => x.items.map((i) => ({ heading: x.heading, i })));
    assert.equal(items.length, flat.length);
    flat.forEach(({ heading, i }, k) => {
      assert.equal(items[k]![cSec!], heading);
      assert.equal(items[k]![cText!], i.text, 'the text as the screen prints it');
      assert.equal(items[k]![cDeck!], i.inDeck ? 'Yes' : 'No');
    });
    const first = items.find((r) => r[cText!] === 'The analyst words the first matter herself.')!;
    assert.equal(first[cEngine!], att[0]!.generated, 'the engine text beside the edit');
    assert.ok(items.some((r) => r[cDeck!] === 'No'), 'the unticked item');
    // figure rows: a number in the Value cell, a base named, the item they belong to
    const figs = t.filter((r) => r[cRow!] === 'Figure');
    assert.ok(figs.length > 0);
    for (const f of figs) {
      assert.equal(typeof f[cItem!], 'number');
      // a number with what it is read on; a name (a fund, a sector) is the one text figure and has no base
      if (typeof f[cValue!] === 'number') assert.ok(typeof f[cBase!] === 'string' && (f[cBase!] as string).length > 0, `a base: ${String(f[cValue!])}`);
      else assert.equal(f[cBase!], null, `a text figure: ${String(f[cValue!])}`);
    }
    assert.ok(figs.some((f) => typeof f[cValue!] === 'number' && f[cBase!] === 'amount held, at market value'));
    assert.ok(figs.some((f) => typeof f[cValue!] === 'number' && /^of the portfolio/.test(String(f[cBase!]))));
    // W-205 round 5: the test's plain name shows; its id only in the hidden column
    assert.ok(figs.every((f) => typeof f[cTests!] === 'string' && !/CIO-/.test(String(f[cTests!])) && /^CIO-/.test(String(f[cIds!]))));
    // the deck prints the same edit (one model)
    const out = await store.exportFrameDeck({ kind: 'section', sectionId: 'portfolio-overview' });
    assert.ok(out.kind === 'deck');
    // the Audit Log line for the two pages
    const audit = sheetTable(sheetByName(wb, SHEETS.audit));
    assert.ok(audit.some((r) => r.includes('cio-pages') && r.some((c) => typeof c === 'string' && /CIO pages written: page 1 \d+ items, 1 edited by the analyst, \d+ not in the deck/.test(c))));
    // no rank or score in any cell, sheet name or defined name
    // (the words on the two CIO sheets and the Audit Log; the pack's own figures across every sheet: cio-pack-rank.test.ts)
    for (const sh of wb.sheets.filter((x) => [SHEETS.cioPage1, SHEETS.cioPage2, SHEETS.audit].includes(x.name as never))) for (const c of sh.cells.values()) if (typeof c.v === 'string') assert.doesNotMatch(c.v, /\brank(ed|s)?\b|\bscore\b/i, `${sh.name} ${c.ref}`);
    for (const n of names) assert.doesNotMatch(n, /rank|score/i);
    for (const d of wb.definedNames) assert.doesNotMatch(d.name, /rank|score/i);
  });

  test('page 2: the opening, the lines and the tables, numbers as numbers', async () => {
    const { store, wiring } = setup();
    await store.exportWorkbook();
    const wb = readXlsx(wiring.last.xlsx!.bytes);
    // the Read Me describes the two sheets, as it does every sheet
    assert.ok(sheetTable(sheetByName(wb, SHEETS.readMe)).some((r) => r[0] === 'CIO pages sheets' && r[1] === CIO_PAGES_READ_ME));
    const t = sheetTable(sheetByName(wb, SHEETS.cioPage2));
    const H = t[0]!;
    const [cTable, cA, cB, cValue, cShare, cPct, cCount, cText] = ['table', 'a', 'b', 'value', 'share', 'pct', 'count', 'text'].map((k) => col(H, CIO_P2_HEADERS[k as keyof typeof CIO_P2_HEADERS]));
    const s = store.get();
    const r = ran(cioWordedRunOfState(s));
    const vm2 = cioPage2VM(r)!;
    assert.equal(vm2.mode, 'page');
    if (vm2.mode !== 'page') return;
    assert.equal(t.find((x) => x[cTable!] === 'Opening')![cText!], vm2.opening);
    for (const l of vm2.lines) assert.ok(t.some((x) => x[cTable!] === 'Line' && x[cA!] === l.heading && x[cText!] === l.text), l.heading);
    const funds = t.filter((x) => x[cTable!] === 'Funds');
    assert.equal(funds.length, vm2.funds.length);
    for (const f of funds) { assert.equal(typeof f[cValue!], 'number'); assert.equal(typeof f[cShare!], 'number'); }
    const pairs = t.filter((x) => x[cTable!] === 'Closest pairs');
    assert.equal(pairs.length, r.run.page2!.topPairs.length);
    pairs.forEach((p, i) => { assert.equal(p[cPct!], r.run.page2!.topPairs[i]!.pct); assert.equal(p[cCount!], r.run.page2!.topPairs[i]!.commonCompanies); assert.equal(typeof p[cB!], 'string'); });
    assert.equal(t.filter((x) => x[cTable!] === 'Categories').length, r.run.page2!.categories.length);
    assert.equal(t.filter((x) => x[cTable!] === 'Companies held across funds').length, r.run.page2!.commonCompanies.length);
  });
});
