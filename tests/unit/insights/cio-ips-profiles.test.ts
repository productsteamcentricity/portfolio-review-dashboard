// covers: CR-0025 CR-0020 D243.1 CIO-E2 CIO-H2C CIO-B1 CIO-B3 CIO-B4 CIO-B5 CIO-F1 U-17
// W-241 (CR-0025): one source of IPS bands. The CIO pages (insights/next-adapter.ts profileFrom, ipsFrom) read the limits and
// bands from engine/ips-profiles.ts resolveIps, the chosen profile with the analyst's values on top, as section 2 and slide
// C-12 do (views/ips-vm.ts ipsVMOf). Through the store, on both parity books (family-a, sweep-1):
//   (a) at every scope and for each of the three profiles, every limit a CIO finding reads (single stock, sector, fund house,
//       scheme, issuer, the cost ceiling, the allocation bands) is the IPS section's row, every page sentence that names a
//       band or a limit prints that row's figure, the pages' IPS rows carry the section's band, and on the family scope (the
//       section's own) the same verdict;
//   (b) an analyst's band moves the CIO sentence and the IPS row together, and a reset moves both back, text for text;
//   (c) with the default profile and nothing of the analyst's, pages 1 and 2 print what main printed before CR-0025: texts,
//       view-models, the two section decks and the workbook, digest for digest (W-241 compared with main's tree; W-243: see below).
// W-243 (release/batch-4, with CR-0020's eight further pages): the same three tests over all ten pages. (a) and (b) also read the
// eight pages (fund quality, cost, debt, PMS and AIF; look-through, liquidity, discussion points, data and methodology): the
// IPS facts they run on are the run's, every finding of theirs that carries a limit carries the section's, and every sentence
// of theirs that names a band, a limit or the profile prints the section's; a reset gives their view-models back exactly. (c)
// compares the ten pages, the full deck (by default and with every line of the eight pages ticked) and the workbook with what
// release/batch-4 step 2 printed before CR-0025 merged (tests/parity/cio-batch4-step2-pins.json, written by
// tests/helpers/cio-ten-outputs.ts run on that tree).
// Synthetic books only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { cioRunOfState, type Store } from '../../../app/src/ui/store.ts';
import type { CioRefs, CioRun } from '../../../app/src/views/cio-pages-vm.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { buildStockIndex } from '../../../app/src/engine/lookthrough/company.ts';
import type { ErTable } from '../../../app/src/engine/cost.ts';
import { ipsVMOf, type IpsVM } from '../../../app/src/views/ips-vm.ts';
import { IPS_PROFILES, parseIpsRange, type IpsKey } from '../../../app/src/engine/ips.ts';
import { detailOf } from '../../../app/src/insights/exposure.ts';
import type { IpsFacts } from '../../../app/src/insights/facts.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { E2Figures } from '../../../app/src/insights/tests/cio-e2.ts';
import type { H2CFigures } from '../../../app/src/insights/tests/cio-h2c.ts';
import { PARITY_BOOKS, parityStore } from '../../helpers/cio-main-outputs.ts';
import { cioTenOutputsOf, eightPagesOf } from '../../helpers/cio-ten-outputs.ts';

const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const ER = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
const REFS: CioRefs = {
  erTable: ER, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>,
  ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never),
};

type Ran = Extract<CioRun, { run: unknown }>;
function ran(r: CioRun | null | undefined, where: string): Ran {
  assert.ok(r && !('why' in r), `${where}: no run (${JSON.stringify(r && 'why' in r ? r.why : r)})`);
  return r as Ran;
}
const all = (r: Ran): InsightFinding[] => {
  const s = r.run.selection;
  return [...s.ranked, ...s.supporting, ...s.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]);
};
const items = (r: Ran) => [r.run.text.page1, r.run.text.page2].flatMap((p) => (p ? p.sections.flatMap((s) => s.items) : []));
const texts = (r: Ran): string[] => items(r).map((i) => i.text);
/** Section 2 as the screen, slide C-12 and the Audit Log read it: the family book, the profile and the analyst's values. */
const sectionOf = (st: ReturnType<Store['get']>): IpsVM => ipsVMOf({ review: st.review!, lookthrough: st.lookthrough.result, choice: st.cost, erTable: ER, profile: st.ipsProfile, overrides: st.ipsAdjust.overrides });
const rawBand = (b: string): string => (b === 'Nil' ? '0%' : b);
/** A row's band as the section prints it, read back into its numbers. */
const limitOf = (vm: IpsVM, k: IpsKey): { band: string; min: number; max: number } => {
  const band = rawBand(vm.rows.find((r) => r.key === k)!.band);
  const b = parseIpsRange(band)!;
  return { band, min: b.min, max: b.max };
};
/** The wordings of the pages' limits, each with the IPS row it reads. */
const PHRASES: ReadonlyArray<readonly [RegExp, IpsKey]> = [
  [/(\d+(?:\.\d+)?)% (?:limit for one sector|sector limit)/g, 'snSector'], [/No sector passes the (\d+(?:\.\d+)?)% limit/g, 'snSector'],
  [/(\d+(?:\.\d+)?)% the IPS table allows one issuer/g, 'snIssuer'], [/no issuer passes the (\d+(?:\.\d+)?)% limit/gi, 'snIssuer'],
  [/(\d+(?:\.\d+)?)% (?:single-issuer limit|limit for one issuer)/g, 'snIssuer'],
  [/(\d+(?:\.\d+)?)% limit for one scheme/g, 'snScheme'], [/allows (\d+(?:\.\d+)?)% for one scheme/g, 'snScheme'],
  [/(\d+(?:\.\d+)?)% cap\b/g, 'snAMC'],
  [/(\d+(?:\.\d+)?)% (?:limit for one stock|single-stock limit)/g, 'snStock'],
  [/(\d+) basis points the [^.]*? allows/g, 'portCost'], [/ceiling of (\d+) basis points/g, 'portCost'],
];

/** Which IPS row each finding's limit is. */
const LIMIT_ROW: Readonly<Record<string, { key: IpsKey; field: 'limitPct' | 'capPct' }>> = {
  'CIO-B1': { key: 'snStock', field: 'limitPct' }, 'CIO-B3': { key: 'snSector', field: 'limitPct' }, 'CIO-B4': { key: 'snAMC', field: 'capPct' },
  'CIO-B5': { key: 'snScheme', field: 'limitPct' }, 'CIO-F1': { key: 'snIssuer', field: 'limitPct' },
};

/** Test (a) on one run: returns how many limits, verdicts and sentences it compared. */
function agree(r: Ran, sec: IpsVM, family: boolean, where: string): { limits: number; verdicts: number; sentences: number } {
  const n = { limits: 0, verdicts: 0, sentences: 0 };
  const word = sec.resolved.adjusted ? `${sec.resolved.name} (adjusted by the analyst)` : sec.resolved.name;
  // the pages' own IPS rows: the section's band, min and max on every row; the section's verdict on its own scope
  const d = detailOf(r.facts);
  assert.ok('d' in d, `${where}: detail facts`);
  const ips = (d.d.ips as { kind: string; v: IpsFacts }).v;
  assert.equal(ips.profile, word, `${where}: the profile the pages name`);
  for (const row of ips.rows) {
    const l = limitOf(sec, row.key as IpsKey);
    assert.deepEqual([row.band, row.min, row.max], [l.band, l.min, l.max], `${where}: ${row.key} band`);
    n.limits++;
    if (family) {
      const s = sec.rows.find((x) => x.key === row.key)!;
      if (s.state !== 'none' && row.actual !== null) { assert.equal(row.breach, s.state === 'breach', `${where}: ${row.key} verdict`); n.verdicts++; }
    }
  }
  for (const f of all(r)) {
    const lr = LIMIT_ROW[f.testId];
    const x = f.figures as Record<string, unknown>;
    if (lr && typeof x[lr.field] === 'number') {
      const want = limitOf(sec, lr.key).max;
      assert.equal(x[lr.field], want, `${where}: ${f.testId} ${lr.field}`);
      n.limits++;
    }
    if (f.testId === 'CIO-H2C') {
      const h = x as unknown as H2CFigures;
      const want = limitOf(sec, 'portCost').max;
      assert.equal(h.ceilingBp, want, `${where}: H2C ceiling`);
      assert.equal(h.profile, word, `${where}: H2C profile`);
      n.limits++;
      if (family) { assert.equal(h.overBp > 0, sec.rows.find((s) => s.key === 'portCost')!.state === 'breach', `${where}: cost verdict`); n.verdicts++; }
    }
    if (f.testId === 'CIO-E2') {
      const e = x as unknown as E2Figures;
      assert.equal(e.profile, word, `${where}: E2 profile`);
      for (const row of e.rows) {
        const l = limitOf(sec, row.key as IpsKey);
        assert.deepEqual([row.minPct, row.maxPct], [l.min, l.max], `${where}: E2 ${row.key}`);
        n.limits++;
        if (family) {
          const s = sec.rows.find((y) => y.key === row.key)!;
          if (s.state !== 'none') { assert.equal(row.side !== null, s.state === 'breach', `${where}: E2 ${row.key} verdict`); n.verdicts++; }
        }
      }
    }
  }
  // every sentence on either page that names a band or a limit (with or without a finding of its own) prints the section's
  // figure for that row: each wording the pages use for a limit, read back to its number
  const alloc = (['effEq', 'effDebt', 'reit', 'commodity'] as const).map((k) => limitOf(sec, k));
  for (const it of items(r)) {
    for (const [re, k] of PHRASES) for (const m of it.text.matchAll(re)) {
      assert.equal(Number(m[1]), limitOf(sec, k).max, `${where}: ${k} in "${it.text}"`);
      n.sentences++;
    }
    for (const m of it.text.matchAll(/(\d+(?:\.\d+)?)% to (\d+(?:\.\d+)?)% band/g)) {
      assert.ok(alloc.some((l) => l.min === Number(m[1]) && l.max === Number(m[2])), `${where}: the band ${m[0]} is no allocation row's band in "${it.text}"`);
      n.sentences++;
    }
    // a sentence that names the profile ("the Balanced profile's", "the Growth (adjusted by the analyst) profile allows") names the one in force
    for (const m of it.text.matchAll(/\bthe ([A-Z][A-Za-z]*(?: [A-Z][A-Za-z]*)?(?: \(adjusted by the analyst\))?) profile\b/g)) { assert.equal(m[1], word, `${where}: "${it.text}"`); n.sentences++; }
  }
  return n;
}

/** W-243: test (a) on the eight further pages of the state's scope: their IPS facts are the run's, their findings' limits and
 * every sentence of theirs that names a band, a limit or the profile are the section's. */
function agreeEight(st: ReturnType<Store['get']>, r: Ran, sec: IpsVM, where: string): { limits: number; sentences: number } {
  const n = { limits: 0, sentences: 0 };
  const word = sec.resolved.adjusted ? `${sec.resolved.name} (adjusted by the analyst)` : sec.resolved.name;
  const e = eightPagesOf(st, where, REFS);
  const runIps = detailOf(r.facts);
  assert.ok('d' in runIps, `${where}: detail facts`);
  for (const b of [e.b2, e.b3]) {
    const d = detailOf(b.facts);
    assert.ok('d' in d, `${where}: the eight pages' detail facts`);
    assert.deepEqual(d.d.ips, runIps.d.ips, `${where}: the eight pages run on the run's IPS facts`);
    assert.deepEqual(d.d.profile, runIps.d.profile, `${where}: the eight pages run on the run's profile limits`);
    for (const f of b.pool.flatMap((x) => [x, ...(x.children ?? [])])) {
      const lr = LIMIT_ROW[f.testId];
      const x = f.figures as Record<string, unknown>;
      if (lr && typeof x[lr.field] === 'number') { assert.equal(x[lr.field], limitOf(sec, lr.key).max, `${where}: ${f.testId} ${lr.field}`); n.limits++; }
      if (f.testId === 'CIO-H2C') { assert.equal((x as unknown as H2CFigures).ceilingBp, limitOf(sec, 'portCost').max, `${where}: H2C ceiling`); n.limits++; }
    }
  }
  const alloc = (['effEq', 'effDebt', 'reit', 'commodity'] as const).map((k) => limitOf(sec, k));
  const lines = [...e.s2.flatMap((vm) => vm.sections.flatMap((x) => x.items)), ...e.s3.flatMap((vm) => [...vm.sections.flatMap((x) => x.items), ...vm.points])].map((it) => it.text);
  for (const t of lines) {
    for (const [re, k] of PHRASES) for (const m of t.matchAll(re)) { assert.equal(Number(m[1]), limitOf(sec, k).max, `${where}: ${k} in "${t}"`); n.sentences++; }
    for (const m of t.matchAll(/(\d+(?:\.\d+)?)% to (\d+(?:\.\d+)?)% band/g)) { assert.ok(alloc.some((l) => l.min === Number(m[1]) && l.max === Number(m[2])), `${where}: the band ${m[0]} in "${t}"`); n.sentences++; }
    for (const m of t.matchAll(/\bthe ([A-Z][A-Za-z]*(?: [A-Z][A-Za-z]*)?(?: \(adjusted by the analyst\))?) profile\b/g)) {
      if (m[1] === 'IPS') continue; // "the IPS profile table": the source, not a profile
      assert.equal(m[1], word, `${where}: "${t}"`); n.sentences++;
    }
  }
  return n;
}
/** W-243: the eight further pages' view-models of the state's scope, as one text. */
const eightJson = (st: ReturnType<Store['get']>): string => { const e = eightPagesOf(st, 'eight', REFS); return JSON.stringify([e.s2, e.s3]); };

for (const id of PARITY_BOOKS) {
  describe(`W-241 (a), ${id}: the CIO pages' bands and limits are the IPS section's, at every scope, on every profile`, () => {
    for (let p = 0; p < IPS_PROFILES.length; p++) {
      test(`${IPS_PROFILES[p]}: every limit, band and verdict, and every sentence that names one`, () => {
        const { store } = parityStore(id);
        store.dispatch({ type: 'ips-profile', profile: p });
        const sec = sectionOf(store.get());
        assert.equal(sec.resolved.name, IPS_PROFILES[p]);
        const tot = { limits: 0, verdicts: 0, sentences: 0 }, eight = { limits: 0, sentences: 0 };
        for (const sc of store.get().lookthrough.result!.scopes) {
          store.dispatch({ type: 'scope-picked', key: sc.basis.key });
          const r = ran(cioRunOfState(store.get(), REFS), `${id} ${sc.basis.key}`);
          const n = agree(r, sec, sc.basis.scope.kind === 'family', `${id} ${IPS_PROFILES[p]} ${sc.basis.key}`);
          tot.limits += n.limits; tot.verdicts += n.verdicts; tot.sentences += n.sentences;
          const n8 = agreeEight(store.get(), r, sec, `${id} ${IPS_PROFILES[p]} ${sc.basis.key} (eight pages)`);
          eight.limits += n8.limits; eight.sentences += n8.sentences;
        }
        assert.ok(tot.limits > 28 && tot.verdicts > 5 && tot.sentences > 10, `compared ${JSON.stringify(tot)}`);
        assert.ok(eight.limits > 0 && eight.sentences > 0, `the eight pages: compared ${JSON.stringify(eight)}`);
      });
    }
  });
}

describe('W-241 (b): an analyst\'s band moves the CIO sentence and the IPS row together; a reset moves both back', () => {
  test('family-a, Balanced, family scope: the cost ceiling to 200 bps and the equity band to 0-80%, then a reset', () => {
    const { store } = parityStore('family-a');
    const at = () => ran(cioRunOfState(store.get(), REFS), 'family-a');
    const before = { texts: texts(at()), section: JSON.stringify(sectionOf(store.get())), eight: eightJson(store.get()) };
    const sec0 = sectionOf(store.get());
    assert.deepEqual([limitOf(sec0, 'portCost').band, sec0.rows.find((r) => r.key === 'portCost')!.state], ['Max 75 bps', 'breach']);
    assert.deepEqual([limitOf(sec0, 'effEq').band, sec0.rows.find((r) => r.key === 'effEq')!.state], ['40-60%', 'breach']);
    assert.ok(before.texts.some((t) => t.includes('above the 75 basis points the Balanced profile allows') || t.includes('above the Balanced profile\'s ceiling of 75 basis points')), before.texts.join('\n'));
    assert.ok(before.texts.some((t) => t.includes('40% to 60% band')), 'the equity band on page 1');

    store.dispatch({ type: 'ips-limit', key: 'portCost', band: { min: 0, max: 200 } });
    store.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 0, max: 80 } });
    const sec1 = sectionOf(store.get());
    const r1 = at();
    assert.deepEqual([limitOf(sec1, 'portCost').band, sec1.rows.find((r) => r.key === 'portCost')!.state], ['Max 200 bps', 'within']);
    assert.deepEqual([limitOf(sec1, 'effEq').band, sec1.rows.find((r) => r.key === 'effEq')!.state], ['0-80%', 'within']);
    const h = all(r1).find((f) => f.testId === 'CIO-H2C')!.figures as H2CFigures;
    assert.deepEqual([h.ceilingBp, h.overBp > 0, h.profile], [200, false, 'Balanced (adjusted by the analyst)']);
    const e = all(r1).find((f) => f.testId === 'CIO-E2')!.figures as E2Figures;
    assert.deepEqual(e.rows.find((x) => x.key === 'effEq')!.side, null, 'equity inside the analyst\'s band');
    assert.ok(!e.out.some((x) => x.key === 'effEq'));
    const t1 = texts(r1);
    assert.ok(!t1.some((t) => /equity[^.]*40% to 60% band/i.test(t)), `no sentence keeps the profile's equity band: ${t1.filter((t) => t.includes('40% to 60%')).join(' | ')}`);
    assert.ok(!t1.some((t) => /above the 75 basis points|ceiling of 75 basis points/.test(t)), 'no sentence keeps the profile\'s ceiling');
    assert.ok(t1.some((t) => t.includes('200 basis points') && t.includes('Balanced (adjusted by the analyst)')), t1.join('\n'));
    agree(r1, sec1, true, 'family-a adjusted');
    // W-243: the eight pages read the analyst's values too (their findings, sentences and profile name), and they moved
    const e8 = agreeEight(store.get(), r1, sec1, 'family-a adjusted (eight pages)');
    assert.ok(e8.limits + e8.sentences > 0, 'the eight pages compared');
    assert.notEqual(eightJson(store.get()), before.eight, 'the eight pages moved with the analyst\'s values');
    // the same on the client scopes
    for (const sc of store.get().lookthrough.result!.scopes.filter((x) => x.basis.scope.kind !== 'family')) {
      store.dispatch({ type: 'scope-picked', key: sc.basis.key });
      agree(at(), sec1, false, `family-a adjusted ${sc.basis.key}`);
      agreeEight(store.get(), at(), sec1, `family-a adjusted ${sc.basis.key} (eight pages)`);
    }
    store.dispatch({ type: 'scope-picked', key: 'family' });

    store.dispatch({ type: 'ips-reset' });
    assert.deepEqual(texts(at()), before.texts, 'the pages print what they printed before');
    assert.equal(JSON.stringify(sectionOf(store.get())), before.section, 'the section is back too');
    assert.equal(eightJson(store.get()), before.eight, 'the eight pages are back too (W-243)');
  });
});

// W-243: the reference is release/batch-4 step 2 (13be1fab: the release round's pages 1 and 2 with CR-0027, the eight further
// pages and the logos), no longer main: main printed neither the eight pages nor the release round's and CR-0027's sentences.
describe('W-241 (c), W-243: the default profile with nothing of the analyst\'s prints what step 2 printed, on all ten pages', () => {
  const file = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'parity', 'cio-batch4-step2-pins.json'), 'utf8')) as { pins: Record<string, string>; pinsUtc: Record<string, string> };
  // main's family-a workbook depends on the time zone (its IRR-file dates): its digests are kept for both zones the tests run in;
  // in any other zone those few are not compared
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const PINS: Record<string, string> = tz === 'UTC' || tz === 'Etc/UTC' ? { ...file.pins, ...file.pinsUtc }
    : tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta' ? file.pins : Object.fromEntries(Object.entries(file.pins).filter(([k]) => !(k in file.pinsUtc)));
  for (const id of PARITY_BOOKS) {
    test(`${id}: the ten pages' texts and view-models, the full deck (by default and with the eight pages ticked) and the workbook, at every scope, digest for digest`, async () => {
      const got = await cioTenOutputsOf(id);
      const want = Object.fromEntries(Object.entries(PINS).filter(([k]) => k.startsWith(`${id} `)));
      const pins = Object.fromEntries(Object.entries(got).filter(([k]) => k in want));
      if (Object.keys(PINS).length === Object.keys(file.pins).length) assert.deepEqual(Object.keys(got).sort(), Object.keys(want).sort(), 'the same outputs, scope for scope');
      assert.ok(Object.keys(want).length >= 50, 'pins for every scope');
      assert.deepEqual(pins, want);
    });
  }
});
