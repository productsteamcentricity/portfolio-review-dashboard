// covers: E-23
// CR-0064 (D462): one scheme has one key, whatever its plan or option, over every name of the fund lists; two schemes never share one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { schemeKey, schemeKeyOfName, schemeName } from '../../../app/src/engine/match/scheme-key.ts';
import { nameKey } from '../../../app/src/engine/match/normalize.ts';
import { fundName } from '../../../app/src/insights/language/format.ts';
import { isDirectPlan, schemeKey as shown } from '../../../app/src/views/weighted-analytics.ts';

const names = (block: string): string[] => Object.keys(JSON.parse(readFileSync(new URL(`../../../data/refdata/${block}.json`, import.meta.url), 'utf8')) as object);
const REGULAR = names('MF_PERF'), DIRECT = names('MF_PERF_DIRECT');
/** A name with its plan, option and the tables' own marks taken off by hand, letters and digits only. */
const bare = (s: string): string => s.toLowerCase().replace(/\((?:g|idcw|adjusted)\)|-\s*reg\b|-\s*direct plan/g, ' ').replace(/[^a-z0-9&]+/g, ' ').trim().replace(/ fund$/, '');

test('the two ways the files write one scheme give one key', () => {
  for (const x of ['Sample Large Cap Fund-Reg(G)', 'Sample Large Cap Fund(G)-Direct Plan', 'Sample Large Cap Fund-Dir(G)', 'Sample Large Cap Fund(G)', 'Sample Large Cap Fund(IDCW)', 'Sample Large Cap Fund(G)-Direct Plan(Adjusted)', 'Sample Large Cap Fund-(G)-Direct Plan', 'Sample  Large Cap Fund - Regular Plan - Growth']) {
    assert.equal(schemeKeyOfName(x), 'sample largecap', x);
    assert.equal(schemeKey({ instrumentName: x }), schemeKeyOfName(x), x);
    assert.equal(shown, schemeKey, 'the analytics read the same function');
  }
  for (const x of ['Sample Ltd', 'Direct', 'Fund', '']) assert.equal(schemeKeyOfName(schemeKeyOfName(x)), schemeKeyOfName(x));
});

const ENDINGS = [' - Growth', ' - Growth Option', ' - Growth Plan', ' - Regular Plan - Growth', ' - Regular Plan - Growth Option', ' - Direct Plan - Growth', ' - Direct Plan - Growth Option', ' Direct Growth', ' Regular Growth', ' - Direct Growth', ' Reg (G)', ' Dir (G)', ' (G)', '-Direct Plan (G)',
  ' (Direct) - Growth', ' - Direct', ' - Direct Plan', ' - Direct - Growth', ' - DP Growth', ' - RP Growth', ' - IDCW', ' - IDCW Payout', ' - IDCW Reinvestment', ' - Dividend', ' - Dividend (Payout)', ' - Dividend Payout', ' - Direct Plan - IDCW', ' \u2013 Direct Plan \u2013 Growth', '  -  Growth'];
test('the endings a holdings report writes are taken off, over every scheme of the lists', () => {
  for (const e of ENDINGS) assert.equal(schemeKeyOfName(`Sample Large Cap Fund${e}`), 'sample largecap', e);
  for (const x of REGULAR) {
    const own = x.replace(/\s*-?\s*(?:Reg)?\s*\((?:G|IDCW)\)\s*$/i, '');
    for (const e of [' - Growth', ' - Direct Plan - Growth', ' - Regular Plan - IDCW Payout']) assert.equal(schemeKeyOfName(`${own}${e}`), schemeKeyOfName(x), `${own}${e}`);
  }
});

test('a word of the name itself stays', () => {
  for (const [a, b] of [['Nippon India Growth Mid Cap Fund(G)', 'Nippon India Mid Cap Fund(G)'], ['Nippon India Growth Mid Cap Fund - Growth', 'Nippon India Mid Cap Fund - Growth'], ['Sample Growth Fund', 'Sample Fund'], ['Sample Growth', 'Sample'], ['Sample Growth Fund - Growth', 'Sample Fund - Growth'],
    ['Sample Fund - I', 'Sample Fund - II'], ['Sample Dividend Yield Fund - Growth', 'Sample Fund - Growth'], ['Sample Retirement Fund-Aggressive Plan(G)', 'Sample Retirement Fund-Dynamic Plan(G)']]) assert.notEqual(schemeKeyOfName(a!), schemeKeyOfName(b!), a);
});

test('a holding goes by the listed fund it is matched to, where the match is exact or pinned', () => {
  const held = (confidence: string, productClass = 'MF') => ({ instrumentName: 'Sample Former Name Fund - Growth', instrument: { vendorKey: 'ICICI Pru Aggressive Hybrid Fund(G)', productClass, resolution: { confidence } } as never });
  const direct = schemeKeyOfName('ICICI Pru Aggressive Hybrid Fund(G)-Direct Plan'), own = schemeKeyOfName('Sample Former Name Fund - Growth'); // a rename no table lists
  assert.notEqual(own, direct);
  assert.deepEqual(['exact', 'pinned', 'proposed', 'unmatched'].map((c) => schemeKey(held(c))), [direct, direct, own, own]);
  // V-278: a portfolio service goes by its own name, and never by a fund's key, though the two names say the same words
  assert.equal(schemeKey(held('exact', 'PMS')), `PMS|${own}`);
  const service = (productClass: string, instrumentName = 'ICICI Prudential Large Cap') => schemeKey({ instrumentName, instrument: { productClass, resolution: { confidence: 'unmatched' } } as never });
  assert.equal(schemeKeyOfName('ICICI Prudential Large Cap'), schemeKeyOfName('ICICI Pru Large Cap Fund(G)'), 'the same words');
  assert.equal(new Set([service('MF'), service('PMS'), service('AIF'), service('SIF')]).size, 4, 'four kinds, four keys');
  assert.equal(service('PMS'), service('PMS', 'ICICI Pru Large Cap'), 'one service in two spellings');
});

/** A listed name as the platform's report writes it: the house in full, no plan and no option. */
const inFull = (x: string): string => x.replace(/^ICICI Pru /, 'ICICI Prudential ').replace(/^Aditya Birla SL /, 'Aditya Birla Sun Life ').replace(/^Canara Rob /, 'Canara Robeco ').replace(/^WOC /, 'WhiteOak Capital ').replace(/\s*-?\s*(?:Reg)?\s*\((?:G|IDCW)\)\s*$/i, '');
const matched = (name: string, vendorKey: string, confidence: string): string => schemeKey({ instrumentName: name, instrument: { vendorKey, productClass: 'MF', resolution: { confidence } } as never });
test('a Direct plan typed by the analyst, which no listed fund answers, meets the scheme that is held', () => {
  assert.ok(REGULAR.filter((x) => /^(?:ICICI Prudential|Aditya Birla Sun Life|Canara Robeco|WhiteOak Capital) /.test(inFull(x))).length > 250, 'the four houses whose names the lists shorten');
  for (const x of REGULAR) for (const e of [' - Direct Plan - Growth', ' Direct Growth', ' - DP Growth']) assert.equal(schemeKey({ instrumentName: `${inFull(x)}${e}`, instrument: null }), matched(`${inFull(x)} - Growth`, x, 'exact'), `${inFull(x)}${e}`);
});
test('a match that is only proposed counts where the name says the listed scheme and no more', () => {
  const listed = 'SBI Conservative Hybrid Fund-Reg(G)', key = schemeKeyOfName(listed);
  for (const x of ['Monthly IDCW Payout', 'Quarterly IDCW', 'Annual Income Distribution cum Capital Withdrawal Option (IDCW)']) assert.equal(matched(`SBI Conservative Hybrid Fund - Regular Plan - ${x}`, listed, 'proposed'), key, x);
  assert.equal(matched('Kotak Money Market Growth', 'Kotak Money Market Fund(G)', 'proposed'), schemeKeyOfName('Kotak Money Market Fund(G)'), 'the word Fund is not written');
  // another word, a word less, another frequency in the listed name: no
  for (const [name, to] of [['HDFC NIFTY Reality Index Fund - Regular Plan', 'HDFC Nifty 50 Index Fund(G)'], ['SBI Hybrid Fund - Monthly IDCW', listed], ['Sample Quarterly Interval Fund - Growth', 'Sample Monthly Interval Fund(G)']] as const) assert.notEqual(matched(name, to, 'proposed'), schemeKeyOfName(to), name);
});

test('the words the lists shorten are one word with the full ones, in any house', () => {
  for (const [full, list] of [
    ['Sundaram Financial Services Opportunities Fund - Direct Plan - Growth', 'Sundaram Fin Serv Opp Fund(G)'], ['SBI Technology Opportunities Fund - Direct Growth', 'SBI Technology Opp Fund-Reg(G)'],
    ['Tata Balanced Advantage Fund - Direct Plan - Growth', 'Tata Balanced Adv Fund-Reg(G)'], ['Invesco India Multi Cap Fund - Direct Growth', 'Invesco India Multicap Fund-Reg(G)'],
    ['Canara Robeco Banking and Financial Services Fund - Direct Growth', 'Canara Rob Banking & Financial Services Fund-Reg(G)'],
  ] as const) assert.equal(schemeKeyOfName(full), schemeKeyOfName(list), full);
});
test('no word is dropped and none counts twice for one, and a share or a portfolio service of a house is no fund of it', () => {
  for (const [a, b] of [
    ['Sample Growth Mid Cap Fund', 'Sample Mid Cap Fund'], ['Sample Dividend Yield Fund', 'Sample Yield Fund'], ['Sample Income Fund', 'Sample Fund'], ['Sample Short to Short Term Fund', 'Sample Short Term Fund'],
    ['Sample Monthly Interval Fund', 'Sample Interval Fund'], ['ICICI Prudential Life Insurance', 'ICICI Prudential Life Fund'], ['ICICI Prudential PMS Growth Leaders', 'ICICI Pru Growth Leaders Fund(G)'],
  ] as const) assert.notEqual(schemeKeyOfName(a), schemeKeyOfName(b), a);
});

test('AMFI\'s other long forms of a payout option', () => {
  for (const x of [' - Regular Plan - IDCW - Payout & Re-investment of Income Distribution cum capital withdrawal option', ' - Regular Plan - Standard Income Distribution cum capital withdrawal option', ' - Payout of Income Distribution cumcapital withdrawal option', ' -DIRECT PLAN-Standard Reinvestment of Income Distribution cum capital withdrawal option']) assert.equal(schemeKeyOfName(`Kotak Arbitrage Fund${x}`), schemeKeyOfName('Kotak Arbitrage Fund(G)'), x);
});

test('a former name of the owner\'s table has the key of the present name, in every spelling, and is no other listed scheme', () => {
  const { aliases } = JSON.parse(readFileSync(new URL('../../../data/owner/fund-aliases.json', import.meta.url), 'utf8')) as { aliases: Array<{ oldName: string; regular: string; direct: string }> };
  assert.equal(aliases.length, 22);
  const listedAs = new Map([...REGULAR, ...DIRECT].map((x) => [bare(x), x]));
  for (const a of aliases) {
    const now = schemeKeyOfName(a.regular);
    assert.equal(schemeKeyOfName(a.direct), now, a.direct);
    for (const e of ['', ' - Growth', ' - Direct Plan - Growth', ' - Monthly IDCW Payout']) assert.equal(schemeKey({ instrumentName: `${inFull(a.oldName)}${e}`, instrument: null }), now, `${inFull(a.oldName)}${e}`);
    const other = listedAs.get(bare(a.oldName));
    assert.ok(other === undefined || other === a.regular || other === a.direct, `${a.oldName} is a listed scheme of its own: ${other}`);
  }
  // near names of other schemes stay apart
  for (const [x, y] of [['ICICI Prudential Savings Fund', 'ICICI Prudential Regular Savings Fund'], ['HDFC Equity Savings Fund', 'HDFC Equity Fund'], ['SBI Equity Hybrid Fund', 'Canara Robeco Equity Hybrid Fund']] as const) assert.notEqual(schemeKeyOfName(x), schemeKeyOfName(y), x);
});

test('a fund of funds keeps its name on a slide: the last "Fund" stays where "of" stands before it, and no key moves with it', () => {
  for (const [written, shown] of [
    ['Sample Gold ETF Fund of Fund - Growth', 'Sample Gold ETF Fund of Fund'], ['Sample Gold ETF Fund of Fund(G)-Direct Plan', 'Sample Gold ETF Fund of Fund'], ['Sample Gold ETF Fund of Fund Direct Growth', 'Sample Gold ETF Fund of Fund'],
    ['SAMPLE GOLD ETF FUND OF FUND - DIRECT PLAN - GROWTH', 'SAMPLE GOLD ETF FUND OF FUND'], ['Sample Fund of Fund Fund - Growth', 'Sample Fund of Fund'],
    ['Sample Gold ETF Fund of Funds - Growth', 'Sample Gold ETF Fund of Funds'], ['Sample Gold ETF Fund of Funds(G)-Direct Plan', 'Sample Gold ETF Fund of Funds'],
    ['Sample Gold ETF FoF-Reg(G)', 'Sample Gold ETF FoF'], ['Sample Gold ETF FOF-(G)-Direct Plan', 'Sample Gold ETF FOF'],
    ['Sample Large Cap Fund - Growth', 'Sample Large Cap'], ['Sample Large Cap Fund(G)-Direct Plan', 'Sample Large Cap'],
  ] as const) {
    assert.equal(schemeName(written), shown, written);
    assert.equal(schemeName(shown), shown, shown + ': read a second time');
  }
  // one scheme, one key, in each of the three spellings and across the two the matcher reads as one
  for (const [a, b] of [['Sample Gold ETF Fund of Fund - Growth', 'Sample Gold ETF Fund of Fund(G)-Direct Plan'], ['Sample Gold ETF Fund of Funds - Growth', 'Sample Gold ETF Fund of Funds(G)-Direct Plan'],
    ['Sample Gold ETF FoF-Reg(G)', 'Sample Gold ETF FOF-(G)-Direct Plan'], ['Sample Gold ETF Fund of Funds - Growth', 'Sample Gold ETF FoF-Reg(G)']] as const) assert.equal(schemeKeyOfName(a), schemeKeyOfName(b), a);
  // no name of the lists ends in "Fund of Fund" (they write FOF), so none is printed otherwise than before, and none ends in "of"
  for (const x of [...REGULAR, ...DIRECT]) { assert.ok(!/\bof$/i.test(schemeName(x)), x); assert.ok(!/\bfund of fund$/i.test(schemeName(x)), x); }
  // EXPECTED GAP (CR-0064, section 9): the key still reads "X Fund of Fund" without its last word, so it is not the key of "X FoF"; the
  // name alone was changed here. A holding the engine matches to a listed fund goes by that fund's key and is not touched by this.
  assert.equal(schemeKeyOfName('Sample Gold ETF Fund of Fund - Growth'), 'sample gold etf fund of');
  assert.equal(schemeKeyOfName('Sample Gold ETF FoF-Reg(G)'), 'sample gold etf fof');
});

test('a Direct plan is known by its name', () => {
  for (const x of ['Sample Fund-Dir(G)', 'Sample Fund - Direct Plan - Growth', 'Sample Fund - DP Growth', 'Sample Fund (DP)']) assert.ok(isDirectPlan(x), x);
  for (const x of ['Sample Fund - RP Growth', 'Sample Fund - Growth', 'Sample DPX Fund', 'Sample Directions Fund']) assert.ok(!isDirectPlan(x), x);
});

test('every Direct name of the lists meets its Regular scheme, but the ones that have none', () => {
  const regular = new Map(REGULAR.map((x) => [schemeKeyOfName(x), x])), once = new Set(REGULAR.map((x) => fundName(x).toLowerCase()));
  const met = DIRECT.filter((x) => regular.has(schemeKeyOfName(x))), before = DIRECT.filter((x) => once.has(fundName(x).toLowerCase()));
  assert.ok(before.length < DIRECT.length * 0.05 && met.length > DIRECT.length * 0.98, `${before.length} met with one pass, ${met.length} of ${DIRECT.length} now`);
  // the engine's own normaliser finds no pair this key misses
  const engine = new Set(REGULAR.map(nameKey));
  assert.deepEqual(DIRECT.filter((x) => !regular.has(schemeKeyOfName(x)) && engine.has(nameKey(x))), []);
});

test('no two different schemes share a key, in any list or across them', () => {
  for (const [list, all] of [['Regular', REGULAR], ['Direct', DIRECT], ['both', [...REGULAR, ...DIRECT]], ['SIF', [...names('SIF_PERF'), ...names('SIF_PERF_DIRECT')]], ['PMS', names('PMS_PERF')], ['AIF', names('AIF_PERF')]] as const) {
    const by = new Map<string, string[]>();
    for (const x of all) by.set(schemeKeyOfName(x), [...(by.get(schemeKeyOfName(x)) ?? []), x]);
    assert.deepEqual([...by.values()].filter((xs) => new Set(xs.map(bare)).size > 1), [], list);
  }
  const mf = new Set([...REGULAR, ...DIRECT].map(schemeKeyOfName));
  for (const block of ['SIF_PERF', 'SIF_PERF_DIRECT', 'PMS_PERF', 'AIF_PERF']) assert.deepEqual(names(block).filter((x) => mf.has(schemeKeyOfName(x))), [], `${block} shares no key with a mutual fund`);
});
