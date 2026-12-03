// covers: E-149 M12a
// No currency or price wording in any string the drawdown modules can emit (W-21, Gate B S3; the owner's ruling of
// 3 Dec 2026 on the two bullion series), and no dash in a sentence (D-029). Three parts:
// 1. every string literal and every piece of template text written in the four modules (read by a tokenizer that
//    skips comments and regular expressions, so nothing is missed: labels, notes, reason codes, error messages) passes
//    the scan, except the internal file identifiers listed in INTERNAL with their reason;
// 2. those identifiers never reach a user: no module of app/src outside the four imports the file reader or the
//    series' file specs, and no result, read or error of the four carries them;
// 3. every message the readers and the map can give, and whole results with both bullion series held, kept and left
//    out, pass the scan.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CLASS_LABEL,
  compareClassDrawdowns,
  DRAWDOWN_CLASS_MAP,
  DRAWDOWN_SERIES,
  NOTE_TEXT,
  type DrawdownClassInput,
  type DrawdownSeriesId,
} from '../../../app/src/engine/drawdown-map.ts';
import { ERROR_TEXT, IndexFileError, LAYOUT_HEADERS, LAYOUT_LABEL, readIndexFile, type IndexFileErrorReason } from '../../../app/src/ingest/index-series-files.ts';
import { PART_ERROR_TEXT, writeIndexSeriesPart, type IndexSeriesPartErrorReason } from '../../../app/src/ingest/index-series-set.ts';
import { readWorkbook } from '../../../app/src/ingest/workbook.ts';
import { dayToExcelSerial, ymdToDay } from '../../../app/src/engine/dates.ts';
import type { IndexFileLayout, IndexPoint } from '../../../app/src/model/index-series.ts';
import { loadSheetJS, writeXlsx } from '../../helpers/sheetjs.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const MODULES = [
  'app/src/engine/drawdown-map.ts',
  'app/src/ingest/index-series-files.ts',
  'app/src/ingest/index-series-set.ts',
  'app/src/model/index-series.ts',
];

const BANNED = [/qzx/i, /qzy/i, /usd/i, /us\$/i, /\$/, /dollar/i, /xau/i, /xag/i, /price/i, /rupee/i, new RegExp(String.fromCharCode(0x20b9)),/\binr\b/i, /currenc/i, /ounce/i, /\boz\b/i, /\bgrams?\b/i, /\brs\.? ?\d/i];
const DASHES = /[–—]/;
const scan = (t: string): string | null => {
  for (const b of BANNED) if (b.test(t)) return String(b);
  return DASHES.test(t) ? 'a dash' : null;
};

/** The file identifiers that carry a price word: matched against the vendor's files only (part 2 proves it). */
const INTERNAL = new Map<string, string>([
  ['PR Prices', 'a column header of the index-table files, matched against the file'],
  ['TR Prices', 'a column header of the index-table files, matched against the file'],
  ['Price', 'the level column header of the daily-history files, matched against the file'],
]);

/**
 * Every string literal and every piece of template text in a module, as written (escapes left as written). A small
 * tokenizer: comments are skipped, a slash starts a regular expression after an operator, an opening bracket, a comma
 * or a keyword, and template text is collected around each `${...}` however deeply nested.
 */
const BS = String.fromCharCode(92);
const NL = String.fromCharCode(10);

function literals(file: string): string[] {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const out: string[] = [];
  const braces: number[] = []; // per open template substitution: the brace depth inside it
  let i = 0;
  let prev = ''; // the last significant character outside strings and comments
  let word = '';
  const template = (): void => {
    // at the character after a backtick or after the closing brace of a substitution
    let text = '';
    while (i < src.length) {
      const c = src[i]!;
      if (c === BS) { text += src.slice(i, i + 2); i += 2; continue; }
      if (c === '`') { out.push(text); i++; prev = '`'; return; }
      if (c === '$' && src[i + 1] === '{') { out.push(text); i += 2; braces.push(0); prev = '{'; return; }
      text += c;
      i++;
    }
    throw new Error(`${file}: a template never ends`);
  };
  while (i < src.length) {
    const c = src[i]!;
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf(NL, i); if (i < 0) break; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (src[j] !== c) { if (src[j] === BS) j++; if (src[j] === NL || j >= src.length) throw new Error(`${file}: a string never ends`); j++; }
      out.push(src.slice(i + 1, j));
      i = j + 1;
      prev = c;
      word = '';
      continue;
    }
    if (c === '`') { i++; template(); word = ''; continue; }
    if (c === '/' && (/[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || prev === '' || /^(return|typeof|case|of|in)$/.test(word))) {
      let j = i + 1;
      let cls = false;
      while (src[j] !== '/' || cls) { if (src[j] === BS) j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; if (src[j] === NL || j >= src.length) throw new Error(`${file}: a regular expression never ends at ${i}`); j++; }
      j++;
      while (/[a-z]/.test(src[j] ?? '')) j++;
      i = j;
      prev = '/';
      word = '';
      continue;
    }
    if (braces.length > 0 && c === '{') braces[braces.length - 1]!++;
    if (braces.length > 0 && c === '}') {
      if (braces[braces.length - 1] === 0) { braces.pop(); i++; template(); continue; }
      braces[braces.length - 1]!--;
    }
    if (/\s/.test(c)) { i++; continue; }
    if (/[A-Za-z0-9_$]/.test(c)) word = /[A-Za-z0-9_$]/.test(prev) ? word + c : c;
    else word = '';
    prev = c;
    i++;
  }
  assert.equal(braces.length, 0, `${file}: a template substitution never closes`);
  return out;
}

describe('every string written in the drawdown modules', () => {
  test('passes the scan, apart from the listed internal identifiers', () => {
    let count = 0;
    for (const file of MODULES) {
      for (const s of literals(file)) {
        count++;
        if (INTERNAL.has(s)) continue;
        // import paths are not emitted
        if (/^\.{1,2}\//.test(s)) continue;
        const hit = scan(s);
        assert.equal(hit, null, `${file}: ${hit} in "${s.slice(0, 160)}"`);
      }
    }
    assert.ok(count > 150, `only ${count} strings read`);
  });

  test('the internal identifiers never reach a user', () => {
    // no other module of the app imports the file reader, the series' file specs or the layout headers
    const lane = new Set(MODULES.map((m) => path.join(ROOT, m)));
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx|mjs|js)$/.test(e.name)) files.push(p);
      }
    };
    walk(path.join(ROOT, 'app/src'));
    assert.ok(files.length > 50);
    for (const f of files) {
      if (lane.has(f)) continue;
      const src = fs.readFileSync(f, 'utf8');
      assert.ok(!/index-series-files/.test(src), `${f} imports the file reader`);
      assert.ok(!/\bDRAWDOWN_SERIES\b|\bLAYOUT_HEADERS\b|\bIndexFileRead\b|\bIndexFileColumn\b/.test(src), `${f} uses a file identifier`);
    }
    // and nothing the four modules return carries one (part 3 scans every such output for a price word)
    const both: DrawdownClassInput = { ...MIX, silver: 5 };
    for (const t of [JSON.stringify(compareClassDrawdowns({ asOn: AS_ON, series: ALL }, both)), JSON.stringify(writeIndexSeriesPart({ asOn: AS_ON, series: ALL }, 'pack', '2026-03-31'))]) {
      for (const id of INTERNAL.keys()) assert.ok(!t.includes(id), id);
    }
  });
});

// ---- part 3: what the modules give, run --------------------------------------------------------------------------

const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;
const ME = [day(2026, 1, 31), day(2026, 2, 28), day(2026, 3, 31)];
const AS_ON = ME[2]!;
const pts = (levels: number[], days: number[] = ME): IndexPoint[] => levels.map((level, i) => ({ day: days[i]!, level }));
const ALL: Partial<Record<DrawdownSeriesId, IndexPoint[]>> = {
  NIFTY_100_TRI: pts([100, 80, 80]),
  NIFTY_MIDCAP_150_TRI: pts([100, 60, 60]),
  NIFTY_SMALLCAP_250_TRI: pts([100, 40, 40]),
  NIFTY_500_TRI: pts([100, 75, 75]),
  CRISIL_10Y_GILT: pts([100, 90, 90]),
  CRISIL_COMPOSITE_BOND: pts([1000, 1100, 1100]),
  CRISIL_HYBRID_50_50_MODERATE: pts([1000, 900, 900]),
  GOLD: pts([100, 120, 120]),
  SILVER: pts([100, 100, 100]),
  NIFTY_REITS_INVITS: pts([1000, 1000, 1000]),
};
const MIX: DrawdownClassInput = {
  equity: 50,
  equityMarketCap: { large: 60, mid: 30, small: 10 },
  debt: [{ category: 'Corporate Bond Fund', weight: 30 }],
  hybrid: 10,
  gold: 5,
  silver: 0,
  reitsInvits: 5,
};

function emitted(): string[] {
  const out: string[] = [];
  out.push(JSON.stringify(DRAWDOWN_SERIES.map((s) => ({ id: s.id, label: s.label, publisher: s.publisher, ownRow: s.ownRow }))));
  out.push(JSON.stringify(DRAWDOWN_CLASS_MAP), JSON.stringify(CLASS_LABEL), JSON.stringify(LAYOUT_LABEL));
  const classes = Object.keys(CLASS_LABEL) as Array<keyof typeof CLASS_LABEL>;
  out.push(
    NOTE_TEXT['index-data-only'](), NOTE_TEXT['crisil-as-published'](), NOTE_TEXT['equity-nifty-500'](), NOTE_TEXT['nothing-to-blend'](),
    NOTE_TEXT['no-common-period'](), NOTE_TEXT['late-start'](AS_ON), NOTE_TEXT['class-left-out'](classes), NOTE_TEXT['class-left-out'](['gold']),
    NOTE_TEXT['gilt-index-fund-default'](), NOTE_TEXT['blend-only-default'](), NOTE_TEXT['blend-not-measured'](),
    NOTE_TEXT['early-end'](AS_ON, ['Gold']), NOTE_TEXT['early-end'](AS_ON, ['Gold', 'Silver']), NOTE_TEXT['blend-only-gap'](['Gold', 'Silver']),
  );
  // every reader message, for both layouts, and every part message
  for (const layout of Object.keys(LAYOUT_HEADERS) as IndexFileLayout[]) {
    for (const r of Object.keys(ERROR_TEXT) as IndexFileErrorReason[]) out.push(r, ERROR_TEXT[r](layout, 7));
  }
  for (const r of Object.keys(PART_ERROR_TEXT) as IndexSeriesPartErrorReason[]) out.push(r, PART_ERROR_TEXT[r]('point 3 of series GOLD'));
  // whole results: both bullion series held, kept, left out, ending early, with a gap
  const both = { ...MIX, silver: 5 };
  out.push(JSON.stringify(compareClassDrawdowns({ asOn: AS_ON, series: ALL }, both)));
  out.push(JSON.stringify(compareClassDrawdowns({ asOn: AS_ON, series: {} }, both)));
  out.push(JSON.stringify(compareClassDrawdowns({ asOn: AS_ON, series: { ...ALL, GOLD: pts([100, 120], ME.slice(0, 2)), SILVER: [{ day: ME[0]!, level: 100 }, { day: ME[2]!, level: 100 }] } }, both)));
  // the reader on a daily-history sheet whose name carries codes that must not be kept, and its errors on that sheet
  const xlsx = loadSheetJS();
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([LAYOUT_HEADERS['daily-history'], [dayToExcelSerial(AS_ON), 1, 1, 1, 1, null, 0]]), 'QZX_QZY Historical Data');
  const book = readWorkbook(xlsx, writeXlsx(xlsx, wb));
  out.push(JSON.stringify(readIndexFile(book, { layout: 'daily-history', column: 'Price', asOn: AS_ON })));
  for (const spec of [{ layout: 'index-table', column: 'PR Prices' }, { layout: 'daily-history', column: 'TR Prices' }] as const) {
    try {
      readIndexFile(book, { ...spec, asOn: AS_ON });
      assert.fail('expected an error');
    } catch (e) {
      assert.ok(e instanceof IndexFileError);
      out.push(e.message, e.reason);
    }
  }
  // the part of a set with both bullion series
  out.push(JSON.stringify(writeIndexSeriesPart({ asOn: AS_ON, series: ALL }, 'pack', '2026-03-31')));
  return out;
}

test('every message, note and result passes the scan', () => {
  const texts = emitted();
  assert.ok(texts.length > 40);
  for (const t of texts) {
    const hit = scan(t);
    assert.equal(hit, null, `${hit} in: ${t.slice(0, 200)}`);
  }
});
