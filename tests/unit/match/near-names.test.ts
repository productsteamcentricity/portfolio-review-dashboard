// covers: E-13 E-14 E-19 CR-0075
// The nearest names of the lists for a scheme name the app cannot match (app/src/engine/match/near-names.ts), on invented lists and
// invented holdings: one slip is offered and nothing is matched by it; another index, year, series, theme or plan, a second slip and a
// true stranger are never offered; the confirmed spelling reaches every name of the same slip and no other.
// The attack on the real lists (each listed name with one letter changed) is at the end, on a sample: a wrong fund is never offered first
// where the right one is not beside it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMatchContext, resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import {
  confirmedName, MOST_OFFERS, nameId, nearContext, nearNames, respeller, slips, transactionsRespelt, withConfirmedNames, withNearNames, type ConfirmedNames,
} from '../../../app/src/engine/match/near-names.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { LoadedBaseFile } from '../../../app/src/model/review.ts';
import type { IrrFileImport, Transaction } from '../../../app/src/model/transactions.ts';
import { committedMatchContext, committedNearContext } from '../../helpers/match-blocks.ts';
import { ask, held, NEAR as ctx, report } from '../../helpers/near-lists.ts';

const offered = (name: string, product?: string): string[] => ask(name, product).near?.offers.map((o) => `${o.from} > ${o.to}: ${o.key}`) ?? [];

describe('the number of slips between two words', () => {
  test('a letter left out, added, changed, or two neighbours swapped is one slip each; past the most it is none of the rule\'s', () => {
    for (const w of ['bluchip', 'bluecchip', 'blueship', 'bluehcip']) assert.equal(slips(w, 'bluechip', 1), 1, w);
    assert.equal(slips('bluechip', 'bluechip', 1), 0);
    assert.equal(slips('advntge', 'advantage', 2), 2);
    assert.equal(slips('advntge', 'advantage', 1), null);
    assert.equal(slips('midcap', 'smallcap', 2), null);
  });
});

describe('one slip in a name: the fund is offered, and nothing is matched', () => {
  for (const [said, name, from, to, key] of [
    ['a letter left out', 'Sample Bluchip Fund - Regular Plan - Growth', 'Bluchip', 'Bluechip', 'Sample Bluechip Fund-Reg(G)'],
    ['a letter added', 'Sample Bluecchip Fund - Growth', 'Bluecchip', 'Bluechip', 'Sample Bluechip Fund-Reg(G)'],
    ['a letter changed', 'Sample Blueship Fund - Growth', 'Blueship', 'Bluechip', 'Sample Bluechip Fund-Reg(G)'],
    ['two letters swapped', 'Sample Bluehcip Fund', 'Bluehcip', 'Bluechip', 'Sample Bluechip Fund-Reg(G)'],
    ['a short word', 'Sample Gld ETF', 'Gld', 'Gold', 'Sample Gold ETF'],
    ['two letters of a long word', 'Zeta Balanced Advntge Fund - Growth', 'Advntge', 'Advantage', 'Zeta Balanced Advantage Fund-Reg(G)'],
    ['a space too many', 'Sample Blue chip Fund - Growth', 'Blue chip', 'Bluechip', 'Sample Bluechip Fund-Reg(G)'],
    ['a space too few', 'Zeta BalancedAdvantage Fund - Growth', 'BalancedAdvantage', 'Balanced Advantage', 'Zeta Balanced Advantage Fund-Reg(G)'],
    ['a space too few before two letters', 'Zeta NiftyIT Index Fund - Growth', 'NiftyIT', 'Nifty IT', 'Zeta Nifty IT Index Fund-Reg(G)'],
    ['the singular of a plural', 'Zeta Business Cycle Fund - Growth', 'Cycle', 'Cycles', 'Zeta Business Cycles Fund-Reg(G)'],
    ['the plural of a singular', 'Sample Business Cycles Fund - Growth', 'Cycles', 'Cycle', 'Sample Business Cycle Fund-Reg(G)'],
    ['a letter twice, in a word of another list', 'Sample Focussed Fund - Growth', 'Focussed', 'Focused', 'Sample Focused Fund-Reg(G)'],
    ['a letter once where the list has it twice', 'Quil Contra Fund - Growth', 'Quil', 'Quill', 'Quill Contra Fund-Reg(G)'],
    ['capitals', 'ZETA STRATGIC BOND FUND REGULAR GROWTH', 'STRATGIC', 'STRATEGIC', 'Zeta Strategic Bond Fund-Reg(G)'],
    ['a growth option written as cumulative', 'Zeta Stratgic Bond Fund - Cumulative Option', 'Stratgic', 'Strategic', 'Zeta Strategic Bond Fund-Reg(G)'],
    ['a word that says nothing left out', 'Sample Bluchip - Regular', 'Bluchip', 'Bluechip', 'Sample Bluechip Fund-Reg(G)'],
    ['a word that says nothing doubled', 'Sample Bluchip Fund Fund - Growth Growth Plan', 'Bluchip', 'Bluechip', 'Sample Bluechip Fund-Reg(G)'],
  ] as const) {
    test(said, () => {
      const a = ask(name);
      assert.equal(a.taken, null, 'the rule refuses the name, and goes on refusing it');
      assert.deepEqual(a.near!.offers.map((o) => [o.from, o.to, o.key]), [[from, to, key]]);
      assert.equal(a.near!.offers[0]!.name, name.replace(from, to), 'the file\'s own name with that word respelt: plan and option stay');
      assert.equal(a.near!.now, null);
      assert.equal(ask(a.near!.offers[0]!.name).taken, key, 'the rule itself takes the respelt name, exactly as it will after the click');
    });
  }

  test('a PMS, an AIF and a SIF have their own lists', () => {
    assert.deepEqual(offered('Zeta Emerging Strs Fund', 'AIF'), ['Strs > Stars: Zeta Emerging Stars Fund']);
    assert.deepEqual(offered('Omega Captians', 'PMS'), ['Captians > Captains: Omega Captains']);
    assert.deepEqual(offered('Omega Captians II', 'PMS'), [], 'another series');
    assert.deepEqual(offered('Sample Equty Long-Short Fund', 'SIF'), ['Equty > Equity: Sample Equity Long-Short Fund-Reg(G)']);
  });

  test('a name equally near to several funds: at most three, each of them named', () => {
    const o = offered('Zeta Slver Fund - Growth');
    assert.equal(o.length, MOST_OFFERS);
    assert.ok(o.every((x) => /^Slver > (Silver|Solver|Salver|Slaver|Sliver): Zeta \1 Fund-Reg\(G\)$/.test(x)), o.join('; '));
  });
});

test('two houses one letter apart: the house of the file\'s own AMC column is offered first (W-319)', () => {
  const two = nearContext(buildMatchContext({ MF_PERF: Object.fromEntries(['Kola Contra Fund-Reg(G)', 'Kora Contra Fund-Reg(G)'].map((k) => [k, { r: {} }])), OWNER_FUND_ALIASES: null }), {});
  const first = (amc: string): string[] => { const h = [held('Kofa Contra Fund - Growth', 'Mutual Fund', amc)]; return nearNames(resolveHoldings(h, two.match).report, h, two)[0]!.offers.map((o) => o.key); };
  assert.deepEqual([first('Kora Mutual Fund'), first('KOLA MUTUAL FUND')], [['Kora Contra Fund-Reg(G)', 'Kola Contra Fund-Reg(G)'], ['Kola Contra Fund-Reg(G)', 'Kora Contra Fund-Reg(G)']]);
  assert.equal(first('').length, 2, 'without the column: both, as before');
});

describe('what is never offered', () => {
  test('a stranger: a fund of another house, a house of the lists with a fund they lack', () => {
    for (const name of ['Quibble Opportunities Fund - Growth', 'Sample Contrarian Fund - Growth', 'Zeta Bluchip Fund - Growth']) {
      const a = ask(name);
      assert.deepEqual([a.taken, a.near!.offers, a.near!.otherPlan], [null, [], null], name);
    }
  });

  test('another index, another year, another series', () => {
    for (const name of [
      'Sample Nifty 60 Index Fund - Growth', 'Sample Nfty 60 Index Fund - Growth', 'Sample Nifty 5O Index Fund - Growth',
      'Sample Taret Maturity Debt 2031 Fund - Growth', 'Sample Capital Protecton Series IV Fund - Growth', 'Sample Capital Protecton Series Fund - Growth',
    ]) assert.deepEqual(ask(name).near?.offers ?? [], [], name);
  });

  test('another theme: a word the lists know is not a slip for another, whatever its letters', () => {
    assert.equal(slips('health', 'wealth', 1), 1, 'one letter apart');
    assert.deepEqual(ask('Sample Health Builder Fund - Growth').near!.offers, []);
    assert.deepEqual(offered('Sample Walth Builder Fund - Growth'), ['Walth > Wealth: Sample Wealth Builder Fund-Reg(G)']);
  });

  test('a second slip, and a word besides the slip that the list\'s name does not have, or the other way round', () => {
    for (const name of ['Zeta Stratgic Bnd Fund - Growth', 'Zeta Stratgic Corporate Bond Fund - Growth', 'Sample Bluchip Opportunities Fund - Growth', 'Zeta Stratgic Fund - Growth']) assert.deepEqual(ask(name).near?.offers ?? [], [], name);
  });

  test('a Direct plan beside a list of Regular plans: said, not offered; beside a list that has its Direct plan: that name', () => {
    const alone = ask('Zeta Stratgic Bond Fund - Direct Plan - Growth').near!;
    assert.deepEqual(alone.offers, []);
    assert.deepEqual(alone.otherPlan, { key: 'Zeta Strategic Bond Fund-Reg(G)', from: 'Stratgic', to: 'Strategic', plan: 'Regular' });
    assert.deepEqual(offered('Sample Bluchip Fund - Direct Plan - Growth'), ['Bluchip > Bluechip: Sample Bluechip Fund(G)-Direct Plan']);
    assert.deepEqual(offered('Sample Bluchip Fund - Regular Plan - Growth'), ['Bluchip > Bluechip: Sample Bluechip Fund-Reg(G)']);
    assert.deepEqual(ask('Zeta Stratgic Bond Fund - Direkt Plan - Growth').near!.offers, [], 'a slip in the word Direct is no Regular plan');
  });

  test('a share, a class without fund data and a name that is matched are not asked about', () => {
    const hs = [held('Zeta Stel', 'Equity Shares'), held('Zeta Bank Deposit', 'Fixed Deposit'), held('Zeta Balanced Advantage Fund - Regular Plan - Growth')];
    assert.deepEqual(nearNames(report(hs), hs, ctx), []);
  });
});

describe('a name matched past its slip to another fund', () => {
  test('the match stays, and the fund of the mended name is offered beside it', () => {
    const a = ask('Sample Larg & Mid Cap Fund - Regular Plan - Growth');
    assert.equal(a.taken, 'Sample Midcap Fund-Reg(G)', 'the rule passes over a word no list knows');
    assert.equal(a.near!.now, 'Sample Midcap Fund-Reg(G)');
    assert.deepEqual(a.near!.offers.map((o) => o.key), ['Sample Large & Mid Cap Fund-Reg(G)']);
  });
  test('a name matched rightly in spite of a slip is no question', () => {
    const a = ask('Sample Nfity 50 Index Fund - Regular Plan - Growth');
    assert.equal(a.taken, 'Sample Nifty 50 Index Fund-Reg(G)');
    assert.equal(a.near, null);
  });
});

describe('one question a name', () => {
  const hs = [held('Sample Bluchip Fund - Growth'), held('sample  bluchip fund - growth'), held('Zeta Stratgic Bond Fund - Growth')];
  test('the same name in several rows and accounts, spacing and case apart, is asked once and holds them all', () => {
    const near = nearNames(report(hs), hs, ctx);
    assert.deepEqual(near.map((x) => x.holdingIds), [[hs[0]!.id, hs[1]!.id], [hs[2]!.id]]);
  });
  test('confirmed, every holding of the name has the list\'s spelling, and the other name is as it was', () => {
    const near = nearNames(report(hs), hs, ctx)[0]!, names: ConfirmedNames = { [near.id]: confirmedName(near, near.offers[0]!, hs) };
    const after = withConfirmedNames(hs, names);
    assert.deepEqual(after.map((h) => h.instrumentName), ['Sample Bluechip Fund - Growth', 'Sample Bluechip Fund - Growth', 'Zeta Stratgic Bond Fund - Growth']);
    assert.deepEqual(after.map((h) => h.id), hs.map((h) => h.id));
    assert.equal(after[2], hs[2], 'untouched');
    assert.deepEqual(report(after).entries.map((e) => e.ref?.vendorKey ?? null), ['Sample Bluechip Fund-Reg(G)', 'Sample Bluechip Fund-Reg(G)', null]);
    assert.equal(hs[0]!.instrumentName, 'Sample Bluchip Fund - Growth', 'the file as read is not changed');
  });
  test('the same name held as a mutual fund and as a PMS is two things: no offer', () => {
    const two = [held('Sample Bluchip Fund - Growth'), held('Sample Bluchip Fund - Growth', 'PMS')];
    assert.deepEqual(nearNames(report(two), two, ctx).map((x) => x.offers), [[]]);
  });
});

describe('the names of the transactions file', () => {
  const hs = [held('Sample Bluchip Fund - Regular Plan - Growth', 'Mutual Fund', 'Sample Mutual Fund')], near = nearNames(report(hs), hs, ctx)[0]!;
  const names: ConfirmedNames = { [near.id]: confirmedName(near, near.offers[0]!, hs) };
  const say = respeller(names);
  test('the same name, and another form of the same scheme with the same slip, have the list\'s spelling', () => {
    assert.equal(say('Sample Bluchip Fund - Regular Plan - Growth'), 'Sample Bluechip Fund - Regular Plan - Growth');
    assert.equal(say('SAMPLE  BLUCHIP FUND - REGULAR PLAN - GROWTH'), 'Sample Bluechip Fund - Regular Plan - Growth');
    assert.equal(say('Sample Bluchip Fund Direct Growth'), 'Sample Bluechip Fund Direct Growth', 'the plan stays the file\'s own');
    assert.equal(say('BLUCHIP FUND - GR'), 'BLUECHIP FUND - GR', 'without the house, in capitals');
  });
  test('a name spelt right, another scheme with the same slip and any other name are as they were', () => {
    for (const x of ['Sample Bluechip Fund - Regular Plan - Growth', 'Sample Bluchip Opportunities Fund - Growth', 'Zeta Bluchip Fund - Growth', 'Sample Bluchips Fund - Growth', 'Quibble Fund']) assert.equal(say(x), x);
  });
  test('both sheets are respelt; a file with nothing to respell is the same file', () => {
    const t = (instrumentName: string | null): Transaction => ({ instrumentName } as unknown as Transaction);
    const irr = { fund: [t('Sample Bluchip Fund - Regular Plan - Growth'), t(null), t('Quibble Fund')], bench: [t('Sample Bluchip Fund - Regular Plan - Growth')] } as unknown as IrrFileImport;
    const after = transactionsRespelt(irr, names);
    assert.deepEqual(after.fund.map((x) => x.instrumentName), ['Sample Bluechip Fund - Regular Plan - Growth', null, 'Quibble Fund']);
    assert.deepEqual(after.bench.map((x) => x.instrumentName), ['Sample Bluechip Fund - Regular Plan - Growth']);
    assert.equal(after.fund[2], irr.fund[2]);
    assert.equal(transactionsRespelt(irr, {}), irr);
    const right = { fund: [t('Sample Bluechip Fund - Regular Plan - Growth')], bench: [] } as unknown as IrrFileImport;
    assert.equal(transactionsRespelt(right, names), right);
    assert.equal(withConfirmedNames(hs, {}), hs);
    assert.equal(withConfirmedNames([held('Quibble Fund')], names)[0]!.instrumentName, 'Quibble Fund');
  });
});

describe('beside a match', () => {
  const loaded = (hs: Holding[]): LoadedBaseFile => ({ base: { holdings: hs } } as unknown as LoadedBaseFile);
  test('the nearest names stand in the report; no match, holding or count of the matcher moves', () => {
    const hs = [held('Sample Bluchip Fund - Growth')], m = { loaded: loaded(hs), report: report(hs) }, out = withNearNames(m, () => ctx);
    assert.equal(out.loaded, m.loaded);
    assert.deepEqual({ ...out.report, near: undefined }, { ...m.report, near: undefined });
    assert.equal(out.report!.near!.length, 1);
  });
  test('a failure, a page without lists and a file whose names all match leave the match as it is', () => {
    const hs = [held('Sample Bluchip Fund - Growth')], m = { loaded: loaded(hs), report: report(hs) };
    assert.equal(withNearNames(m, () => { throw new Error('no list'); }), m);
    assert.equal(withNearNames(m, () => null), m);
    const right = [held('Sample Bluechip Fund - Growth')], asked = { loaded: loaded(right), report: report(right) };
    assert.equal(withNearNames(asked, () => assert.fail('the lists are not read')), asked);
  });
});

describe('the attack on the lists in use: a listed name with one letter changed', () => {
  // every 9th name of the fund list, and every name of a fund taken out of it: what a wrong offer would look like
  const live = committedMatchContext(), near = committedNearContext(live), keys = live.universes.MF!.keys;
  let seed = 303;
  const rnd = (k: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * k); };
  const spoil = (name: string): string | null => {
    const ws = [...name.matchAll(/[A-Za-z]{4,}/g)].filter((m) => !/^(fund|plan)$/i.test(m[0]));
    if (ws.length === 0) return null;
    const w = ws[rnd(ws.length)]!, at = w.index + rnd(w[0].length), c = String.fromCharCode(97 + rnd(26));
    return name[at]!.toLowerCase() === c ? null : name.slice(0, at) + c + name.slice(at + 1);
  };
  const ask1 = (name: string, c: typeof near): { taken: string | null; offers: string[] } => {
    const h = [held(name)], r = resolveHoldings(h, c.match).report;
    return { taken: r.entries[0]!.ref?.vendorKey ?? null, offers: nearNames(r, h, c)[0]?.offers.map((o) => o.key) ?? [] };
  };

  test('the fund it was is offered, first or beside another as near; a name it is not is never offered alone', () => {
    let asked = 0, right = 0;
    const wrong: string[] = [];
    keys.forEach((k, i) => {
      const name = i % 9 === 0 ? spoil(k) : null;
      if (name === null) return;
      const a = ask1(name, near);
      if (a.taken === k) return;
      asked++;
      if (a.offers.includes(k)) right++;
      else if (a.offers.length > 0) wrong.push(`${name}: ${a.offers.join('; ')}`);
    });
    assert.deepEqual(wrong, []);
    assert.ok(asked > 60, `${asked} names asked about`);
    assert.ok(right / asked > 0.95, `${right} of ${asked} offered rightly`);
  });

  test('a listed name as it is written is never a question', () => {
    const hs = keys.filter((_k, i) => i % 9 === 0).map((k) => held(k));
    assert.deepEqual(nearNames(resolveHoldings(hs, live).report, hs, near).map((x) => x.file), []);
  });

  test('a fund the list lacks: no other fund is offered for it, spelt right or not', () => {
    const wrong: string[] = [];
    keys.filter((_k, i) => i % 60 === 7).forEach((k) => {
      const without = { ...live, universes: { ...live.universes, MF: { ...live.universes.MF!, keys: keys.filter((x) => x !== k), keySet: new Set(keys.filter((x) => x !== k)), tokenCache: new Map(), pmsCache: new Map() } } };
      const c = nearContext(without, {});
      for (const name of [k, spoil(k)]) if (name !== null) wrong.push(...ask1(name, c).offers.map((o) => `${name}: ${o}`));
    });
    assert.deepEqual(wrong, []);
  });
});

test('a name\'s id is the name, spacing and case apart', () => {
  assert.equal(nameId(' Sample  Bluchip Fund'), nameId('sample bluchip fund'));
});
