// collate_benchmarks.js (Dec 2026). Collates the vendor's benchmark "NAV Data" exports into ONE master series, kept
// from month to month: the owner sends only the new days from now on (docs/MONTHLY_REFRESH.md, part 1 step 1 and part 2 step 4).
//
//   node buildtools/collate_benchmarks.js [--lib <xlsx-embedded.js>] --out <dir> [--master <benchmark-master.tsv>] tag=file.xlsx ...
//
// Reads (never writes) each source as zip/XML through the SheetJS build the dashboard embeds. Two vendor layouts:
//   A  header row "AMFI CODE | NAV Date | NAV (Rs) | Adjusted NAV NonCorporate(Rs) | <index> ..." (a fund's export; the
//      two fund columns are not index data and are left out); date serial in column 1.
//   B  a row of index names, then a row "NAV Date | Adjusted NAV NonCorporate(Rs) ..." ; date serial in column 0.
// and the master's own layout M ("AMFI CODE | NAV Date | <index> ...", column 0 = the sources of the row).
// The master is written in layout M so that the reviewed ConvertVendorTri.ps1 reads it unchanged with -SrcTsv.
//
// Nothing is filled, carried or interpolated. HARD STOP (exit 1, nothing written) on: an unknown layout, more than one
// sheet, a column name twice (case-insensitive) inside a source, a date twice inside a source, a date cell that is not
// a whole serial, a value that is neither a number nor empty, or two sources that give DIFFERENT values for the same
// index on the same day (beyond 0.005) unless --allow-diff lists that index, or a source that continues columns already
// held but shares fewer than 3 days with them (it could not be cross-checked; --no-overlap-ok overrides, to be logged). Every figure it prints is a count, a date
// or a column name: index values stay in the master file, which is never committed and never published.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const args = process.argv.slice(2); const opt = {}; const srcs = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--lib' || a === '--out' || a === '--master' || a === '--allow-diff' || a === '--drop') opt[a.slice(2)] = args[++i];
  else if (a === '--dry') opt.dry = true;
  else if (a === '--no-overlap-ok') opt.noOverlapOk = true;
  else { const k = a.indexOf('='); if (k < 1) stop('source must be tag=file: ' + a); srcs.push({ tag: a.slice(0, k), file: a.slice(k + 1) }); }
}
function stop(m) { console.log('HARD STOP: ' + m); process.exit(1); }
if (!opt.out) stop('usage: [--lib <xlsx-embedded.js>] --out <dir> [--master <tsv>] tag=file ...');
const X = require(opt.lib ? path.resolve(opt.lib) : path.join(__dirname, 'xlsx-embedded.js')); const XL = X.read ? X : (X.XLSX || X);
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const iso = s => new Date(Date.UTC(1899, 11, 30) + s * 86400000).toISOString().slice(0, 10);
const dow = s => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.UTC(1899, 11, 30) + s * 86400000).getUTCDay()];
const T = v => (v == null ? '' : String(v).trim());
const FUND_COLS = new Set(['NAV (Rs)', 'Adjusted NAV NonCorporate(Rs)']);
const MEASURE = 'Adjusted NAV NonCorporate(Rs)';
const MINOVER = 3;
// --drop "name|name": columns that are not index data (the fund the vendor's export was run on); named exactly, and a
// name that is not found in any source is a stop
const DROP = new Map((opt.drop || '').split('|').map(x => x.trim()).filter(Boolean).map(x => [x, 0]));

function parseAoa(aoa, what) {
  // returns { layout, names:[{j,name}], dateCol, first (first data row) }
  for (let i = 0; i < Math.min(10, aoa.length); i++) {
    const r = aoa[i] || [];
    if (T(r[0]) === 'AMFI CODE' && T(r[1]) === 'NAV Date') {
      const names = []; let fund = 0;
      for (let j = 2; j < r.length; j++) { const n = T(r[j]); if (n === '') continue; if (FUND_COLS.has(n)) { fund++; continue; } names.push({ j, name: n }); }
      return { layout: fund ? 'A' : 'M', names, dateCol: 1, first: i + 1 };
    }
    if (T(r[0]) === 'NAV Date' && i > 0) {
      const up = aoa[i - 1] || []; const names = [];
      for (let j = 1; j < Math.max(r.length, up.length); j++) {
        const n = T(up[j]), m = T(r[j]);
        if (n === '' && m === '') continue;
        if (m !== MEASURE) stop(what + ': column ' + j + ' has the measure "' + m + '", not "' + MEASURE + '"');
        if (n === '') stop(what + ': column ' + j + ' has a measure but no index name');
        if (DROP.has(n)) { DROP.set(n, DROP.get(n) + 1); continue; }
        names.push({ j, name: n });
      }
      return { layout: 'B', names, dateCol: 0, first: i + 1 };
    }
  }
  stop(what + ': no known header in the first 10 rows');
}

function readSource(s) {
  let aoa;
  if (/\.tsv$/i.test(s.file)) {
    aoa = fs.readFileSync(s.file, 'utf8').split(/\r?\n/).filter(l => l !== '').map(l => l.split('\t').map((c, j) => (j >= 1 && c !== '' && /^-?\d+(\.\d+)?(e-?\d+)?$/i.test(c) ? Number(c) : (c === '' ? null : c))));
  } else {
    const wb = XL.read(fs.readFileSync(s.file), { type: 'buffer' });
    if (wb.SheetNames.length !== 1) stop(s.tag + ': expected exactly 1 sheet, found ' + wb.SheetNames.length);
    aoa = XL.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: null });
  }
  const h = parseAoa(aoa, s.tag);
  const seen = new Map();
  for (const c of h.names) { const k = c.name.toLowerCase(); if (seen.has(k)) stop(s.tag + ': column "' + c.name + '" appears twice (columns ' + seen.get(k) + ' and ' + c.j + ')'); seen.set(k, c.j); }
  const rows = new Map(); let footer = 0, nonNum = 0;
  for (let i = h.first; i < aoa.length; i++) {
    const r = aoa[i]; if (!r || r.every(v => v == null || T(v) === '')) continue;
    const d = r[h.dateCol];
    if (typeof d !== 'number') {
      if (h.names.some(c => typeof r[c.j] === 'number')) stop(s.tag + ': row ' + (i + 1) + ' has index values but its date cell is not a date serial ("' + T(d).slice(0, 30) + '")');
      footer++; continue;
    }
    if (!Number.isInteger(d) || d < 36526 || d > 73050) stop(s.tag + ': row ' + (i + 1) + ' has a date cell that is not a whole day serial: ' + d);
    if (rows.has(d)) stop(s.tag + ': date ' + iso(d) + ' appears twice');
    const rec = new Map();
    for (const c of h.names) {
      const v = r[c.j];
      if (v == null || T(v) === '') continue;
      if (typeof v !== 'number' || !isFinite(v)) { nonNum++; stop(s.tag + ': ' + c.name + ' on ' + iso(d) + ' is neither a number nor empty'); }
      rec.set(c.name, v);
    }
    rows.set(d, { rec, src: h.layout === 'M' ? T(r[0]) : s.tag });
  }
  if (!rows.size) stop(s.tag + ': no data rows');
  const dates = [...rows.keys()].sort((a, b) => a - b); let gaps = 0;
  for (let i = 1; i < dates.length; i++) if (dates[i] - dates[i - 1] !== 1) gaps++;
  console.log(`  ${s.tag}: layout ${h.layout}, ${h.names.length} index columns, ${dates.length} days ${iso(dates[0])} ${dow(dates[0])} .. ${iso(dates[dates.length - 1])} ${dow(dates[dates.length - 1])}, calendar gaps ${gaps}, footer rows ${footer}, sha ${sha(s.file).slice(0, 12)}`);
  return { ...s, layout: h.layout, names: h.names.map(c => c.name), rows, dates, gaps, footer, sha256: sha(s.file), bytes: fs.statSync(s.file).size };
}

const all = [];
if (opt.master) all.push(readSource({ tag: 'MASTER', file: opt.master }));
console.log('sources:');
for (const s of srcs) all.push(readSource(s));

for (const [n, k] of DROP) { if (!k) stop('--drop names a column no source has: ' + n); console.log('  left out (not index data): ' + n); }
// union of columns in first-seen order; a name that differs only in case is the same column and must be spelled alike
const cols = []; const byLower = new Map();
for (const s of all) for (const n of s.names) { const k = n.toLowerCase(); if (!byLower.has(k)) { byLower.set(k, n); cols.push(n); } else if (byLower.get(k) !== n) stop(`column spelled two ways: "${byLower.get(k)}" and "${n}" (${s.tag})`); }
const allow = new Set((opt['allow-diff'] || '').split('|').map(x => x.trim().toLowerCase()).filter(Boolean));
const seenCols = new Set(); const unchecked = [];
const cell = new Map();   // date -> Map(name -> {v, src})
const rowSrc = new Map(); // date -> Set(src)
let same = 0, diff = 0; const diffBy = new Map(); const overlapBy = new Map();
for (const s of all) {
  // a source that brings days for columns already held must share at least MINOVER days with them: its column
  // pairing is proved only by the overlap (the vendor's layout B pairs a names row with a measures row)
  const known = s.names.filter(n => seenCols.has(n.toLowerCase()));
  if (known.length) { const ov = s.dates.filter(d => cell.has(d) && known.some(n => cell.get(d).has(n) && s.rows.get(d).rec.has(n))).length; if (ov < MINOVER) unchecked.push(`${s.tag}: ${ov} day(s) shared with the earlier sources (at least ${MINOVER} wanted)`); }
  s.names.forEach(n => seenCols.add(n.toLowerCase()));
  for (const [d, { rec, src }] of s.rows) {
  if (!cell.has(d)) { cell.set(d, new Map()); rowSrc.set(d, new Set()); }
  const m = cell.get(d); let added = false;
  for (const [n, v] of rec) {
    const had = m.get(n);
    if (!had) { m.set(n, { v, src }); added = true; continue; }
    const key = had.src.split('+')[0] + ' ~ ' + s.tag; overlapBy.set(key, (overlapBy.get(key) || 0) + 1);
    if (Math.abs(had.v - v) <= 0.005) { same++; continue; }
    diff++; const e = diffBy.get(n) || { n: 0, days: [] }; e.n++; if (e.days.length < 4) e.days.push(iso(d)); diffBy.set(n, e);
  }
  if (added) src.split('+').forEach(x => rowSrc.get(d).add(x));
  }
}
if (unchecked.length) { unchecked.forEach(u => console.log('  not cross-checked: ' + u)); if (!opt.noOverlapOk) stop('a source continues columns already held without enough shared days to cross-check it; ask for the file again from a few days earlier (or pass --no-overlap-ok and say so in the log)'); }
console.log(`overlap cells: ${same + diff} compared, ${same} equal (within 0.005), ${diff} different`);
for (const [k, n] of overlapBy) console.log(`  overlap ${k}: ${n} cells`);
if (diff) {
  const list = [...diffBy.entries()].sort((a, b) => b[1].n - a[1].n);
  console.log(`  indices with a different value: ${list.length}`);
  for (const [n, e] of list.slice(0, 40)) console.log(`    ${n}: ${e.n} day(s), e.g. ${e.days.join(', ')}`);
  const blocked = list.filter(([n]) => !allow.has(n.toLowerCase()));
  if (blocked.length) stop(`${blocked.length} index column(s) differ between sources and are not in --allow-diff (the earlier source would be kept)`);
}
const dates = [...cell.keys()].sort((a, b) => a - b);
let gaps = 0; for (let i = 1; i < dates.length; i++) if (dates[i] - dates[i - 1] !== 1) { gaps++; console.log('  calendar gap in the master before ' + iso(dates[i])); }
if (gaps) stop(gaps + ' calendar gap(s) in the master: a missing day cannot be told from a holiday');
// coverage by last day
const lastBy = new Map(), firstBy = new Map(), cnt = new Map();
for (const d of dates) for (const n of cell.get(d).keys()) { if (!firstBy.has(n)) firstBy.set(n, d); lastBy.set(n, d); cnt.set(n, (cnt.get(n) || 0) + 1); }
const groups = new Map();
for (const n of cols) { const k = iso(firstBy.get(n)) + ' .. ' + iso(lastBy.get(n)) + (cnt.get(n) === lastBy.get(n) - firstBy.get(n) + 1 ? '' : ' (with empty days)'); groups.set(k, (groups.get(k) || []).concat(n)); }
console.log(`master: ${dates.length} days ${iso(dates[0])} .. ${iso(dates[dates.length - 1])}, ${cols.length} index columns, calendar gaps ${gaps}`);
for (const [k, v] of groups) console.log(`  ${v.length} column(s) cover ${k}${v.length <= 6 ? ': ' + v.join(' | ') : ''}`);

const lines = [['AMFI CODE', 'NAV Date', ...cols].join('\t')];
for (const d of dates) { const m = cell.get(d); lines.push([[...rowSrc.get(d)].join('+'), d, ...cols.map(n => (m.has(n) ? String(m.get(n).v) : ''))].join('\t')); }
const text = lines.join('\r\n') + '\r\n';
const outSha = crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const manifest = {
  written: new Date().toISOString(), days: dates.length, first: iso(dates[0]), last: iso(dates[dates.length - 1]), columns: cols.length, calendarGaps: gaps,
  overlapCellsCompared: same + diff, overlapCellsDifferent: diff, masterSha256: outSha,
  coverage: [...groups.entries()].map(([k, v]) => ({ range: k, columns: v.length })),
  leftOut: [...DROP.keys()],
  sources: all.map(s => ({ tag: s.tag, file: path.basename(s.file), bytes: s.bytes, sha256: s.sha256, layout: s.layout, columns: s.names.length, days: s.dates.length, first: iso(s.dates[0]), last: iso(s.dates[s.dates.length - 1]) })),
};
if (opt.dry) { console.log('dry run: nothing written; master sha would be ' + outSha.slice(0, 12)); process.exit(0); }
fs.mkdirSync(opt.out, { recursive: true });
fs.writeFileSync(path.join(opt.out, 'benchmark-master.tsv'), text, 'utf8');
fs.writeFileSync(path.join(opt.out, 'benchmark-master.manifest.json'), JSON.stringify(manifest, null, 1) + '\n', 'utf8');
console.log('written: ' + path.join(opt.out, 'benchmark-master.tsv') + ' (' + Buffer.byteLength(text) + ' bytes, sha ' + outSha.slice(0, 12) + ')');
