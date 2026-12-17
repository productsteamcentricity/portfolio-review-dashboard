/* ============================================================================
   build_pms_aif.js — PMS_PERF, AIF_PERF and PA_BENCH from the Products Team's
   "PMS and AIF Performance" workbook (sheets Equity PMS, Equity AIF, Debt PMS)
   and, for an instrument the workbook does not have, its page in the Monthly
   Investment Reckoner (pms-aif-map.json, onePagers). CR-0018.

   Rules:
     - every strategy row of the workbook must be named in pms-aif-map.json,
       mapped to an entry of the page or listed as new: an unknown row stops;
     - returns are replaced whole per entry, never period by period; a period
       the source shows as "-" is empty;
     - AUM, market-cap split, inception and category come from the source; a
       field the source leaves out keeps the entry's own (AUM and split are
       emptied instead when the one-pager says keepMcap false);
     - an entry of another date than the sheet's carries asOn ("^" in the
       workbook); returns before fees ("**") carry a note;
     - an entry no source has keeps its figures and carries their date: for a
       PMS the date on its own row of the vendor file it came from
       (--vendor; a row whose returns differ from the entry's stops the build),
       for an AIF --aif-date;
     - PA_BENCH is the page's own benchmark block at the tables' date (run this
       BEFORE the monitor of a later date is spliced), with BSE 500 from the
       workbook's "BSE 500 - TRI" row. The workbook's other TRI rows must agree
       with the block to the rounding, which proves the two are of one date.

     node buildtools/build_pms_aif.js --src "<workbook.xlsx>" --date "30 Nov 2026"
          --marked-date "31 Oct 2026" --vendor "<PMS_Scheme Performance.xlsx>"
          --aif-date "30 Jun 2026" --out <blocks.json>
   ========================================================================== */
'use strict';
const fs = require('fs'); const path = require('path');
const X = require('./xlsx-embedded.js');
const { load } = require('../tools/engine-host.js');
const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
const stop = m => { console.error('HARD STOP: ' + m); process.exit(1); };
const [SRC, DATE, MARKED, VENDOR, AIFDATE, OUT] = ['src', 'date', 'marked-date', 'vendor', 'aif-date', 'out'].map(arg);
if (!SRC || !DATE || !MARKED || !VENDOR || !AIFDATE || !OUT) stop('usage: see the header');
const MAP = JSON.parse(fs.readFileSync(path.join(__dirname, 'pms-aif-map.json'), 'utf8'));
const REF = load().REF; const copy = v => JSON.parse(JSON.stringify(v));
if ((REF.DATA_DATES || {}).performance !== DATE) stop('the page\'s benchmark block is as on ' + REF.DATA_DATES.performance + ', not ' + DATE);
const OUTB = { PMS_PERF: copy(REF.PMS_PERF), AIF_PERF: copy(REF.AIF_PERF) };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const num = v => typeof v === 'number' && isFinite(v) ? v : null;
const pct = v => num(v) == null ? null : Math.round(v * 1e6) / 1e4;
const iso = v => {
  const m = /^(\d{1,2})-([A-Z][a-z]{2})-(\d{2})$/.exec(clean(v)); if (m) return '20' + m[3] + '-' + String(MON.indexOf(m[2]) + 1).padStart(2, '0') + '-' + m[1].padStart(2, '0');
  if (num(v) != null) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  return '';
};
const R_PMS = ['1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', 'SI'], R_AIF = ['1M', '3M', '6M', '1Y', '3Y', '5Y', 'SI'];
const headKey = t => ({ '1 M': '1M', '3 M': '3M', '6 M': '6M', '1 Y': '1Y', '2 Y': '2Y', '3 Y': '3Y', '5 Y': '5Y', '10 Y': '10Y', SI: 'SI' })[clean(t)] || null;

/* ---------- the workbook ---------- */
const wb = X.read(fs.readFileSync(SRC), { type: 'buffer', raw: true });
const touched = new Set(), report = [], benchRows = {};
for (const [sheet, conf] of Object.entries(MAP.sheets)) {
  if (!wb.Sheets[sheet]) stop('sheet "' + sheet + '" not found');
  const rows = X.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: null, raw: true });
  const h = rows.findIndex(r => r && clean(r[0]) === 'Strategy'); if (h < 0) stop(sheet + ': no "Strategy" header');
  const want = clean(rows[1] && rows[1][0]); const d = /as on (\w+) (\d{1,2})\w*, (\d{4})/.exec(want);
  if (!d || d[2] + ' ' + d[1].slice(0, 3) + ' ' + d[3] !== DATE) stop(sheet + ': the sheet says "' + want + '", expected ' + DATE);
  const col = {}; rows[h].forEach((t, i) => { const k = headKey(t); if (k) col[k] = i; });
  const mc = rows[h].findIndex(t => clean(t) === 'Market Allocation');
  const hasMc = mc >= 0 && /large/i.test(clean(rows[h + 1][mc]));
  const keys = conf.block === 'PMS_PERF' ? R_PMS : R_AIF, names = MAP.names[sheet] || {}, adds = MAP.new[sheet] || {};
  keys.forEach(k => { if (col[k] == null && !(sheet === 'Debt PMS' && /^[35]Y$/.test(k))) stop(sheet + ': column ' + k + ' not found'); });
  let group = '', bench = false, seen = 0;
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i] || [], raw = clean(r[0]); if (!raw) { if (seen && !rows[i + 1]) break; continue; }
    const filled = r.slice(1).some(v => v != null && clean(v) !== '');
    if (!filled) { if (/^Benchmark/i.test(raw)) { bench = true; continue; } if (conf.categories[raw]) { group = raw; continue; } break; }   /* the notes start */
    const name = raw.replace(/\s*(\^|\*\*)$/, '');
    if (bench || /^(nifty|bse|crisil)/i.test(name)) { if (bench) (benchRows[sheet] = benchRows[sheet] || {})[name] = Object.fromEntries(Object.keys(col).map(k => [k, pct(r[col[k]])])); continue; }
    if (!group) stop(sheet + ': "' + name + '" has no group above it');
    const look = names[name] ? name : group + ' / ' + name, isNew = !names[name], key = names[name] || adds[name] || adds[look];
    if (!key) stop(sheet + ': "' + name + '" is not in pms-aif-map.json');
    const B = OUTB[conf.block], old = B[key];
    if (!isNew && !old) stop('"' + key + '" is not on the page'); if (isNew && old) stop('"' + key + '" is listed as new but is on the page');
    if (touched.has(conf.block + key)) stop('"' + key + '" is written twice');
    const rec = { aum: num(r[2]), category: old && old.category && conf.block === 'AIF_PERF' ? old.category : conf.categories[group], inception: iso(r[1]) || (old && old.inception) || '', r: {} };
    if (rec.aum != null) rec.aum = Math.round(rec.aum);
    if (rec.aum == null && MAP.sharedAum[key]) rec.aum = B[MAP.sharedAum[key]].aum;
    keys.forEach(k => { rec.r[k] = col[k] == null ? null : pct(r[col[k]]); });
    if (hasMc) rec.mcap = { Large: pct(r[mc]), Mid: pct(r[mc + 1]), Small: pct(r[mc + 2]), Others: pct(r[mc + 3]) };
    else if (old && old.mcap) rec.mcap = old.mcap;
    if (/\^$/.test(raw)) rec.asOn = MARKED;
    const notes = (/\*\*$/.test(raw) ? ['returns before fees'] : []).concat(MAP.notes[key] || []); if (notes.length) rec.note = notes.join('; ');
    B[key] = rec; touched.add(conf.block + key); seen++;
    report.push({ sheet, row: i + 1, source: raw, key, isNew, before: old ? { aum: old.aum, r: old.r } : null, after: { aum: rec.aum, r: rec.r } });
  }
  const unused = Object.values(names).concat(Object.values(adds)).filter(k => !touched.has(conf.block + k));
  if (unused.length) stop(sheet + ': in the map but not in the sheet: ' + unused.join(' | '));
  console.log(sheet + ': ' + seen + ' strategies');
}

/* ---------- one-pagers ---------- */
for (const p of MAP.onePagers) {
  const B = OUTB[p.block], old = B[p.name];
  if (!!old === !!p.new) stop('one-pager "' + p.name + '": ' + (old ? 'already' : 'not') + ' on the page');
  if (touched.has(p.block + p.name)) stop('"' + p.name + '" is in the workbook; its one-pager is not needed');
  const rec = { aum: p.aum === undefined ? (old ? old.aum : null) : p.aum, category: p.category || (old && old.category) || '', inception: p.inception || (old && old.inception) || '', r: p.r };
  rec.mcap = old && p.keepMcap !== false ? old.mcap : { Large: null, Mid: null, Small: null, Others: null };
  if (p.asOn !== DATE) rec.asOn = p.asOn; if (p.note) rec.note = p.note;
  B[p.name] = rec; touched.add(p.block + p.name);
  report.push({ sheet: 'Reckoner page ' + p.page, key: p.name, isNew: !old, before: old ? { aum: old.aum, r: old.r } : null, after: { aum: rec.aum, r: rec.r } });
}

/* ---------- entries no source has: their own date ---------- */
const nkey = s => clean(s).toLowerCase().replace(/aplhasense/g, 'alphasense').replace(/[‘’']/g, '').replace(/[–—-]/g, ' ').replace(/\b(securities|portfolio|pms)\b/g, ' ').replace(/\s+/g, ' ').trim();   /* as refresh_pms_perf.js */
const vw = X.read(fs.readFileSync(VENDOR), { type: 'buffer', raw: true });
const vs = vw.SheetNames.find(n => ((X.utils.sheet_to_json(vw.Sheets[n], { header: 1 })[0]) || []).includes('Scheme Name')); if (!vs) stop('vendor file: no "Scheme Name"');
const vdate = new Map(), vrow = new Map();
const vday = v => { const t = num(v) != null ? new Date(Math.round((v - 25569) * 864e5)) : /^\d{4}-\d\d-\d\d$/.test(clean(v)) ? new Date(clean(v) + 'T00:00:00Z') : null; return t ? t.getUTCDate() + ' ' + MON[t.getUTCMonth()] + ' ' + t.getUTCFullYear() : null; };
const VRET = { '1M': '1 Month', '3M': '3 Month', '6M': '6 Month', '1Y': '1 Year', '2Y': '2 Year', '3Y': '3 Year', '5Y': '5 Year', SI: 'Since Inception' };
const vnum = v => v == null || clean(v) === '' ? null : Number(clean(v).replace(/,/g, ''));
X.utils.sheet_to_json(vw.Sheets[vs], { defval: null }).forEach(r => { const k = nkey(r['Scheme Name']); if (!vrow.has(k) || Object.values(VRET).every(t => vnum(vrow.get(k)['Scheme Return ' + t]) == null)) { vrow.set(k, r); vdate.set(k, vday(r['Risk Ratios Date'])); } });
for (const [b, list] of Object.entries(MAP.retired || {})) for (const [was, now] of Object.entries(list)) {
  if (!OUTB[b][was] || !touched.has(b + now)) stop('retired "' + was + '": not on the page, or its replacement "' + now + '" is not built');
  delete OUTB[b][was];
}
const hasR = r => Object.values(r || {}).some(v => v != null); const dates = {}, undated = [], differ = [];
for (const [k, rec] of Object.entries(OUTB.PMS_PERF)) {
  if (touched.has('PMS_PERF' + k) || !hasR(rec.r)) continue;
  const d = vdate.get(nkey(k)), v = vrow.get(nkey(k)); if (!d) { undated.push(k); continue; }
  /* the date is this row's only when the row's returns are the entry's: another issue of the file has other dates */
  const off = Object.keys(VRET).filter(t => { const a = rec.r[t] == null ? null : rec.r[t], b = vnum(v['Scheme Return ' + VRET[t]]); return a == null ? b != null : b == null || Math.abs(a - b) > 1e-6; });
  if (off.length) { differ.push(k + ' (' + off.join(', ') + ')'); continue; }
  rec.asOn = d; dates[d] = (dates[d] || 0) + 1;
}
if (undated.length) stop(undated.length + ' PMS entries have returns and no date: ' + undated.slice(0, 8).join(' | '));
if (differ.length) stop(differ.length + ' kept PMS entries differ from their vendor row, so this is not the file they came from: ' + differ.slice(0, 8).join(' | '));
const aifOld = Object.keys(OUTB.AIF_PERF).filter(k => !touched.has('AIF_PERF' + k)); aifOld.forEach(k => { OUTB.AIF_PERF[k].asOn = AIFDATE; });

/* in name order, as data/refdata keeps it: two entries that fit a name equally well are taken in this order */
OUTB.AIF_PERF = Object.fromEntries(Object.keys(OUTB.AIF_PERF).sort().map(k => [k, OUTB.AIF_PERF[k]]));

/* ---------- the benchmark rows at the tables' date ---------- */
const PA = copy(REF.BENCH_RET), tri = benchRows['Equity PMS'] || {};
const agree = { 'NIFTY 50 - TRI': 'nifty50', 'Nifty Midcap 150 - TRI': 'niftymidcap150', 'Nifty Smallcap 250 - TRI': 'niftysmallcap250' };
Object.entries(agree).forEach(([n, k]) => { if (!tri[n] || !PA[k]) stop('benchmark row missing: ' + n); Object.entries(tri[n]).forEach(([t, v]) => { if (v != null && Math.abs(v - PA[k].r[t]) > 0.051) stop(n + ' ' + t + ': workbook ' + v + ', page ' + PA[k].r[t]); }); });
const bse = tri['BSE 500 - TRI']; if (!bse) stop('the workbook has no "BSE 500 - TRI" row');
PA.bse500 = { name: 'BSE 500 - TRI', r: bse };

const DD = Object.assign({}, REF.DATA_DATES, { pms: DATE, aif: DATE });
fs.writeFileSync(OUT, JSON.stringify({ blocks: { PMS_PERF: OUTB.PMS_PERF, AIF_PERF: OUTB.AIF_PERF, PA_BENCH: PA, DATA_DATES: DD }, report: { source: path.basename(SRC), rows: report, keptPms: dates, keptAif: aifOld } }));
console.log('one-pagers: ' + MAP.onePagers.length + '; new entries: ' + report.filter(x => x.isNew).length + '; PMS now ' + Object.keys(OUTB.PMS_PERF).length + ', AIF now ' + Object.keys(OUTB.AIF_PERF).length);
console.log('kept PMS entries by date: ' + JSON.stringify(dates)); console.log('kept AIF (' + AIFDATE + '): ' + aifOld.join(' | ')); console.log('wrote ' + OUT);
