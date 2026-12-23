/* ============================================================================
   CR-0019 (W-195): the two "Recent Market Updates" slides are editable slides
   7 and 8 of the Market Update, after the six monthly slides (CR-0017).

   Known answers: every cell, arrow, bullet, bold and raised run, source line
   and the note below were transcribed from the owner's two slides (data as on
   11 Dec 2026) by hand, checked against a second reading, and typed here; they
   are not read from the page, the patch or buildtools/inputs/.

   Checked on the shipped index.html (tools/engine-host.js):
     1. MARKET_UPDATE_DATA holds the two slides last, equal to the known answers.
     2. The deck builds them natively after the six: a PowerPoint table with
        every cell and coloured arrow, bullets with their bold and raised runs,
        the source lines and the italic note; no picture but the logo.
     3. An edited cell, a changed arrow and an edited bullet reach the deck;
        HTML typed by the user stays text on screen and in the deck; the bold
        marks of an edited bullet are read back into runs.
     4. Every text lengthened by half fits (shrunk, nothing cut, on the slide);
        a far longer one is refused by name.
     5. Eight slides in the full deck, in order; pictures still win; the tab
        offers "Reset this slide" on both.
     6. buildtools/build_market.js reads the two slides back from a deck
        exactly, and stops on a wrong arrow colour or a missing slide.

     node tools/regression/CR-0019-recent-market.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const host = require('../engine-host.js');
const { build: sample } = require('../make-sample-base.js');
const { unzip, readRecentDeck, buildRecent, checkRecent, loadRecent } = require('../../buildtools/build_market.js');

const H = host.load(); const { XLSX, E, REF, Ppt } = H;
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const html = fs.readFileSync(path.join(host.ROOT, 'index.html'), 'utf8');
const D0 = global.MARKET_UPDATE_DATA;
const copy = o => JSON.parse(JSON.stringify(o));

/* ---------------- known answers (the owner's two slides, 11 Dec 2026) ---------------- */
/* a value is "text|arrow": U = up, D = down, g = green, r = red, - = no arrow */
const KHEAD = ['Country', 'India', 'United States', 'China', 'Japan'];
const KROWS = [
  ['Current (YoY)', 'GDP Annual Growth Rate', '7.90%|Ug', '2.30%|Ug', '4.50%|Ug', '1.10%|Ug'],
  ['Current  (YoY)', 'Inflation', '6.17%|Ur', '3.70%|Ur', '0.60%|Dg', '2.30%|Ur'],
  ['10Y', 'Bond Yield', '7.23%|Dr', '4.87%|Dr', '1.51%|Dr', '2.55%|Dr'],
  ['', 'GDP Annual Growth Rate (2024)', '6.50%|-', '2.80%|-', '5.00%|-', '0.10%|-'],
  ['', 'GDP Annual Growth Rate (2023)', '9.20%|-', '2.90%|-', '5.40%|-', '1.50%|-'],
  ['', 'GDP Annual Growth Rate (2022)', '7.60%|-', '2.50%|-', '3.10%|-', '0.90%|-'],
  ['10Y Equity Returns*', 'CAGR', '12.18%|Ug', '12.07%|Dr', '(0.10%) |Dr', '11.58%|Dr'],
  ['10Y USD Returns', 'CAGR', '8.68%|Ug', '12.07%|Dr', '0.23%|Dr', '7.88%|Dr']
];
/* rich text: **bold**, ^raised^ */
const KB1 = [
  'Major central banks have maintained a tightening bias amid persistent inflationary pressures. The US Federal Reserve raised interest rates by 25 bps to 4.00%–4.25% in December and signalled further increases in 2027. In India, the RBI raised the repo rate by 50 bps to 6.0%, retaining its calibrated tightening stance as inflation moved above the 6% tolerance threshold.',
  'Concerns around the profitability of large-scale AI investments have intensified, triggering volatility in global technology stocks. Increasing reliance on debt financing for data-centre expansion and AI infrastructure is also raising concerns around credit quality and the sustainability of investment returns. This has reinforced the importance of earnings visibility, cash-flow generation and disciplined capital allocation.'
];
const KSRC = ['Source : World Bank, Trading Economics, Investing.com, IMF, The Economist', 'For 10 Yr Equity Trailing Returns.',
  'Index Used: India – Nifty 50 , US – S&P 500 (US500), China - Hang Seng (HK50), Japan - Nikkei 225 (JP225)'];
const KNOTE = '*Data as on December 11^th,^ 2026';
const KB2 = [
  /* the owner's correction of 18 Dec 2026: "October 2026" (his slide has "November 2026" a second time) */
  'For November 2026, **India’s CPI inflation** (year-on-year) **increased to 6.17%,** up from 6.09% in October 2026.',
  "India's industrial growth accelerated sharply to **13.2% in October 2026** from 6.7% in September, signaling a strong pickup in industrial activity and economic momentum.",
  '**10-year benchmark government bond yield** closed at **7.23%** as of 11^th^ December 2026.',
  'The domestic equity markets **(Nifty 50)** was **down** by **0.87%** in December as of 11^th^ December 2026.',
  'The US broader index **(S&P 500)** was **down** by **3.30%** in December as of 11^th^ December 2026.',
  ' **Consumer prices** in the US stood at **3.70%** in November 2026. **US 10Y Yield is at 4.87%** as 11^th^ December 2026.',
  ' India’s foreign exchange reserves decreased by **$0.80 billion** to **$698.59 billion** as of 4^th^ **December 2026**.',
  ' Brent is trading in the range of **$85- 95** per barrel.'
];
const TITLE = 'RECENT MARKET UPDATES';
const marks = rs => (Array.isArray(rs) ? rs : [{ text: String(rs) }]).map(r => { let t = r.text; if (r.sup) t = '^' + t + '^'; return r.bold ? '**' + t + '**' : t; }).join('');
const plainOf = m => m.replace(/\*\*|\^/g, '');
const cellOf = v => v.text + '|' + (v.dir === 'none' ? '-' : (v.dir === 'up' ? 'U' : 'D') + (v.color === 'green' ? 'g' : v.color === 'red' ? 'r' : '?'));

/* ---------------- 1. the page's data ---------------- */
console.log('--- 1. MARKET_UPDATE_DATA: slides 7 and 8 ---');
const S7 = D0.slides[6], S8 = D0.slides[7];
ok(D0.slides.length === 8 && S7.layout === 'recentTable' && S8.layout === 'recentBullets' && S7.title === TITLE && S8.title === TITLE && D0.label === 'Dec 2026',
  '1a. the two slides come last, after the six (recentTable, recentBullets), under the month\'s label');
ok(JSON.stringify(S7.head) === JSON.stringify(KHEAD), '1b. the heading row (Country over the two label columns, four countries)');
let cells = 0, bad = [];
KROWS.forEach((k, i) => { const r = S7.rows[i] || { labels: [], values: [] }; const have = r.labels.concat(r.values.map(cellOf));
  k.forEach((w, j) => { cells++; if (have[j] !== w) bad.push('row ' + (i + 1) + ' col ' + (j + 1) + ': ' + JSON.stringify(have[j]) + ' for ' + JSON.stringify(w)); }); });
ok(S7.rows.length === 8 && !bad.length, '1c. every table cell, arrow direction and arrow colour equals the owner\'s slide (' + cells + ' cells)' + (bad.length ? ' — ' + bad.slice(0, 3).join('; ') : ''));
ok(JSON.stringify(S7.bullets.map(marks)) === JSON.stringify(KB1), '1d. slide 7\'s two bullets, word for word');
ok(JSON.stringify(S7.sources) === JSON.stringify(KSRC) && marks(S7.note) === KNOTE, '1e. the three source lines and the note "*Data as on December 11th, 2026" ("th," raised)');
ok(JSON.stringify(S8.bullets.map(marks)) === JSON.stringify(KB2), '1f. slide 8\'s eight bullets with their bold and raised runs (' + KB2.join('').match(/\*\*/g).length / 2 + ' bold runs)');
ok(!/<[a-z]/i.test(JSON.stringify([S7, S8])), '1g. no HTML anywhere in the two slides\' data');

/* ---------------- the deck ---------------- */
const fx = sample(H);
const wb = XLSX.read(fx.baseBuf, { type: 'buffer', cellDates: true });
const model = E.computeReview(E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true })), REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' });
async function deck(only) {
  const buf = await E.buildPPTX(model, Ppt, only).write({ outputType: 'nodebuffer' });
  const Z = unzip(buf), names = Object.keys(Z), get = n => Z[n]().toString('utf8');
  const slides = names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +/(\d+)\.xml/.exec(a)[1] - +/(\d+)\.xml/.exec(b)[1]).map(n => ({ n, xml: get(n) }));
  return { slides, names, buf };
}
const unx = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const titleOf = x => { const m = /<a:t>(EQUITY UPDATE|DEBT UPDATE|COMMODITY UPDATE|OVERALL MARKET UPDATE|RECENT MARKET UPDATES)<\/a:t>/.exec(x); return m ? m[1] : ''; };
const isRecent = s => titleOf(s.xml) === TITLE;
/* runs of a paragraph as **bold** / ^raised^ marks, read from the XML */
const paraMarks = p => (p.match(/<a:r>[\s\S]*?<\/a:r>/g) || []).map(r => { const pr = (/<a:rPr\b[^>]*>/.exec(r) || [''])[0], t = unx((/<a:t>([^<]*)<\/a:t>/.exec(r) || ['', ''])[1]);
  return { text: t, bold: / b="1"/.test(pr), sup: /baseline="[1-9]/.test(pr) }; });
const mergeR = rs => { const o = []; rs.forEach(r => { const l = o[o.length - 1]; if (l && l.bold === r.bold && l.sup === r.sup) l.text += r.text; else o.push(Object.assign({}, r)); }); return o; };
const tableOf = x => { const t = (/<a:tbl>[\s\S]*?<\/a:tbl>/.exec(x) || [''])[0];
  return (t.match(/<a:tr\b[\s\S]*?<\/a:tr>/g) || []).map(tr => (tr.match(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>/g) || []).filter(tc => !/hMerge="1"/.test(tc)).map(tc => {
    const rs = paraMarks(tc), ar = rs.filter(r => /^[▲▼]$/.test(r.text.trim())), col = ar.length ? (/srgbClr val="([0-9A-F]{6})"/.exec((tc.match(/<a:r>[\s\S]*?<\/a:r>/g) || []).filter(r => /[▲▼]/.test(r))[0]) || [])[1] : '';
    return { text: rs.filter(r => ar.indexOf(r) < 0).map(r => r.text).join(''), arrow: ar.length ? (ar[0].text.trim() === '▲' ? 'U' : 'D') + ({ '00B050': 'g', 'FF0000': 'r' }[col] || '?') : '-',
      fill: (/(?:<\/a:lnB>|<a:tcPr\b[^>]*>)<a:solidFill><a:srgbClr val="([0-9A-F]{6})"\/><\/a:solidFill>\s*<\/a:tcPr>/.exec(tc) || [])[1], bold: rs.length ? rs.every(r => r.bold) : null };
  })); };
const shapesText = x => (x.match(/<p:sp>[\s\S]*?<\/p:sp>/g) || []).map(sp => (sp.match(/<a:p>[\s\S]*?<\/a:p>/g) || []).map(p => mergeR(paraMarks(p))).filter(rs => rs.length));

async function main() {
  console.log('--- 2. the deck builds the two slides natively ---');
  const full = await deck();
  const order = full.slides.map(s => titleOf(s.xml)).filter(Boolean);
  ok(JSON.stringify(order) === JSON.stringify(['EQUITY UPDATE', 'EQUITY UPDATE', 'DEBT UPDATE', 'COMMODITY UPDATE', 'COMMODITY UPDATE', 'OVERALL MARKET UPDATE', TITLE, TITLE]) &&
    full.slides.findIndex(isRecent) === full.slides.findIndex(s => titleOf(s.xml) === 'OVERALL MARKET UPDATE') + 1,
    '2a. the full deck carries eight Market Update slides, the two Recent Market Updates slides right after the Overall Market Update slide (' + order.length + ')');
  const own = await deck('market'), r7 = own.slides[6], r8 = own.slides[7];
  const T = tableOf(r7 ? r7.xml : '');
  const tHave = T.slice(1).map(r => r.slice(0, 2).map(c => c.text).concat(r.slice(2).map(c => c.text + '|' + c.arrow)));
  ok(T.length === 9 && JSON.stringify(T[0].map(c => c.text)) === JSON.stringify(KHEAD) && /gridSpan="2"/.test(r7.xml) && JSON.stringify(tHave) === JSON.stringify(KROWS),
    '2b. slide 7 holds a PowerPoint table with every cell and arrow (direction and colour) of the owner\'s slide');
  ok(T.length === 9 && T[0].every(c => c.fill === '000000' && c.bold) && T.slice(1).every(r => r.slice(0, 2).every(c => c.fill === 'E7E7E7') && r.slice(2).every(c => c.fill === 'FFFFFF')) &&
    T.slice(1).every(r => r.slice(0, 2).every(c => c.bold !== false)) && /typeface="Cambria"/.test(r7.xml) && (r7.xml.match(/<a:ln[LRTB] w="6350"/g) || []).length >= 9 * 6 * 4 - 8,
    '2c. black heading row, grey bold label columns, white value cells, borders, Cambria');
  const sp7 = shapesText(r7.xml), sp8 = shapesText(r8.xml), m7 = sp7.map(sh => sh.map(marks)), m8 = sp8.map(sh => sh.map(marks));
  ok(m7.some(sh => JSON.stringify(sh) === JSON.stringify(KB1)) && m7.some(sh => JSON.stringify(sh) === JSON.stringify(KSRC)) && m7.some(sh => JSON.stringify(sh) === JSON.stringify([KNOTE])),
    '2d. slide 7: the two bullets, the three source lines and the note (with "th," raised) as text');
  ok(m8.some(sh => JSON.stringify(sh) === JSON.stringify(KB2)), '2e. slide 8: the eight bullets with every bold and raised run as in the owner\'s slide');
  const noteSp = (r7.xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) || []).find(sp => /Data as on/.test(sp)) || '', bulSp = (r8.xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) || []).find(sp => /Brent/.test(sp)) || '';
  ok(/ i="1"/.test(noteSp) && !/ i="0"/.test(noteSp) && /algn="r"/.test(noteSp) && (bulSp.match(/<a:buChar\b/g) || []).length === 8, '2f. the note is in italics at the right; slide 8 has eight bullet paragraphs');
  const pics = [r7, r8].map(s => (s.xml.match(/<p:pic>/g) || []).length), media = own.names.filter(n => /^ppt\/media\//.test(n) && !/\/$/.test(n)).length;
  /* CR-0022: the logo is an object of the slide layout, so it is the deck's one media part and no slide holds a picture */
  ok(pics.join() === '0,0' && media === 1 && !/<c:chart\b/.test(r7.xml + r8.xml), '2g. no picture on either slide; the logo is the layout\'s, the one media part (pictures ' + pics.join(',') + '; media parts ' + media + ' for ' + own.slides.length + ' slides)');
  const inside = x => (x.match(/<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/g) || []).every(m => {
    const v = /x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(m).slice(1).map(Number);
    return v[0] >= 0 && v[1] >= 0 && v[0] + v[2] <= 12192000 + 1000 && v[1] + v[3] <= 6858000 + 1000; });
  /* the boxes below the band do not overlap: table, bullets, source lines, note */
  const boxes = x => (x.match(/<p:(?:sp|graphicFrame)>[\s\S]*?<\/p:(?:sp|graphicFrame)>/g) || []).filter(s => /<a:t>[^<]/.test(s) && !/<a:t>RECENT MARKET UPDATES<\/a:t>/.test(s))
    .map(s => /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(s).slice(1).map(Number));
  const overlap = bx => bx.some((a, i) => bx.some((b, j) => j > i && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]));
  ok(inside(r7.xml) && inside(r8.xml) && !overlap(boxes(r7.xml)) && boxes(r7.xml).length === 4 && boxes(r7.xml).every(b => b[1] >= 0.93 * 914400 && b[1] + b[3] <= 7.23 * 914400 + 1000),
    '2h. every shape on the slide; table, bullets, source lines and note do not overlap and stay between the title band and the foot band');

  console.log('--- 3. edits reach the deck; HTML stays text ---');
  const ed = copy(D0);
  ed.slides[6].rows[1].values[0].text = '6.25%';                         /* an edited cell */
  ed.slides[6].rows[2].values[1] = { text: '4.87%', dir: 'up', color: 'green' };   /* a changed arrow */
  ed.slides[6].rows[3].values[3] = { text: '0.10%', dir: 'down', color: 'red' };   /* an arrow added */
  ed.slides[6].rows[0].values[0] = { text: '7.90%', dir: 'none', color: '' };      /* an arrow removed */
  ed.slides[7].bullets[7] = [{ text: 'W195 edited ' }, { text: 'bullet', bold: true }];
  ed.slides[7].bullets.push('a bullet added on the tab');
  ed.slides[6].sources[1] = '<b>bold?</b> & "quoted" <script>alert(1)</script>';
  global.MARKET_UPDATE_EDIT = ed;
  const e1 = await deck('market'); global.MARKET_UPDATE_EDIT = null;
  const T1 = tableOf(e1.slides[6].xml), m81 = shapesText(e1.slides[7].xml).map(sh => sh.map(marks));
  ok(T1[2][2].text === '6.25%' && T1[2][2].arrow === 'Ur', '3a. an edited value cell reaches the deck (6.25%, its red up arrow kept)');
  ok(T1[3][3].arrow === 'Ug' && T1[4][5].arrow === 'Dr' && T1[1][2].arrow === '-' && T1[1][2].text === '7.90%', '3b. a changed, an added and a removed arrow reach the deck');
  ok(m81.some(sh => sh[7] === 'W195 edited **bullet**' && sh[8] === 'a bullet added on the tab' && sh.length === 9), '3c. an edited bullet (with a bold word) and an added bullet reach the deck');
  const x1 = e1.slides[6].xml;
  ok(x1.indexOf('&lt;b&gt;bold?&lt;/b&gt; &amp; &quot;quoted&quot; &lt;script&gt;') >= 0 && x1.indexOf('<script>') < 0 && x1.indexOf('<b>') < 0, '3d. HTML typed into a source line is text in the deck');
  /* the tab's own rendering, cut out of the shipped UI script by anchor (as CR-0017 does) */
  const a = html.indexOf('  function muEsc('), b = html.indexOf('  function renderMarket(){');
  const UI = new Function('var BRAND_LOGO="";\n' + html.slice(a, b) + '\nreturn {slide:muSlide, marks:muMarks, unmark:muUnmark, html:muRunsHtml};')();
  const h7 = UI.slide(D0.slides[6], 6), h8 = UI.slide(D0.slides[7], 7);
  const vis = s => s.replace(/<select[\s\S]*?<\/select>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&times;/g, '');
  ok(KROWS.every(r => r.every(c => vis(h7).indexOf(c.split('|')[0]) >= 0)) && KB1.every(t => vis(h7).indexOf(t) >= 0) && KSRC.every(t => vis(h7).indexOf(t) >= 0) && vis(h7).indexOf('*Data as on December 11th, 2026') >= 0,
    '3e. the tab shows every cell, bullet, source line and the note of slide 7');
  ok(KB2.every(t => vis(h8).indexOf(plainOf(t)) >= 0) && h8.indexOf('<b>India’s CPI inflation</b>') >= 0 && h8.indexOf('11<sup>th</sup>') >= 0 &&
    (h7.match(/class="mu-ra" style="color:#00B050">▲/g) || []).length === 6 && (h7.match(/class="mu-ra" style="color:#FF0000">▲/g) || []).length === 3 &&
    (h7.match(/class="mu-ra" style="color:#00B050">▼/g) || []).length === 1 && (h7.match(/class="mu-ra" style="color:#FF0000">▼/g) || []).length === 10,
    '3f. the tab shows the bold and raised runs, and 20 arrows in their colours (6 up green, 3 up red, 1 down green, 10 down red)');
  ok((h7.match(/<select class="mu-arw"/g) || []).length === 32 && (h7.match(/<option value="none" selected>/g) || []).length === 12 && (h7.match(/data-reset="6"/g) || []).length === 1 && (h8.match(/data-reset="7"/g) || []).length === 1 &&
    (h7.match(/data-add="6\.bullets"/g) || []).length === 1 && (h8.match(/data-del="7\.bullets"/g) || []).length === 8,
    '3g. every value cell has its arrow control (32, 12 set to none), bullets can be added and removed, "Reset this slide" on both');
  const evil = copy(D0.slides[6]); evil.rows[0].labels[0] = '<img src=x onerror=alert(1)>'; evil.rows[0].values[0].text = '"><b>x</b>';
  evil.bullets[0] = [{ text: '<script>alert(1)</script>', bold: true }]; evil.note = '<i>n</i>'; evil.sources[0] = '<u>s</u>';
  const he = UI.slide(evil, 6);
  ok(he.indexOf('<script>') < 0 && he.indexOf('<img src=x') < 0 && he.indexOf('"><b>x') < 0 && he.indexOf('<i>n</i>') < 0 && he.indexOf('<u>s</u>') < 0 &&
    he.indexOf('<b>&lt;script&gt;alert(1)&lt;/script&gt;</b>') >= 0 && he.indexOf('&lt;img src=x') >= 0, '3h. HTML typed into a label, a value, a bullet, the note or a source line is shown as text on the tab');
  const typed = 'Brent at **$85- 95** on 4^th^ Dec, <b>not bold</b>';
  const back = UI.unmark(typed);
  ok(JSON.stringify(back) === JSON.stringify([{ text: 'Brent at ' }, { text: '$85- 95', bold: true }, { text: ' on 4' }, { text: 'th', sup: true }, { text: ' Dec, <b>not bold</b>' }]) &&
    UI.html(back).indexOf('&lt;b&gt;not bold&lt;/b&gt;') >= 0 && UI.marks(back) === typed && KB2.every((t, i) => UI.marks(D0.slides[7].bullets[i]) === t),
    '3i. an edited bullet: **bold** and ^raised^ marks become runs, typed HTML stays text, an untouched bullet reads back the same');

  console.log('--- 4. fitting ---');
  const long = copy(D0);
  (function grow(o) { Object.keys(o).forEach(k => { if (/^(layout|dir|color)$/.test(k)) return;
    if (typeof o[k] === 'string' && o[k].trim()) o[k] = o[k] + ' ' + o[k].slice(0, Math.ceil(o[k].length / 2)); else if (o[k] && typeof o[k] === 'object') grow(o[k]); }); })(long.slides[6]);
  (function grow(o) { Object.keys(o).forEach(k => { if (/^(layout|dir|color)$/.test(k)) return;
    if (typeof o[k] === 'string' && o[k].trim()) o[k] = o[k] + ' ' + o[k].slice(0, Math.ceil(o[k].length / 2)); else if (o[k] && typeof o[k] === 'object') grow(o[k]); }); })(long.slides[7]);
  global.MARKET_UPDATE_EDIT = long;
  let lg = null, lerr = ''; try { lg = await deck('market'); } catch (e) { lerr = e.message; }
  global.MARKET_UPDATE_EDIT = null;
  const lx = lg ? lg.slides[6].xml + lg.slides[7].xml : '', sizes = (lx.match(/ sz="(\d+)"/g) || []).map(z => +/\d+/.exec(z)[0]);
  const lt = unx((lx.match(/<a:t>[^<]*<\/a:t>/g) || []).map(t => t.slice(5, -6)).join(''));
  ok(lg && inside(lg.slides[6].xml) && inside(lg.slides[7].xml) && !overlap(boxes(lg.slides[6].xml)) && Math.min.apply(null, sizes) >= 800 &&
    [long.slides[7].bullets[1][2].text, long.slides[6].rows[3].labels[1], long.slides[6].sources[2]].every(t => lt.indexOf(t) >= 0),
    '4a. every text of both slides lengthened by half still fits: shrunk (smallest ' + (sizes.length ? Math.min.apply(null, sizes) / 100 : '?') + ' pt), nothing cut, no overlap' + (lerr ? ' — refused: ' + lerr : ''));
  const huge = copy(D0); huge.slides[6].rows[0].labels[1] = huge.slides[6].rows[0].labels[1].repeat(12);
  global.MARKET_UPDATE_EDIT = huge; let herr = ''; try { await deck('market'); } catch (e) { herr = e.message; }
  const huge2 = copy(D0); huge2.slides[7].bullets[2] = [{ text: 'x '.repeat(3000) }];
  global.MARKET_UPDATE_EDIT = huge2; let herr2 = ''; try { await deck('market'); } catch (e) { herr2 = e.message; }
  global.MARKET_UPDATE_EDIT = null;
  ok(/^Market Update slide 7: the text of .table. is too long for its box/.test(herr) && /^Market Update slide 8: the text of .bullets. is too long for its box/.test(herr2),
    '4b. a text far too long is refused with a message naming the slide and the place (' + herr.slice(0, 60) + ' / ' + herr2.slice(0, 60) + ')');

  console.log('--- 5. where the slides go ---');
  const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  global.MARKET_UPDATE_IMAGES = [PIC, PIC];
  const p1 = await deck('market'); global.MARKET_UPDATE_IMAGES = [];
  ok(p1.slides.length === 2 && !p1.slides.some(isRecent) && !p1.slides.some(s => /<a:tbl>/.test(s.xml)), '5a. pictures still win: with two pictures there is no Recent Market Updates slide');
  const pick = await deck(['amc']), amc = await deck('amc');
  ok(pick.slides.filter(isRecent).length === 2 && amc.slides.filter(isRecent).length === 0 && own.slides.length === 8,
    '5b. a picker selection carries both, another tab\'s single-slide download neither, the tab\'s own download all eight');
  ok(html.indexOf("D.slides[+rs]=JSON.parse(JSON.stringify(MARKET_UPDATE_DATA.slides[+rs])); renderMarket(); msg('Slide '+(+rs+1)+' is back as built in.');") >= 0 &&
    html.indexOf("MARKET_UPDATE_IMAGES=(typeof MARKET_UPDATE_BUILTIN!=='undefined'?MARKET_UPDATE_BUILTIN:[]).slice(); window.MARKET_UPDATE_EDIT=null;") >= 0,
    '5c. "Reset this slide" and the × work on slides 7 and 8 as on the six (one reset for every slide)');

  console.log('--- 6. the monthly tool ---');
  const tmp = path.join(require('os').tmpdir(), 'cr0019-' + process.pid + '.pptx');
  fs.writeFileSync(tmp, own.buf);
  let rb = null, rerr = ''; try { rb = buildRecent(readRecentDeck(tmp)); } catch (e) { rerr = e.message; }
  ok(rb && JSON.stringify(rb) === JSON.stringify([D0.slides[6], D0.slides[7]]), '6a. build_market reads the two slides back from the deck exactly: cells, arrows, bold and raised runs' + (rerr ? ' — ' + rerr : ''));
  const six = copy(D0); six.slides = six.slides.slice(0, 6); global.MARKET_UPDATE_EDIT = six;
  fs.writeFileSync(tmp, (await deck('market')).buf); global.MARKET_UPDATE_EDIT = null;
  let merr = ''; try { buildRecent(readRecentDeck(tmp)); } catch (e) { merr = e.message; }
  fs.unlinkSync(tmp);
  const wrong = copy([D0.slides[6], D0.slides[7]]); wrong[0].rows[0].values[0].color = 'blue';
  let werr = ''; try { checkRecent(wrong); } catch (e) { werr = e.message; }
  ok(/has 0 "RECENT MARKET UPDATES" slides/.test(merr) && /arrow colour "blue"/.test(werr), '6b. it stops on a deck without the two slides and on an arrow colour that is neither green nor red');
  const json = loadRecent(path.join(host.ROOT, 'buildtools', 'inputs', 'recent-market-2026-12.json'));
  ok(JSON.stringify(json) === JSON.stringify([D0.slides[6], D0.slides[7]]), '6c. the month\'s input (buildtools/inputs/recent-market-2026-12.json) is what the page carries');

  console.log('\n' + (fail ? fail + ' FAILURE(S)' : 'all CR-0019 checks passed'));
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
