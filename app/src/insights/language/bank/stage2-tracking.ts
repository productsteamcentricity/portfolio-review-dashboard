// Clauses of CIO-D6, how an index fund or ETF tracks its index (W-208 round 5). An index fund is read on its index, never on
// alpha or a category's benchmark: the sentences give the gap to the index over the two periods read and set it against the
// fund's own expense ratio, which is what the gap of a well-run index fund should come to. The index is named as the
// returns table names it; a fund is named once in an item.

import type { InsightFinding } from '../../finding.ts';
import type { D6Figures, D6Gap, D6Row } from '../../tests/cio-d6.ts';
import { registerClauses, type ClauseSet } from '../clauses.ts';
import { fundName } from '../format.ts';
import { caveatsOf, houseRupees, named, STAGE2_LABELS } from './stage2-common.ts';

type Nm = Array<{ nm: string }>;
type Top = { name: string; cr: number; lag1: number; lag3: number; ter: number; index: string; own3: number; peer3: number | null; n3: number;
  /** W-222: beyond its peers on one period only: that period ("off") and the other ("in"), each with the fund's gap beyond
   * its fee and the peers' median. */
  offWord: string; offOwn: number; offPeer: number; inWord: string; inOwn: number; inPeer: number };
export type D6View = {
  one: boolean; many: boolean; n: number; top: Top; funds: Nm; cr: number; rupees: number | null; margin: number; sh: number;
  nEtf: number | null; etfWord: string; nSb: number | null; sbWord: string; names: string[];
  nNot: number | null; notWord: string;
  /** W-217 (V-198 finding 10): the funds not read, each under its own reason: the index's total return not on file, the fund's
   * own return not on file (a fund younger than the period), returns of different dates. */
  nTri: number | null; triWord: string; nYoung: number | null; youngWord: string; nDates: number | null; datesWord: string;
  /** W-217 (D259): some fund trails beyond its peers; every fund read trails with its peers; some have too few peers. */
  beyond: boolean; alike: boolean; few: boolean; minPeers: number;
  /** W-222 (V-201 finding A): the fund is beyond its peers on one period only; the peer margin. */
  onePeriod: boolean; peerMargin: number;
};

const lag = (r: D6Row, t: '1Y' | '3Y'): number => { const x = r.td[t]; return 'bp' in x ? -x.bp : 0; };

/** W-217: the funds read on neither period, counted under their own reason (the one-year period's). */
function notRead(rows: readonly D6Row[], here: boolean): Pick<D6View, 'nNot' | 'notWord' | 'nTri' | 'triWord' | 'nYoung' | 'youngWord' | 'nDates' | 'datesWord'> {
  // W-222: named in the first of D6's findings only
  const why = rows.filter((r) => here && !('bp' in r.td['1Y']) && !('bp' in r.td['3Y'])).map((r) => (r.td['1Y'] as { why: D6Gap }).why);
  const n = (ws: D6Gap[]): number | null => why.filter((w) => ws.includes(w)).length || null;
  const word = (k: number | null): string => (k === 1 ? 'other index fund or ETF is' : 'other index funds or ETFs are');
  const nNot = n(['index-not-identified', 'index-ambiguous', 'index-factor-not-in-table']), nTri = n(['index-price-only', 'index-return-not-on-file']);
  const nYoung = n(['fund-return-not-on-file']), nDates = n(['dates-differ']);
  return { nNot, notWord: word(nNot), nTri, triWord: word(nTri), nYoung, youngWord: word(nYoung), nDates, datesWord: word(nDates) };
}

const TENOR_WORD = { '1Y': 'one year', '3Y': 'three years' } as const;
/** W-222: the "off" period (beyond the peers by more than the margin) and the "in" period of a fund beyond them on one only. */
function onePeriodOf(r: D6Row, margin: number): Pick<Top, 'offWord' | 'offOwn' | 'offPeer' | 'inWord' | 'inOwn' | 'inPeer'> {
  const diff = (t: '1Y' | '3Y'): number => (r.beyondFeeBp[t] ?? 0) - (r.peers[t].medianBp ?? 0);
  const off = diff('3Y') > margin ? '3Y' : '1Y';
  const inn = off === '3Y' ? '1Y' : '3Y';
  return { offWord: TENOR_WORD[off], offOwn: r.beyondFeeBp[off] ?? 0, offPeer: r.peers[off].medianBp ?? 0, inWord: TENOR_WORD[inn], inOwn: r.beyondFeeBp[inn] ?? 0, inPeer: r.peers[inn].medianBp ?? 0 };
}

export const d6View = (f: InsightFinding): D6View => {
  const x = f.figures as unknown as D6Figures;
  const rows = x.rows.filter((r) => x.findingFunds.includes(r.fund)).sort((a, b) => b.valueCr - a.valueCr || (a.fund < b.fund ? -1 : 1));
  const t = rows[0]!;
  const cav = caveatsOf(f);
  const etf = cav.get('etf-read-on-nav')?.length ?? 0;
  const sb = cav.get('smart-beta-own-index')?.length ?? 0;
  const names = rows.map((r) => fundName(r.fund));
  return {
    one: rows.length === 1, many: rows.length > 1, n: rows.length,
    top: { name: names[0]!, cr: t.valueCr, lag1: lag(t, '1Y'), lag3: lag(t, '3Y'), ter: t.terBp ?? 0, index: t.index ?? '', own3: t.beyondFeeBp['3Y'] ?? 0, peer3: t.peers['3Y'].medianBp, n3: t.peers['3Y'].n, ...onePeriodOf(t, x.peerMarginBp) },
    beyond: rows.some((r) => r.peerStatus === 'beyond-peers'), alike: rows.every((r) => r.peerStatus === 'with-peers'), few: rows.some((r) => r.peerStatus === 'too-few-peers'), minPeers: x.minPeers,
    onePeriod: rows.length === 1 && t.peerStatus === 'beyond-one-period', peerMargin: x.peerMarginBp,
    funds: named(names), cr: x.trailingCr, rupees: x.rupeesPerYear > 0 ? houseRupees(x.rupeesPerYear) : null, margin: x.marginBp, sh: f.affectedShare,
    nEtf: etf > 0 ? etf : null, etfWord: etf === 1 ? 'ETF gives them' : 'ETFs give them', nSb: sb > 0 ? sb : null, sbWord: sb === 1 ? 'fund is read against its own factor index' : 'funds are read against their own factor indexes',
    ...notRead(x.rows, x.notReadHere !== false),
    names: [...names, ...rows.map((r) => r.index ?? '').filter((s) => s !== '')],
  };
};

export const D6_CLAUSES: ClauseSet<D6View> = {
  testId: 'CIO-D6', shape: 'gap', view: d6View, names: (v) => v.names,
  headline: { kind: 'money', path: 'cr', label: 'in index funds trailing their index by more than their fee' },
  items: { nm: '{name:nm}' },
  claim: [
    { id: 'd6.c.one', fits: (v) => v.one && !v.alike && !v.onePeriod, sentences: ['{name:top.name} trails its index, {name:top.index}, by {bps:top.lag1} over one year and {bps:top.lag3} a year over three, against its own expense ratio of {bps:top.ter}.'] },
    { id: 'd6.c.behind', fits: (v) => v.one && !v.alike && !v.onePeriod, sentences: ['Against {name:top.index}, {name:top.name} is {bps:top.lag1} behind over one year and {bps:top.lag3} a year over three, while its own expense ratio is {bps:top.ter}.'] },
    { id: 'd6.c.many', fits: (v) => v.many && !v.alike && !v.onePeriod, sentences: ['{list:funds:nm} trail their indexes over both one and three years by more than their own expense ratios plus {bps:margin}, {money:cr} in all.'] },
    // W-217 (D259): a fund that trails with the other funds of its index: the cost of tracking that index, said in the claim
    { id: 'd6.c.alike', fits: (v) => v.one && v.alike && v.top.peer3 !== null, sentences: ['{name:top.name} trails {name:top.index} by {bps:top.lag3} a year over three years as the other funds on that index do: {bps:top.own3} beyond its fee against their median of {bps:top.peer3}, the cost of tracking that index.'] },
    // W-222 (V-201 finding A): beyond the peers on one period only: both periods' figures as they are, never "as the others do"
    { id: 'd6.c.onePeriod', fits: (v) => v.onePeriod, sentences: ['{name:top.name} trails {name:top.index} by more than its own expense ratio on both periods; over {text:top.offWord} its gap beyond the fee is {bps:top.offOwn}, against a median of {bps:top.offPeer} for the other funds on that index.',
      'Over {text:top.inWord} its gap beyond the fee is {bps:top.inOwn} against their {bps:top.inPeer}, not more than {bps:peerMargin} beyond them, so it is beyond the other funds of its index on one period only.'] },
    { id: 'd6.c.manyAlike', fits: (v) => v.many && v.alike, sentences: ['{list:funds:nm} trail their indexes by more than their fees plus {bps:margin} on both periods as the other funds on the same indexes do, the cost of tracking those indexes, {money:cr} in all.'] },
  ],
  evidence: [
    { id: 'd6.e.rupees', fits: (v) => v.rupees !== null, sentences: ['Over three years the gap beyond the fee comes to about {inr:rupees} a year on today\'s value.'] },
  ],
  notes: [
    { id: 'd6.n.etf', fits: (v) => v.nEtf !== null, sentences: ['The returns are NAV returns, as {count:nEtf} {text:etfWord}; the price paid on the exchange can differ.'] },
    { id: 'd6.n.not', fits: (v) => v.nNot !== null, sentences: ['{count:nNot} {text:notWord} not read: the index is not identified from the scheme name.'] },
    { id: 'd6.n.tri', fits: (v) => v.nTri !== null, sentences: ['{count:nTri} {text:triWord} not read: the table does not mark the index as a total return index, or has no return for it.'] },
    { id: 'd6.n.young', fits: (v) => v.nYoung !== null, sentences: ['{count:nYoung} {text:youngWord} not read: the fund\'s own return for the period is not on file, as for a fund younger than the period.'] },
    { id: 'd6.n.dates', fits: (v) => v.nDates !== null, sentences: ['{count:nDates} {text:datesWord} not read: the fund\'s returns and the index\'s are of different dates.'] },
    { id: 'd6.n.sb', fits: (v) => v.nSb !== null, sentences: ['{count:nSb} {text:sbWord}, not against the broad market.'] },
    { id: 'd6.n.peers', fits: (v) => v.few, sentences: ['Fewer than {count:minPeers} other funds of the same index have both returns on file, so the gap is read against the fee alone, as reported in the returns table.'] },
  ],
  implication: [
    { id: 'd6.i.follow', fits: (v) => v.beyond && v.one, sentences: ['On {share:sh} of the portfolio, the fund bought to follow an index gives back more than its fee explains, and more than the other funds on that index.'] },
    { id: 'd6.i.followMany', fits: (v) => v.beyond && v.many, sentences: ['On {share:sh} of the portfolio, the funds bought to follow an index give back more than their fees explain, and more than the other funds on those indexes.'] },
    { id: 'd6.i.alike', fits: (v) => v.alike, sentences: ['On {share:sh} of the portfolio the gap comes with the index, not with the fund chosen: the other funds of that index show it too.'] },
    { id: 'd6.i.onePeriod', fits: (v) => v.onePeriod, sentences: ['On {share:sh} of the portfolio the gap is beyond the fee on both periods and wider than the other funds of that index show on one period only: one period is not enough to call it the fund\'s own.'] },
    { id: 'd6.i.few', fits: (v) => !v.beyond && !v.alike && !v.onePeriod, sentences: ['On {share:sh} of the portfolio the gap is beyond the fee; whether it is the fund\'s own or the cost of tracking the index is to be confirmed against other funds of that index.'] },
  ],
};

/** Every stage-2 caveat code of D6 and the phrasing that voices it. */
export const D6_CAVEAT_CLAUSES = { 'etf-read-on-nav': 'd6.n.etf', 'smart-beta-own-index': 'd6.n.sb', 'index-not-identified': 'd6.n.not', 'index-return-not-on-file': 'd6.n.tri', 'peers-too-few': 'd6.n.peers', 'peers-trail-alike': 'd6.c.alike', 'peers-beyond-one-period': 'd6.c.onePeriod' } as const;

STAGE2_LABELS['CIO-D6'] = {
  figures: {
    trailingCr: { label: 'Money in index funds trailing their index by more than their fee plus the margin', base: 'the portfolio', source: 'returns table and index returns table', kind: 'money' },
    rupeesPerYear: { label: 'Three-year gap beyond the fee, in rupees a year', base: 'today\'s value of those funds', source: 'returns table and index returns table', kind: 'inr' },
  },
  perSubject: [
    { suffix: 'td1Y', label: (n) => `${n}: return against its index, one year`, base: 'its index\'s total return', source: 'returns table and index returns table', kind: 'bps' },
    { suffix: 'td3Y', label: (n) => `${n}: return against its index, three years`, base: 'its index\'s total return', source: 'returns table and index returns table', kind: 'bps' },
    { suffix: 'terBp', label: (n) => `${n}: own expense ratio`, base: 'the plan held', source: 'Expense Ratio file', kind: 'bps' },
    // W-217 (D259): the other funds of the same index
    { suffix: 'peers1Y', label: (n) => `${n}: other funds of its index read, one year`, base: 'the same index, plan kind and date', source: 'returns table and Expense Ratio file', kind: 'count' },
    { suffix: 'peers3Y', label: (n) => `${n}: other funds of its index read, three years`, base: 'the same index, plan kind and date', source: 'returns table and Expense Ratio file', kind: 'count' },
    { suffix: 'peerMedian1Y', label: (n) => `${n}: those funds' median gap beyond their fees, one year`, base: 'each fund\'s own expense ratio', source: 'returns table and Expense Ratio file', kind: 'bps' },
    { suffix: 'peerMedian3Y', label: (n) => `${n}: those funds' median gap beyond their fees, three years`, base: 'each fund\'s own expense ratio', source: 'returns table and Expense Ratio file', kind: 'bps' },
  ],
};

registerClauses(D6_CLAUSES);
