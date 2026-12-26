// W-187 item 3: the live deck's insight sentences (index.html 08_exporters.js buildPPTX, `INS`, lines 60 to 83 of the block
// read on 17 Dec 2026; reproduced here word for word as the parity oracle, on the live engine's own model from
// tools/engine-host.js) beside the new build's (app/src/views/insights.ts) on the same base file.
import type { Store } from '../../app/src/ui/store.ts';
import { deckInputsOf } from '../../app/src/ui/store.ts';
import type { LegacyHost } from '../fixtures/make-books.ts';
import { amcInsight, assetInsight, equityInsight, overlapInsight } from '../../app/src/views/insights.ts';
import { profileNameOf } from '../../app/src/views/profile-choice.ts';
import { deckLookthroughOf } from '../../app/src/views/deck-picker-vm.ts';
import { equityVM } from '../../app/src/views/lookthrough.ts';
import { screenLookthroughOptions } from '../../app/src/exports/pptx/screen-deck.ts';
import { buildAmcVM } from '../../app/src/views/amc.ts';
import { buildOverlapVM } from '../../app/src/views/overlap.ts';
import { selectOverlap, tickedFunds } from '../../app/src/engine/overlap.ts';

/** CR-0037 (the owner's brief): the live sentence words a risk profile from the equity share; the new build names only the one the
 * analyst chose, none here. The rest of the sentence (every class and share, the market-cap mix) is compared as it stands. */
export const withoutLiveProfile = (s: string | null): string | null => s === null ? null : s.replace(/^The portfolio reflects an? (?:aggressive|growth-oriented|balanced|conservative) risk profile, with /, 'The portfolio holds ');

export type Sentences = { asset: string | null; amc: string | null; equity: string | null; overlap: string | null };

/** The live rules, verbatim but for the `model` argument (08_exporters.js INS). */
export function liveInsights(model: any): Sentences {
  const o: any = {};
  const eq = model.assetPie.filter(function (a: any) { return /equity/i.test(a.name); }).reduce(function (t: number, a: any) { return t + a.value; }, 0);
  const prof = eq >= 85 ? 'aggressive' : (eq >= 60 ? 'growth-oriented' : (eq >= 40 ? 'balanced' : 'conservative'));
  const mc = model.equityAnalytics.hasData ? (' Market-cap mix: ' + model.equityAnalytics.mcap.map(function (m: any) { return m.k.replace(' Cap', '') + ' ' + m.pct.toFixed(2) + '%'; }).join(' · ') + '.') : '';
  o.asset = 'The portfolio reflects ' + (eq >= 85 ? 'an ' : 'a ') + prof + ' risk profile, with ' + model.assetPie.map(function (a: any) { return a.value.toFixed(2) + '% ' + a.name.toLowerCase(); }).join(', ') + '.' + mc;
  o.amc = (function () {
    const a = model.amc, mx = a.max, ng = (a.notGiven && a.notGiven.count) ? a.notGiven : null, many = !!ng && ng.count > 1;
    const ngN = ng ? (ng.count + ' holding' + (many ? 's' : '')) : '', p2 = function (x: number) { return (Math.round(x * 100) / 100).toFixed(2); };
    if (a.breaches.length) return a.breaches.map(function (b: any) { return b.amc + ' (' + b.pct.toFixed(2) + '%)'; }).join(', ') + ' breach' + (a.breaches.length > 1 ? '' : 'es') + ' the 20% per-AMC cap. Trimming toward the cap reduces house-level concentration.' + (ng ? (' AMC not given: ' + p2(ng.pct) + '% of the mutual-fund book (' + ngN + ') has no AMC in the base file.') : '');
    if (!ng) return 'AMC exposure is well diversified. The largest fund house is ' + (mx ? mx.amc + ' at ' + mx.pct.toFixed(2) + '%' : '\u2014') + ', within the 20% per-AMC cap.';
    if (!a.rows.length) return (many ? 'None of the ' + ng.count + ' mutual-fund holdings has an AMC' : 'The only mutual-fund holding has no AMC') + ' in the base file (AMC not given, ' + p2(ng.pct) + '% of the mutual-fund book), so concentration by fund house cannot be assessed.';
    if (ng.capSafe) return 'AMC exposure is well diversified. The largest fund house is ' + mx.amc + ' at ' + mx.pct.toFixed(2) + '%, within the 20% per-AMC cap even if it held all ' + p2(ng.pct) + '% of the mutual-fund book that has no AMC in the base file (' + ngN + ').';
    return 'The largest named fund house is ' + mx.amc + ' at ' + mx.pct.toFixed(2) + '%, within the 20% per-AMC cap, and the named houses cover ' + p2(ng.named) + '% of the mutual-fund book. AMC not given: ' + p2(ng.pct) + '% (' + ngN + ') has no AMC in the base file, so diversification across fund houses cannot be confirmed.';
  })();
  if (model.equityAnalytics.hasData) { const s0 = model.equityAnalytics.sectors[0]; const top10 = model.equityAnalytics.stocks.slice(0, 10).reduce(function (t: number, x: any) { return t + x.pct; }, 0); o.equity = (s0 ? s0.k + ' is the largest sector at ' + s0.pct.toFixed(2) + '% of equity; ' : '') + 'the top-10 stocks account for ' + top10.toFixed(2) + '% of the equity sleeve.'; }
  const ov = model.overlap; if (ov && ov.eligible) { let mx = 0, pa: any = null; for (let i = 0; i < ov.matrix.length; i++) for (let j = i + 1; j < ov.matrix.length; j++) { if ((!ov.open || (ov.open[i] && ov.open[j])) && ov.matrix[i][j] > mx) { mx = ov.matrix[i][j]; pa = [ov.funds[i], ov.funds[j]]; } } o.overlap = pa ? ('Highest overlap: ' + pa[0] + ' & ' + pa[1] + ' at ' + mx.toFixed(2) + '% \u2014 consolidating highly-overlapping schemes reduces duplication.') : 'No fund pair shows material overlap.'; }
  return { asset: o.asset ?? null, amc: o.amc ?? null, equity: o.equity ?? null, overlap: o.overlap ?? null };
}

/** The live engine's model of a base file, run as the page runs it (aggregation-compare.ts legacyAggregates). */
export function liveModel(host: LegacyHost, bytes: Uint8Array): any {
  const wb = host.XLSX.read(bytes, { type: 'array', cellDates: true });
  const sh = wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]];
  const rows = host.E.parseBaseRows(host.XLSX.utils.sheet_to_json(sh, { header: 1, raw: true }));
  return host.E.computeReview(rows, host.REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' });
}

/** The new build's sentences at the family scope, from the view-models the slides and the screen use. */
export function newInsights(store: Store, mode: 'RO' | 'RB'): Sentences {
  const inp = deckInputsOf(store.get())!;
  const x = deckLookthroughOf(inp, 'family');
  const eq = x ? equityVM(x, screenLookthroughOptions(inp)) : null;
  const amcVM = x ? buildAmcVM({ amc: x.amc, holdings: inp.review.holdings, unit: inp.review.displayUnit }) : null;
  const ov = x && x.overlap.unavailable === null && x.overlap.funds.length >= 2
    ? buildOverlapVM({ result: x.overlap, selection: selectOverlap(x.overlap, { selected: tickedFunds(x.overlap, inp.overlap.selected), thresholdPct: inp.overlap.thresholdPct }), holdings: inp.review.holdings, unit: inp.review.displayUnit })
    : null;
  return {
    asset: assetInsight(inp.overview, eq, profileNameOf(store.get().ipsProfile)),
    amc: x && amcVM ? amcInsight(x.amc, amcVM, mode) : null,
    equity: x && eq ? equityInsight(eq, x.equity.sectorTop3.keys[0] ?? null) : null,
    overlap: ov ? overlapInsight(ov, mode) : null,
  };
}
