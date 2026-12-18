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

     node buildtools/build_market.js <deck.pptx> [--recent <recent.pptx|recent.json>] [--label "Dec 2026"] [--out <blocks.json>]
   --recent adds the two Recent Market Updates slides as slides 7 and 8 (see below).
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

/* ---------- the two Recent Market Updates slides (CR-0019) ----------
   A second, optional input: the owner's two-slide "RECENT MARKET UPDATES" deck (or a JSON of the two slides in the
   data's own shape, for a month whose slides came as pictures and were transcribed). They become slides 7 and 8:
     recentTable    head [5 strings: the first spans the two label columns], rows [8 x {labels [2 strings],
                    values [4 x {text, dir up|down|none, color green|red|''}]}], bullets [rich], sources [strings],
                    note rich
     recentBullets  bullets [rich]
   A rich text is a list of runs {text, bold?, sup?} (sup: raised, as in "11th"). The arrow is read from its own run:
   the glyph gives the direction, the run's colour green (00B050) or red (FF0000); any other colour is a hard stop.
   Text is copied exactly, spaces included. */
const ARROWS = { '▲': 'up', '▼': 'down' }, ARROW_COLOURS = { '00B050': 'green', 'FF0000': 'red' };
function runsOf(p) {
  const out = [];
  all(p, /<a:r>([\s\S]*?)<\/a:r>|<a:br\b[^>]*\/>/).forEach(m => {
    if (!m[1]) { out.push({ text: '\n' }); return; }
    const pr = one(m[1], /(<a:rPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:rPr>))/) || '', t = all(m[1], /<a:t>([\s\S]*?)<\/a:t>/).map(x => ent(x[1])).join('');
    const r = { text: t, bold: /^<a:rPr\b[^>]*\bb="1"/.test(pr), sup: +(one(pr, /\bbaseline="(-?\d+)"/) || 0) > 0,
      colour: one(pr, /<a:solidFill><a:srgbClr val="([0-9A-Fa-f]{6})"/) };
    if (t) out.push(r);
  });
  return out;
}
const tidy = rs => {   /* merge runs of the same look; keep only the bold and sup flags that are set */
  const o = [];
  rs.forEach(r => { const l = o[o.length - 1]; if (l && !!l.bold === !!r.bold && !!l.sup === !!r.sup) l.text += r.text; else { const n = { text: r.text }; if (r.bold) n.bold = true; if (r.sup) n.sup = true; o.push(n); } });
  return o;
};
function recentParas(x) {
  return all(x, /<a:p>([\s\S]*?)<\/a:p>|<a:p\/>/).map(m => {
    const b = m[1] || '', ppr = one(b, /^\s*(<a:pPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:pPr>))/) || '';
    const runs = runsOf(b);
    return { runs, text: runs.map(r => r.text).join(''), bullet: /<a:buChar\b/.test(ppr) && !/<a:buNone\b/.test(ppr) };
  });
}
function readRecentDeck(file) {
  const Z = unzip(fs.readFileSync(file)); const get = n => { if (!Z[n]) throw new Error('part missing: ' + n); return Z[n]().toString('utf8'); };
  const pres = get('ppt/presentation.xml'), prels = get('ppt/_rels/presentation.xml.rels');
  const pr = {}; all(prels, /<Relationship\b[^>]*\/>/).forEach(m => { pr[one(m[0], /Id="([^"]+)"/)] = one(m[0], /Target="([^"]+)"/); });
  return all(pres, /<p:sldId\b[^>]*r:id="([^"]+)"/).map((m, k) => {
    const xml = get(path.posix.join('ppt', pr[m[1]])), texts = [], tables = [];
    all(xml, /<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/).forEach(sm => {
      const s = sm[1], off = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(s);
      if (!off || !/<p:txBody>/.test(s)) return;
      const paras = recentParas(s.slice(s.indexOf('<p:txBody>')));
      texts.push({ name: ent(one(s, /<p:cNvPr\b[^>]*name="([^"]*)"/) || ''), x: inch(off[1]), y: inch(off[2]), w: inch(off[3]), h: inch(off[4]), paras,
        text: paras.map(p => p.text).filter(t => t.trim()).join('\n') });
    });
    all(xml, /<p:graphicFrame\b[^>]*>([\s\S]*?)<\/p:graphicFrame>/).forEach(gm => {
      const s = gm[1], off = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(s);
      if (!off || !/<a:tbl>/.test(s)) return;
      const rows = all(s, /<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/).map(r => all(r[1], /<a:tc\b([^>]*)>([\s\S]*?)<\/a:tc>/).map(c => ({
        span: +(one(c[1], /gridSpan="(\d+)"/) || 1), merged: /hMerge="1"|vMerge="1"/.test(c[1]),
        runs: [].concat.apply([], recentParas(c[2]).map((p, i) => (i ? [{ text: '\n' }] : []).concat(p.runs))) })));
      tables.push({ x: inch(off[1]), y: inch(off[2]), w: inch(off[3]), h: inch(off[4]), rows });
    });
    return { n: k + 1, texts, tables };
  });
}
function buildRecent(deck) {
  const stop = (n, m) => { throw new Error('recent slide ' + n + ': ' + m + ' (the layout is not the known one; nothing was written)'); };
  const TITLE = /^RECENT MARKET UPDATES$/;
  /* the shapes on the slide (an off-slide leftover and the slide number are not), the title in the top band */
  const parts = d => {
    const on = d.texts.filter(s => s.text.trim() && s.y < 7.5 && !/^Slide Number/.test(s.name) && !(s.y > 7 && /^\d+$/.test(s.text.trim())));
    const title = on.filter(s => s.y + s.h / 2 < 0.9);
    if (title.length !== 1 || !TITLE.test(title[0].text.trim())) stop(d.n, 'no single "RECENT MARKET UPDATES" title');
    return { title: title[0].text.trim(), texts: on.filter(s => s !== title[0]) };
  };
  const bulletsOf = (n, s) => {
    const ps = s.paras.filter(p => p.text.trim());
    if (!ps.length || ps.some(p => !p.bullet)) stop(n, 'a text box below the title is not a bulleted list');
    return ps.map(p => tidy(p.runs));
  };
  const slides = deck.filter(d => d.texts.some(s => TITLE.test(s.text.trim()) && s.y + s.h / 2 < 0.9));
  if (slides.length !== 2) throw new Error('the recent deck has ' + slides.length + ' "RECENT MARKET UPDATES" slides; the known layout has 2 (nothing was written)');
  const [d1, d2] = slides;
  /* slide 1: the table, two bullets below it, the source lines (left) and the note (right) */
  const P1 = parts(d1);
  if (d1.tables.length !== 1) stop(d1.n, 'expected one table');
  const T = d1.tables[0], rows = T.rows.map(r => r.filter(c => !c.merged));
  const text = c => c.runs.map(r => r.text).join('');
  if (rows.length !== 9 || rows[0].length !== 5 || rows[0][0].span !== 2 || rows.slice(1).some(r => r.length !== 6))
    stop(d1.n, 'the table is not a heading row (a two-column first cell and four countries) over eight rows of two labels and four values');
  const value = (c, where) => {
    const arrows = c.runs.filter(r => ARROWS[r.text.trim()]), rest = c.runs.filter(r => !ARROWS[r.text.trim()]);
    if (arrows.length > 1) stop(d1.n, where + ' carries ' + arrows.length + ' arrows');
    if (arrows.length && c.runs.slice(c.runs.indexOf(arrows[0]) + 1).some(r => r.text.trim())) stop(d1.n, where + ': the arrow is not at the end of the cell');
    if (/[▲▼△▽]/.test(rest.map(r => r.text).join(''))) stop(d1.n, where + ': an arrow shares its run with text');
    const v = { text: rest.map(r => r.text).join(''), dir: 'none', color: '' };
    if (arrows.length) {
      const col = String(arrows[0].colour || '').toUpperCase();
      if (!ARROW_COLOURS[col]) stop(d1.n, where + ': the arrow\'s colour ' + (col || '(none)') + ' is neither green (00B050) nor red (FF0000)');
      v.dir = ARROWS[arrows[0].text.trim()]; v.color = ARROW_COLOURS[col];
    }
    return v;
  };
  const head = rows[0].map(text);
  const body = rows.slice(1).map((r, i) => ({ labels: [text(r[0]), text(r[1])],
    values: r.slice(2).map((c, j) => value(c, 'row ' + (i + 1) + ' ' + head[j + 1])) }));
  const below = P1.texts.filter(s => s.y + s.h / 2 > T.y + T.h);
  const bl = below.filter(s => s.paras.some(p => p.bullet)), rest = below.filter(s => bl.indexOf(s) < 0);
  const src = rest.filter(s => s.x + s.w / 2 < 6.67), note = rest.filter(s => s.x + s.w / 2 >= 6.67);
  if (bl.length !== 1 || src.length !== 1 || note.length !== 1 || P1.texts.length !== 3) stop(d1.n, 'expected the table, one bulleted box, the source lines and the note');
  const noteP = note[0].paras.filter(p => p.text.trim());
  if (noteP.length !== 1) stop(d1.n, 'the note is not one line');
  const s1 = { layout: 'recentTable', title: P1.title, head, rows: body, bullets: bulletsOf(d1.n, bl[0]),
    sources: src[0].paras.filter(p => p.text.trim()).map(p => p.text), note: tidy(noteP[0].runs) };
  /* slide 2: one bulleted box */
  const P2 = parts(d2);
  if (d2.tables.length || P2.texts.length !== 1) stop(d2.n, 'expected one bulleted box and nothing else');
  const s2 = { layout: 'recentBullets', title: P2.title, bullets: bulletsOf(d2.n, P2.texts[0]) };
  checkRecent([s1, s2]);
  return [s1, s2];
}
/* the two slides' shape, whatever their source (deck, JSON, the page); throws on anything else */
function checkRecent(sl) {
  const bad = m => { throw new Error('recent slides: ' + m); };
  const str = (x, w) => { if (typeof x !== 'string') bad(w + ' is not text'); };
  const rich = (x, w) => { if (!Array.isArray(x)) bad(w + ' is not a list of runs');
    x.forEach((r, i) => { if (!r || typeof r.text !== 'string') bad(w + ' run ' + (i + 1) + ' has no text');
      Object.keys(r).forEach(k => { if (!/^(text|bold|sup)$/.test(k)) bad(w + ' run ' + (i + 1) + ' carries "' + k + '"'); }); }); };
  if (!Array.isArray(sl) || sl.length !== 2) bad('expected two slides');
  const [a, b] = sl;
  if (!a || a.layout !== 'recentTable' || !b || b.layout !== 'recentBullets') bad('expected a recentTable slide, then a recentBullets slide');
  str(a.title, 'slide 1 title'); str(b.title, 'slide 2 title');
  if (!Array.isArray(a.head) || a.head.length !== 5) bad('the table heading is not five cells'); a.head.forEach((h, i) => str(h, 'heading ' + (i + 1)));
  if (!Array.isArray(a.rows) || a.rows.length !== 8) bad('the table does not have eight rows');
  a.rows.forEach((r, i) => {
    if (!Array.isArray(r.labels) || r.labels.length !== 2) bad('row ' + (i + 1) + ' does not have two labels'); r.labels.forEach(l => str(l, 'row ' + (i + 1) + ' label'));
    if (!Array.isArray(r.values) || r.values.length !== 4) bad('row ' + (i + 1) + ' does not have four values');
    r.values.forEach((v, j) => { const w = 'row ' + (i + 1) + ' value ' + (j + 1); str(v.text, w);
      if (!/^(up|down|none)$/.test(v.dir)) bad(w + ': arrow direction "' + v.dir + '" is not up, down or none');
      if (v.dir === 'none' ? v.color !== '' : !/^(green|red)$/.test(v.color)) bad(w + ': arrow colour "' + v.color + '" does not suit direction ' + v.dir); });
  });
  if (!Array.isArray(a.bullets)) bad('slide 1 bullets'); a.bullets.forEach((x, i) => rich(x, 'slide 1 bullet ' + (i + 1)));
  if (!Array.isArray(a.sources)) bad('the source lines'); a.sources.forEach((x, i) => str(x, 'source line ' + (i + 1)));
  rich(a.note, 'the note');
  if (!Array.isArray(b.bullets)) bad('slide 2 bullets'); b.bullets.forEach((x, i) => rich(x, 'slide 2 bullet ' + (i + 1)));
  return sl;
}
/* --recent <file>: the owner's two-slide deck (.pptx), or the two slides as JSON ({ slides: [...] }) */
function loadRecent(file) {
  if (/\.json$/i.test(file)) { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return checkRecent(j.slides); }
  return buildRecent(readRecentDeck(file));
}

if (require.main === module) {
  const src = process.argv[2], arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
  if (!src || /^--/.test(src)) { console.error('usage: node buildtools/build_market.js <deck.pptx> [--recent <recent.pptx|recent.json>] [--label "Dec 2026"] [--out <blocks.json>]'); process.exit(2); }
  let slides;
  try { slides = build(readDeck(src)); if (arg('recent')) slides = slides.concat(loadRecent(arg('recent'))); } catch (e) { console.error('HARD STOP: ' + e.message); process.exit(1); }
  const label = arg('label') || '';
  const data = { label, slides };
  const out = arg('out') || path.join(__dirname, 'out', 'market_blocks.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ blocks: { MARKET_UPDATE_DATA: data }, report: { source: path.basename(src), slides: slides.map(s => s.layout) } }, null, 1));
  slides.forEach((s, i) => console.log('  slide ' + (i + 1) + '  ' + s.layout.padEnd(13) + ' ' + s.title));
  console.log('wrote ' + out + '  (' + slides.length + ' slides' + (label ? ', label ' + label : '') + ')');
}
module.exports = { readDeck, build, unzip, readRecentDeck, buildRecent, checkRecent, loadRecent };
