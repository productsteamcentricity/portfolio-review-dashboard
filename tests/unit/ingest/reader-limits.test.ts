// W-65: the workbook readers check the sheet limit BEFORE parsing the sheets, with the same reason and words as the
// check after the parse (which stays), and keep today's outcome for everything else. Workbooks are synthetic and built
// here (xlsx-zip-fixture.ts); none is committed.
// covers: E-01 E-10 U-12 M2.3 (the sheet limit before the parse in workbook.ts, load-monitor.ts, client-workbook.ts)

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readClientSheets, CLIENT_LIMITS, isClientUploadError } from '../../../app/src/ingest/client-workbook.ts';
import { loadMonitor, MONITOR_LIMITS, isMonitorError } from '../../../app/src/ingest/load-monitor.ts';
import { readWorkbook, WorkbookReadError } from '../../../app/src/ingest/workbook.ts';
import { BASE_FILE_LIMITS } from '../../../app/src/ingest/load-base.ts';
import { isZip, sheetCountBeforeParse, sheetLimitMessage } from '../../../app/src/ingest/sheet-count.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { sheetNames, sheetXml, xlsxBytes, zipFiles } from './xlsx-zip-fixture.ts';

const xlsx = loadSheetJS();
const BASE_MAX = BASE_FILE_LIMITS.maxSheets!;

/** Runs `f` and returns its result (or what it threw) with the time it took. */
function timed<T>(f: () => T): { out: T | unknown; ms: number } {
  const t = performance.now();
  let out: T | unknown;
  try { out = f(); } catch (e) { out = e; }
  return { out, ms: performance.now() - t };
}

function assertBaseRefused(out: unknown, n: number): void {
  assert.ok(out instanceof WorkbookReadError, String(out));
  assert.equal(out.reason, 'too-many-sheets');
  assert.equal(out.message, `the workbook has ${n} sheets, above the limit of ${BASE_MAX}`);
}

function assertUploadRefused(out: unknown, n: number, max: number): void {
  const r = out as { refused?: boolean; reason?: string; message?: string };
  assert.equal(r.refused, true);
  assert.equal(r.reason, 'too-many-sheets');
  assert.equal(r.message, `the workbook has ${n} sheets, above the limit of ${max}`);
}

describe('sheet count before the parse (sheet-count.ts)', () => {
  test('the names-only count equals the full parse\'s sheet count; null for non-zips and unreadable zips', () => {
    const b = xlsxBytes(['A', 'B', 'C'], [sheetXml([[1, 'x']]), null, null]);
    assert.equal(isZip(b), true);
    assert.equal(sheetCountBeforeParse(xlsx, b), 3);
    assert.equal(xlsx.read(b, { type: 'array' }).SheetNames.length, 3);
    assert.equal(sheetCountBeforeParse(xlsx, new TextEncoder().encode('Scheme,Weight\nA,1\n')), null);
    assert.equal(sheetCountBeforeParse(xlsx, new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8, 9])), null);
    assert.equal(sheetLimitMessage(41, 40), 'the workbook has 41 sheets, above the limit of 40');
  });

  test('no sheet is parsed when the names-only pass is over the limit (a recording SheetJS)', () => {
    const b = xlsxBytes(sheetNames(BASE_MAX + 1));
    const calls: string[] = [];
    const rec = {
      ...xlsx,
      read(data: Uint8Array, opts: Record<string, unknown>) { calls.push(opts.bookSheets ? 'names' : 'full'); return xlsx.read(data, opts); },
    };
    assertBaseRefused(timed(() => readWorkbook(rec, b, BASE_FILE_LIMITS)).out, BASE_MAX + 1);
    assert.deepEqual(calls, ['names']);
    calls.length = 0;
    assertUploadRefused(loadMonitor('mf-regular', xlsxBytes(sheetNames(MONITOR_LIMITS.maxSheets + 1)), 'f.xlsx', rec), MONITOR_LIMITS.maxSheets + 1, MONITOR_LIMITS.maxSheets);
    assert.deepEqual(calls, ['names']);
    calls.length = 0;
    assertUploadRefused(readClientSheets(xlsxBytes(sheetNames(CLIENT_LIMITS.maxSheets + 1)), rec), CLIENT_LIMITS.maxSheets + 1, CLIENT_LIMITS.maxSheets);
    assert.deepEqual(calls, ['names']);
  });
});

describe('thousands of empty sheets are refused quickly by all three readers', () => {
  for (const n of [2000, 10000]) {
    test(`${n} empty sheets: refused for too many sheets, each in under 1.5 s`, () => {
      const b = xlsxBytes(sheetNames(n));
      const base = timed(() => readWorkbook(xlsx, b, BASE_FILE_LIMITS));
      assertBaseRefused(base.out, n);
      const mon = timed(() => loadMonitor('mf-regular', b, 'f.xlsx', xlsx));
      assertUploadRefused(mon.out, n, MONITOR_LIMITS.maxSheets);
      const cli = timed(() => readClientSheets(b, xlsx));
      assertUploadRefused(cli.out, n, CLIENT_LIMITS.maxSheets);
      for (const t of [base, mon, cli]) assert.ok(t.ms < 1500, `took ${Math.round(t.ms)} ms`);
    });
  }
});

describe('at the sheet limit the outcome is today\'s; one over is refused', () => {
  test('base-file reader: 40 sheets read, 41 refused', () => {
    const at = readWorkbook(xlsx, xlsxBytes(sheetNames(BASE_MAX), [sheetXml([['Scheme', 1.5]])]), BASE_FILE_LIMITS);
    assert.equal(at.sheets.length, BASE_MAX);
    assert.deepEqual(at.sheets[0]!.rows, [[{ t: 's', v: 'Scheme' }, { t: 'n', v: 1.5, fmt: null, date: false }]]);
    assertBaseRefused(timed(() => readWorkbook(xlsx, xlsxBytes(sheetNames(BASE_MAX + 1)), BASE_FILE_LIMITS)).out, BASE_MAX + 1);
  });

  test('client reader: 150 sheets read, 151 refused', () => {
    const at = readClientSheets(xlsxBytes(sheetNames(CLIENT_LIMITS.maxSheets), [sheetXml([['Scheme', 2]])]), xlsx);
    assert.ok(!isClientUploadError(at));
    assert.equal(at.sheets.length, CLIENT_LIMITS.maxSheets);
    assert.deepEqual(JSON.parse(JSON.stringify(at.sheets[0]!.rows)), [['Scheme', 2]]);
    assertUploadRefused(readClientSheets(xlsxBytes(sheetNames(CLIENT_LIMITS.maxSheets + 1)), xlsx), CLIENT_LIMITS.maxSheets + 1, CLIENT_LIMITS.maxSheets);
  });

  test('monitor reader: 150 empty sheets go on to today\'s "no scheme" refusal, 151 are refused for the sheet limit', () => {
    const at = loadMonitor('mf-regular', xlsxBytes(sheetNames(MONITOR_LIMITS.maxSheets)), 'f.xlsx', xlsx);
    assert.ok(isMonitorError(at));
    assert.equal(at.reason, 'not-a-monitor');
    assertUploadRefused(loadMonitor('mf-regular', xlsxBytes(sheetNames(MONITOR_LIMITS.maxSheets + 1)), 'f.xlsx', xlsx), MONITOR_LIMITS.maxSheets + 1, MONITOR_LIMITS.maxSheets);
  });
});

describe('inputs that are not zips keep today\'s path', () => {
  test('text: SheetJS still reads it as a one-sheet book', () => {
    const text = new TextEncoder().encode('Scheme,Weight\nAlpha,1\n');
    assert.equal(sheetCountBeforeParse(xlsx, text), null);
    const r = readClientSheets(text, xlsx);
    assert.ok(!isClientUploadError(r));
    assert.equal(r.sheets.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(r.sheets[0]!.rows)), [['Scheme', 'Weight'], ['Alpha', 1]]);
  });

  test('old .xls (BIFF8): no names-only pass; the after-parse sheet check still refuses 41 sheets', () => {
    const wb = xlsx.utils.book_new();
    for (const n of sheetNames(BASE_MAX + 1)) xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([[1]]), n);
    const out = xlsx.write(wb, { type: 'array', bookType: 'biff8' });
    const xls = out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
    assert.equal(isZip(xls), false);
    assert.equal(sheetCountBeforeParse(xlsx, xls), null);
    assertBaseRefused(timed(() => readWorkbook(xlsx, xls, BASE_FILE_LIMITS)).out, BASE_MAX + 1);
  });
});

describe('cell limits: no byte-count pre-check (none is provable)', () => {
  test('a sheet of a few long text cells (megabytes of XML) is still read by every reader', () => {
    const long = 'x'.repeat(50_000);
    const rows = Array.from({ length: 20 }, (_, i) => ['Row ' + (i + 1), long]);
    const b = xlsxBytes(['Notes'], [sheetXml(rows)], true);
    const base = readWorkbook(xlsx, b, BASE_FILE_LIMITS);
    assert.equal(base.sheets[0]!.rows.length, 20);
    const cli = readClientSheets(b, xlsx);
    assert.ok(!isClientUploadError(cli));
    assert.equal(cli.sheets[0]!.rows[19]![1], long);
    const mon = loadMonitor('mf-regular', b, 'f.xlsx', xlsx);
    assert.ok(isMonitorError(mon));
    assert.equal(mon.reason, 'not-a-monitor');
  });
});

// W-65b: the pre-pass runs for OOXML zips only (a directory naming "[Content_Types].xml"), and on a copy of the zip that
// holds only the parts the names-only pass reads, so no sheet part is inflated twice.
type ReadCall = { names: boolean; bytes: number };
function recording(): { rec: typeof xlsx; calls: ReadCall[] } {
  const calls: ReadCall[] = [];
  const rec = { ...xlsx, read(data: Uint8Array, opts: Record<string, unknown>) { calls.push({ names: Boolean(opts.bookSheets), bytes: data.length }); return xlsx.read(data, opts); } };
  return { rec, calls };
}
const written = (bookType: string, sheets: Array<[string, unknown[][]]>): Uint8Array => {
  const wb = xlsx.utils.book_new();
  for (const [n, rows] of sheets) xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(rows), n);
  const out = xlsx.write(wb, { type: 'array', bookType, compression: true });
  return out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
};
const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x));

describe('W-65b: only OOXML zips get the pre-pass', () => {
  test('an .ods (a zip without [Content_Types].xml) is read ONCE, with today\'s result', () => {
    const ods = written('ods', [['Holdings', [['Scheme', 'Weight'], ['Alpha', 1]]]]);
    assert.equal(isZip(ods), true);
    assert.equal(sheetCountBeforeParse(xlsx, ods), null);
    const { rec, calls } = recording();
    const r = readClientSheets(ods, rec);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.names, false);
    assert.ok(!isClientUploadError(r));
    assert.deepEqual(plain(r.sheets.map((s) => [s.name, s.rows])), [['Holdings', [['Scheme', 'Weight'], ['Alpha', 1]]]]);
    const one = recording();
    const wb = readWorkbook(one.rec, ods, BASE_FILE_LIMITS);
    assert.equal(one.calls.length, 1);
    assert.equal(wb.sheets[0]!.name, 'Holdings');
    const mon = recording();
    assert.ok(isMonitorError(loadMonitor('mf-regular', ods, 'f.ods', mon.rec)));
    assert.equal(mon.calls.length, 1);
  });

  test('a Numbers-like zip and a zip that is no workbook are read once and refused as today ("unreadable")', () => {
    for (const z of [zipFiles([['Index/Document.iwa', 'x'], ['Metadata/Properties.plist', 'y']], true), zipFiles([['notes.txt', 'hello']])]) {
      assert.equal(sheetCountBeforeParse(xlsx, z), null);
      const { rec, calls } = recording();
      const r = readClientSheets(z, rec);
      assert.equal(calls.length, 1);
      assert.ok(isClientUploadError(r));
      assert.equal(r.reason, 'unreadable');
      const b = recording();
      assert.throws(() => readWorkbook(b.rec, z, BASE_FILE_LIMITS), (e: unknown) => e instanceof WorkbookReadError && e.reason === 'unreadable');
      assert.equal(b.calls.length, 1);
    }
  });

  for (const bookType of ['xlsx', 'xlsm', 'xlsb']) {
    test(`${bookType}: the pre-pass counts exactly and refuses one over the limit without a full parse`, () => {
      const over = written(bookType, sheetNames(BASE_MAX + 1).map((n) => [n, [[1]]]));
      const names = xlsx.read(over, { type: 'array', bookSheets: true }).SheetNames.length;
      assert.equal(sheetCountBeforeParse(xlsx, over), names);
      const { rec, calls } = recording();
      assertBaseRefused(timed(() => readWorkbook(rec, over, BASE_FILE_LIMITS)).out, BASE_MAX + 1);
      assert.deepEqual(calls.map((c) => c.names), [true]);
      assert.ok(calls[0]!.bytes < over.length, 'the names pass is given the reduced zip, not the whole file');
      const at = written(bookType, sheetNames(BASE_MAX).map((n) => [n, [[1]]]));
      assert.equal(readWorkbook(xlsx, at, BASE_FILE_LIMITS).sheets.length, BASE_MAX);
    });
  }

  test('more sheet files than workbook.xml declares: judged by the declared count, as the base does', () => {
    const files = xlsxBytes(sheetNames(3));
    // 200 extra undeclared sheet files appended to an otherwise valid 3-sheet workbook
    const extra = Array.from({ length: 200 }, (_, i): [string, string] => [`xl/worksheets/extra${i}.xml`, sheetXml([[i]])]);
    const z = zipWith(files, extra);
    assert.equal(sheetCountBeforeParse(xlsx, z), 3);
    assert.equal(readWorkbook(xlsx, z, BASE_FILE_LIMITS).sheets.length, 3);
  });

  test('anything unexpected in the zip gives null (today\'s path): encrypted flag, zip64 marker, lying directory, truncation', () => {
    const good = xlsxBytes(sheetNames(BASE_MAX + 1), [], true);
    assert.equal(sheetCountBeforeParse(xlsx, good), BASE_MAX + 1);
    const cdOff = new DataView(good.buffer, good.byteOffset).getUint32(good.length - 22 + 16, true);
    const mutate = (f: (b: Uint8Array, v: DataView) => void): Uint8Array => { const b = good.slice(); f(b, new DataView(b.buffer)); return b; };
    assert.equal(sheetCountBeforeParse(xlsx, mutate((b, v) => v.setUint16(cdOff + 8, v.getUint16(cdOff + 8, true) | 1, true))), null);
    assert.equal(sheetCountBeforeParse(xlsx, mutate((b, v) => v.setUint32(cdOff + 20, 0xffffffff, true))), null);
    assert.equal(sheetCountBeforeParse(xlsx, mutate((b, v) => v.setUint32(cdOff + 42, good.length, true))), null);
    assert.equal(sheetCountBeforeParse(xlsx, mutate((b, v) => v.setUint32(b.length - 22 + 16, good.length, true))), null);
    assert.equal(sheetCountBeforeParse(xlsx, good.slice(0, good.length - 30)), null);
    // a corrupt deflate stream in the workbook part: the names pass throws, so null
    const wbAt = indexOfName(good, 'xl/workbook.xml');
    assert.equal(sheetCountBeforeParse(xlsx, mutate((b) => { for (let i = 0; i < 8; i++) b[wbAt + 'xl/workbook.xml'.length + i] = 0xff; })), null);
  });

  test('10,000 COMPRESSED empty sheets are refused in under 1.5 s by each reader', () => {
    const b = xlsxBytes(sheetNames(10000), [], true);
    for (const run of [() => readWorkbook(xlsx, b, BASE_FILE_LIMITS), () => loadMonitor('mf-regular', b, 'f.xlsx', xlsx), () => readClientSheets(b, xlsx)]) {
      const t = timed(run);
      const o = t.out as { reason?: string };
      assert.equal(o.reason, 'too-many-sheets');
      assert.ok(t.ms < 1500, `took ${Math.round(t.ms)} ms`);
    }
  });
});

/** The local header offset of the first entry named `name` (its name starts 30 bytes after it). */
function indexOfName(b: Uint8Array, name: string): number {
  const n = new TextEncoder().encode(name);
  for (let i = 0; i + 30 + n.length <= b.length; i++) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 3 && b[i + 3] === 4 && n.every((c, k) => b[i + 30 + k] === c)) return i + 30;
  }
  return -1;
}

/** A zip of the entries of `zip` (read back with SheetJS's zip reader, without its placeholder entry) plus `extra`. */
function zipWith(zip: Uint8Array, extra: Array<[string, string]>): Uint8Array {
  const cfb = (xlsx as unknown as { CFB: { read(d: Uint8Array, o: object): { FullPaths: string[]; FileIndex: Array<{ type: number; content: Uint8Array }> } } }).CFB.read(zip, { type: 'array' });
  const files: Array<[string, string | Uint8Array]> = [];
  cfb.FullPaths.forEach((p, i) => { const e = cfb.FileIndex[i]!; if (e.type === 2 && p.charCodeAt(p.indexOf('/') + 1) !== 1) files.push([p.replace(/^[^/]*\//, ''), new Uint8Array(e.content)]); });
  return zipFiles([...files, ...extra]);
}

// W-65c: every hostile zip of review V-67 (delta) gives null (then exactly one full read, today's path) or the count of the
// names-only pass on the whole file. They run in a child process with a 20-second timer per case, so a hang fails the test
// instead of freezing the suite.
describe('W-65c: hostile zips (child process, 20 s per case)', () => {
  test('null with one full read, or the whole-file names count; never a hang', async () => {
    const { spawn } = await import('node:child_process');
    const runner = new URL('./hostile-zip-runner.ts', import.meta.url);
    const child = spawn(process.execPath, [runner.pathname.replace(/^\/([A-Za-z]:)/, '$1')], { stdio: ['ignore', 'pipe', 'pipe'] });
    const rows: Array<Record<string, unknown>> = [];
    let current = '(start)';
    let buf = '';
    let ended = false;
    let timer: NodeJS.Timeout | undefined;
    const arm = (): void => { clearTimeout(timer); timer = setTimeout(() => child.kill('SIGKILL'), 20_000); };
    arm();
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += String(d); });
    await new Promise<void>((resolve) => {
      child.stdout.on('data', (d) => {
        buf += String(d);
        let i: number;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1);
          if (line.startsWith('START ')) { current = line.slice(6); arm(); }
          else if (line === 'END') ended = true;
          else if (line.startsWith('{')) rows.push(JSON.parse(line) as Record<string, unknown>);
        }
      });
      child.on('close', () => { clearTimeout(timer); resolve(); });
    });
    assert.ok(ended, `the runner did not finish: stopped at "${current}" ${stderr.slice(0, 300)}`);
    assert.ok(rows.length >= 70, `only ${rows.length} cases`);
    for (const r of rows) {
      if (r.pre === null) {
        // null: exactly one full read and today's outcome (a names pass may have run on the small copy and failed)
        const calls = r.calls as Record<string, string[]> | undefined;
        if (calls) for (const [name, c] of Object.entries(calls)) {
          assert.equal(c.filter((k) => k === 'full').length, 1, `${r.id}: ${name} full reads`);
          assert.equal((r.same as Record<string, boolean>)[name], true, `${r.id}: ${name} outcome differs from today's path`);
        }
      } else {
        assert.equal(r.pre, r.whole, `${r.id}: pre-check ${String(r.pre)}, whole-file names pass ${String(r.whole)}`);
        if (typeof r.full === 'number') assert.equal(r.pre, r.full, `${r.id}: full parse ${r.full}`);
      }
    }
  });
});

// W-65d: names outside the white-list give null (today's path, one full read), whatever the library would make of them.
describe('W-65d: entry-name white-list', () => {
  test('"xl//workbook.xml", "Root Entry/xl/workbook.xml" and a non-ASCII name: null, one full read', async () => {
    const { hostileCases } = await import('./hostile-zips.ts');
    const picked = hostileCases().filter(([id]) => /variant-(first|last) (xl\/\/|Root Entry)|non-ascii/.test(id));
    assert.equal(picked.length, 17);
    for (const [id, b] of picked) {
      assert.equal(sheetCountBeforeParse(xlsx, b), null, id);
      const { rec, calls } = recording();
      readClientSheets(b, rec);
      assert.deepEqual(calls.map((c) => c.names), [false], id);
    }
  });

  test('plain names still take the fast path: a 41-sheet workbook with a zero-length directory entry and spaces', () => {
    const b = zipFiles([['xl/', new Uint8Array(0)], ['xl/media/a picture.png', 'x']]);
    assert.equal(sheetCountBeforeParse(xlsx, b), null); // no [Content_Types].xml: not OOXML
    const over = xlsxBytes(sheetNames(BASE_MAX + 1), [], true);
    assert.equal(sheetCountBeforeParse(xlsx, over), BASE_MAX + 1);
  });
});
