// covers: E-71 E-84 E-147 KI-054 PERF-06 PERF-07
// W-150 through the REAL store (base file, MF Monitors, rules, composer, deck): ONE deck states ONE figure per holding.
// Since W-108c the fund-quality findings (PERF-06 / PERF-07 on the Review Snapshot and the Observations slide) read a
// Direct-plan holding at its Direct figures; the Performance slide (C-22, the Regular-plans list) now prints that
// holding on its own row at the same figures, marked "d" (CLAUDE.md rule 3; D136 (3) and D137 (6), the Moderator's
// decisions under the owner's delegation of 10 Dec 2026, he can overturn them). Permanent cross-output test (ticket test
// 3; amendment 5 of the ticket check TC-25: not vacuous). Invented names; a reference-data scheme name only through
// a large-cap pair chosen by property (tests/helpers/direct-laggard.ts; TF.MF_NAME and its Direct twin in October 2026).
// Fixture monitors: Alpha Flexi Regular 4.40 / 6.60 / 7.70, Direct 4.00 / 6.00 / 7.00;
// Alpha Liquid Regular 1Y 6.90 against CRISIL Liquid Debt Index 7.00; the October pair adds a Direct Liquid row at 6.80.

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import * as TF from '../helpers/two-families.ts';
import * as MM from '../fixtures/make-monitors.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { directLaggard } from '../helpers/direct-laggard.ts';
import { DIRECT_HOLDING_MARKER } from '../../app/src/views/performance.ts';
import { C22_NAME_HEADER } from '../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { displayPct } from '../../app/src/views/format.ts';

const C1 = 'Vela Client One', C2 = 'Vela Client Two', ADV = 'Vela Adviser North';
type Opt = Record<string, unknown>;
const row = (name: string, asset: string, mv: number, o: Opt = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: C1, dist: ADV, ...o } as never);
const AF = 'Alpha Flexi Cap Fund-Reg(G)', AFD = 'Alpha Flexi Cap Fund(G)-Direct Plan';
const ALR = 'Alpha Liquid Fund-Reg(G)', ALD = 'Alpha Liquid Fund(G)-Direct Plan';
const af = (n: string, mv: number, o: Opt = {}) => row(n, 'Equity', mv, { amc: 'Vela South Mutual Fund', folio: 'M' + mv, cat: 'Flexi Cap Fund', ...o });
const liq = (n: string, mv: number, o: Opt = {}) => row(n, 'Debt', mv, { amc: 'Vela South Mutual Fund', folio: 'L' + mv, cat: 'Liquid Fund', ...o });
const lc = (n: string, mv: number, o: Opt = {}) => row(n, 'Equity', mv, { amc: 'Vela North Mutual Fund', folio: 'E' + mv, cat: 'Large Cap Fund', ...o });
// W8's pair, chosen by property from the committed data so that a finding quotes the Direct plan
// (tests/helpers/direct-laggard.ts): TF.MF_NAME and its Direct twin in October 2026.
const LAG = directLaggard();

type Mon = 'all' | 'none' | { reg: string; dir: string };
function monitorsOf(m: Mon): Array<{ kind: string; fileName: string; bytes: Uint8Array }> {
  if (m === 'none') return [];
  if (m === 'all') return TF.MONITORS();
  const r = MM.regularMonitor('X') as { names: string[]; sheets: Record<string, unknown[][]> };
  for (const n of r.names) for (const x of r.sheets[n]!) if (Array.isArray(x) && x[0] === 'As on X') x[0] = 'As on ' + m.reg;
  const d = MM.directMonitor(m.dir) as { names: string[]; sheets: Record<string, unknown[][]> };
  d.names.push('Liquid');
  d.sheets.Liquid = [['Home'], ['As on ' + m.dir], [null, 'Corpus', 'Risk Return', 'MCAP Allocation', 'Expense Ratio'], ['Absolute', 'CAGR'],
    ['Scheme Name', new Date(Date.UTC(2026, 8, 29, 18, 29, 50)), 'Latest NAV(Rs)', '1 Month', '1 Year', 'SINCE INCEPTION', 'YTM (%)', 'Average Maturity Years', 'Modified Duration Years', 'Ratio', 'Inception Date', 'in Rs.(Cr)'],
    [ALD, null, 1250, 0.56, 6.8, 7.15, 6.9, 0.12, 0.11, 0.1, '2013-01-01', 4000]];
  return [{ kind: 'mf-regular', fileName: 'reg.xlsx', bytes: TF.xlsxOf(r.names, r.sheets, true) }, { kind: 'mf-direct', fileName: 'dir.xlsx', bytes: TF.xlsxOf(d.names, d.sheets, true) }];
}

type Deck = { lines: string[]; c22: Map<string, Record<string, string>> };
async function deckOf(rows: readonly unknown[], mon: Mon = 'all') {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'direct-holding.xlsx', bytes: baseWith(rows as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  for (const m of monitorsOf(mon)) store.dispatch({ type: 'monitor-picked', kind: m.kind as never, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  await store.exportFrameDeck({ kind: 'full' });
  const d = saved.find((s) => s.kind === 'pptx')!;
  const inv = await slideInventory(d.bytes, loadPptxGenJS().JSZip as never);
  const lines: string[] = [];
  const c22 = new Map<string, Record<string, string>>();
  for (const s of inv.slides) {
    for (const y of s.shapes) if (y.kind !== 'table') lines.push(y.text.replace(/\s+/g, ' '));
    for (const t of s.tables) {
      const head = t.rows[0]?.cells.map((c) => c.text) ?? [];
      for (const r of t.rows) lines.push(r.cells.map((c) => c.text).join(' | ').replace(/\s+/g, ' '));
      if (head[0] !== C22_NAME_HEADER) continue;
      if (!head.includes('1Y')) continue; // W-187: the family deck holds every client's Holdings tables too
      for (const r of t.rows.slice(1)) c22.set(r.cells[0]!.text, Object.fromEntries(head.slice(1).map((k, i) => [k, r.cells[i + 1]!.text])));
    }
  }
  return { lines, c22, perf: store.get().performance! } satisfies Deck & { perf: unknown };
}

/** Every "<name> <tenor>: <x>%" a finding quotes for a Direct-plan holding, with the C-22 cell of that name's row. */
function quotesOf(D: Deck, names: readonly string[]): Array<{ name: string; tenor: string; quoted: string; c22: string | undefined }> {
  const out: Array<{ name: string; tenor: string; quoted: string; c22: string | undefined }> = [];
  for (const name of names) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const l of D.lines) for (const m of l.matchAll(new RegExp(`${esc} (1Y|3Y|5Y): (-?[0-9.]+%)`, 'g'))) {
      const r = D.c22.get(name + DIRECT_HOLDING_MARKER);
      out.push({ name, tenor: m[1]!, quoted: m[2]!, c22: r?.[m[1]!] });
    }
  }
  return out;
}
// W-115d1b re-pin (the Moderator's decision D150 (M1); ticket item B2): another test of the row is counted, so the lead opens with the count
const NO_COMPARE = 'Fund quality: 1 test could not be assessed: no fund could be compared with its benchmark on any reading.';
const txt = (x: { kind: string }) => { const d = displayPct(x as never); return d.text + (d.marker ?? ''); };

describe('W-150: one deck, one figure per Direct-plan holding (Review Snapshot / Observations against the Performance slide)', () => {
  let quoted = 0;
  test('the October pair with a Direct Liquid sheet: C-13 / C-07 "6.80%" equals C-22\'s marked row "6.80%"; the Regular row keeps 6.90%', async () => {
    const D = await deckOf([liq(ALD, 6e6), liq(ALR, 4e6, { client: C2 })], { reg: '2026-Nov-02', dir: '31-Oct-2026' });
    const q = quotesOf(D, [ALD]);
    assert.ok(q.length >= 1, 'a finding quotes the Direct holding');
    for (const x of q) assert.equal(x.c22, x.quoted, `${x.name} ${x.tenor}`);
    assert.equal(D.c22.get(ALD + DIRECT_HOLDING_MARKER)?.['1Y'], '6.80%');
    assert.equal(D.c22.get(ALR)?.['1Y'], '6.90%');
    assert.ok(!D.c22.has(ALD), 'no unmarked row of the Direct name');
    quoted += q.length;
  });

  test('embedded data only (W8): the Direct twin\'s quoted figures equal its C-22 cells', async () => {
    const D = await deckOf([lc(LAG.regular, 1e7), lc(LAG.direct, 3e7, { client: C2 })], 'none');
    const q = quotesOf(D, [LAG.direct]);
    assert.ok(q.length >= 1, 'a finding quotes the Direct holding');
    for (const x of q) assert.equal(x.c22, x.quoted, `${x.tenor}`);
    quoted += q.length;
  });

  test('W1 (only the Direct plan): C-22\'s 3Y / 5Y text equals E-147\'s, 6.00% / 7.00%', async () => {
    const D = await deckOf([af(AFD, 3e7)]);
    const e = D.perf.weighted!.find((x) => x.scope === 'family')!;
    const r = D.c22.get(AFD + DIRECT_HOLDING_MARKER)!;
    assert.deepEqual([r['3Y'], r['5Y']], [txt(e.byTenor['3y'].figure!.value), txt(e.byTenor['5y'].figure!.value)]);
    assert.deepEqual([r['3Y'], r['5Y']], ['6.00%', '7.00%']);
    for (const x of quotesOf(D, [AFD])) { assert.equal(x.c22, x.quoted); quoted += 1; }
  });

  test('both plans, two clients (W3): two rows, the Regular 4.40 / 6.60 / 7.70 and the marked Direct 4.00 / 6.00 / 7.00', async () => {
    const D = await deckOf([af(AF, 1e7), af(AFD, 3e7, { client: C2 })]);
    assert.deepEqual([D.c22.get(AF)?.['1Y'], D.c22.get(AF)?.['3Y'], D.c22.get(AF)?.['5Y']], ['4.40%', '6.60%', '7.70%']);
    assert.deepEqual([D.c22.get(AFD + DIRECT_HOLDING_MARKER)?.['1Y'], D.c22.get(AFD + DIRECT_HOLDING_MARKER)?.['3Y']], ['4.00%', '6.00%']);
    for (const x of quotesOf(D, [AFD])) { assert.equal(x.c22, x.quoted); quoted += 1; }
  });

  test('a Direct holding with no Direct record (W5b): C-07 "could not be assessed" beside a blank row, never 6.90% under the Direct name', async () => {
    const D = await deckOf([liq(ALD, 6e6)]);
    assert.ok(D.lines.some((t) => t.startsWith(NO_COMPARE)));
    const r = D.c22.get(ALD)!;
    assert.ok(Object.values(r).every((c) => c === '—'), JSON.stringify(r));
    assert.ok(D.lines.some((t) => t.includes(`1 fund has no Direct plan in the Direct data, so the row is blank: ${ALD}.`)));
    // no deck says no fund could be compared while C-22 prints a fund figure
    const printed = [...D.c22.entries()].filter(([, cells]) => Object.values(cells).some((c) => /%$/.test(c)));
    assert.deepEqual(printed.filter(([k]) => k === ALD || k === ALD + DIRECT_HOLDING_MARKER), []);
  });

  test('the loop is not vacuous: Direct-plan figures were quoted and compared', () => {
    assert.ok(quoted >= 3, `quoted ${quoted}`);
  });
});
