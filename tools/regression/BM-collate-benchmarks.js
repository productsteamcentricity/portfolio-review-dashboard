/* ============================================================================
   The benchmark collating tool (buildtools/collate_benchmarks.js) on invented
   workbooks: invented index names, invented figures, a temporary folder.

   The tool joins the vendor's benchmark exports into one master series that is
   kept from month to month (docs/MONTHLY_REFRESH.md, step 4). It reads two
   vendor layouts and its own master layout, and it stops, writing nothing, when
   the join could be wrong.

   Checks:
     1. Both vendor layouts: a layout A file (header "AMFI CODE | NAV Date | fund
        columns | indices", the two fund columns left out) and a layout B file (a
        row of index names over a row "NAV Date | Adjusted NAV NonCorporate(Rs)")
        join into one master on their shared days.
     2. New days are appended to a master; the master's earlier rows do not move.
     3. A gap stays empty: a column that starts later, and a blank cell, are
        written as empty cells, never filled or carried.
     4. HARD STOP (exit 1, nothing written) on each of: two sources that differ
        on one day, a date twice in a source, a column twice in a source, a date
        that is not a whole serial, fewer than 3 days shared with the columns a
        source continues (and --no-overlap-ok lets that one through), and a
        calendar gap in the result.
     5. No index value is printed.

   BM_COLLATE_TOOL=<path> runs the test against another copy of the tool (used to
   show that the test fails when the tool is broken).
   node tools/regression/BM-collate-benchmarks.js
   ========================================================================== */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const X = require('../../buildtools/xlsx-embedded.js');
const LIB = path.resolve(__dirname, '../../buildtools/xlsx-embedded.js');
const TOOL = process.env.BM_COLLATE_TOOL ? path.resolve(process.env.BM_COLLATE_TOOL) : path.resolve(__dirname, '../../buildtools/collate_benchmarks.js');
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bm-collate-'));
const MEASURE = 'Adjusted NAV NonCorporate(Rs)';
const D = 46300;   // an invented first day (a whole serial)

const book = (name, aoa) => {
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Sheet1');
  const f = path.join(dir, name); fs.writeFileSync(f, X.write(wb, { type: 'buffer', bookType: 'xlsx' })); return f;
};
// layout A: fund columns, then the indices; days is a list of [serial, [values...]]
const layoutA = (name, idx, days, extra) => book(name, [['Invented export'], ['AMFI CODE', 'NAV Date', 'NAV (Rs)', MEASURE].concat(idx)]
  .concat(days.map(([d, v]) => [900001, d, 10, 10].concat(v))).concat(extra || []).concat([['Source: invented']]));
// layout B: a row of names over a row of measures
const layoutB = (name, idx, days) => book(name, [[''].concat(idx), ['NAV Date'].concat(idx.map(() => MEASURE))].concat(days.map(([d, v]) => [d].concat(v))));
const days = (from, n, f) => Array.from({ length: n }, (_, i) => [from + i, f(i)]);

let seq = 0;
const run = (args, expectWrite) => {
  const out = path.join(dir, 'out' + (++seq));
  const r = spawnSync(process.execPath, [TOOL, '--lib', LIB, '--out', out].concat(args), { encoding: 'utf8' });
  const f = path.join(out, 'benchmark-master.tsv');
  return { status: r.status, text: (r.stdout || '') + (r.stderr || ''), out, file: f, wrote: fs.existsSync(f) };
};
const table = f => fs.readFileSync(f, 'utf8').split('\r\n').filter(Boolean).map(l => l.split('\t'));
const col = (t, name) => t[0].indexOf(name);
const row = (t, d) => t.find(r => r[1] === String(d));

/* ---- 1. both vendor layouts -------------------------------------------- */
// A: days D..D+9, Idx Alpha and Idx Beta. B: days D+5..D+14, the same two and a new Idx Gamma from D+5.
// The five shared days carry equal figures.
const aVals = i => [1000.5 + i, 2000.25 + i];
const A = layoutA('a.xlsx', ['Idx Alpha', 'Idx Beta'], days(D, 10, aVals));
const B = layoutB('b.xlsx', ['Idx Alpha', 'Idx Beta', 'Idx Gamma'], days(D + 5, 10, i => [1000.5 + 5 + i, 2000.25 + 5 + i, 7777.25 + i]));
const r1 = run(['NSE-A=' + A, 'NSE-B=' + B]);
ok(r1.status === 0 && r1.wrote, '1. a layout A file and a layout B file join (exit 0, master written)');
const t1 = r1.wrote ? table(r1.file) : [[]];
ok(t1[0].join('|') === 'AMFI CODE|NAV Date|Idx Alpha|Idx Beta|Idx Gamma', '1. the master has the indices only: the two fund columns of layout A are left out');
ok(t1.length === 1 + 15, '1. 15 days D..D+14: ' + (t1.length - 1));
ok(/layout A/.test(r1.text) && /layout B/.test(r1.text), '1. the summary names both layouts');
ok(/overlap cells: 10 compared, 10 equal/.test(r1.text), '1. the 5 shared days of 2 indices (10 cells) are compared and equal');
ok(r1.wrote && row(t1, D)[0] === 'NSE-A' && row(t1, D + 12)[0] === 'NSE-B' && row(t1, D + 7)[0] === 'NSE-A+NSE-B', '1. column 1 of a row names its sources');
ok(!/7777\.25|1000\.5|2000\.25/.test(r1.text), '5. no index value is printed');

/* ---- 3. a gap stays empty ----------------------------------------------- */
ok(r1.wrote && t1.slice(1).filter(r => r[1] < D + 5).every(r => r[col(t1, 'Idx Gamma')] === ''), '3. Idx Gamma, which starts at D+5, is empty before it (not filled)');
const C0 = layoutB('c0.xlsx', ['Idx Alpha', 'Idx Beta'], [[D + 7, [1007.5, 2007.25]], [D + 8, [1008.5, 2008.25]], [D + 9, [1009.5, 2009.25]], [D + 10, [1010.5, null]], [D + 11, [null, 2011.25]]]);
const r3 = run(['NSE-A=' + A, 'NSE-C=' + C0]);
const t3 = r3.wrote ? table(r3.file) : [[]];
ok(r3.status === 0 && row(t3, D + 10) && row(t3, D + 10)[col(t3, 'Idx Beta')] === '' && row(t3, D + 11)[col(t3, 'Idx Alpha')] === '', '3. a blank cell in a source stays an empty cell in the master');

/* ---- 2. append new days to a master ------------------------------------- */
const N = layoutB('n.xlsx', ['Idx Alpha', 'Idx Beta', 'Idx Gamma'], days(D + 12, 9, i => [1000.5 + 12 + i, 2000.25 + 12 + i, 7777.25 + 7 + i]));  // D+12..D+20; D+12..D+14 shared
const r2 = run(['--master', r1.file, 'NSE-N=' + N]);
const t2 = r2.wrote ? table(r2.file) : [[]];
ok(r2.status === 0 && t2.length === 1 + 21, '2. a new file appended to the master: 21 days D..D+20 (' + (t2.length - 1) + ')');
ok(r2.wrote && t1.slice(1).every((r, i) => r.slice(1).join('|') === t2[1 + i].slice(1).join('|')), "2. the master's earlier days are unchanged");
ok(r2.wrote && Number(row(t2, D + 20)[col(t2, 'Idx Gamma')]) === 7777.25 + 15, '2. the last new day carries its own figure');
ok(r2.wrote && row(t2, D + 13)[0] === 'NSE-B' && row(t2, D + 20)[0] === 'NSE-N', '2. a day the master holds keeps its source label; a new day carries the new file\'s');

/* ---- 4. each hard stop -------------------------------------------------- */
const stop = (label, r, re) => ok(r.status === 1 && !r.wrote && re.test(r.text), '4. HARD STOP, nothing written: ' + label + (r.status === 1 && !r.wrote && re.test(r.text) ? '' : '  [status ' + r.status + ', wrote ' + r.wrote + ': ' + r.text.split('\n').slice(-3).join(' / ').slice(0, 160) + ']'));
// two sources that differ on one day
const Bdiff = layoutB('bdiff.xlsx', ['Idx Alpha', 'Idx Beta'], days(D + 5, 5, i => [1000.5 + 5 + i + (i === 2 ? 3 : 0), 2000.25 + 5 + i]));
stop('two sources differ on one day', run(['NSE-A=' + A, 'NSE-B=' + Bdiff]), /differ between sources/);
// a date twice
const Adup = layoutA('adup.xlsx', ['Idx Alpha', 'Idx Beta'], days(D, 5, aVals).concat([[D + 2, [1.5, 2.5]]]));
stop('a date twice in a source', run(['NSE-A=' + Adup]), /appears twice/);
// a column twice (case-insensitive)
const Bcol = layoutB('bcol.xlsx', ['Idx Alpha', 'idx alpha'], days(D, 5, i => [1 + i, 2 + i]));
stop('a column twice in a source', run(['NSE-B=' + Bcol]), /appears twice/);
// a date that is not a whole serial
const Afrac = layoutA('afrac.xlsx', ['Idx Alpha', 'Idx Beta'], days(D, 5, aVals).concat([[D + 5.5, [1.5, 2.5]]]));
stop('a date that is not a whole serial', run(['NSE-A=' + Afrac]), /not a whole day serial/);
// fewer than 3 shared days
const Bfew = layoutB('bfew.xlsx', ['Idx Alpha', 'Idx Beta'], days(D + 8, 5, i => [1000.5 + 8 + i, 2000.25 + 8 + i]));   // shares D+8, D+9 only
const rf = run(['NSE-A=' + A, 'NSE-F=' + Bfew]);
stop('fewer than 3 shared days with columns it continues', rf, /not cross-checked/);
const rfo = run(['--no-overlap-ok', 'NSE-A=' + A, 'NSE-F=' + Bfew]);
ok(rfo.status === 0 && rfo.wrote, '4. --no-overlap-ok lets that one through (the run is then to be logged)');
// a calendar gap in the result
const Bgap = layoutB('bgap.xlsx', ['Idx Alpha', 'Idx Beta'], days(D + 7, 3, i => [1000.5 + 7 + i, 2000.25 + 7 + i]).concat(days(D + 12, 3, i => [1000.5 + 12 + i, 2000.25 + 12 + i])));
stop('a calendar gap in the result', run(['NSE-A=' + A, 'NSE-G=' + Bgap]), /calendar gap/);

console.log(fail ? '\n' + fail + ' check(s) FAILED' : '\nall checks passed');
try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* the temporary folder is left to the system */ }
process.exit(fail ? 1 : 0);
