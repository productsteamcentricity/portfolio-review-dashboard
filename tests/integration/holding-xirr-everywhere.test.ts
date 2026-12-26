// covers: KI-100 E-25 E-80 E-61
// W-186, D213 (2) and (4): one place decides each holding's XIRR and BMXIRR; every output
// reads it; the order of loading never matters
// Base book syn-standard, transactions file irr-standard (tests/fixtures/make-irr-files.ts). Client A's Bluechip fund
// has the base file's 14.25% and 12.50%; its transactions (-10,000 on 1 Apr 2023, -5,000 on 1 Apr 2024, +17,000 on
// 31 Mar 2025) give 7.76% (checked here by an independent bisection), its benchmark flows 5.87%. With the file accepted
// the same 7.76% is on the screen (section 5), on C-21 and on C-24 of a client deck, on the client's sheet of the
// workbook, in the AI Analyst's input and in the drafted rationale; Holdings (as loaded) keeps 14.25. Removing the file,
// accepting it again and picking a new base file each give the figures that order of loading should give.

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../app/src/ui/store.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { aiaInputOf } from '../../app/src/engine/ai-analyst/inputs.ts';
import { draftRationale } from '../../app/src/views/rebalancing-after.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { AS_ON_30_SEP_2026, fixtureById, nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { irrFixtures } from '../fixtures/make-irr-files.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';

const lib = loadPptxGenJS();
const BLUE = 'Sample Bluechip Fund - Regular Plan - Growth';
const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;
/** An independent XIRR (bisection on the NPV, actual/365), percent. */
function bisect(flows: Array<[number, number]>): number {
  const t0 = flows[0]![0];
  const npv = (r: number): number => flows.reduce((s, [d, a]) => s + a / Math.pow(1 + r, (d - t0) / 365), 0);
  let lo = -0.99, hi = 10;
  const neg = npv(lo) < 0;
  for (let i = 0; i < 400 && hi - lo > 1e-13; i++) { const mid = (lo + hi) / 2; if ((npv(mid) < 0) === neg) lo = mid; else hi = mid; }
  return ((lo + hi) / 2) * 100;
}
const FUND = bisect([[day(2023, 4, 1), -10000], [day(2024, 4, 1), -5000], [day(2025, 3, 31), 17000]]);

describe('one holding\'s XIRR on every output (W-186, D213)', () => {
  const w = nodeWiring() as NodeWiring;
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const irrBytes = irrFixtures().find((f) => f.id === 'irr-standard')!.bytes;
  const blue = () => store.get().review!.holdings.find((h) => h.instrumentName === BLUE)!;
  const val = (v: { kind: string; v?: number }): number | null => (v.kind === 'value' ? v.v! : null);
  const accept = (): void => { store.dispatch({ type: 'irr-picked', fileName: 'irr-standard.xlsx', bytes: irrBytes }); store.dispatch({ type: 'irr-accept' }); };

  test('the base file alone: the base file\'s 14.25% and 12.50%', () => {
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    assert.equal(val(blue().xirr), 14.25);
    assert.equal(val(blue().bmXirr), 12.5);
    assert.equal(blue().returnsAsLoaded, undefined);
  });

  test('with the IRR file: 7.76% on the screen, C-21, C-24, the client sheet, the AI Analyst and the rationale; 14.25 as loaded', async () => {
    accept();
    acknowledgeAllCatalogue(store);
    const s = store.get();
    assert.ok(Math.abs(val(blue().xirr)! - FUND) < 1e-6, `${val(blue().xirr)} against ${FUND}`);
    assert.equal(FUND.toFixed(2), '7.76');
    assert.equal(val(blue().bmXirr)!.toFixed(2), '5.87');
    // section 5
    const screen = buildHoldingsVM(s.review!, { returns: s.irr.returns }).clients.flatMap((c) => c.rows).find((r) => r.name === BLUE)!;
    assert.equal(screen.cells.xirr.text, '7.76%');
    assert.equal(screen.cells.bmXirr.text, '5.87%');
    // the AI Analyst reads the review's holdings
    const aia = aiaInputOf(s.review!, null, null, false);
    assert.ok(Math.abs(aia.holdings.find((h) => h.name === BLUE)!.xirrFrac! * 100 - FUND) < 1e-6);
    assert.equal(aia.xirrFromIrr, true);
    // the drafted rationale of the rebalancing plan (C-27 and C-28's plan; C-28 itself prints no XIRR column)
    const rationale = draftRationale([blue()], s.review!, s.performance);
    assert.match(rationale, /XIRR of 7\.76% against benchmark XIRR of 5\.87%/);
    // the workbook: the client sheet takes it, Holdings (as loaded) keeps the file's figure
    await store.exportWorkbook();
    const wb = readXlsx(w.last.xlsx!.bytes);
    const sheet = sheetTable(sheetByName(wb, 'Sample Client A'));
    const head = sheet[0]!;
    const row = sheet.find((r) => r[0] === 'Holding' && r[1] === BLUE)!;
    assert.ok(Math.abs((row[head.indexOf('XIRR (%)')] as number) - FUND) < 1e-6);
    assert.equal(row[head.indexOf('XIRR Basis')], 'IRR file');
    const loaded = sheetTable(sheetByName(wb, 'Holdings (as loaded)'));
    const lrow = loaded.find((r) => r[0] === BLUE)!;
    assert.equal(lrow[loaded[0]!.indexOf('XIRR (%)')], 14.25);
    // a client deck: C-21 and C-24
    const key = store.get().irr.vm!.scopes.find((x) => x.pickerLabel === 'Client: Sample Client A')!.key;
    store.dispatch({ type: 'scope-picked', key });
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck' && out.slideIds.includes('C-21') && out.slideIds.includes('C-24'));
    const slides = (await slideInventory(w.last.pptx!.bytes, lib.JSZip)).slides;
    const rowsOf = (prefix: string) => slides.flatMap((x) => x.tables.filter((t) => t.name.startsWith(prefix)).flatMap((t) => t.rows));
    const c21 = rowsOf('C-21').find((r) => r.cells[0]!.text.startsWith('Sample Bluechip'))!;
    assert.ok(c21.cells.some((c) => c.text === '7.76%'), c21.cells.map((c) => c.text).join(' | '));
    assert.ok(!c21.cells.some((c) => c.text === '14.25%'));
    const c24 = rowsOf('C-24').find((r) => r.cells[0]!.text === BLUE)!;
    assert.equal(c24.cells[3]!.text, '7.76%');
    store.dispatch({ type: 'scope-picked', key: 'family' });
  });

  test('the IRR file removed: the base file\'s figures again; accepted again: the IRR file\'s; a new base file: its own', () => {
    store.dispatch({ type: 'irr-remove' });
    assert.equal(val(blue().xirr), 14.25);
    assert.equal(blue().returnsAsLoaded, undefined);
    accept();
    assert.ok(Math.abs(val(blue().xirr)! - FUND) < 1e-6);
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 + 1 }); // a recomputed review keeps the decision
    assert.ok(Math.abs(val(blue().xirr)! - FUND) < 1e-6);
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
    store.dispatch({ type: 'accept' });
    assert.equal(store.get().irr.loaded, null);
    assert.equal(val(blue().xirr), 14.25);
  });
});
