// covers: I-34 M5a
// The evidence fingerprint (app/src/observations/fingerprint.ts): the same evidence gives the same fingerprint in every
// run and in every time zone (checked in child processes under Asia/Kolkata, UTC and a zone west of Greenwich, and
// against a pinned value); any change of a figure, unit, source, date, coverage, order or type changes it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from '../../helpers/sheetjs.ts';
import { canonicalEvidence, evidenceFingerprint } from '../../../app/src/observations/fingerprint.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import type { Evidence } from '../../../app/src/model/observation.ts';
import { EXAMPLE_RULE, exampleInput, figure } from '../../helpers/observation-example-rule.ts';

const BASE: Evidence[] = [
  { metric: 'overlap.pairs', value: 35.123456789, unit: 'pct', source: 'src-a', asOf: '2026-09-30', coverage: 0.9 },
  { metric: 'overlap.pairs.label', value: 'Fund A and Fund B', unit: 'label', source: 'engine', asOf: '2026-09-30' },
];
/** Pinned (checked by hand against an independent FNV-1a of the same canonical text): a change of this value is a change of the fingerprint method and needs a new prefix. */
const PINNED = 'fp1_205a8478036054fb';

test('the fingerprint is pinned, and the same across runs', () => {
  const fp = evidenceFingerprint(BASE);
  assert.match(fp, /^fp1_[0-9a-f]{16}$/);
  assert.equal(fp, PINNED);
  assert.equal(evidenceFingerprint(structuredClone(BASE)), fp);
  const a = evaluateRules([EXAMPLE_RULE], exampleInput({ 'example.pairPct': figure(41.5) }));
  const b = evaluateRules([EXAMPLE_RULE], exampleInput({ 'example.pairPct': figure(41.5) }));
  assert.deepEqual(a, b);
});

test('the fingerprint is the same in every time zone', () => {
  const url = pathToFileURL(path.join(REPO, 'app', 'src', 'observations', 'fingerprint.ts')).href;
  const script = `const m = await import(${JSON.stringify(url)}); process.stdout.write(m.evidenceFingerprint(${JSON.stringify(BASE)}));`;
  for (const tz of ['Asia/Kolkata', 'UTC', 'America/Los_Angeles']) {
    const out = execFileSync(process.execPath, ['--input-type=module', '--eval', script], { env: { ...process.env, TZ: tz }, encoding: 'utf8' });
    assert.equal(out, PINNED, tz);
  }
});

test('the fingerprint changes when the evidence changes', () => {
  const fp = evidenceFingerprint(BASE);
  const variants: Array<(e: Evidence[]) => void> = [
    (e) => { e[0]!.value = 35.12345679; },
    (e) => { e[0]!.unit = 'pp'; },
    (e) => { e[0]!.source = 'src-b'; },
    (e) => { e[0]!.asOf = '2026-10-31'; },
    (e) => { e[0]!.coverage = 0.91; },
    (e) => { delete e[0]!.coverage; },
    (e) => { e[0]!.metric = 'overlap.meanPair'; },
    (e) => { e[1]!.value = 'Fund A and Fund C'; },
    (e) => { e.reverse(); },
    (e) => { e.pop(); },
    (e) => { e[0]!.value = '35.123456789'; },
  ];
  const seen = new Set([fp]);
  for (const [i, change] of variants.entries()) {
    const e = structuredClone(BASE);
    change(e);
    const v = evidenceFingerprint(e);
    assert.ok(!seen.has(v), `variant ${i + 1} changes the fingerprint`);
    seen.add(v);
  }
  const run = (pct: number) => evaluateRules([EXAMPLE_RULE], exampleInput({ 'example.pairPct': figure(pct) })).results[0]!;
  const a = run(41.5);
  const b = run(41.6);
  assert.ok(a.kind === 'fired' && b.kind === 'fired');
  assert.notEqual(a.observations[0]!.id, b.observations[0]!.id);
});

test('-0 reads as 0, and a number that is not finite or a coverage outside 0 to 1 is refused', () => {
  const zero = (v: number): Evidence[] => [{ metric: 'm', value: v, unit: 'pct', source: 'engine', asOf: '2026-09-30' }];
  assert.equal(evidenceFingerprint(zero(-0)), evidenceFingerprint(zero(0)));
  assert.throws(() => canonicalEvidence(zero(Number.NaN)), /finite/);
  assert.throws(() => canonicalEvidence(zero(Infinity)), /finite/);
  assert.throws(() => canonicalEvidence([{ ...zero(1)[0]!, coverage: 1.2 }]), /coverage/);
});
