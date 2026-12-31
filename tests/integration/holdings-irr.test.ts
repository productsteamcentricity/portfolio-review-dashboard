// covers: E-25 E-80 U-23 KI-048 KI-100 KI-535 M3
// The store with an accepted IRR file (MOD-05's review N2): section 5's holdings view and the downloaded workbook's
// client sheets take their rows of several holdings from the same pooled flows (CR-0028: state.irr.returns.holdingFlows),
// so the screen and the file agree (the cross-output rule). Without the IRR file both are blank with the reason. Base book syn-standard, transactions file irr-standard (tests/fixtures/make-irr-files.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../app/src/ui/store.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { AS_ON_30_SEP_2026, fixtureById, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { irrFixtures } from '../fixtures/make-irr-files.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';

const base = fixtureById('syn-standard');
const irrBytes = irrFixtures().find((f) => f.id === 'irr-standard')!.bytes;

describe('section 5 and the client sheets with an accepted IRR file', () => {
  const w = nodeWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const equityRow = async () => {
    acknowledgeAllCatalogue(store); // M13 (W-51): the catalogue's gate joins the export gate
    await store.exportWorkbook();
    const t = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), 'Sample Client A'));
    const head = t[0]!;
    const eq = t.find((r) => r[0] === 'Asset class' && r[1] === 'Equity')!;
    return { xirr: eq[head.indexOf('XIRR (%)')], status: eq[head.indexOf('XIRR Status')], basis: eq[head.indexOf('XIRR Basis')], notes: t.filter((r) => r[0] === 'Note').map((r) => r[1]) };
  };

  test('without the IRR file: the row of several holdings is the base file\'s average on screen and in the sheet (CR-0085)', async () => {
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: base.bytes });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    for (const h of store.get().review!.issues.filter((i) => i.severity === 'High' && i.status === 'open')) store.dispatch({ type: 'acknowledge', resultId: h.id });
    assert.equal(store.get().review!.gate.canExport, true);
    const row = await equityRow();
    assert.equal(row.basis, 'Average by market value');
    assert.ok(Math.abs((row.xirr as number) - (0.625 * 14.25 + 0.452 * 11.8) / 1.077) < 1e-9, String(row.xirr));
    assert.equal(row.status, null);
    assert.ok(row.notes.some((n) => /^Total rows: .*weighted by market value/.test(String(n))), JSON.stringify(row.notes));
  });

  test('with it, at 58% cover: the average with the holding\'s own transactions in it, and one reason, on screen and in the sheet', async () => {
    store.dispatch({ type: 'irr-picked', fileName: 'irr-standard.xlsx', bytes: irrBytes });
    store.dispatch({ type: 'irr-accept' });
    const s = store.get();
    assert.ok(s.irr.returns !== null);
    const screen = buildHoldingsVM(s.review!, { returns: s.irr.returns }).clients[0]!;
    const row = await equityRow();
    assert.equal(row.basis, 'Average by market value');
    assert.ok(Math.abs((row.xirr as number) - 9.457461) < 1e-6, String(row.xirr));
    assert.equal(screen.rows.find((r) => r.level === 'asset' && r.name === 'Equity')!.cells.xirr.text, '9.46%');
    assert.match(screen.notes[1]!, /hold 58% of its value, under 90%/);
    assert.deepEqual(screen.byCategory.notes.slice(-1), ["* From the IRR file's transactions for this client: every category but Equity / Flexi Cap Fund."]);
    assert.deepEqual(row.notes.slice(1), [...new Set([...screen.notes, ...screen.byCategory.notes])].map((n) => n.replace(/^\* /, '')), 'the sheet carries the screen\'s notes after its caption');
    assert.equal(row.notes[0], screen.caption);
  });
});
