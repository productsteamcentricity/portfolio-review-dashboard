// covers: CR-0020 D257 D-026
// W-211: the four supporting CIO pages in the workbook (exports/xlsx/sheets/cio-stage2.ts), on sweep-1 through the store with
// the page's reference data served. Known answers: one sheet per page after the two CIO page sheets; an Item row per sentence
// as the screen prints it (the analyst's edit, the engine's text beside it, "No" when unticked), its figures as numbers; every
// column of every evidence table (not only the seven on screen) with a Header row carrying the units, a Bases row, numbers as
// numbers, a "not read" cell in words and the reason once, with its columns or rows (CR-0086); the chart's data as rows; the Audit Log line and the Read Me
// row; no rank or score in any cell. Synthetic books only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..', '..');
const FILES: Record<string, string> = { HYBRID_ROWS: 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json', RATING_MAP: 'data/owner/rating-map.json' };
const blockText = (id: string): string | null => {
  const n = id.replace(/^refdata-/, '');
  const p = path.join(REPO, FILES[n] ?? path.join('data', 'refdata', `${n}.json`));
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};
(globalThis as { document?: unknown }).document = { getElementById: (id: string) => { const t = blockText(id); return t === null ? null : { textContent: t }; } };
const { readBlock } = await import('../../../app/src/data/refdata.ts');
for (const n of ['MF_ER_TABLE', 'FUND_MGR', 'FUND_MGR_META', 'STOCK_RET', 'MF_RISK', 'MF_BENCHMARKS', 'MF_PERF', 'VINTAGE'] as const) assert.ok(readBlock(n));
const { performanceSourcesFrom } = await import('../../../app/src/data/performance-sources.ts');
assert.ok(performanceSourcesFrom().BENCH);
const { cioStage2OfState, cioStateOf, createStore } = await import('../../../app/src/ui/store.ts');
const { cioStage2PageVM, STAGE2_IDS } = await import('../../../app/src/views/cio-stage2-vm.ts');
const { cioEditOf } = await import('../../../app/src/views/cio-pages-vm.ts');
const { S2_SHEET } = await import('../../../app/src/exports/xlsx/sheets/cio-stage2.ts');
const { SHEETS } = await import('../../../app/src/exports/xlsx/sheet-names.ts');
const { nodeWiring } = await import('../../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../../helpers/sample-review.ts');
const { readXlsx, sheetByName, sheetTable } = await import('../../helpers/xlsx-read.ts');
const { bookById } = await import('../../parity/both-books.ts');

test('sweep-1: the four sheets, items as printed, every column as numbers, the reasons, the chart data, Audit Log and Read Me', async () => {
  const b = bookById('sweep-1');
  const wiring = nodeWiring();
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'sweep-1.xlsx', bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  const s2 = cioStage2OfState(store.get());
  assert.ok(s2 && !('why' in s2));
  const bundle = s2 as Exclude<typeof s2, null | undefined | { why: string }>;
  const vm0 = cioStage2PageVM(bundle, 'alternates', cioStateOf(store.get()));
  const it = vm0.sections.flatMap((x) => x.items)[0]!;
  store.dispatch({ type: 'cio-edit', ...cioEditOf(it, vm0.scopeKey, 'The analyst words this reading herself.') });
  store.dispatch({ type: 'cio-tick', key: it.key, on: false });
  await store.exportWorkbook();
  const wb = readXlsx(wiring.last.xlsx!.bytes);
  const names = wb.sheets.map((x) => x.name);
  const at = names.indexOf(SHEETS.cioPage2);
  assert.deepEqual(names.slice(at + 1, at + 5), STAGE2_IDS.map((p) => S2_SHEET[p]));
  for (const pid of STAGE2_IDS) {
    const vm = cioStage2PageVM(bundle, pid, cioStateOf(store.get()));
    const t = sheetTable(sheetByName(wb, S2_SHEET[pid]));
    const items = t.filter((r) => r[0] === 'Item');
    assert.deepEqual(items.map((r) => r[3]), vm.sections.flatMap((s) => s.items.map((i) => i.text)), `${pid}: the items as printed`);
    // CR-0052: no deck prints Fund Quality and Risk, whatever is ticked
    assert.deepEqual(items.map((r) => r[2]), vm.sections.flatMap((s) => s.items.map((i) => (i.inDeck && pid !== 'quality' ? 'Yes' : 'No'))), `${pid}: in the deck`);
    for (const r of t) for (const c of r) if (typeof c === 'string') assert.doesNotMatch(c, /\brank|\bscore/i);
    for (const full of vm.fullTables) {
      const ti = t.findIndex((r) => r[0] === 'Table' && r[3] === full.title);
      assert.ok(ti >= 0, `${full.id}: written`);
      const head = t[ti + 1]!; const bases = t[ti + 2]!;
      assert.equal(head[0], 'Header'); assert.equal(bases[0], 'Bases');
      full.columns.forEach((c, i) => assert.ok(String(head[7 + i]).startsWith(c.header), `${full.id}: ${c.header}`));
      const body = t.slice(ti + 3, ti + 3 + full.rows.length);
      full.rows.forEach((r, ri) => full.columns.forEach((c, ci) => {
        const cell = r.cells[c.key]; const got = body[ri]![7 + ci];
        if (cell && 'n' in cell) assert.equal(typeof got, 'number', `${full.id} ${c.key}: a number`);
        if (cell && 'gap' in cell) assert.equal(got, 'Not read');
      }));
      for (const rs of full.reasons ?? []) assert.ok(t.some((r) => r[0] === 'Reason' && String(r[3]).startsWith('Not read, ') && String(r[3]).endsWith(`: ${rs.text}`)));
    }
    for (const c of vm.chartData) assert.ok(t.some((r) => r[0] === 'Chart' && String(r[3]).startsWith(c.title)) && t.filter((r) => r[0] === 'Point').length > 0);
  }
  const alt = sheetTable(sheetByName(wb, S2_SHEET.alternates)).find((r) => r[0] === 'Item')!;
  assert.deepEqual([alt[2], alt[3], alt[4]], ['No', 'The analyst words this reading herself.', it.generated]);
  const audit = sheetTable(sheetByName(wb, SHEETS.audit));
  assert.ok(audit.some((r) => r.includes('cio-stage2') && r.some((c) => typeof c === 'string' && /^CIO supporting pages written: Fund quality and risk \d+ items, \d+ edited, no slide in the deck; Cost efficiency \d+ items, \d+ edited, \d+ not in the deck/.test(c))));
  const readMe = sheetTable(wb.sheets[0]!);
  const said = readMe.find((r) => r.includes('CIO supporting pages sheets'))!.join(' ');
  assert.ok(/slides C-47 to C-49/.test(said) && !/C-46/.test(said));
});
