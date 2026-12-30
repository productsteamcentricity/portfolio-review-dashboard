/* ============================================================================
   KI-032 — the IRR client join: exact, else a unique name variant, else none.

     node tools/regression/KI-032-irr-client-join.js

   Before the fix a base-file client with no exact name in the IRR file took
   whichever IRR client shared the most name words (at least two; the first in
   the file on a tie), so a client without transactions showed a family
   member's Grand Total XIRR and that member's transaction XIRRs on every
   holding whose name matched one of the member's instruments, and an
   individual could take an HUF's flows (owner's decision 26 Nov 2026,
   "Careful variant match"; tools/patches/2026-11-26-ki032-irr-client-join.js).

   Known answers. tools/make-sample-base.js writes two clients whose holdings
   are priced off constant-growth NAV paths and whose exact flows are in the IRR
   workbook. Each case below renames the clients in the base file and in the
   IRR flows (and drops or copies flows), runs the review, and checks:
   - the join counts (model.irrJoin);
   - a joined client: its Grand Total XIRR / BMXIRR equal this file's own
     bisection XIRR (actual/365) of the flows of the IRR client it must join,
     and each holding's XIRR / BMXIRR equal that IRR client's flows for the
     instrument of the same name (the synthetic names agree by construction);
   - a client that must not join: the Grand Total has no figure
     (no transactions to pool; CR-0036, item 8), every holding keeps its base-file XIRR /
     BMXIRR, and the § note says why, naming no one;
   - a variant join is named in the client's § note.
   Synthetic data only. Exit code 1 on any failure.
   ========================================================================== */
'use strict';
const { averages } = require('../../tests/fixtures/weighted-totals.cjs');
const { load } = require('../engine-host.js');
const { build } = require('../make-sample-base.js');

const H = load();
const { XLSX, E } = H;
const fx = build(H);

let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); if (!c) fail++; };
const aoa = (wb, n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true });
const base0 = aoa(XLSX.read(fx.baseBuf, { type: 'buffer', cellDates: true }), 'Base File');
const wbI = XLSX.read(fx.irrBuf, { type: 'buffer', cellDates: true });
const irr0 = E.parsers.parseIRR(wbI.SheetNames, n => aoa(wbI, n));
const META = { familyName: 'Sample Family', asOnDate: '30 Sep 2026' };
const A = 'Sample Client A', B = 'Sample Client B';
const CLI = base0[0].indexOf('Client Name');

/* independent XIRR: actual/365, plain bisection on [-99%, 1000%] to a 1e-14 bracket */
function myXirr(cf) {
  if (cf.length < 2 || !cf.some(c => c.a > 0) || !cf.some(c => c.a < 0)) return null;
  const t0 = Math.min(...cf.map(c => +c.d));
  if (!cf.some(c => +c.d > t0)) return null;
  const npv = r => cf.reduce((s, c) => s + c.a / Math.pow(1 + r, (c.d - t0) / 86400000 / 365), 0);
  let lo = -0.99, hi = 10, flo = npv(lo);
  if ((flo < 0) === (npv(hi) < 0)) return null;
  for (let i = 0; i < 300 && hi - lo > 1e-14; i++) {
    const m = (lo + hi) / 2, fm = npv(m);
    if ((flo < 0) !== (fm < 0)) hi = m; else { lo = m; flo = fm; }
  }
  return (lo + hi) / 2;
}
const near = (x, y) => (x == null && y == null) || (x != null && y != null && Math.abs(x - y) < 1e-6);

/* one case: base clients renamed (map old -> new), IRR flows renamed (map old -> new, or an array of new names to
   copy the flows under each), flows of some clients dropped */
function runCase(o) {
  const base = base0.map((r, i) => { const c = r.slice(); if (i > 0 && o.base[c[CLI]] !== undefined) c[CLI] = o.base[c[CLI]]; return c; });
  const ren = (list) => {
    const out = [];
    list.forEach(t => {
      if ((o.drop || []).indexOf(t.client) >= 0) return;
      const to = o.irr[t.client] !== undefined ? o.irr[t.client] : t.client;
      (Array.isArray(to) ? to : [to]).forEach(n => out.push(Object.assign({}, t, { client: n })));
    });
    return out;
  };
  const irr = { fund: ren(irr0.fund), bench: ren(irr0.bench), date: irr0.date };
  const rows = E.parseBaseRows(base.map(r => r.slice()));
  const baseX = {};
  rows.forEach(h => { baseX[h.client + '|' + h.name] = { x: h.xirrFrac, b: h.bmxirrFrac }; });
  const m = E.computeReview(rows, Object.assign({}, H.REF, { IRR: irr }), META);
  return { m, irr, baseX };
}

/* checks one base client: joined to IRR client `to` (its flows are the original flows of `from`), or not joined */
function checkClient(tag, r, name, to, from, notePart) {
  const cl = r.m.clients.find(c => c.name === name);
  if (!cl) { ok(false, tag + ': client ' + name + ' on the sheet'); return; }
  const g = cl.rows.find(x => x.level === 'grand');
  const hold = r.m.holdings.filter(h => h.client === name);
  if (to) {
    const fF = irr0.fund.filter(t => t.client === from), fB = irr0.bench.filter(t => t.client === from);
    const tx = myXirr(fF), tb = myXirr(fB);
    ok(g.xcov == null && near(g.xirr, tx * 100) && near(g.bmxirr, tb * 100),
      tag + ': ' + name + ' Grand Total = the XIRR / BMXIRR of the flows it must join (' + (tx * 100).toFixed(4) + '% / ' + (tb * 100).toFixed(4) + '%)');
    let n = 0, good = 0;
    hold.forEach(h => {
      const fi = fF.filter(t => t.instrument === h.name), bi = fB.filter(t => t.instrument === h.name);
      if (!fi.length) return;
      n++;
      if (near(h.xirrFrac, myXirr(fi)) && near(h.bmxirrFrac, myXirr(bi))) good++;
    });
    ok(n > 0 && good === n, tag + ': ' + name + ' holdings take the transaction XIRR of the joined client (' + good + '/' + n + ')');
  } else {
    const av = averages(cl.rows).at(-1);
    ok(hold.length > 1 && g.xavg && g.bavg && near(g.xirr / 100, av.x / 100) && near(g.bmxirr / 100, av.b / 100), tag + ': ' + name + ' Grand Total is the average of the base file\'s figures, marked: there are no transactions to pool (no join; CR-0085)');
    const kept = hold.filter(h => { const b = r.baseX[h.client + '|' + h.name]; return b && near(h.xirrFrac, b.x) && near(h.bmxirrFrac, b.b); }).length;
    ok(hold.length > 0 && kept === hold.length, tag + ': ' + name + ' holdings keep the base file\'s XIRR / BMXIRR (' + kept + '/' + hold.length + ')');
  }
  if (notePart) ok(String(cl.irrNote || '').indexOf(notePart) >= 0, tag + ': ' + name + ' § note says "' + notePart + '"');
  if (notePart !== undefined && !to) ok(!/sample|shah|mehta|rajesh|priya|anil|meera|iyer/i.test(String(cl.irrNote || '').replace(/^§ /, '')), tag + ': the note names no one');
}
const counts = (tag, r, want) => ok(JSON.stringify(r.m.irrJoin) === JSON.stringify(want), tag + ': join counts ' + JSON.stringify(r.m.irrJoin) + ' = ' + JSON.stringify(want));

/* 0. exact names: unchanged behaviour */
let r = runCase({ base: {}, irr: {} });
counts('exact', r, { exact: 2, variant: 0, refused: 0, none: 0 });
checkClient('exact', r, A, A, A);
checkClient('exact', r, B, B, B);

/* 1. KI-032 as reproduced: a family member without transactions shares two words with a client that has them */
r = runCase({ base: { [A]: 'Rajesh Kumar Shah', [B]: 'Priya Rajesh Shah' }, irr: { [A]: 'Rajesh Kumar Shah' }, drop: [B] });
counts('family member', r, { exact: 1, variant: 0, refused: 1, none: 0 });
checkClient('family member', r, 'Rajesh Kumar Shah', 'Rajesh Kumar Shah', A);
checkClient('family member', r, 'Priya Rajesh Shah', null, null, 'Not joined to a client in the IRR file: the IRR client with a similar name is another client\'s exact name');

/* 2. the same, with the other member only in the IRR file: the first names differ, so no join */
r = runCase({ base: { [A]: 'Priya Rajesh Shah' }, irr: { [A]: 'Rajesh Shah' } });
counts('IRR-only member', r, { exact: 1, variant: 0, refused: 1, none: 0 });
checkClient('IRR-only member', r, 'Priya Rajesh Shah', null, null, 'Not joined to a client in the IRR file: the names differ by more than a salutation, initials, a middle name or the word order');

/* 3. an individual never takes an HUF's flows */
r = runCase({ base: { [A]: 'Rajesh Shah' }, irr: { [A]: 'Rajesh Shah HUF' } });
counts('HUF', r, { exact: 1, variant: 0, refused: 1, none: 0 });
checkClient('HUF', r, 'Rajesh Shah', null, null, 'Not joined to a client in the IRR file: the IRR client with a similar name is a different entity or holder');

/* 4. a salutation and an initial: joined, and said so */
r = runCase({ base: { [A]: 'Mr. Anil K. Mehta' }, irr: { [A]: 'ANIL KUMAR MEHTA' } });
counts('salutation + initial', r, { exact: 1, variant: 1, refused: 0, none: 0 });
checkClient('salutation + initial', r, 'Mr. Anil K. Mehta', 'ANIL KUMAR MEHTA', A, 'joined to the IRR file\'s client by a name variant');
checkClient('salutation + initial', r, B, B, B);

/* 5. a middle name more in the IRR file: joined */
r = runCase({ base: { [A]: 'Anil Mehta' }, irr: { [A]: 'Anil Kumar Mehta' } });
counts('middle name', r, { exact: 1, variant: 1, refused: 0, none: 0 });
checkClient('middle name', r, 'Anil Mehta', 'Anil Kumar Mehta', A, 'joined to the IRR file\'s client by a name variant');

/* 6. two IRR clients could be the base client: no join (the old rule took the first in the file) */
r = runCase({ base: { [A]: 'Anil Mehta' }, irr: { [A]: ['Anil Kumar Mehta', 'Anil Raj Mehta'] } });
counts('two candidates', r, { exact: 1, variant: 0, refused: 1, none: 0 });
checkClient('two candidates', r, 'Anil Mehta', null, null, 'Not joined to a client in the IRR file: more than one client in the IRR file could be this client');

/* 7. one IRR client could be either of two base clients: neither joins */
r = runCase({ base: { [A]: 'Anil Mehta', [B]: 'Anil Kumar R Mehta' }, irr: { [A]: 'Anil Kumar Mehta' }, drop: [B] });
counts('shared candidate', r, { exact: 0, variant: 0, refused: 2, none: 0 });
checkClient('shared candidate', r, 'Anil Mehta', null, null, 'Not joined to a client in the IRR file: the IRR client with a similar name could also be another client');
checkClient('shared candidate', r, 'Anil Kumar R Mehta', null, null, 'Not joined to a client in the IRR file: the IRR client with a similar name could also be another client');

/* 8. the synthetic book's own names, B without transactions (the side-by-side kit's SB-03 case): "Sample Client B"
   shares two words with "Sample Client A", which is A's exact name, so B is not joined (the old rule took A's flows) */
r = runCase({ base: {}, irr: {}, drop: [B] });
counts('sample names', r, { exact: 1, variant: 0, refused: 1, none: 0 });
checkClient('sample names', r, B, null, null, 'Not joined to a client in the IRR file: the IRR client with a similar name is another client\'s exact name');

/* 9. no IRR client near the name: the plain "no transactions" note, unchanged */
r = runCase({ base: { [B]: 'Meera Iyer' }, irr: {}, drop: [B] });
counts('no transactions', r, { exact: 1, variant: 0, refused: 0, none: 1 });
checkClient('no transactions', r, 'Meera Iyer', null, null, '§ No transactions for this client in the IRR file: each holding\'s XIRR/BMXIRR is the base file\'s.');
ok(String(r.m.clients.find(c => c.name === 'Meera Iyer').irrNote).indexOf('Not joined') < 0, 'no transactions: no "Not joined" sentence when no IRR client was near');

/* Round 2 (financial review of d12eeeb): the marker words in brackets, the H.U.F. and U/G spellings, other holders
   (a minor, a guardian, a joint name, junior / senior, a late holder), the word order, initials first, M/S and Smt. */
const ENT = 'Not joined to a client in the IRR file: the IRR client with a similar name is a different entity or holder';
const refusedEntity = (tag, baseName, irrName) => {
  const rr = runCase({ base: { [A]: baseName }, irr: { [A]: irrName } });
  counts(tag, rr, { exact: 1, variant: 0, refused: 1, none: 0 });
  checkClient(tag, rr, baseName, null, null, ENT);
};
/* 11. "(HUF)" in brackets is an HUF, not the individual (before: the exact key of the individual) */
refusedEntity('(HUF) in brackets', 'Rajesh Shah', 'Rajesh Shah (HUF)');
/* 12. the individual and the HUF both in the IRR file: two clients, their flows kept apart */
r = runCase({ base: { [A]: 'Rajesh Shah', [B]: 'Rajesh Shah (HUF)' }, irr: { [A]: 'Rajesh Shah', [B]: 'Rajesh Shah (HUF)' } });
counts('individual and HUF', r, { exact: 2, variant: 0, refused: 0, none: 0 });
checkClient('individual and HUF', r, 'Rajesh Shah', 'Rajesh Shah', A);
checkClient('individual and HUF', r, 'Rajesh Shah (HUF)', 'Rajesh Shah (HUF)', B);
/* 13. H.U.F. spelt with stops */
refusedEntity('H.U.F.', 'Rajesh Shah', 'Rajesh Shah H.U.F.');
/* 14. a minor, in brackets */
refusedEntity('(Minor)', 'Aarav Shah', 'Aarav Shah (Minor)');
/* 15. a guardian: U/G and Thru */
refusedEntity('U/G', 'Aarav Shah', 'Aarav Shah U/G Rajesh Shah');
refusedEntity('Thru', 'Aarav Shah', 'Aarav Shah Thru Rajesh Shah');
/* 16. a joint name */
refusedEntity('joint name', 'Rajesh Shah', 'Rajesh Shah & Priya Shah');
/* 17. junior, and a late holder */
refusedEntity('Jr', 'Rajesh Shah', 'Rajesh Shah Jr');
refusedEntity('Late', 'Rajesh Shah', 'Late Rajesh Shah');
refusedEntity('Karta', 'Rajesh Shah', 'Rajesh Shah Karta');
/* 18. the surname first, the same words: joined, and said so */
r = runCase({ base: { [A]: 'Shah Rajesh' }, irr: { [A]: 'Rajesh Shah' } });
counts('word order', r, { exact: 1, variant: 1, refused: 0, none: 0 });
checkClient('word order', r, 'Shah Rajesh', 'Rajesh Shah', A, 'by a name variant (a salutation, initials, a middle name or the word order)');
/* 19. Smt. dropped as a salutation: joined */
r = runCase({ base: { [A]: 'Smt. Priya Shah' }, irr: { [A]: 'PRIYA SHAH' } });
counts('Smt', r, { exact: 1, variant: 1, refused: 0, none: 0 });
checkClient('Smt', r, 'Smt. Priya Shah', 'PRIYA SHAH', A, 'joined to the IRR file\'s client by a name variant');
/* 20. initials first (one full word only): never joined */
r = runCase({ base: { [A]: 'K S Ramesh' }, irr: { [A]: 'Kothandaraman Subramaniam Ramesh' } });
counts('initials first', r, { exact: 1, variant: 0, refused: 0, none: 1 });
checkClient('initials first', r, 'K S Ramesh', null, null, '§ No transactions for this client in the IRR file');
/* 21. M/S: not joined (its letters are not a first name) */
r = runCase({ base: { [A]: 'M/S ABC Traders' }, irr: { [A]: 'ABC Traders' } });
counts('M/S', r, { exact: 1, variant: 0, refused: 1, none: 0 });
checkClient('M/S', r, 'M/S ABC Traders', null, null, 'Not joined to a client in the IRR file: the names differ');
/* 22. two more words in the longer name: not joined (one middle name at most) */
r = runCase({ base: { [A]: 'Anil Mehta' }, irr: { [A]: 'Anil Kumar Raj Mehta' } });
counts('two middle names', r, { exact: 1, variant: 0, refused: 1, none: 0 });
checkClient('two middle names', r, 'Anil Mehta', null, null, 'Not joined to a client in the IRR file: the names differ');
/* 23. punctuation and spacing: still the exact key (the key of a name without markers is unchanged) */
r = runCase({ base: { [A]: 'SAMPLE CLIENT-A.' }, irr: {} });
counts('punctuation', r, { exact: 2, variant: 0, refused: 0, none: 0 });
checkClient('punctuation', r, 'SAMPLE CLIENT-A.', A, A);
/* 24. each client sheet says how it joined */
r = runCase({ base: { [A]: 'Mr. Anil K. Mehta' }, irr: { [A]: 'ANIL KUMAR MEHTA' }, drop: [B] });
ok(r.m.clients.find(c => c.name === 'Mr. Anil K. Mehta').irrJoin === 'variant' && r.m.clients.find(c => c.name === B).irrJoin === 'none', 'client sheets carry irrJoin (variant, none)');

/* 25. delta review of cd0ff94: JOINT / JT, DECEASED / DECD and MNR are markers, in brackets and without */
for (const w of ['(Joint)', '(Jt)', '(Deceased)', '(Decd)', '(Mnr)', 'Joint', 'Deceased', 'Mnr']) refusedEntity('marker ' + w, 'Rajesh Shah', 'Rajesh Shah ' + w);
/* 26. a name without brackets, "&" or the letters H U F / U G keys as the old key did: spelling, case, spacing and
   punctuation differences that the old key folded still join exactly */
const oldNc = x => String(x || '').toUpperCase().replace(/\(.*?\)/g, ' ').replace(/[^A-Z0-9]+/g, ' ').trim();
for (const [bn, ir] of [['sample client-a', 'SAMPLE CLIENT A'], ['Sample.Client.A', 'sample client a'], ['Sample / Client / A', 'Sample_Client_A'],
                        ['Sample Client A (Folio 12)', 'Sample Client A'], ['Sample  Client  A', 'SAMPLE CLIENT A (old folio)']]) {
  if (oldNc(bn) !== oldNc(ir)) { ok(false, 'key equivalence: test pair not equal under the old key'); continue; }
  const rr = runCase({ base: { [A]: bn }, irr: { [A]: ir } });
  ok(rr.m.irrJoin.exact === 2 && rr.m.irrJoin.variant === 0, 'key equivalence: "' + bn + '" and "' + ir + '" join exactly, as under the old key');
}

/* 27. Gate B note N2 (CHAT-008): the letters U G read as the guardian marker, so initials "U. G." are a marker too. The
   same spelling on both sides still joins exactly; against the full name it never joins (the safe direction: the client
   keeps its base-file figures with the plain note), whatever the order of the names */
r = runCase({ base: { [A]: 'U. G. Shenoy' }, irr: { [A]: 'U.G. Shenoy' } });
counts('U.G. initials, same spelling', r, { exact: 2, variant: 0, refused: 0, none: 0 });
checkClient('U.G. initials, same spelling', r, 'U. G. Shenoy', 'U.G. Shenoy', A);
r = runCase({ base: { [A]: 'Udupi Ganesh Shenoy' }, irr: { [A]: 'U. G. Shenoy' } });
counts('U.G. initials against the full name', r, { exact: 1, variant: 0, refused: 0, none: 1 });
checkClient('U.G. initials against the full name', r, 'Udupi Ganesh Shenoy', null, null, '§ No transactions for this client in the IRR file');
r = runCase({ base: { [A]: 'U. G. Shenoy' }, irr: { [A]: 'Udupi Ganesh Shenoy' } });
counts('the full name against U.G. initials', r, { exact: 1, variant: 0, refused: 0, none: 1 });
checkClient('the full name against U.G. initials', r, 'U. G. Shenoy', null, null, '§ No transactions for this client in the IRR file');

/* 10. the family Fund IRR tree groups by the IRR file's own labels, whatever the join. Its total follows the cover rule (CR-0036,
   item 8): a refused client's holdings have no transactions, so with client B's alone, under 90% of the value, there is no total.
   The former check asked for the same total here; it was drawn on the transactions of a client the join had refused. */
const tree = (rr, l) => (rr.m.irr || []).filter(x => x.level === l).map(x => [x.fund, x.bench]);
const same = (x, y) => x.length > 0 && x.length === y.length && x.every((v, i) => near(v[0], y[i][0]) && near(v[1], y[i][1]));
const f0 = runCase({ base: {}, irr: {} }), f1 = runCase({ base: { [A]: 'Rajesh Shah' }, irr: { [A]: 'Rajesh Shah HUF' } }),
      f2 = runCase({ base: { [A]: 'Rajesh Shah HUF' }, irr: { [A]: 'Rajesh Shah HUF' } });
{ const all = f1.m.holdings.reduce((t, h) => t + h.cmvCr, 0), joined = f1.m.holdings.filter(h => h.client === B).reduce((t, h) => t + h.cmvCr, 0);
  ok(f1.m.irrJoin.refused === 1 && joined / all < 0.9, 'family Fund IRR tree: the refused join leaves transactions on ' + (joined / all * 100).toFixed(1) + '% of the value (precondition)'); }
ok(tree(f0, 0).length === 1 && tree(f0, 0)[0][0] != null && tree(f0, 0)[0][1] != null, 'family Fund IRR tree: a total when both clients join');
ok(tree(f1, 0).length === 1 && tree(f1, 0)[0][0] == null && tree(f1, 0)[0][1] == null, 'family Fund IRR tree: no total when the join is refused (NA, under 90% cover)');
ok(same(tree(f0, 0), tree(f2, 0)), 'family Fund IRR tree: the total is unchanged when both files carry the same name');
ok(same(tree(f0, 1), tree(f1, 1)) && same(tree(f0, 1), tree(f2, 1)), 'family Fund IRR tree: the client rows are unchanged by the client join');

console.log(fail ? `\n${fail} check(s) FAILED` : '\nall KI-032 checks passed');
process.exit(fail ? 1 : 0);
