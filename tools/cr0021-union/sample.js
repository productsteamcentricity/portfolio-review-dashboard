/* ============================================================================
   CR-0021: the union measurement's fixed sample, for the regression tests
   (tools/regression/CR-0021-index-number-names.js on the page,
   tests/parity/index-number-names.test.ts on the new dashboard).
   One spelling in 100 (by a hash of the spelling), kept where it read its own
   scheme on main and reads the same record now: [name, src, u, {universe:
   record}], "=" standing for the source key itself. A spelling that stops
   reading one of those records fails the test.

   node tools/cr0021-union/sample.js <spellings.json> <page-before> <page-after> <app-before> <app-after> <out.json>
   ========================================================================== */
'use strict';
const fs = require('fs');
const crypto = require('crypto');
const { cls } = require('./compare.js');

const [sp, pb, pa, ab, aa, out] = process.argv.slice(2);
if (!out) { console.error('usage: node tools/cr0021-union/sample.js <spellings.json> <page-before> <page-after> <app-before> <app-after> <out.json>'); process.exit(2); }
const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const S = rd(sp), PB = rd(pb), PA = rd(pa), AB = rd(ab), AA = rd(aa);
const pick = (n) => crypto.createHash('md5').update(n).digest()[0] % 100 === 0;
const PAGE_U = ['R', 'D', 'SIF', 'EQ', 'DB', 'HY', 'RISK', 'ER', 'MGR'], APP_U = ['R', 'D', 'SIF'];
const rows = [], appRows = [];
for (const o of S) {
  if (!o.src || !pick(o.name)) continue;
  for (const [B, A, US, into] of [[PB, PA, PAGE_U, rows], [AB, AA, APP_U, appRows]]) {
    const b = B[o.name], a = A[o.name];
    if (!b || !a) continue;
    const rec = {};
    for (const u of US) if (b[u] != null && cls(o, b[u]) === 'own' && a[u] === b[u]) rec[u] = b[u] === o.src ? '=' : b[u];
    if (Object.keys(rec).length) into.push([o.name, o.src, o.u, rec]);
  }
}
fs.writeFileSync(out, JSON.stringify({ note: 'CR-0021 union sample: spellings that read their own scheme on main (6d0d97d3); made by tools/cr0021-union/sample.js', universes: PAGE_U, appUniverses: APP_U, rows, appRows }, null, 0).replace(/\],\[/g, '],\n[') + '\n');
const count = (L) => L.reduce((s, x) => s + Object.keys(x[3]).length, 0);
console.log('sample spellings', rows.length, 'checks', count(rows), '| app spellings', appRows.length, 'checks', count(appRows));
