/* ============================================================================
   CR-0023: the look-through rows of the union measurement, both ways. For
   every spelling and the look-through block the page reads it against (EQ,
   DB or HY, page.js blockOf), the page's record on CR-0021's page ("before")
   and now ("after"), and the new dashboard's record in the same block, each
   classed as the spelling's OWN scheme, ANOTHER scheme or NONE (compare.js
   sid: the key without its plan and option). A spelling with no source key is
   classed SAME or CHANGED.

   node tools/cr0021-union/lookthrough.js <spellings.json> <page-before> <page-after> <app-after> <out.tsv>

   The table lists every row whose class changes, every row that reads another
   scheme after, and every row where the page and the new dashboard read
   different schemes after; the head counts them per block.
   ========================================================================== */
'use strict';
const fs = require('fs');
const { sid } = require('./compare.js');

const cls = (src, r) => (r == null ? 'none' : sid(r) === sid(src) ? 'own' : 'other');
const scheme = (r) => (r == null ? '-' : sid(r));

function measure(spellings, PB, PA, AA) {
  const count = {}, rows = [];
  const bump = (k) => { count[k] = (count[k] || 0) + 1; };
  for (const o of spellings) {
    const rb = PB[o.name], ra = PA[o.name], aa = AA[o.name];
    if (!rb || !ra) continue;
    for (const u of ['EQ', 'DB', 'HY']) {
      if (!(u in rb) && !(u in ra)) continue;
      const before = rb[u] ?? null, after = ra[u] ?? null, app = aa ? aa[u] ?? null : null;
      const agree = scheme(after) === scheme(app);
      if (!o.src) {
        const t = before === after ? 'same' : 'changed';
        bump(u + ' nosrc ' + t);
        bump(u + ' nosrc pages ' + (agree ? 'agree' : 'differ'));
        if (t !== 'same' || !agree) rows.push([u, 'nosrc ' + t, agree ? 'agree' : 'differ', o.name, '', before ?? '-', after ?? '-', app ?? '-']);
        continue;
      }
      const b = cls(o.src, before), a = cls(o.src, after), n = cls(o.src, app);
      bump(u + ' ' + b + '>' + a);
      bump(u + ' app ' + n);
      bump(u + ' pages ' + (agree ? 'agree' : 'differ'));
      if (b === 'own' && a === 'own' && before !== after) bump(u + ' own>own other variant');
      if (b !== a || a === 'other' || !agree || (b === 'own' && before !== after)) rows.push([u, b + '>' + a, agree ? 'agree' : 'differ (app ' + n + ')', o.name, o.src, before ?? '-', after ?? '-', app ?? '-']);
    }
  }
  return { count, rows };
}

module.exports = { measure };

if (require.main === module) {
  const [sp, pb, pa, aa, out] = process.argv.slice(2);
  if (!out) { console.error('usage: node tools/cr0021-union/lookthrough.js <spellings.json> <page-before> <page-after> <app-after> <out.tsv>'); process.exit(2); }
  const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  const { count, rows } = measure(rd(sp), rd(pb), rd(pa), rd(aa));
  const lines = ['# CR-0023 look-through rows: ' + rows.length + ' listed'];
  for (const k of Object.keys(count).sort()) lines.push('# count\t' + k + '\t' + count[k]);
  lines.push(['block', 'before>after', 'page vs app after', 'spelling', 'own key', 'record before', 'record after', 'record app'].join('\t'));
  for (const r of rows) lines.push(r.join('\t'));
  fs.writeFileSync(out, lines.join('\n') + '\n');
  for (const k of Object.keys(count).sort()) console.log(k + '\t' + count[k]);
}
