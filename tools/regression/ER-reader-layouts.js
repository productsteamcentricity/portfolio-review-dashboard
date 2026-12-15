/* ============================================================================
   The expense-ratio reader (buildtools/build_refresh.js, buildER) and the three
   layouts the vendor has sent. Synthetic sheets only, fictional schemes.

   A. Sep 2026: ">>CTB Output" banner, header on row 3 with the scheme name in
      column 0: Scheme Name | Ratio | Direct Plan Ratio | Base Expratio |
      Direct Plan Base Expratio.
   B. Nov 2026, first issue (a query output, scheme code first): Scheme Code |
      Scheme Name | month-end date | EXR_Base Expense Ratio (%) | EXR_Dir Plan
      Expense Ratio(%) | remarks. No regular ratio, no direct base.
   C. Nov 2026, fuller issue: the same with EXR_Expense Ratio(%) and EXR_Dir
      Plan Base Expense Ratio (%) added. The owner's instruction of 15 Dec
      2026: the base expense ratio for the regular and for the direct plan.

   Checks (hand-worked; a ratio is stored as a fraction, 1.78% -> 0.0178):
     1. A and C give the same table for the same figures: base for both plans.
     2. B gives the regular base and, having no direct base, the direct ratio.
     3. A row without a base falls back to its ratio (counted), in A and in C.
     4. Test A: a base above its own ratio skips the whole row (C).
     5. Test B: a direct figure above its regular figure is cleared, not
        carried (B: direct ratio 1.20 against regular base 0.88).
     6. A null keeps the previous value; a row with neither figure adds no key.
     7. The direct sibling key takes the direct figure as its own .r.
     8. A sheet without the needed columns throws, and so does a query sheet
        with a ratio column the reader does not recognise (a misspelt optional
        header must not turn into a silent fallback to the all-in ratio).
   node tools/regression/ER-reader-layouts.js
   ========================================================================== */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const X = require('../../buildtools/xlsx-embedded.js');
const { buildER } = require('../../buildtools/build_refresh.js');
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-layouts-'));
const sheet = (name, aoa) => { const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Sheet1'); const f = path.join(dir, name); fs.writeFileSync(f, X.write(wb, { type: 'buffer', bookType: 'xlsx' })); return f; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* fictional schemes: [name, ratio, direct ratio, base, direct base] */
const F = [
  ['Alpha Flexi Cap Fund-Reg(G)', 2.19, 0.67, 1.78, 0.49],
  ['Beta Arbitrage Fund-Reg(G)', 1.95, 1.20, 0.88, 0.27],
  ['Gamma Liquid Fund-Reg(G)', 0.30, 0.20, null, null],          // no base on either side: falls back to the ratios
  ['Delta Gilt Fund-Reg(G)', null, null, null, null],            // nothing: no key
  ['Epsilon Index Fund-Reg(G)', 0.52, null, 0.45, null]          // no direct figure: the previous one is kept
];
const PREV = { 'Epsilon Index Fund-Reg(G)': { r: 0.005, d: 0.0021 }, 'Epsilon Index Fund(G)-Direct Plan': { r: 0.0021, d: null }, 'Zeta Old Fund-Reg(G)': { r: 0.01, d: 0.004 } };
const A = sheet('a.xlsx', [[' >>CTB Output'], [], [' ', 'Expense Ratio'], ['Scheme Name', 'Ratio', 'Direct Plan Ratio', 'Base Expratio', 'Direct Plan Base Expratio']].concat(F.map(f => [f[0], f[1], f[2], f[3], f[4]])));
const hdrC = ['Scheme Code', 'Scheme Name', 'EXR_Expense Ratio Month End Date', 'EXR_Expense Ratio(%)', 'EXR_Base Expense Ratio (%)', 'EXR_Dir Plan Expense Ratio(%)', 'EXR_Dir Plan Base Expense Ratio (%)', 'SLD_Remarks'];
const C = sheet('c.xlsx', [['Query Output: Expense Ratios All Funds'], [], [' '], hdrC].concat(F.map((f, i) => [1000 + i, f[0], 46356, f[1], f[3], f[2], f[4], 'Nil'])));
const hdrB = ['Scheme Code', 'Scheme Name', 'EXR_Expense Ratio Month End Date', 'EXR_Base Expense Ratio (%)', 'EXR_Dir Plan Expense Ratio(%)', 'SLD_Remarks'];
const B = sheet('b.xlsx', [['Query Output: Expense Ratios'], [], [' '], hdrB].concat(F.map((f, i) => [1000 + i, f[0], 46356, f[3], f[2], 'Nil'])));

const a = buildER(X, A, PREV), c = buildER(X, C, PREV), b = buildER(X, B, PREV);
const want = {
  'Epsilon Index Fund-Reg(G)': { r: 0.0045, d: 0.0021 }, 'Epsilon Index Fund(G)-Direct Plan': { r: 0.0021, d: null }, 'Zeta Old Fund-Reg(G)': { r: 0.01, d: 0.004 },
  'Alpha Flexi Cap Fund-Reg(G)': { r: 0.0178, d: 0.0049 }, 'Alpha Flexi Cap Fund(G)-Direct Plan': { r: 0.0049, d: null },
  'Beta Arbitrage Fund-Reg(G)': { r: 0.0088, d: 0.0027 }, 'Beta Arbitrage Fund(G)-Direct Plan': { r: 0.0027, d: null },
  'Gamma Liquid Fund-Reg(G)': { r: 0.003, d: 0.002 }, 'Gamma Liquid Fund(G)-Direct Plan': { r: 0.002, d: null }
};
const norm = t => { const o = {}; Object.keys(t).sort().forEach(k => { o[k] = { r: t[k].r, d: t[k].d }; }); return o; };
ok(same(norm(c.MF_ER_TABLE), norm(want)), '1. the fuller query layout gives the base ratio for the regular and the direct plan (hand-worked table of 9 keys)');
ok(same(norm(a.MF_ER_TABLE), norm(c.MF_ER_TABLE)), '1. the Sep 2026 layout gives the same table for the same figures');
ok(c.stats.layout === 'query (ratio, base, direct plan, direct plan base)' && b.stats.layout === 'query (base, direct plan)' && a.stats.layout === 'ratio, direct ratio, base, direct base', '1. each layout is named in the stats (' + [a.stats.layout, b.stats.layout, c.stats.layout].join(' | ') + ')');
const bt = b.MF_ER_TABLE;
ok(same(bt['Alpha Flexi Cap Fund-Reg(G)'], { r: 0.0178, d: 0.0067 }), '2. the first query layout: regular base 1.78, direct ratio 0.67 for want of a direct base');
ok(c.stats.baseFallback === 1 && c.stats.dirBaseFallback === 1 && a.stats.baseFallback === 1 && a.stats.dirBaseFallback === 1, '3. one row without a base falls back to its ratio on each side, and is counted (A and C)');
ok(b.stats.dirBaseFallback === 3 && b.stats.baseFallback === 0, '3. in the first query layout every direct figure is a fallback (3 rows) and no regular one is');
const Crot = sheet('c-rot.xlsx', [['Query Output'], [], [' '], hdrC, [1, 'Eta Rotated Fund-Reg(G)', 46356, 0.39, 2.10, 4.92, 2.90, 'Nil'], [2, 'Theta Fine Fund-Reg(G)', 46356, 1.0, 0.8, 0.5, 0.4, 'Nil']]);
const rot = buildER(X, Crot, {});
ok(rot.stats.rotated === 1 && !rot.MF_ER_TABLE['Eta Rotated Fund-Reg(G)'] && same(rot.MF_ER_TABLE['Theta Fine Fund-Reg(G)'], { r: 0.008, d: 0.004 }), '4. a base above its own ratio skips the whole row; the next row is read');
ok(same(bt['Beta Arbitrage Fund-Reg(G)'], { r: 0.0088, d: null }) && !bt['Beta Arbitrage Fund(G)-Direct Plan'] && b.stats.dirOverReg === 1, '5. a direct figure above its regular figure is cleared and gets no sibling key (first query layout: 1.20 against 0.88)');
ok(c.stats.dirOverReg === 0, '5. with base on both sides the same scheme passes (0.27 against 0.88)');
ok(same(c.MF_ER_TABLE['Epsilon Index Fund-Reg(G)'], { r: 0.0045, d: 0.0021 }) && !c.MF_ER_TABLE['Delta Gilt Fund-Reg(G)'] && c.stats.skippedEmpty === 1, '6. a missing direct figure keeps the previous one; a row with no figure adds no key');
ok(same(c.MF_ER_TABLE['Zeta Old Fund-Reg(G)'], PREV['Zeta Old Fund-Reg(G)']), '6. a key the issue does not list is left as it was');
ok(same(c.MF_ER_TABLE['Alpha Flexi Cap Fund(G)-Direct Plan'], { r: 0.0049, d: null }), '7. the direct sibling key takes the direct base as its own figure');
let threw = false; try { buildER(X, sheet('bad.xlsx', [['x'], ['Scheme Code', 'Scheme Name', 'EXR_Base Expense Ratio (%)']]), {}); } catch (e) { threw = /columns not found/.test(e.message); }
ok(threw, '8. a query sheet without the direct-plan column throws "columns not found"');
let threw2 = false; try { buildER(X, sheet('bad2.xlsx', [['Scheme Name', 'Ratio', 'Base Expratio']]), {}); } catch (e) { threw2 = /columns not found/.test(e.message); }
ok(threw2, '8. an earlier-layout sheet without the direct columns throws "columns not found"');
let threw3 = ''; try { buildER(X, sheet('bad3.xlsx', [['x'], hdrC.map(h => h === 'EXR_Dir Plan Base Expense Ratio (%)' ? 'EXR_Dir Plan Base Expense Ratio %' : h), [1, 'Alpha Flexi Cap Fund-Reg(G)', 46356, 2.19, 1.78, 0.67, 0.49, 'Nil']]), {}); } catch (e) { threw3 = e.message; }
ok(/not recognised/.test(threw3) && /dir plan base/.test(threw3), '8. a query sheet with a misspelt direct-base header throws and names the column');
ok(same(PREV, { 'Epsilon Index Fund-Reg(G)': { r: 0.005, d: 0.0021 }, 'Epsilon Index Fund(G)-Direct Plan': { r: 0.0021, d: null }, 'Zeta Old Fund-Reg(G)': { r: 0.01, d: 0.004 } }), '6. the previous table passed in is not changed');
fs.rmSync(dir, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
