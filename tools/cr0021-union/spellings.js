/* ============================================================================
   CR-0021: the spellings of the union measurement (tools/cr0021-union/).
   Every key of every fund universe is written as it is, with its index numbers
   apart and joined, and once for each element DROPPED or ABBREVIATED (one at a
   time): the word ETF, "Exchange Traded Fund", "Fund", "Index Fund", "Index",
   "FoF" / "Fund of Funds", the plan, the option, "Plan", the fund house's long
   and short forms, TRI, "- Growth Option", upper case. Then the realistic
   forms: every Direct key as a base file or a registrar writes it (its scheme
   with " - Direct Plan - Growth", the house's and the plan's long forms, upper
   case, " - Direct Growth"), and every official scheme name the repository
   carries (tests/parity/amfi-names.json: AMFI's names with the vendor key each
   reads) in five forms: " - Direct Plan - Growth", " - Regular Plan - Growth",
   " - Direct Plan - Growth Option", " - Growth", " - IDCW". Extra lists (JSON
   arrays of {name, src?}) are added as given.

   node tools/cr0021-union/spellings.js <root> <out.json> [extra.json ...]
   Each entry: {name, src, u}; src is the key the spelling was made from (its
   own scheme), null for a listed name without one.
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');

const UNIVERSES = ['MF_PERF', 'MF_PERF_DIRECT', 'SIF_PERF', 'EQUITY_ANALYTICS', 'DEBT_ANALYTICS', 'HYBRID_ANALYTICS', 'MF_RISK', 'FUND_MGR'];

/* the fund houses' long and short forms found in the keys (each form is written as each other form) */
const HOUSES = [
  ['Aditya Birla SL', 'Aditya Birla Sun Life', 'ABSL'], ['ICICI Pru', 'ICICI Prudential'], ['Nippon India', 'Nippon'],
  ['Motilal Oswal', 'Motilal'], ['Canara Rob', 'Canara Robeco'], ['Mirae Asset', 'Mirae'], ['Invesco India', 'Invesco'],
  ['PGIM India', 'PGIM'], ['Baroda BNP Paribas', 'Baroda BNP'], ['Mahindra Manulife', 'Mahindra'], ['Kotak', 'Kotak Mahindra'],
  ['Parag Parikh', 'PPFAS'], ['WhiteOak Capital', 'WhiteOak'], ['Bajaj Finserv', 'Bajaj'], ['LIC MF', 'LIC'],
  ['Bank of India', 'BOI'], ['Franklin India', 'Franklin'], ['Mirae Asset', 'Mirae Asset Mutual Fund'], ['Edelweiss', 'Edelweiss MF'],
];

const split = (s) => s.replace(/([A-Za-z]{2,})(\d{2,})/g, '$1 $2');
const glue = (s) => s.replace(/\b(Nifty|Sensex|BSE|Midcap|Smallcap|Next|Nasdaq|Top|Momentum|Quality|Value|Alpha|LargeMidcap|Microcap|MidSmallcap|Bharat|CPSE|PSU|S&P|Total Market|Bank|IT|Auto)\s+(\d{2,4})\b/g, '$1$2');
const tidy = (s) => s.replace(/\s+/g, ' ').replace(/\s*-\s*-\s*/g, '-').replace(/\(\s*\)/g, '').replace(/^[\s-]+|[\s-]+$/g, '').trim();

/* one element at a time: [label, transform] (a transform that changes nothing is skipped) */
const STEPS = [
  ['drop ETF', (k) => k.replace(/\s*\bETF\b\s*/i, ' ')],
  ['ETF as Exchange Traded Fund', (k) => k.replace(/\bETF\b/i, 'Exchange Traded Fund')],
  ['Exchange Traded Fund as ETF', (k) => k.replace(/\bExchange Traded Funds?\b/i, 'ETF')],
  ['drop Exchange Traded Fund', (k) => k.replace(/\s*\bExchange Traded Funds?\b\s*/i, ' ')],
  ['drop Fund', (k) => k.replace(/\s*\bFund\b(?! of)\s*/i, ' ')],
  ['drop Index Fund', (k) => k.replace(/\s*\bIndex Fund\b\s*/i, ' ')],
  ['drop Index', (k) => k.replace(/\s*\bIndex\b\s*/i, ' ')],
  ['drop FoF', (k) => k.replace(/\s*\b(FoFs?|FOFs?|Fund of Funds?)\b\s*/i, ' ')],
  ['FoF as Fund of Funds', (k) => k.replace(/\b(FoF|FOF)\b/, 'Fund of Funds')],
  ['Fund of Funds as FoF', (k) => k.replace(/\bFund of Funds?\b/i, 'FoF')],
  ['FoF as FoFs', (k) => k.replace(/\b(FoF|FOF)\b/, 'FOFs')],
  ['drop the plan', (k) => k.replace(/-\s*Reg\b/i, '').replace(/-\s*Direct Plan\b/i, '').replace(/\bDirect Plan\b/i, '')],
  ['plan written out', (k) => k.replace(/-\s*Reg\b/i, ' - Regular Plan').replace(/-\s*Direct Plan\b/i, ' - Direct')],
  ['drop the option', (k) => k.replace(/\((G|IDCW|Growth)\)/i, '')],
  ['option as Growth', (k) => k.replace(/\(G\)/, ' Growth')],
  ['option as - Growth Option', (k) => k.replace(/\(G\)/, ' - Growth Option')],
  ['drop Plan', (k) => k.replace(/\s*\bPlan\b\s*/i, ' ')],
  ['drop TRI', (k) => k.replace(/\s*-?\s*\bTRI\b\s*/i, ' ')],
  ['upper case', (k) => k.toUpperCase()],
];

function houseSteps(k) {
  const out = [];
  for (const forms of HOUSES) for (const f of forms) {
    const re = new RegExp('^' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b');
    if (!re.test(k)) continue;
    for (const g of forms) if (g !== f) out.push(['house ' + f + ' as ' + g, k.replace(re, g)]);
  }
  return out;
}

/* the long forms a registrar writes (the review's orphan spellings) */
const longForm = (s) => s.replace(/\bICICI Pru\b/, 'ICICI Prudential').replace(/\bSL\b/, 'Sun Life').replace(/\bSav\b/, 'Savings').replace(/\bMod\b/, 'Moderate')
  .replace(/\bProg\b/, 'Progressive').replace(/\bCons\b/, 'Conservative').replace(/HDFC Retirement Fund/, 'HDFC Retirement Savings Fund').replace(/Canara Rob\b/, 'Canara Robeco');
const directBase = (k) => k.replace(/\(adjusted\)/gi, ' ').replace(/\((g|idcw)\)\s*-\s*direct plan\s*$/i, '').replace(/-\s*direct plan\s*$/i, '').replace(/\((g|idcw)\)/i, '').replace(/\s+/g, ' ').trim();
/* an official name's scheme: the name before its plan and option words */
const officialBase = (n) => n.split(/\s*-\s*(?=(?:regular|direct|growth|idcw|dividend|income distribution)\b)|\s+(?=(?:regular|direct)\s+(?:plan|growth)\b)/i)[0].trim();
const OFFICIAL_FORMS = [' - Direct Plan - Growth', ' - Regular Plan - Growth', ' - Direct Plan - Growth Option', ' - Growth', ' - IDCW'];

function generate(root, extras) {
  const rd = (n) => { const p = path.join(root, 'data', 'refdata', n + '.json'); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}; };
  const seen = new Map();
  const add = (name, src, u, how) => { const n = tidy(name); if (!n || seen.has(n)) return; seen.set(n, { name: n, src, u, how }); };
  for (const u of UNIVERSES) {
    const blk = rd(u);
    for (const k of Object.keys(blk)) {
      const e = blk[k];
      if (e && typeof e === 'object' && typeof e.pcls === 'string' && (e.pcls === 'PMS' || e.pcls === 'AIF')) continue;
      add(k, k, u, 'as written'); add(split(k), k, u, 'apart'); add(glue(k), k, u, 'joined');
      for (const [how, f] of STEPS) { const v = f(k); if (v !== k) add(v, k, u, how); }
      for (const [how, v] of houseSteps(k)) add(v, k, u, how);
    }
  }
  for (const k of Object.keys(rd('MF_PERF_DIRECT'))) {
    const b = directBase(k);
    for (const n of [b + ' - Direct Plan - Growth', longForm(b) + ' - Direct Plan - Growth', longForm(b).toUpperCase() + ' - DIRECT PLAN - GROWTH', longForm(b.replace(/-/g, ' - ')) + ' - Direct Growth']) add(n, k, 'MF_PERF_DIRECT', 'registrar form');
  }
  const amfi = path.join(root, 'tests', 'parity', 'amfi-names.json');
  if (fs.existsSync(amfi)) for (const p of JSON.parse(fs.readFileSync(amfi, 'utf8')).pairs) {
    if (!p.vendorKey || !p.amfiName) continue;
    const b = officialBase(p.amfiName);
    for (const sfx of OFFICIAL_FORMS) add(b + sfx, p.vendorKey, 'MF_PERF', 'official name');
  }
  for (const file of extras) {
    for (const o of JSON.parse(fs.readFileSync(file, 'utf8'))) add(o.name, o.src || null, o.u || (o.src ? 'MF_PERF' : null), 'listed');
  }
  return [...seen.values()];
}

module.exports = { generate, STEPS, HOUSES };

if (require.main === module) {
  const [root, out, ...extras] = process.argv.slice(2);
  if (!root || !out) { console.error('usage: node tools/cr0021-union/spellings.js <root> <out.json> [extra.json ...]'); process.exit(2); }
  const all = generate(root, extras);
  fs.writeFileSync(out, JSON.stringify(all));
  console.log('spellings', all.length);
}
