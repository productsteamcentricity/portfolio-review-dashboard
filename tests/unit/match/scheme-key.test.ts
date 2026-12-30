// covers: E-23
// CR-0064 (D462): one scheme has one key, whatever its plan or option, over every name of the fund lists; two schemes never share one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { schemeKey, schemeKeyOfName } from '../../../app/src/engine/match/scheme-key.ts';
import { nameKey } from '../../../app/src/engine/match/normalize.ts';
import { fundName } from '../../../app/src/insights/language/format.ts';
import { isDirectPlan, schemeKey as shown } from '../../../app/src/views/weighted-analytics.ts';

const names = (block: string): string[] => Object.keys(JSON.parse(readFileSync(new URL(`../../../data/refdata/${block}.json`, import.meta.url), 'utf8')) as object);
const REGULAR = names('MF_PERF'), DIRECT = names('MF_PERF_DIRECT');
/** A name with its plan, option and the tables' own marks taken off by hand, letters and digits only. */
const bare = (s: string): string => s.toLowerCase().replace(/\((?:g|idcw|adjusted)\)|-\s*reg\b|-\s*direct plan/g, ' ').replace(/[^a-z0-9&]+/g, ' ').trim().replace(/ fund$/, '');

test('the two ways the files write one scheme give one key', () => {
  for (const x of ['Sample Large Cap Fund-Reg(G)', 'Sample Large Cap Fund(G)-Direct Plan', 'Sample Large Cap Fund-Dir(G)', 'Sample Large Cap Fund(G)', 'Sample Large Cap Fund(IDCW)', 'Sample Large Cap Fund(G)-Direct Plan(Adjusted)', 'Sample Large Cap Fund-(G)-Direct Plan', 'Sample  Large Cap Fund - Regular Plan - Growth']) {
    assert.equal(schemeKeyOfName(x), 'sample large cap', x);
    assert.equal(schemeKey({ instrumentName: x }), schemeKeyOfName(x), x);
    assert.equal(shown, schemeKey, 'the analytics read the same function');
  }
  for (const x of ['Sample Ltd', 'Direct', 'Fund', '']) assert.equal(schemeKeyOfName(schemeKeyOfName(x)), schemeKeyOfName(x));
});

const ENDINGS = [' - Growth', ' - Growth Option', ' - Growth Plan', ' - Regular Plan - Growth', ' - Regular Plan - Growth Option', ' - Direct Plan - Growth', ' - Direct Plan - Growth Option', ' Direct Growth', ' Regular Growth', ' - Direct Growth', ' Reg (G)', ' Dir (G)', ' (G)', '-Direct Plan (G)',
  ' (Direct) - Growth', ' - Direct', ' - Direct Plan', ' - Direct - Growth', ' - DP Growth', ' - RP Growth', ' - IDCW', ' - IDCW Payout', ' - IDCW Reinvestment', ' - Dividend', ' - Dividend (Payout)', ' - Dividend Payout', ' - Direct Plan - IDCW', ' \u2013 Direct Plan \u2013 Growth', '  -  Growth'];
test('the endings a holdings report writes are taken off, over every scheme of the lists', () => {
  for (const e of ENDINGS) assert.equal(schemeKeyOfName(`Sample Large Cap Fund${e}`), 'sample large cap', e);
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
  const held = (confidence: string, productClass = 'MF') => ({ instrumentName: 'ICICI Prudential Large Cap Fund - Growth', instrument: { vendorKey: 'ICICI Pru Large Cap Fund(G)', productClass, resolution: { confidence } } as never });
  const direct = schemeKeyOfName('ICICI Pru Large Cap Fund(G)-Direct Plan'), own = schemeKeyOfName('ICICI Prudential Large Cap Fund - Growth');
  assert.notEqual(own, direct);
  assert.deepEqual(['exact', 'pinned', 'fuzzy', 'none'].map((c) => schemeKey(held(c))), [direct, direct, own, own]);
  assert.equal(schemeKey(held('exact', 'PMS')), own, 'a portfolio service by its own name');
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
