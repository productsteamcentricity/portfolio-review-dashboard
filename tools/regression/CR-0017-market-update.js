/* ============================================================================
   CR-0017 (W-169): the Market Update slides are editable data, not pictures.

   Known answers: every sentence and number below was read from the owner's
   Dec 2026 pagers deck with an independent reader (Python zipfile and
   ElementTree over the slide and chart XML), not from this repository's code.
   Chart numbers are the charts' cached values; a percentage format (0% or
   0.0%) shows them times 100, and a date category (an Excel serial) is the
   month it names.

   Checked on the shipped index.html (tools/engine-host.js):
     1. MARKET_UPDATE_DATA holds every sentence and number of the six slides;
        the pictures are gone from the page.
     2. The deck builds the six slides natively: their text, and seven
        PowerPoint charts whose series carry the same numbers.
     3. An edit (window.MARKET_UPDATE_EDIT, as the tab writes it) reaches the
        deck's XML; HTML typed by the user stays text, on screen and in the deck.
     4. Pictures win: with pictures the slides are the pictures, no chart.
     5. The slides are in the full deck and in a picker selection, not in
        another tab's single-slide download, and alone on the tab's own one.
     6. One logo per slide; every shape on the slide; a text lengthened by
        half still fits (shrunk), a text far too long is refused by name.
     7. The page's reset, upload and number-refusal lines are pinned.
     8. buildtools/build_market.js stops on a deck that is not the known layout.

     node tools/regression/CR-0017-market-update.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const host = require('../engine-host.js');
const { build: sample } = require('../make-sample-base.js');
const { unzip, readDeck, build: buildMarket } = require('../../buildtools/build_market.js');

const H = host.load(); const { XLSX, E, REF, Ppt } = H;
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const html = fs.readFileSync(path.join(host.ROOT, 'index.html'), 'utf8');
const D0 = global.MARKET_UPDATE_DATA;
const copy = o => JSON.parse(JSON.stringify(o));

/* ---------------- known answers (the owner's deck, read independently) ---------------- */
const M = ['Nov-25', 'Dec-25', 'Jan-26', 'Feb-26', 'Mar-26', 'Apr-26', 'May-26', 'Jun-26', 'Jul-26', 'Aug-26', 'Sep-26', 'Oct-26', 'Nov-26'];
const KT = [
  ['EQUITY UPDATE', '12 out of 12 sectors ended positively in the month of Nov 2026.', 'Top 3', 'Realty', 'Bank', 'Financial Serv.', ' Bottom 3 ', 'IT', 'Media', 'Metal',
    'Monthly SIP', 'Crore (INR)', '% change from previous month', 'Global Indices Performance', 'Nifty 50'],
  ['EQUITY UPDATE', 'Institutional Activity', 'Inflow  /  Buying', 'Outflow / Selling', 'FIIs turned net buyers in Nov-26'],
  ['DEBT UPDATE', 'G-Sec Yield Curve', 'Residual Maturity in year',
    '10-year bond yield is 7.26% as in Nov 26 & it was 7.41% as in Oct 26.', 'CPI inflation rose to 6.17% in Nov-26 vs 6.09% in Oct-26.',
    'Trade deficit widened to $39.9 Bn in Oct-26 from $30.2 Bn in Sep-26.',
    'Net direct tax collections stood at ₹14.42 lakh crore as on 10 Nov 2026, registering ~11.8% gain year-on-year.',
    'Composite PMI rose to 56.6 in Nov-26 from 56.2 in Oct-26.', 'Net GST collection stood at ₹1.78 lakh crore in Nov 2026 vs ₹2.03 lakh crore in Oct 2026.',
    'Forex reserves fell from $719.75 billion to $700.90 billion, marking a decrease of $18.85 billion or approximately 2.6%',
    'IGST commands lions share by contributing 57% in total GST collection.', '04-Dec-26', '04-Apr-26'],
  ['COMMODITY UPDATE', 'Gold', 'Prices (hundred USD)'],
  ['COMMODITY UPDATE', 'Brent Crude', 'Prices (USD/bbl)'],
  ['OVERALL MARKET UPDATE', 'Equity Outlook', 'Debt Outlook', 'Commodity Outlook',
    'Domestic fundamentals remain encouraging, with the RBI raising its FY27 growth forecast to 7.5% and corporate earnings showing improvement. However, sticky inflation, limited room for further rate cuts and possible pressure on rural consumption remain key risks.',
    'Improving earnings are providing support to market valuations, although opportunities differ across segments. Large caps offer reasonable valuations and better earnings visibility, while the Nifty Next 50 looks relatively attractive. Mid and small caps offer opportunities, but stock selection remains important.',
    'AI-related volatility is likely to remain a feature of global markets as investors question whether the returns from large AI investments can justify current valuations. Even small setbacks or concerns around funding and profitability could trigger sharp corrections, particularly in technology-heavy markets.',
    "Global markets also face headwinds from tighter monetary conditions, persistent inflation and geopolitical uncertainty. Europe offers some diversification from AI-led volatility, although weak growth remains a concern. China's recovery, meanwhile, continues to face challenges from subdued domestic demand and weakness in the property sector.",
    "The RBI's 50 bps December rate hike and retention of its calibrated tightening stance signal that borrowing costs could remain elevated in the medium term. Against this backdrop, the short-to-medium segment offers relatively attractive entry points, as expectations of a higher rate environment are increasingly reflected in yields. ",
    'Longer-dated bonds may continue to face pressure from elevated global yields and the possibility of higher domestic interest rates over the medium term. However, favorable domestic liquidity conditions and policy measures to attract foreign investment into Indian debt markets could provide some support. ',
    'Crude Oil: The medium-term outlook remains tilted towards lower prices, supported by an expected supply surplus, weak demand and the possibility of normalization in Gulf shipping. However, geopolitical disruptions and uncertainty over OPEC+ supply discipline could keep volatility elevated.',
    "Crude Oil – India: Lower crude prices would offer relief to India's import bill, but the benefit may be gradual given elevated freight and insurance costs. Continued dependence on West Asian supplies leaves India vulnerable to renewed disruptions.",
    "Gold: Despite correcting 30–31% from its January peak, gold's structural drivers remain intact, supported by sustained central bank purchases, geopolitical uncertainty and shifting global reserve preferences. We remain constructively optimistic, with the correction offering a more favorable entry point.",
    'Silver: Near-term sentiment remains cautious following a sharper correction, with high prices driving solar-sector thrifting and substitution. However, a sixth consecutive annual supply deficit and continued demand from electrification and electronics provide longer-term support.']
];
const zip = (labels, values) => labels.map((l, i) => l + '=' + values[i]);
const KC = {   /* chart -> [label=value, ...] per series, with the series name */
  global: [['1 Month', zip(['MSCI India', 'MSCI World Index', 'MSCI Europe', 'MSCI USA', 'MSCI China'], [15.2, -3.2, -2.9, -3, -1.3])],
           ['1 Year', zip(['MSCI India', 'MSCI World Index', 'MSCI Europe', 'MSCI USA', 'MSCI China'], [-1.3, 7, 4.9, 7.9, -20.1])]],
  nifty: [['', zip(M.slice().reverse(), [13, 2, -6, -1, 2, 1, -2, 7, -11, -1, -3, 0, 2])]],
  sip: [['SIP (Rupee Crore)', zip(['Oct-26', 'Sep-26', 'Aug-26', 'Jul-26', 'Jun-26', 'May-26', 'Apr-26', 'Mar-26', 'Feb-26', 'Jan-26', 'Dec-25', 'Nov-25', 'Oct-25'],
    [32160, 32490, 32297, 31962, 31781, 30954, 31115, 32087, 29845, 31002, 31002, 29445, 29529])]],
  flows: [['FII Net Value ( Rs Thousand Cr.)', zip(M, [-17.5, -34.35, -41.44, -6.64, -122.54, -70.14, -55.96, -49.03, -5.78, -7.53, -44.01, -45.16, 135.88])],
          ['DII Net Value ( Rs Thousand Cr.)', zip(M, [77.08, 79.62, 69.22, 38.42, 142.96, 51.06, 82.67, 85.8, 35.1, 58.27, 76.03, 62.22, -57.76])]],
  debt: [['04-Dec-26', zip(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], [6.66, 7.05, 7.08, 7.18, 7.23, 7.19, 7.31, 7.44, 7.25, 7.35])],
         ['04-Apr-26', zip(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], [6.12, 6.39, 6.5, 6.68, 6.81, 6.98, 7.01, 7.04, 6.9, 7])]],
  gold: [['Gold', zip(M, [42.55, 43.57, 48.65, 52.78, 46.72, 46.3, 45.93, 40.39, 41.07, 44.82, 41.57, 38.75, 36.27])]],
  brent: [['Brent Crude', zip(M, [63.18, 60.77, 69.7, 73.09, 107.25, 117.04, 95.89, 73.68, 89.09, 90.36, 97.52, 111.75, 90.26])]]
};
const sortS = a => a.slice().sort();
const MONTHS = M.concat(['Oct-25']);   /* the SIP chart runs a month behind */

/* ---------------- 1. the page's data ---------------- */
console.log('--- 1. MARKET_UPDATE_DATA on the page ---');
ok(Array.isArray(global.MARKET_UPDATE_IMAGES) && global.MARKET_UPDATE_IMAGES.length === 0, '1a. the six pictures have left the page (MARKET_UPDATE_IMAGES is empty)');
ok(D0 && D0.label === 'Dec 2026' && D0.slides.length === 8, '1b. eight editable slides (the six, then the two Recent Market Updates slides of CR-0019), labelled Dec 2026');
const strings = o => { const out = []; (function walk(x) { if (typeof x === 'string') out.push(x); else if (x && typeof x === 'object') Object.keys(x).forEach(k => { if (!/^(layout|type|dir|grouping|suffix)$/.test(k)) walk(x[k]); }); })(o); return out; };
KT.forEach((want, i) => {
  const have = strings(D0.slides[i]).filter(s => s !== '' && !/^\d+$/.test(s) && MONTHS.indexOf(s) < 0 && !/^MSCI /.test(s) && !/^(1 Month|1 Year|SIP \(Rupee Crore\)|(FII|DII) Net Value.*)$/.test(s));
  const missing = want.filter(w => have.indexOf(w) < 0), extra = have.filter(h => want.indexOf(h) < 0);
  ok(!missing.length && !extra.length, '1c. slide ' + (i + 1) + ': every sentence equals the deck\'s (' + want.length + ')' + (missing.length ? ' missing ' + JSON.stringify(missing) : '') + (extra.length ? ' extra ' + JSON.stringify(extra) : ''));
});
const pageCharts = D => ({ global: D.slides[0].global, nifty: D.slides[0].nifty, sip: D.slides[0].sip, flows: D.slides[1].chart, debt: D.slides[2].chart, gold: D.slides[3].chart, brent: D.slides[4].chart });
const PC = pageCharts(D0);
Object.keys(KC).forEach(k => {
  const want = KC[k].map(s => s[0] + ':' + sortS(s[1]).join('|')), have = PC[k].series.map(s => s.name + ':' + sortS(zip(PC[k].cats, s.values)).join('|'));
  ok(JSON.stringify(want) === JSON.stringify(have), '1d. chart "' + k + '": every number equals the deck\'s (' + KC[k].reduce((t, s) => t + s[1].length, 0) + ' values)');
});
ok(JSON.stringify(PC.nifty.cats) === JSON.stringify(M) && JSON.stringify(PC.flows.cats) === JSON.stringify(M), '1e. date categories run Nov-25 to Nov-26, as PowerPoint draws them');
ok(D0.slides[2].boxes[0][1] === 'CPI inflation rose to 6.17% in Nov-26 vs 6.09% in Oct-26.', '1f. slide 3 says CPI 6.17% in Nov-26 (the deck wins over the old picture\'s 6.09%)');

/* ---------------- the deck ---------------- */
const fx = sample(H);
const wb = XLSX.read(fx.baseBuf, { type: 'buffer', cellDates: true });
const model = E.computeReview(E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true })), REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' });
async function deck(only) {
  const d = E.buildPPTX(model, Ppt, only);
  const Z = unzip(await d.write({ outputType: 'nodebuffer' }));
  const names = Object.keys(Z), get = n => Z[n]().toString('utf8');
  const slides = names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => +/(\d+)\.xml/.exec(a)[1] - +/(\d+)\.xml/.exec(b)[1]).map(n => ({ n, xml: get(n),
    rels: Z['ppt/slides/_rels/' + path.posix.basename(n) + '.rels'] ? get('ppt/slides/_rels/' + path.posix.basename(n) + '.rels') : '' }));
  return { slides, get, names };
}
const unx = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const textOf = x => unx((x.match(/<a:t>[^<]*<\/a:t>/g) || []).map(t => t.slice(5, -6)).join('\u0001'));
const isMarket = s => /<a:t>(EQUITY UPDATE|DEBT UPDATE|COMMODITY UPDATE|OVERALL MARKET UPDATE)<\/a:t>/.test(s.xml);
function chartsOf(dk, slides) {
  const out = [];
  slides.forEach(s => (s.rels.match(/Target="[^"]*charts\/chart\d+\.xml"/g) || []).forEach(t => {
    const x = dk.get('ppt/charts/' + /chart\d+\.xml/.exec(t)[0]);
    out.push((x.match(/<c:ser>[\s\S]*?<\/c:ser>/g) || []).map(ser => {
      const v = s2 => (s2.match(/<c:pt idx="\d+">\s*<c:v>([^<]*)<\/c:v>/g) || []).map(p => unx(/<c:v>([^<]*)</.exec(p)[1]));
      const name = (/<c:tx>[\s\S]*?<c:v>([^<]*)<\/c:v>/.exec(ser) || [])[1] || '';
      return { name: unx(name), cats: v((/<c:cat>[\s\S]*?<\/c:cat>/.exec(ser) || [''])[0]), vals: v((/<c:val>[\s\S]*?<\/c:val>/.exec(ser) || [''])[0]).map(Number) };
    }));
  }));
  return out;
}

async function main() {
  console.log('--- 2. the deck builds the slides natively ---');
  const full = await deck();
  const mk = full.slides.filter(isMarket);
  ok(mk.length === 6, '2a. the full deck carries six native Market Update slides (got ' + mk.length + ')');
  const allText = mk.map(s => textOf(s.xml)).join('\u0001').split('\u0001');
  const chartTitles = ['Global Indices Performance', 'Nifty 50', '04-Dec-26', '04-Apr-26', 'Gold', 'Brent Crude', 'Residual Maturity in year', 'Prices (hundred USD)', 'Prices (USD/bbl)'];
  const missingT = [].concat.apply([], KT).filter(t => allText.indexOf(t.toUpperCase() === t ? t : t) < 0 && allText.indexOf(t.trim()) < 0 && chartTitles.indexOf(t) < 0);
  ok(!missingT.length, '2b. every sentence of the six slides is in the deck as text' + (missingT.length ? ' — missing ' + JSON.stringify(missingT.slice(0, 3)) : ''));
  const ch = chartsOf(full, mk);
  const want = ['global', 'nifty', 'sip', 'flows', 'debt', 'gold', 'brent'];
  ok(ch.length === 7, '2c. seven native charts on the Market Update slides (got ' + ch.length + ')');
  want.forEach((k, i) => {
    const c = ch[i] || [], w = KC[k];
    const same = c.length === w.length && w.every((s, j) => JSON.stringify(sortS(s[1])) === JSON.stringify(sortS(zip(c[j].cats, c[j].vals))) &&
      (s[0] === '' || c[j].name === s[0]));
    ok(same, '2d. chart "' + k + '" in the pptx: series ' + w.map(s => JSON.stringify(s[0])).join(', ') + ' with the deck\'s numbers');
  });

  console.log('--- 3. an edit reaches the deck; HTML stays text ---');
  const ed = copy(D0);
  ed.slides[5].sections[0].items[1] = 'W169 edited bullet';
  ed.slides[0].nifty.series[0].values[12] = 14.5;
  ed.slides[2].notes[0] = '<b>bold?</b> & "quoted" <script>alert(1)</script>';
  global.MARKET_UPDATE_EDIT = ed;
  const e1 = await deck(); global.MARKET_UPDATE_EDIT = null;
  const m1 = e1.slides.filter(isMarket), t1 = m1.map(s => s.xml).join('');
  ok(textOf(t1).indexOf('W169 edited bullet') >= 0 && textOf(t1).indexOf(KT[5][5]) < 0, '3a. an edited bullet replaces the old one in the deck');
  const n1 = chartsOf(e1, m1)[1];
  ok(n1 && n1[0].vals[n1[0].cats.indexOf('Nov-26')] === 14.5, '3b. an edited chart number is in the native chart\'s data (Nifty 50, Nov-26 = 14.5)');
  ok(t1.indexOf('&lt;b&gt;bold?&lt;/b&gt; &amp;') >= 0 && t1.indexOf('<script>') < 0 && t1.indexOf('<b>') < 0, '3c. HTML typed into a note is text in the deck');
  /* the tab's own rendering, cut out of the shipped UI script by anchor */
  const a = html.indexOf('  function muEsc('), b = html.indexOf('  function renderMarket(){');
  const UI = new Function('var BRAND_LOGO="";\n' + html.slice(a, b) + '\nreturn {slide:muSlide, svg:muSvg, fmt:muFmt};')();
  const evil = copy(D0.slides[2]); evil.notes[0] = '<img src=x onerror=alert(1)>'; evil.title = '<script>alert(1)</script>'; evil.chart.cats[0] = '"><b>x</b>';
  const h3 = UI.slide(evil, 2);
  ok(h3.indexOf('<script>') < 0 && h3.indexOf('<img src=x') < 0 && h3.indexOf('"><b>') < 0 && h3.indexOf('&lt;script&gt;') >= 0 && h3.indexOf('&lt;img src=x') >= 0,
    '3d. HTML typed into the tab is shown as text (title, note, chart label)');
  ok(UI.fmt(-17.5, { dp: 2, thou: true, paren: true, suffix: '' }) === '(17.50)' && UI.fmt(32160, { dp: 0, thou: true }) === '32,160' && UI.fmt(15.2, { dp: 1, suffix: '%' }) === '15.2%',
    '3e. the tab labels numbers as the deck does ((17.50), 32,160, 15.2%)');

  console.log('--- 4. pictures win ---');
  const PIC = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  global.MARKET_UPDATE_IMAGES = [PIC, PIC];
  const p1 = await deck('market'); global.MARKET_UPDATE_IMAGES = [];
  ok(p1.slides.length === 2 && p1.slides.every(s => /<p:pic>/.test(s.xml) && !/graphicFrame/.test(s.xml) && !isMarket(s)), '4a. with two pictures the Market Update is those two pictures, no native slide or chart');
  ok(/MARKET_UPDATE_IMAGES=\(typeof MARKET_UPDATE_BUILTIN!=='undefined'\?MARKET_UPDATE_BUILTIN:\[\]\)\.slice\(\); window\.MARKET_UPDATE_EDIT=null;/.test(html),
    '4b. the × puts back the built-in pictures (none this month) and drops the edits, so the editable slides return (KI-009)');
  ok(html.indexOf("var MARKET_UPDATE_BUILTIN=MARKET_UPDATE_IMAGES.slice();") >= 0 && Array.isArray(global.MARKET_UPDATE_BUILTIN) && global.MARKET_UPDATE_BUILTIN.length === 0,
    '4c. the built-in pictures are kept apart from an upload (empty this month)');

  console.log('--- 5. where the slides go ---');
  const pick = await deck(['amc']), amc = await deck('amc'), own = await deck('market');
  ok(pick.slides.filter(isMarket).length === 6, '5a. a picker selection carries them, as before');
  ok(amc.slides.filter(isMarket).length === 0, '5b. another tab\'s single-slide download does not');
  ok(own.slides.length === 8 && own.slides.slice(0, 6).every(isMarket), '5c. the Market Update tab\'s own download is the six slides, then the two of CR-0019');
  ok(/var TABS=\[\['home','Home'\],\['market','Market Update'\],\['(cio','Portfolio Observations'\],\['ips|ips)','IPS Profile'\],/   /* CR-0020 (W-206): Portfolio Observations opens Portfolio Update */.test(html) && /\['Market Update',\s+\['market'\]\],\n\s+\['Portfolio Update',/.test(html),
    '5d. the Market Update tab is first in the flow, in its own section');

  console.log('--- 6. layout ---');
  const pics = own.slides.map(s => (s.xml.match(/<p:pic>/g) || []).length);
  /* CR-0022: the logo is an object of the slide layout ("Content, dark title band"), so no slide holds a picture */
  const lay = own.names.filter(n => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(n)).map(own.get).find(x => /name="Content, dark title band"/.test(x)) || '';
  ok(pics.every(n => n === 0) && (lay.match(/<p:pic>/g) || []).length === 1 && own.slides.every(s => /slideLayout\d+\.xml/.test(s.rels)),
    '6a. one logo for every slide, on the title-band layout; no picture on a slide (pictures per slide ' + pics.join(',') + ')');
  const inside = x => (x.match(/<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/g) || []).every(m => {
    const v = /x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/.exec(m).slice(1).map(Number);
    return v[0] >= 0 && v[1] >= 0 && v[0] + v[2] <= 12192000 + 1000 && v[1] + v[3] <= 6858000 + 1000; });
  ok(own.slides.every(s => inside(s.xml)), '6b. every shape lies on the slide');
  const long = copy(D0);
  (function grow(o) { Object.keys(o).forEach(k => { if (/^(layout|type|dir|grouping|suffix|cats)$/.test(k)) return;
    if (typeof o[k] === 'string' && o[k].trim()) o[k] = o[k] + ' ' + o[k].slice(0, Math.ceil(o[k].length / 2)); else if (o[k] && typeof o[k] === 'object') grow(o[k]); }); })(long);
  global.MARKET_UPDATE_EDIT = long;
  let lg = null, lerr = null; try { lg = await deck('market'); } catch (e) { lerr = e.message; }
  global.MARKET_UPDATE_EDIT = null;
  const sizes = lg ? [].concat.apply([], lg.slides.map(s => (s.xml.match(/ sz="(\d+)"/g) || []).map(z => +/\d+/.exec(z)[0]))) : [];
  ok(lg && lg.slides.every(s => inside(s.xml)) && sizes.length && Math.min.apply(null, sizes) >= 800 && textOf(lg.slides.map(s => s.xml).join('')).indexOf(long.slides[5].sections[0].items[3]) >= 0,
    '6c. every text lengthened by half still fits: shrunk (smallest ' + (sizes.length ? Math.min.apply(null, sizes) / 100 : '?') + ' pt), nothing cut, all on the slide' + (lerr ? ' — refused: ' + lerr : ''));
  const huge = copy(D0); huge.slides[5].sections[1].items[0] = huge.slides[5].sections[1].items[0].repeat(8);
  global.MARKET_UPDATE_EDIT = huge;
  let herr = ''; try { await deck('market'); } catch (e) { herr = e.message; }
  global.MARKET_UPDATE_EDIT = null;
  ok(/^Market Update slide 6: the text of .Debt Outlook. is too long for its box/.test(herr), '6d. a text far too long is refused with a message naming slide and box (' + herr.slice(0, 80) + ')');

  console.log('--- 7. pinned page lines ---');
  ok(html.indexOf('if(st)st.textContent="Uploaded pictures ("+MARKET_UPDATE_IMAGES.length+")"; if(window.renderMarketTab) window.renderMarketTab(); }') >= 0, '7a. an upload says "Uploaded pictures (N)" and the tab shows them');
  ok(html.indexOf('<div class="refstatus" id="rs-mkt">Embedded default · Dec 2026 (editable slides)</div>') >= 0 &&
    html.indexOf("defaultText+=MARKET_UPDATE_IMAGES.length?(' ('+MARKET_UPDATE_IMAGES.length+' pictures)'):' (editable slides)';") >= 0, '7b. the status line says which slides are in use');
  ok(html.indexOf("if(!/^-?\\d+(\\.\\d+)?$/.test(raw)){ el.value=(old==null?'':old);") >= 0, '7c. a number cell that is not a number is refused and the old value stays');

  console.log('--- 8. the monthly tool ---');
  const tmp = path.join(require('os').tmpdir(), 'cr0017-' + process.pid + '.pptx');
  fs.writeFileSync(tmp, await E.buildPPTX(model, Ppt, 'market').write({ outputType: 'nodebuffer' }));
  let berr = ''; try { buildMarket(readDeck(tmp)); } catch (e) { berr = e.message; }
  fs.unlinkSync(tmp);
  ok(/the layout is not the known one|the known layout has 6/.test(berr), '8. build_market stops on a deck that is not the known layout (' + berr.slice(0, 70) + ')');

  console.log('\n' + (fail ? fail + ' FAILURE(S)' : 'all CR-0017 checks passed'));
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
