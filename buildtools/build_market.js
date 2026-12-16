/* ============================================================================
   build_market.js — the month's Market Update slides as editable data
   (MARKET_UPDATE_DATA), read from the owner's pagers deck.

   The deck is read only as a zip of XML (no Office, no new dependency). Six
   slides in a known order and layout are expected:
     1 equity   three charts (global indices, Nifty 50, monthly SIP), the
                sector line and the Top 3 / Bottom 3 boxes
     2 flows    FII / DII net flows (stacked columns) and its notes
     3 debt     three bullet boxes, the G-Sec yield curve, three notes
     4, 5 line  one price series each (Gold, Brent Crude)
     6 outlook  three headed bullet boxes
   Text is copied exactly; chart numbers are the chart's own cached values,
   scaled only by the chart's number format (0.152 with "0.0%" -> 15.2).
   Date categories (Excel serials on a date axis) become "Nov-25" labels in
   date order, as PowerPoint draws them. Empty leftover charts are skipped.

   Hard stops (nothing is written): a slide whose layout is not the known one,
   a chart value that is not a number, a value label on the yield curve that
   does not equal its series' first or last point, a series that cannot be
   named from the slide.

     node buildtools/build_market.js <deck.pptx> [--label "Dec 2026"] [--out <blocks.json>]
   The blocks file is spliced with splice_refresh.js --data-only [--label].
   ========================================================================== */
'use strict';
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');

/* ---------- zip (central directory; stored or deflated entries) ---------- */
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16); const out = {};
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad zip directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28),
      el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl);
    const ds = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28), raw = buf.slice(ds, ds + csize);
    out[name] = () => method === 0 ? raw : zlib.inflateRawSync(raw);
    p += 46 + nl + el + cl;
  }
  return out;
}

/* ---------- XML helpers (the parts are machine-written OOXML) ---------- */
const ent = s => s.replace(/&(lt|gt|quot|apos|amp|#x[0-9a-fA-F]+|#\d+);/g, (m, e) => e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'quot' ? '"' :
  e === 'apos' ? "'" : e === 'amp' ? '&' : String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));
const all = (s, re) => { const o = []; let m; const r = new RegExp(re.source, 'g'); while ((m = r.exec(s))) o.push(m); return o; };
const one = (s, re) => { const m = re.exec(s); return m ? m[1] : null; };
const EMU = 914400, inch = v => Math.round(+v / EMU * 100) / 100;

function paragraphs(x) {
  return all(x, /<a:p>([\s\S]*?)<\/a:p>|<a:p\/>/).map(m => {
    const b = m[1] || '';
    const text = all(b, /<a:t>([\s\S]*?)<\/a:t>|<a:br\b[^>]*\/>/).map(t => t[0].startsWith('<a:br') ? '\n' : ent(t[1])).join('');
    const colours = all(b, /<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/).map(r => one(r[0], /<a:solidFill><a:(?:srgbClr|schemeClr|prstClr) val="([^"]+)"/)).filter(Boolean);
    return { text, bullet: /<a:buChar\b/.test(b) && !/<a:buNone\b/.test(b), colour: colours[0] || null };
  });
}
function shapes(xml, rels) {
  const out = [];
  all(xml, /<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/).forEach(m => {
    const s = m[1], off = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(s);
    if (!off) return;
    const name = ent(one(s, /<p:cNvPr\b[^>]*name="([^"]*)"/) || '');
    const paras = /<p:txBody>/.test(s) ? paragraphs(s.slice(s.indexOf('<p:txBody>'))) : [];
    out.push({ kind: 'sp', name, x: inch(off[1]), y: inch(off[2]), w: inch(off[3]), h: inch(off[4]),
      geom: one(s, /<a:prstGeom prst="([^"]+)"/), paras, text: paras.map(p => p.text).filter(t => t.trim()).join('\n') });
  });
  all(xml, /<p:graphicFrame\b[^>]*>([\s\S]*?)<\/p:graphicFrame>/).forEach(m => {
    const s = m[1], off = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(s), rid = one(s, /<c:chart\b[^>]*r:id="([^"]+)"/);
    if (!off || !rid) return;
    out.push({ kind: 'chart', name: ent(one(s, /<p:cNvPr\b[^>]*name="([^"]*)"/) || ''), x: inch(off[1]), y: inch(off[2]), w: inch(off[3]), h: inch(off[4]), part: rels[rid] });
  });
  return out;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const serialLabel = n => { const d = new Date(Date.UTC(1899, 11, 30) + n * 864e5); return MON[d.getUTCMonth()] + '-' + String(d.getUTCFullYear()).slice(2); };
function pts(x) {
  const o = []; all(x, /<c:pt idx="(\d+)"[^>]*>\s*<c:v>([\s\S]*?)<\/c:v>/).forEach(m => { o[+m[1]] = ent(m[2]); }); return o;
}
/* the chart's number format, as the scale, decimals, thousands separator and bracketed negatives of its labels */
function fmtOf(code) {
  const f = String(code || 'General').split(';')[0], dec = /\.(0+)/.exec(f);
  return { pct: /%/.test(f), dp: dec ? dec[1].length : 0, thou: /#,##0/.test(f), paren: /\\\(|\(/.test(String(code || '').split(';')[1] || '') };
}
function chart(xml, where) {
  const type = /<c:barChart>/.test(xml) ? 'bar' : /<c:lineChart>/.test(xml) ? 'line' : 'other';
  const dateAx = /<c:dateAx>/.test(xml);
  const tb = one(xml, /<c:title>([\s\S]*?)<\/c:title>/);
  const title = tb ? all(tb, /<a:t>([\s\S]*?)<\/a:t>/).map(t => ent(t[1])).join('') : '';
  let fmt = null, catsRaw = null;
  const series = all(xml, /<c:ser>([\s\S]*?)<\/c:ser>/).map((m, k) => {
    const s = m[1], tx = one(s, /<c:tx>([\s\S]*?)<\/c:tx>/), cat = one(s, /<c:cat>([\s\S]*?)<\/c:cat>/) || '', val = one(s, /<c:val>([\s\S]*?)<\/c:val>/) || '';
    const c = pts(cat), v = pts(val);
    if (!fmt) fmt = fmtOf(one(val, /<c:formatCode>([\s\S]*?)<\/c:formatCode>/));
    if (catsRaw && JSON.stringify(c) !== JSON.stringify(catsRaw)) throw new Error(where + ': the series do not share their categories');
    catsRaw = c;
    const values = v.map((x, i) => {
      if (x == null || x === '' || !isFinite(+x)) throw new Error(where + ': series ' + (k + 1) + ' point ' + (i + 1) + ' is not a number (' + JSON.stringify(x) + ')');
      return +x;
    });
    if (values.length !== c.length) throw new Error(where + ': series ' + (k + 1) + ' has ' + values.length + ' values for ' + c.length + ' categories');
    return { name: tx ? ent(one(tx, /<c:v>([\s\S]*?)<\/c:v>/) || '') : '', values };
  });
  if (!series.length) return null;   /* an empty leftover chart */
  let order = catsRaw.map((_, i) => i), cats = catsRaw.slice();
  if (dateAx) {
    if (catsRaw.some(c => !/^\d+$/.test(c))) throw new Error(where + ': a date-axis category is not a date serial');
    order.sort((a, b) => +catsRaw[a] - +catsRaw[b]); cats = order.map(i => serialLabel(+catsRaw[i]));
  }
  const scale = fmt.pct ? 100 : 1;
  /* toFixed(10) only removes binary noise (0.152*100 = 15.200000000000001); no digit of the deck is changed */
  series.forEach(s => { s.values = order.map(i => Number((s.values[i] * scale).toFixed(10))); });
  return { type, dir: one(xml, /<c:barDir val="(\w+)"/) || null, grouping: one(xml, /<c:grouping val="(\w+)"/), title, cats, series,
    fmt: { suffix: fmt.pct ? '%' : '', dp: fmt.dp, thou: fmt.thou, paren: fmt.paren } };
}

/* ---------- the deck ---------- */
function readDeck(file) {
  const Z = unzip(fs.readFileSync(file)); const get = n => { if (!Z[n]) throw new Error('part missing: ' + n); return Z[n]().toString('utf8'); };
  const pres = get('ppt/presentation.xml'), prels = get('ppt/_rels/presentation.xml.rels');
  const relmap = x => { const o = {}; all(x, /<Relationship\b[^>]*\/>/).forEach(m => { o[one(m[0], /Id="([^"]+)"/)] = one(m[0], /Target="([^"]+)"/); }); return o; };
  const pr = relmap(prels);
  return all(pres, /<p:sldId\b[^>]*r:id="([^"]+)"/).map((m, k) => {
    const part = path.posix.join('ppt', pr[m[1]]), rels = relmap(get(path.posix.join(path.posix.dirname(part), '_rels', path.posix.basename(part) + '.rels')));
    const abs = {}; Object.keys(rels).forEach(r => { abs[r] = rels[r].charAt(0) === '/' ? rels[r].slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(part), rels[r])); });
    const list = shapes(get(part), abs);
    list.filter(s => s.kind === 'chart').forEach(s => { s.chart = chart(get(s.part), 'slide ' + (k + 1) + ' ' + s.name); });
    return { n: k + 1, shapes: list };
  });
}

/* ---------- the six known layouts ---------- */
function build(deck) {
  const stop = (n, m) => { throw new Error('slide ' + n + ': ' + m + ' (the layout is not the known one; nothing was written)'); };
  const cx = s => s.x + s.w / 2, cy = s => s.y + s.h / 2, inside = (s, f) => cx(s) >= f.x && cx(s) <= f.x + f.w && cy(s) >= f.y && cy(s) <= f.y + f.h;
  if (deck.length !== 6) throw new Error('the deck has ' + deck.length + ' slides; the known layout has 6 (nothing was written)');
  const parts = d => {
    const title = d.shapes.filter(s => /^Title\b/.test(s.name));
    if (title.length !== 1 || !title[0].text) stop(d.n, 'no single title');
    const charts = d.shapes.filter(s => s.kind === 'chart' && s.chart);
    const texts = d.shapes.filter(s => s.kind === 'sp' && s.text.trim() && !/^Title\b|^Slide Number/.test(s.name));
    return { title: title[0].text, charts, texts };
  };
  const bullets = (n, s) => {
    const ps = s.paras.filter(p => p.text.trim());
    if (!ps.length || ps.some(p => !p.bullet)) stop(n, '"' + s.name + '" is not a bulleted box');
    return ps.map(p => p.text);
  };
  const byY = (a, b) => a.y - b.y, byX = (a, b) => a.x - b.x;
  const out = [];

  /* 1. equity */
  (function (d) {
    const P = parts(d), c = P.charts.map(f => f.chart);
    const glob = P.charts.find(f => f.chart.type === 'bar' && f.chart.dir === 'col' && f.chart.series.length === 2);
    const nifty = P.charts.find(f => f.chart.type === 'bar' && f.chart.dir === 'col' && f.chart.series.length === 1);
    const sip = P.charts.find(f => f.chart.type === 'bar' && f.chart.dir === 'bar' && f.chart.series.length === 1);
    if (c.length !== 3 || !glob || !nifty || !sip) stop(d.n, 'expected the global-indices, Nifty 50 and SIP charts');
    const boxes = P.texts.filter(s => s.geom === 'rect' && !/^TextBox/.test(s.name)), tbs = P.texts.filter(s => /^TextBox/.test(s.name));
    const left = boxes.filter(s => cx(s) < glob.x + glob.w / 2).sort(byY), right = boxes.filter(s => cx(s) >= glob.x + glob.w / 2).sort(byY);
    if (left.length !== 4 || right.length !== 4) stop(d.n, 'expected two columns of four sector boxes');
    const nNote = tbs.filter(s => inside(s, nifty)), sNote = tbs.filter(s => inside(s, sip));
    const rest = tbs.filter(s => nNote.indexOf(s) < 0 && sNote.indexOf(s) < 0);
    const sector = rest.filter(s => cx(s) < nifty.x), sipHead = rest.filter(s => cx(s) >= nifty.x);
    if (nNote.length !== 1 || sNote.length !== 1 || sector.length !== 1 || sipHead.length !== 1) stop(d.n, 'expected one note per chart, the sector line and the SIP heading');
    out.push({ layout: 'equity', title: P.title, sector: sector[0].text,
      top: { head: left[0].text, items: left.slice(1).map(s => s.text) }, bottom: { head: right[0].text, items: right.slice(1).map(s => s.text) },
      global: Object.assign(glob.chart, { note: '' }), nifty: Object.assign(nifty.chart, { note: nNote[0].text }),
      sip: Object.assign(sip.chart, { title: sipHead[0].text, note: sNote[0].text }) });
  })(deck[0]);

  /* 2. institutional flows */
  (function (d) {
    const P = parts(d);
    if (P.charts.length !== 1 || P.charts[0].chart.grouping !== 'stacked' || P.charts[0].chart.series.length !== 2) stop(d.n, 'expected one stacked FII / DII chart');
    const f = P.charts[0], tbs = P.texts.filter(s => !/^(FII|DII)$/.test(s.text.trim()));
    const sub = tbs.filter(s => cy(s) < f.y), axis = tbs.filter(s => cy(s) >= f.y && cx(s) < f.x + 0.3).sort(byY), note = tbs.filter(s => cy(s) >= f.y && cx(s) >= f.x + 0.3);
    if (sub.length !== 1 || axis.length !== 2 || note.length !== 1) stop(d.n, 'expected a subtitle, two axis words and one note');
    out.push({ layout: 'flows', title: P.title, subtitle: sub[0].text, up: axis[0].text, down: axis[1].text, note: note[0].text, chart: f.chart });
  })(deck[1]);

  /* 3. debt */
  (function (d) {
    const P = parts(d);
    if (P.charts.length !== 1 || P.charts[0].chart.type !== 'line' || P.charts[0].chart.series.length !== 2) stop(d.n, 'expected one yield-curve chart with two lines');
    const f = P.charts[0], ch = f.chart;
    const boxes = P.texts.filter(s => s.geom === 'roundRect').sort(byX);
    const vals = P.texts.filter(s => /^\d+(\.\d+)?%$/.test(s.text.trim())), dates = P.texts.filter(s => /^\d{2}-[A-Z][a-z]{2}-\d{2}$/.test(s.text.trim()));
    const restT = P.texts.filter(s => boxes.indexOf(s) < 0 && vals.indexOf(s) < 0 && dates.indexOf(s) < 0);
    const head = restT.filter(s => cy(s) < f.y), notes = restT.filter(s => s.x > f.x + f.w - 0.1).sort(byY), xTitle = restT.filter(s => inside(s, f));
    if (boxes.length !== 3 || vals.length !== 4 || dates.length !== 2 || head.length !== 1 || notes.length !== 3 || xTitle.length !== 1) stop(d.n, 'expected three boxes, a heading, the curve\'s labels and three notes');
    /* each line is named by the date label written in its colour; its end labels must be its own first and last points */
    const colour = s => (s.paras.find(p => p.text.trim()) || {}).colour;
    ch.series.forEach((s, k) => {
      const ends = [s.values[0], s.values[s.values.length - 1]].map(v => v.toFixed(2) + '%');
      const mine = vals.filter(v => ends.indexOf(v.text.trim()) >= 0);
      if (mine.length !== 2 || colour(mine[0]) !== colour(mine[1])) stop(d.n, 'line ' + (k + 1) + '\'s end labels do not match its first and last points');
      const dl = dates.filter(t => colour(t) === colour(mine[0]));
      if (dl.length !== 1) stop(d.n, 'line ' + (k + 1) + ' cannot be named from a date label of its colour');
      s.name = dl[0].text.trim();
    });
    if (ch.series[0].name === ch.series[1].name) stop(d.n, 'both lines carry the same date');
    ch.fmt.suffix = '%';   /* the curve's labels on the slide carry % (checked above) */
    out.push({ layout: 'debt', title: P.title, boxes: boxes.map(b => bullets(d.n, b)), heading: head[0].text, xTitle: xTitle[0].text,
      chart: ch, notes: notes.map(s => s.text) });
  })(deck[2]);

  /* 4, 5. one price line each */
  [deck[3], deck[4]].forEach(d => {
    const P = parts(d);
    if (P.charts.length !== 1 || P.charts[0].chart.type !== 'line' || P.charts[0].chart.series.length !== 1) stop(d.n, 'expected one price line');
    const f = P.charts[0], yT = P.texts.filter(s => cx(s) < f.x), nm = P.texts.filter(s => cx(s) >= f.x);
    if (yT.length !== 1 || nm.length !== 1) stop(d.n, 'expected an axis title and the commodity\'s name');
    f.chart.series[0].name = nm[0].text;
    out.push({ layout: 'line', title: P.title, name: nm[0].text, yTitle: yT[0].text, chart: f.chart });
  });

  /* 6. outlook */
  (function (d) {
    const P = parts(d);
    if (P.charts.length) stop(d.n, 'expected no chart');
    const boxes = P.texts.filter(s => s.geom === 'roundRect').sort(byY), heads = P.texts.filter(s => s.geom !== 'roundRect').sort(byY);
    if (boxes.length !== 3 || heads.length !== 3 || heads.some((h, i) => h.y > boxes[i].y)) stop(d.n, 'expected three headings, each above its box');
    out.push({ layout: 'outlook', title: P.title, sections: heads.map((h, i) => ({ head: h.text, items: bullets(d.n, boxes[i]) })) });
  })(deck[5]);
  return out;
}

if (require.main === module) {
  const src = process.argv[2], arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
  if (!src || /^--/.test(src)) { console.error('usage: node buildtools/build_market.js <deck.pptx> [--label "Dec 2026"] [--out <blocks.json>]'); process.exit(2); }
  let slides;
  try { slides = build(readDeck(src)); } catch (e) { console.error('HARD STOP: ' + e.message); process.exit(1); }
  const label = arg('label') || '';
  const data = { label, slides };
  const out = arg('out') || path.join(__dirname, 'out', 'market_blocks.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ blocks: { MARKET_UPDATE_DATA: data }, report: { source: path.basename(src), slides: slides.map(s => s.layout) } }, null, 1));
  slides.forEach((s, i) => console.log('  slide ' + (i + 1) + '  ' + s.layout.padEnd(8) + ' ' + s.title));
  console.log('wrote ' + out + '  (' + slides.length + ' slides' + (label ? ', label ' + label : '') + ')');
}
module.exports = { readDeck, build, unzip };
