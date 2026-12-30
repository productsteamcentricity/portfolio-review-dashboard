/* ============================================================================
   CR-0022 (W-204), CR-0081 (W-311): the review's logo.
   Known answers: the logo files are the ones buildtools/logos/make-logos.mjs
   wrote into buildtools/logos/logos.json; the slide geometry is the deck's
   (the content slides' logo 0.54 in tall, right edge at 13.15 in, centred
   on the title band at 0.45 in; the dividers' 0.42 in tall at 0.16 in, right
   edge 12.15 in, left of the picture's thin vertical line at about 12.33 in;
   Centricity Global Private Client 2.6 in wide on both, CR-0081).

   Checked on the shipped index.html (tools/engine-host.js):
     1. The logo files: three built-in logos, each a light (white) and a dark
        (black) form; palette PNG with alpha, transparent corners (no box),
        no metadata, 156 px tall (three times 0.54 in at 96 dpi), the third
        312; "Centricity Global Private Client" as the company's slides have
        it, its tagline in the house gold.
     2. A full deck: no slide holds the logo's picture; the layouts do, at most
        three; each slide's layout carries the form its ground needs (title
        band and Disclaimer band: light; divider's white corner: dark); a
        divider's and the Disclaimer's picture is the slide's background.
     3. Each built-in logo and an uploaded picture (placed as given, both
        layouts); a single-slide download and a picker selection.
     4. The chooser: the three built-in logos and the upload; Invictus at
        load; setLogo sets both forms; the sidebar shows both.

     node tools/regression/CR-0022-logos.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const host = require('../engine-host.js');
const { build: sample } = require('../make-sample-base.js');
const { unzip } = require('../../buildtools/build_market.js');
const png = require('../../buildtools/logos/png.js');

const H = host.load(); const { XLSX, E, REF, Ppt } = H;
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const html = fs.readFileSync(path.join(host.ROOT, 'index.html'), 'utf8');
const LJ = JSON.parse(fs.readFileSync(path.join(host.ROOT, 'buildtools', 'logos', 'logos.json'), 'utf8'));
const bytesOf = u => Buffer.from(String(u).split(',')[1], 'base64');
const GOLD = [0xBD, 0x95, 0x68];
const EMU = 914400;

/* ---------------- 1. the logo files ---------------- */
console.log('--- 1. the logo files ---');
const BL = global.BRAND_LOGOS;
ok(BL && Object.keys(BL).sort().join() === 'gpc,gpcDark,invictus,invictusDark,onedigital,onedigitalDark',
  '1a. BRAND_LOGOS holds three logos, each in a light and a dark form (' + Object.keys(BL || {}).join(', ') + ')');
ok(LJ.logos.map(l => l.id + '=' + l.label).join('|') === 'invictus=Centricity Invictus Private Wealth|onedigital=OneDigital|gpc=Centricity Global Private Client' &&
  LJ.logos.every(l => BL[l.id] === l.light && BL[l.id + 'Dark'] === l.dark),
  '1b. the page carries the files of buildtools/logos/logos.json, byte for byte');
{ const sha = u => require('crypto').createHash('sha256').update(bytesOf(u)).digest('hex').slice(0, 16);
  ok([BL.invictus, BL.invictusDark, BL.onedigital, BL.onedigitalDark].map(sha).join() === 'a0f306cc8a69f624,53cbc85c17d5f69d,443f128cc48fe5d4,8b1987ff0859517d',
    '1b2. Invictus and OneDigital are the files of CR-0022, byte for byte (CR-0081 changes the third logo only)'); }
const info = {};
LJ.logos.forEach(l => ['light', 'dark'].forEach(f => {
  const b = bytesOf(l[f]), im = png.decode(b), W = im.width, Hh = im.height, A = i => im.rgba[i * 4 + 3];
  let ink = 0, gold = 0, other = 0;
  for (let i = 0; i < W * Hh; i++) { if (A(i) < 128) continue; const o = i * 4, rgb = [im.rgba[o], im.rgba[o + 1], im.rgba[o + 2]];
    const want = f === 'light' ? 255 : 0;
    if (rgb.every(v => Math.abs(v - want) <= 2)) ink++; else if (rgb.every((v, k) => Math.abs(v - GOLD[k]) <= 3)) gold++; else other++; }
  info[l.id + '.' + f] = { b, W, Hh, ct: im.colourType, corners: [0, W - 1, (Hh - 1) * W, Hh * W - 1].map(A), ink, gold, other, chunks: png.chunkTypes(b).join(',') };
}));
const all = Object.values(info);
ok(Object.keys(info).every(k => { const x = info[k]; return x.ct === 3 && x.corners.every(a => a === 0) && x.Hh === (/^gpc/.test(k) ? 312 : 156) && x.chunks === 'IHDR,PLTE,tRNS,IDAT,IEND'; }),
  '1c. six palette PNGs with alpha (tRNS), every corner transparent (no box), 156 px tall, the third logo 312, no metadata chunk (' + all.map(x => x.W + 'x' + x.Hh + ' ' + x.b.length + ' B').join('; ') + ')');
ok(['invictus', 'onedigital'].every(id => info[id + '.light'].ink > 1000 && info[id + '.light'].gold === 0 && info[id + '.dark'].ink === info[id + '.light'].ink && info[id + '.light'].other === 0 && info[id + '.dark'].other === 0),
  '1d. Invictus and OneDigital: the light form is white, the dark form black, the same pixels opaque');
{ const g = png.decode(bytesOf(LJ.logos.find(l => l.id === 'gpc').light)), at = (x, y) => g.rgba.subarray((y * g.width + x) * 4, (y * g.width + x) * 4 + 4);
  const box = want => { const b = [g.width, g.height, -1, -1]; for (let y = 0; y < g.height; y++) for (let x = 0; x < g.width; x++) if (want(at(x, y))) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
  const any = box(p => p[3] > 16), word = box(p => p[3] >= 128 && p[2] > 250), tag = box(p => p[3] >= 128 && GOLD.every((v, k) => Math.abs(p[k] - v) <= 3));
  ok(any[0] > 0 && any[1] > 0 && any[2] < g.width - 1 && any[3] < g.height - 1, '1f. the ink stays inside its picture (columns ' + any[0] + ' to ' + any[2] + ' of ' + g.width + ', rows ' + any[1] + ' to ' + any[3] + ' of ' + g.height + ')');
  /* measured on the company's slide: the word's "C" begins at 17.3 % of the width, the tagline at 18.8 % and ends at 99.9 % */
  ok(tag[0] > 0.18 * g.width && tag[0] < 0.2 * g.width && tag[2] > word[2] + 0.15 * g.width && tag[1] < word[3] - 0.15 * g.height && tag[3] > word[3] + 0.4 * g.height,
    '1g. the lettering is the slides\' own arrangement: the tagline begins under the word\'s first letter, its tall letters cross the word\'s foot, and it runs past the word\'s end (word to column ' + word[2] + ' and row ' + word[3] + '; tagline columns ' + tag[0] + ' to ' + tag[2] + ', rows ' + tag[1] + ' to ' + tag[3] + ')'); }
const within = (x, y) => Math.abs(x - y) <= 0.05 * Math.max(x, y); // the palette is chosen for each form, so edge pixels may differ
ok(info['gpc.light'].gold > 500 && within(info['gpc.dark'].gold, info['gpc.light'].gold) && info['gpc.light'].ink > 1000 && within(info['gpc.dark'].ink, info['gpc.light'].ink),
  '1e. Centricity Global Private Client: the mark and word white or black, the tagline gold #BD9568 in both forms (' + info['gpc.light'].gold + ' and ' + info['gpc.dark'].gold + ' gold pixels)');

/* ---------------- the deck ---------------- */
const fx = sample(H);
const wb = XLSX.read(fx.baseBuf, { type: 'buffer', cellDates: true });
const model = E.computeReview(E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true })), REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' });
const num = n => +/(\d+)\.xml/.exec(n)[1];
async function deck(only) {
  const buf = await E.buildPPTX(model, Ppt, only).write({ outputType: 'nodebuffer' });
  const Z = unzip(buf), names = Object.keys(Z), txt = n => Z[n]().toString('utf8'), bin = n => Z[n]();
  const relsOf = n => { const r = n.replace(/([^/]+)$/, '_rels/$1.rels'); return names.indexOf(r) >= 0 ? (txt(r).match(/<Relationship [^>]*\/>/g) || []).map(x => ({
    id: /Id="([^"]+)"/.exec(x)[1], type: /Type="[^"]*\/([^"/]+)"/.exec(x)[1], target: path.posix.normalize(path.posix.join(path.posix.dirname(n), /Target="([^"]+)"/.exec(x)[1])) })) : []; };
  const media = n => relsOf(n).filter(r => r.type === 'image').map(r => bin(r.target));
  const layouts = names.filter(n => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(n)).sort((a, b) => num(a) - num(b)).map(n => {
    const x = txt(n); return { n, name: (/<p:cSld name="([^"]*)"/.exec(x) || [])[1] || '', xml: x, media: media(n), pics: (x.match(/<p:pic>[\s\S]*?<\/p:pic>/g) || []) }; });
  const slides = names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => num(a) - num(b)).map(n => {
    const x = txt(n), rl = relsOf(n), lay = rl.find(r => r.type === 'slideLayout'), bgId = (/<p:bg>(?:(?!<\/p:bg>)[\s\S])*?r:embed="([^"]+)"/.exec(x) || [])[1];
    return { n, xml: x, layout: layouts.find(l => l.n === (lay && lay.target)), media: media(n), bg: bgId ? bin(rl.find(r => r.id === bgId).target) : null, pics: (x.match(/<p:pic>/g) || []).length };
  });
  return { slides, layouts, names, buf };
}
const isLogo = (b, set) => set.some(u => bytesOf(u).equals(b));
const LOGO_SET = Object.values(BL);
const boxOf = pic => { const m = /<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"/.exec(pic); return m ? m.slice(1).map(v => +v / EMU) : null; };
const near = (a, b) => Math.abs(a - b) < 0.01;
const pictureOf = d => { const s = String(d || ''); return s ? bytesOf(s) : null; };

async function main() {
  console.log('--- 2. a full deck ---');
  const full = await deck();
  const withLogo = full.layouts.filter(l => l.media.some(b => isLogo(b, LOGO_SET)));
  ok(full.slides.length > 10 && full.slides.every(s => !s.media.some(b => isLogo(b, LOGO_SET))),
    '2a. no slide part holds the logo\'s picture (' + full.slides.length + ' slides)');
  ok(withLogo.length >= 1 && withLogo.length <= 3 && full.layouts.length <= 4,
    '2b. the layouts hold it: ' + withLogo.map(l => '"' + l.name + '"').join(', ') + ' (' + full.layouts.length + ' layout parts with the library\'s default)');
  const L = name => full.layouts.find(l => l.name === name);
  const band = L('Content, dark title band'), dk = L('Picture, logo on a dark band'), lt = L('Picture, logo on a light corner');
  ok(band && band.media.length === 1 && band.media[0].equals(bytesOf(BL.invictus)) && dk && dk.media[0].equals(bytesOf(BL.invictus)) && lt && lt.media[0].equals(bytesOf(BL.invictusDark)),
    '2c. by default (Invictus) the title-band and Disclaimer layouts carry the light form, the divider layout the dark form');
  const bb = band && boxOf(band.pics[0]), lb = lt && boxOf(lt.pics[0]), ar = 717 / 156;
  ok(bb && near(bb[3], 0.54) && near(bb[0] + bb[2], 13.15) && near(bb[1] + bb[3] / 2, 0.45) && near(bb[2], 0.54 * ar) &&
    lb && near(lb[3], 0.42) && near(lb[0] + lb[2], 12.15) && near(lb[1], 0.16) && lb[0] + lb[2] < 12.33,
    '2d. same place and size as before on the title band (0.54 in, right edge 13.15 in); on a divider 0.42 in at 0.16 in, right edge 12.15 in, clear of the picture\'s line at 12.33 in');
  const rects = band ? (band.xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) || []).map(boxOf) : [];
  ok(rects.length === 3 && rects.some(r => near(r[1], 0) && near(r[3], 0.9)) && rects.some(r => near(r[1], 0.88) && near(r[3], 0.05)) && rects.some(r => near(r[1], 7.23) && near(r[3], 0.27)) &&
    /srgbClr val="BD9568"/.test(band.xml) && !/<p:pic>/.test(lt.xml.replace(/<p:pic>[\s\S]*?<\/p:pic>/, '')),
    '2e. the title band, its gold rule and the foot band are the layout\'s too (a layout\'s objects lie under the slide\'s)');
  const D = global.DIVIDERS, T = global.TOPIC_SLIDES;
  const pics = { market: pictureOf(D.market), portfolio: pictureOf(D.portfolio), annexure: pictureOf(D.annexure), holdings: pictureOf(T.holdings), rebal: pictureOf(T.rebal), disc: pictureOf(T.disc) };
  const bgKind = s => s.bg ? (Object.keys(pics).find(k => pics[k] && pics[k].equals(s.bg)) || '?') : '';
  const kinds = full.slides.map(s => [bgKind(s), s.layout ? s.layout.name : '']);
  const wrong = kinds.filter(k => (k[0] === 'disc' && k[1] !== 'Picture, logo on a dark band') || (k[0] && k[0] !== 'disc' && k[0] !== '?' && k[1] !== 'Picture, logo on a light corner') || (!k[0] && k[1] !== 'Content, dark title band' && k[1] !== 'DEFAULT'));
  const content = full.slides.filter(s => s.layout && s.layout.name === 'Content, dark title band');
  ok(!wrong.length && kinds.some(k => k[0] === 'disc') && kinds.filter(k => k[0] && k[0] !== 'disc').length >= 3 && content.length > 5 && content.every(s => !s.bg),
    '2f. every slide\'s layout fits its ground: ' + content.length + ' content slides on the title-band layout (light form), the Disclaimer on its band (light), ' +
    kinds.filter(k => k[0] && k[0] !== 'disc').length + ' dividers on their white corner (dark), ' + kinds.filter(k => k[1] === 'DEFAULT').length + ' slide(s) without a logo on the default layout' + (wrong.length ? ' — wrong: ' + JSON.stringify(wrong.slice(0, 3)) : ''));
  const picSlides = full.slides.filter(s => s.bg);
  ok(picSlides.every(s => s.pics === 0 && !/<p:sp>/.test(s.xml)) && !full.slides.some(s => /roundRect/.test(s.xml) && s.bg),
    '2g. a divider\'s and the Disclaimer\'s picture is the slide\'s background (nothing on the slide, no black plate)');
  const thank = full.slides[full.slides.length - 1];
  ok(thank.layout && !thank.layout.media.length && thank.pics === 1, '2h. the Thank You slide still carries no logo (its own picture only)');

  console.log('--- 3. each logo, an upload, single slides and a selection ---');
  const set = (l, d) => { global.BRAND_LOGO = l; global.BRAND_LOGO_DARK = d; };
  const res = [], tall = {}, corner = {};
  for (const id of ['invictus', 'onedigital', 'gpc']) {
    set(BL[id], BL[id + 'Dark']);
    const d = await deck(), g = n => d.layouts.find(l => l.name === n);
    tall[id] = [g('Content, dark title band'), g('Picture, logo on a dark band')].map(l => boxOf(l.pics[0]));
    corner[id] = boxOf(g('Picture, logo on a light corner').pics[0]);
    res.push(id + ':' + (g('Content, dark title band').media[0].equals(bytesOf(BL[id])) && g('Picture, logo on a dark band').media[0].equals(bytesOf(BL[id])) &&
      g('Picture, logo on a light corner').media[0].equals(bytesOf(BL[id + 'Dark'])) && d.slides.every(s => !s.media.some(b => isLogo(b, LOGO_SET)))));
  }
  ok(res.every(r => /true$/.test(r)), '3a. each built-in logo: light form on the band layouts, dark form on the divider layout, none on a slide (' + res.join(', ') + ')');
  const gw = LJ.logos.find(l => l.id === 'gpc'), gh = 2.6 * gw.height / gw.width;
  /* the title's box: every text box of a content slide that lies on the title band */
  const titleEnds = full.slides.filter(s => s.layout === band).map(s => (s.xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) || []).map(boxOf).filter(b => b && b[1] + b[3] <= 1 && b[0] < 1).map(b => b[0] + b[2])).reduce((m, v) => Math.max(m, ...v), 0);
  ok(tall.gpc.every(b => near(b[2], 2.6) && near(b[3], gh) && near(b[1] + b[3] / 2, 0.45) && near(b[0] + b[2], 13.15)) &&
    tall.onedigital.every(b => near(b[3], 0.54) && near(b[0] + b[2], 13.15)) && tall.invictus.every(b => near(b[3], 0.54) && near(b[0] + b[2], 13.15)),
    '3a2. on the dark bands Global Private Client is 2.6 in wide and ' + gh.toFixed(2) + ' in high, the other two 0.54 in high; all three end at 13.15 in and are centred at 0.45 in');
  ok(titleEnds > 10 && titleEnds + 0.1 < 13.15 - 2.6, '3a2b. every title\'s box ends left of it, whatever the title says (at ' + titleEnds.toFixed(2) + ' in; the logo begins at ' + (13.15 - 2.6).toFixed(2) + ' in)');
  const gc = corner.gpc;
  ok(gc && near(gc[2], 2.6) && near(gc[3], gh) && near(gc[1], 0.16) && near(gc[0] + gc[2], 12.15) && near(corner.invictus[3], 0.42) && near(corner.onedigital[3], 0.42),
    '3a3. on the dividers\' white corner Global Private Client is as large as on the band (left edge ' + (gc ? gc[0].toFixed(2) : '?') + ' in), the other two 0.42 in high');
  /* the dividers' pictures that are PNGs, read: the logo's place with 0.1 in round it, on the 13.333 x 7.5 in slide */
  const white = b => { const im = png.decode(b), k = im.width / 13.333, clear = (x, y) => [0, 1, 2].every(c => im.rgba[(y * im.width + x) * 4 + c] >= 250);
    for (let y = Math.floor((gc[1] - 0.1) * k); y <= Math.ceil((gc[1] + gc[3] + 0.1) * k); y++) for (let x = Math.floor((gc[0] - 0.1) * k); x <= Math.ceil((gc[0] + gc[2] + 0.1) * k); x++) if (!clear(x, y)) return false; return true; };
  const pngs = Object.keys(pics).filter(k => k !== 'disc' && pics[k] && pics[k][0] === 0x89);
  ok(pngs.length >= 2 && pngs.every(k => white(pics[k])), '3a3b. it stands on white there, 0.1 in round it too, read from the pictures (' + pngs.join(', ') + ')');
  const up = png.encode(3, 2, Buffer.from([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255]));
  const upUri = 'data:image/png;base64,' + up.toString('base64');
  set(upUri, upUri);
  const u = await deck();
  ok(u.layouts.filter(l => l.media.length).every(l => l.media.length === 1 && l.media[0].equals(up)) && u.layouts.filter(l => l.media.length).length === 3 &&
    u.slides.every(s => !s.media.some(b => b.equals(up))), '3b. an uploaded picture is placed as given (no recolouring) on the three layouts, on no slide');
  const ul = u.layouts.find(l => l.name === 'Picture, logo on a light corner'), plate = ul && /<p:sp>[\s\S]*?<\/p:sp>/.exec(ul.xml), pb = plate && boxOf(plate[0]), ub = ul && boxOf(ul.pics[0]);
  ok(plate && /prst="roundRect"/.test(plate[0]) && /srgbClr val="000000"/.test(plate[0]) && ul.xml.indexOf('<p:sp>') < ul.xml.indexOf('<p:pic>') &&
    pb && ub && near(pb[0], ub[0] - 0.13) && near(pb[1], ub[1] - 0.09) && near(pb[2], ub[2] + 0.26) && near(pb[3], ub[3] + 0.18) &&
    !/roundRect/.test(lt.xml) && !/roundRect/.test(u.layouts.find(l => l.name === 'Content, dark title band').xml),
    '3b2. on the dividers\' white corner an uploaded picture keeps its black plate under it (as before); the built-in logos have none there, and no layout on black has one');
  set(BL.invictus, BL.invictusDark);
  const one = await deck('amc'), pick = await deck(['amc', 'holdings']);
  ok(one.slides.length >= 1 && one.slides.every(s => s.layout && s.layout.name === 'Content, dark title band' && !s.media.length) && one.layouts.filter(l => l.media.length).length === 1,
    '3c. a single-slide download: its slides on the title-band layout, the only layout written with a logo');
  ok(pick.slides.every(s => !s.media.some(b => isLogo(b, LOGO_SET))) && pick.layouts.filter(l => l.media.length).length <= 3 && pick.slides.some(s => s.bg),
    '3d. a picker selection (with its divider, Disclaimer and closing slides): the logo on the layouts only');
  set('', '');
  const none = await deck('amc');
  ok(none.layouts.every(l => !l.media.length) && none.slides.length >= 1 && /<p:sp>/.test(none.layouts.find(l => l.name === 'Content, dark title band').xml),
    '3e. with no logo set the title band is still drawn (by the layout) and no picture is written');
  set(BL.invictus, BL.invictusDark);

  console.log('--- 4. the chooser ---');
  ok(global.BRAND_LOGO === BL.invictus && global.BRAND_LOGO_DARK === BL.invictusDark, '4a. at load the logo is Invictus, both forms');
  const btn = ['logoInv', 'logoOne', 'logoGpc'].map(id => (html.match(new RegExp('<button type="button" id="' + id + '"[^>]*>([^<]*)</button>')) || [])[1]);
  ok(btn.join('|') === 'Invictus|OneDigital|Centricity Global Private Client' && /id="logoUp"/.test(html) && html.indexOf('id="logoPrevDark"') > 0 && html.indexOf('>on light slides<') > 0 && html.indexOf('>on dark title bars<') > 0,
    '4b. the sidebar offers the three built-in logos and the upload, and shows the chosen one on light slides and on dark title bars');
  const line = html.slice(html.indexOf('function setLogo('), html.indexOf('\n', html.indexOf('function setLogo(')));
  const els = {}; ['logoPrev', 'logoPrevDark', 'logoInv', 'logoOne', 'logoGpc'].forEach(id => { els[id] = { style: {}, setAttribute(k, v) { this[k] = v; } }; });
  const g2 = { BRAND_LOGO: '', BRAND_LOGO_DARK: '' };
  const run = new Function('G', 'document', 'with(G){ ' + line + '\n setLogo("L","gpc","D"); var a=[BRAND_LOGO,BRAND_LOGO_DARK]; setLogo("U","custom"); return a.concat([BRAND_LOGO,BRAND_LOGO_DARK]); }');
  const r = run(g2, { getElementById: id => els[id] || null });
  ok(r.join() === 'L,D,U,U' && els.logoPrev.src === 'U' && els.logoPrevDark.src === 'U' && els.logoGpc.style.background === '#fff' && els.logoInv['aria-pressed'] === 'false',
    '4c. setLogo sets both forms and both previews; an upload is both forms, as given');

  console.log('\n' + (fail ? fail + ' FAILURE(S)' : 'all CR-0022 checks passed'));
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
