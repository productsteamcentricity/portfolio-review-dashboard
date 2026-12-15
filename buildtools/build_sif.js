/* ============================================================================
   build_sif.js — rebuild SIF_PERF alone, from one SIF Monitor file.

   For a month whose SIF file is re-issued after the main build. It runs the
   monthly reader (buildSIF, build_refresh.js) on the named file and writes a
   blocks file for splice_refresh.js --data-only: SIF_PERF, and DATA_DATES with
   the sif date only.

   Hard stops (nothing is written):
     - the newest "Month End" in the file is not the month-end of --date (the
       template carries no "as on" line; a scheme's own month-end may be older);
     - no scheme kept, or a scheme now on the page is missing from the file
       (unless --allow-gone), so a partial export cannot empty the list.

     node buildtools/build_sif.js --src "<file.xlsx>" --date "30 Nov 2026"
          --out <blocks.json> [--allow-gone]
   ========================================================================== */
'use strict';
const fs = require('fs'); const path = require('path');
const { load } = require('../tools/engine-host.js');
const { buildSIF, aoaOf, clean } = require('./build_refresh.js');
const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
const stop = m => { console.error('HARD STOP: ' + m); process.exit(1); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* a date cell arrives a few seconds before local midnight: half a day on, read in UTC, gives its calendar day */
const dayText = d => { const t = new Date(d.getTime() + 12 * 3600 * 1000); return t.getUTCDate() + ' ' + MON[t.getUTCMonth()] + ' ' + t.getUTCFullYear(); };

const SRC = arg('src'), DATE = arg('date'), OUT = arg('out');
if (!SRC || !OUT || !/^\d{1,2} [A-Z][a-z]{2} \d{4}$/.test(DATE || '')) throw new Error('usage: --src <xlsx> --date "30 Nov 2026" --out <blocks.json> [--allow-gone]');
const H = load(); const X = H.XLSX, E = H.E, REF = H.REF;
const rows = aoaOf(X, SRC); const h = rows.findIndex((r, i) => i < 20 && r && clean(r[0]) === 'Scheme Name'); if (h < 0) stop('header row "Scheme Name" not found');
const cM = rows[h].findIndex(c => clean(c) === 'Month End'); if (cM < 0) stop('no "Month End" column: the file cannot be dated');
const ends = rows.slice(h + 1).map(r => (r || [])[cM]).filter(v => v instanceof Date).sort((a, b) => b - a);
if (!ends.length || dayText(ends[0]) !== DATE) stop('newest "Month End" is ' + (ends.length ? dayText(ends[0]) : 'absent') + ', expected ' + DATE);
const s = buildSIF(X, E, SRC); const prev = REF.SIF_PERF || {}; const now = s.SIF_PERF;
const gone = Object.keys(prev).filter(k => !now[k]), added = Object.keys(now).filter(k => !prev[k]);
if (!Object.keys(now).length) stop('no SIF scheme kept');
if (gone.length && process.argv.indexOf('--allow-gone') < 0) stop(gone.length + ' scheme(s) on the page are not in the file: ' + gone.join(' | '));
let moved = 0; Object.keys(now).forEach(k => { if (prev[k] && JSON.stringify(prev[k].r) !== JSON.stringify(now[k].r)) moved++; });
const older = ends.filter(d => dayText(d) !== DATE).length;
console.log(path.basename(SRC) + ': ' + Object.keys(now).length + ' schemes (was ' + Object.keys(prev).length + '); added ' + added.length + ', gone ' + gone.length + ', returns changed ' + moved + '; month-end older than ' + DATE + ': ' + older + '; not launched, left out: ' + s.stats.notLaunched.length);
added.forEach(k => console.log('  + ' + k)); s.stats.notLaunched.forEach(k => console.log('  not launched: ' + k));
fs.writeFileSync(OUT, JSON.stringify({ blocks: { SIF_PERF: now, DATA_DATES: Object.assign({}, REF.DATA_DATES, { sif: DATE }) }, report: { source: path.basename(SRC), added, gone, stats: s.stats } }));
console.log('wrote ' + OUT);
