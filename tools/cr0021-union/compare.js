/* ============================================================================
   CR-0021: the union measurement's table. For every spelling and universe,
   the record on main ("before") against this build ("after"), classed as the
   spelling's OWN scheme, ANOTHER scheme or NONE. A spelling with no source key
   is classed SAME or CHANGED against main.

   node tools/cr0021-union/compare.js <spellings.json> <page-before> <page-after> <app-before> <app-after> <out.tsv>

   The table lists every row that reads another scheme after, and every row
   that read its own scheme before and does not now; the first line counts
   them. The reason column names the rule each listed row falls under.
   ========================================================================== */
'use strict';
const fs = require('fs');

const strip = (k) => String(k).replace(/\(adjusted\)/ig, ' ')
  .replace(/\((g|idcw|d|dd|wd|b)\)\s*-\s*direct plan\s*$/i, '').replace(/-\s*direct plan\s*$/i, '')
  .replace(/-reg\s*\((g|idcw|d|dd|wd|b)\)\s*$/i, '').replace(/\((g|idcw|d|dd|wd|b)\)\s*$/i, '').trim();
const sid = (k) => strip(k).toLowerCase().replace(/zerodha case/g, 'zerodha').replace(/exchange traded funds?/g, 'etf').replace(/fund of funds?/g, 'fof').replace(/[^a-z0-9]/g, '');
const words = (k) => strip(k).toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').replace(/large\s*(&|and)?\s*mid\s*cap/g, 'largemidcap').replace(/exchange traded funds?/g, 'etf').replace(/fund of funds?/g, 'fof').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
  .filter((w) => w && !['etf', 'etfs', 'bees', 'fund', 'funds', 'index', 'fof', 'fofs', 'reg', 'g', 'india', 'of', 'the', 'plan', 'growth'].includes(w)).sort().join(' ');
/* a name's words for a loose check of a listed name without a source key: the house's long forms as short forms,
   numbers apart from letters, plan, option and form words dropped */
const loose = (k) => ' ' + String(k).toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2')
  .replace(/aditya birla sun ?life|aditya birla sl|\babsl\b/g, 'absl').replace(/prudential/g, 'pru').replace(/nippon india/g, 'nippon').replace(/motilal oswal/g, 'motilal')
  .replace(/exchange traded (funds?|scheme)/g, 'etf').replace(/fund of funds?/g, 'fof').replace(/large\s*(&|and)?\s*mid\s*cap/g, 'largemidcap').replace(/[^a-z0-9]+/g, ' ') + ' ';
const LOOSE_DROP = new Set(['fund', 'funds', 'index', 'etf', 'etfs', 'fof', 'fofs', 'plan', 'reg', 'regular', 'direct', 'growth', 'g', 'option', 'idcw', 'cumulative', 'the', 'of', 'india', 'mf', 'mutual', 'scheme', 'and', 'opt']);
const looseSet = (k) => loose(k).trim().split(' ').filter((w) => w && !LOOSE_DROP.has(w)).sort().join(' ');
const isEtf = (k) => /\b(etf|bees)\b/i.test(k) && !/\b(fof|fofs|fund of funds?)\b/i.test(k);
const statesOption = (n) => /\b(reg|regular|direct|dir|growth(?!\s*\d)|gr|idcw|dividend|div|bonus|payout|reinvestment|plan|option)\b|\(\s*g\s*\)/i.test(n);

const PAGE_U = ['R', 'D', 'SIF', 'EQ', 'DB', 'HY', 'RISK', 'ER', 'MGR'];
const APP_U = ['R', 'D', 'SIF'];

function cls(o, r) {
  if (r == null) return 'none';
  return sid(r) === sid(o.src) ? 'own' : 'other';
}

function reason(o, u, b, a, before, after, rb, ra) {
  if (a === 'own') return 'own';
  if (b === 'other' && a === 'other' && before === after) return 'another on main, unchanged';
  if (isEtf(o.src) && statesOption(o.name) && !/\b(etf|bees|exchange traded)\b/i.test(o.name)) {
    if (a === 'none') return 'ETF named with a plan or option: refused its ETF (D249 rule 1); no record';
    if (words(after) === words(o.src)) return 'ETF named with a plan or option: refused its ETF (D249 rule 1); reads the house fund of the same index';
  }
  const saysEtf = /\b(etf|bees|exchange traded)\b/i.test(o.name) && !/\b(fof|fofs|fund of funds?)\b/i.test(o.name);
  if (saysEtf && !isEtf(o.src)) {
    if (a === 'none') return 'says ETF, made from a key that is not an ETF: ETF records only (D249 rule 1); no record';
    if (isEtf(after) && words(after) === words(o.src)) return 'says ETF, made from a key that is not an ETF: ETF records only (D249 rule 1); reads the ETF of the same scheme name';
  }
  if (u === 'D' && b === 'own' && a === 'other' && rb && ra && ra.R && rb.R === ra.R && sid(ra.R) !== sid(o.src)) return 'Direct follows the Regular record, which reads another scheme on main and now (listed under R)';
  if (u === 'D' && b === 'own' && a === 'none') return 'Direct: no Direct plan of this key (sub-plan or one-plan key)';
  if (b === 'own' && a === 'other' && isEtf(after) && !isEtf(o.src) && words(after) === words(o.src) && !statesOption(o.name)) return 'bare name of an index the house runs as an ETF and as an index fund (keys alike but for a joined number or form word): reads the ETF (D249 rule 1: a bare name may take the ETF)';
  if (!/\b(fund|etf|fof|bees|plan|scheme)\b/i.test(o.name) && /^(nifty|bse|s&p|sensex|crisil|msci|nasdaq)/i.test(o.name) && (u === 'EQ' || u === 'DB' || u === 'HY')) return 'index name (a benchmark row), read against a look-through block of funds';
  if (a === 'none') return 'own on main, none now';
  if (b === 'other') return 'another on main, another now';
  return 'another now';
}

function compare(spellings, PB, PA, AB, AA) {
  const rows = [];
  const count = {};
  const bump = (k) => { count[k] = (count[k] || 0) + 1; };
  for (const [dash, B, A, US] of [['page', PB, PA, PAGE_U], ['app', AB, AA, APP_U]]) {
    for (const o of spellings) {
      const rb = B[o.name], ra = A[o.name];
      if (!rb || !ra) continue;
      for (const u of US) {
        if (!(u in rb) && !(u in ra)) continue;   /* a look-through block the spelling's scheme is not read against */
        const before = rb[u] ?? null, after = ra[u] ?? null;
        if (!o.src) {
          let t = before === after ? 'same' : 'changed';
          if (t === 'changed' && after != null && looseSet(after) === looseSet(o.name)) t = 'changed to the record of the same words';
          else if (t === 'changed' && before != null && after == null && looseSet(before) !== looseSet(o.name)) t = 'changed from another record to none';
          bump(dash + ' ' + u + ' nosrc ' + t);
          if (t !== 'same') rows.push([dash, u, 'nosrc ' + t, o.name, '', before ?? '-', after ?? '-', t === 'changed' ? 'no source key: checked by hand' : 'no source key: the record now is the name\'s own words']);
          continue;
        }
        const b = cls(o, before), a = cls(o, after);
        bump(dash + ' ' + u + ' ' + b + '>' + a);
        if (a === 'other' || (b === 'own' && a !== 'own')) rows.push([dash, u, b + '>' + a, o.name, o.src, before ?? '-', after ?? '-', reason(o, u, b, a, before, after, rb, ra)]);
      }
    }
  }
  return { rows, count };
}

module.exports = { compare, sid, cls };

if (require.main === module) {
  const [sp, pb, pa, ab, aa, out] = process.argv.slice(2);
  if (!out) { console.error('usage: node tools/cr0021-union/compare.js <spellings.json> <page-before> <page-after> <app-before> <app-after> <out.tsv>'); process.exit(2); }
  const rd = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  const { rows, count } = compare(rd(sp), rd(pb), rd(pa), rd(ab), rd(aa));
  const tally = {};
  for (const r of rows) { const k = r[0] + ' ' + r[2] + ' | ' + r[7]; tally[k] = (tally[k] || 0) + 1; }
  const lostOwn = rows.filter((r) => /^own>(none|other)$/.test(r[2])).length;
  const newOther = rows.filter((r) => r[2] === 'own>other' || r[2] === 'none>other').length;
  const otherOther = rows.filter((r) => r[2] === 'other>other').length;
  const head = '# CR-0021 union measurement: ' + rd(sp).length + ' spellings; listed rows ' + rows.length + ' (own->another or own->none ' + lostOwn + ', newly another ' + newOther + ', another before and after ' + otherOther + ')';
  const lines = [head];
  for (const k of Object.keys(tally).sort()) lines.push('# ' + tally[k] + '\t' + k);
  for (const k of Object.keys(count).sort()) lines.push('# count\t' + k + '\t' + count[k]);
  lines.push(['dashboard', 'universe', 'main>now', 'spelling', 'own key', 'record on main', 'record now', 'reason'].join('\t'));
  for (const r of rows) lines.push(r.join('\t'));
  fs.writeFileSync(out, lines.join('\n') + '\n');
  console.log(head);
  for (const k of Object.keys(tally).sort()) console.log(tally[k] + '\t' + k);
}
