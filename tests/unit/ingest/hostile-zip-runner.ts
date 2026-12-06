// Child process of reader-limits.test.ts (W-65c): runs every hostile zip through the sheet pre-check, SheetJS's names-only
// pass and full parse on the whole file, and the readers with a recording SheetJS. One JSON line per case, preceded by a
// "START" line, so the parent can kill this process when a case runs longer than its timer.

import { hostileCases } from './hostile-zips.ts';
import { sheetCountBeforeParse } from '../../../app/src/ingest/sheet-count.ts';
import { readClientSheets } from '../../../app/src/ingest/client-workbook.ts';
import { readWorkbook } from '../../../app/src/ingest/workbook.ts';
import { loadMonitor } from '../../../app/src/ingest/load-monitor.ts';
import { BASE_FILE_LIMITS } from '../../../app/src/ingest/load-base.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

const xlsx = loadSheetJS();
// Declared sizes of 4 GB make SheetJS itself allocate them on the full parse (out of memory on the base too, V-67 F3):
// for those only the pre-check runs.
const PRE_ONLY = ['usize-4GB-both'];
const count = (f: () => { SheetNames?: unknown }): number | 'throws' => {
  try { const w = f(); return Array.isArray(w.SheetNames) ? w.SheetNames.length : 'throws'; } catch { return 'throws'; }
};
const only = process.argv[2];
for (const [id, b] of hostileCases()) {
  if (only && !id.includes(only)) continue;
  process.stdout.write('START ' + id + '\n');
  const pre = sheetCountBeforeParse(xlsx, b);
  const out: Record<string, unknown> = { id, pre };
  if (!PRE_ONLY.some((k) => id.includes(k))) {
    out.whole = count(() => xlsx.read(b, { type: 'array', bookSheets: true }));
    out.full = count(() => xlsx.read(b, { type: 'array' }));
    const calls: Record<string, string[]> = {};
    const same: Record<string, boolean> = {};
    const outcome = (f: () => unknown): string => { try { return JSON.stringify(f()); } catch (e) { return 'threw ' + JSON.stringify([(e as { reason?: string }).reason, (e as Error).message]); } };
    for (const [name, run] of Object.entries({
      base: (x: typeof xlsx) => readWorkbook(x, b, BASE_FILE_LIMITS),
      client: (x: typeof xlsx) => readClientSheets(b, x),
      monitor: (x: typeof xlsx) => loadMonitor('sif', b, 'x.xlsx', x),
    })) {
      const c: string[] = [];
      const got = outcome(() => run({ ...xlsx, read(d: Uint8Array, o: Record<string, unknown>) { c.push(o.bookSheets ? 'names' : 'full'); return xlsx.read(d, o); } }));
      // today's path: the same reader when the pre-check can tell nothing (its names pass refused)
      const today = outcome(() => run({ ...xlsx, read(d: Uint8Array, o: Record<string, unknown>) { if (o.bookSheets) throw new Error('no names pass'); return xlsx.read(d, o); } }));
      calls[name] = c;
      same[name] = got === today;
    }
    out.calls = calls;
    out.same = same;
  }
  process.stdout.write(JSON.stringify(out) + '\n');
}
process.stdout.write('END\n');
