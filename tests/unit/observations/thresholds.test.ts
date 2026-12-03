// covers: D-030 M5a
// The observation threshold table (app/src/observations/thresholds.json, typed by thresholds.ts): every key of the rule
// bank's §3 table present exactly once and no other, each value equal to the document's (read from the document itself,
// not copied), the approval record of D-030, and the three values D-030 set (35, 95, 70) with the overlap's 50 kept.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import raw from '../../../app/src/observations/thresholds.json' with { type: 'json' };
import { OBSERVATION_THRESHOLDS, THRESHOLD_KEYS, parseThresholdTable } from '../../../app/src/observations/thresholds.ts';

const read = (p: string): string => fs.readFileSync(path.join(REPO, p), 'utf8');

/** The rule bank's §3 table: key and value pairs, in the document's order. */
function documentTable(): Array<[string, number]> {
  const text = read('docs/new-build/observation-rule-bank.md');
  const start = text.indexOf('## 3. Threshold table');
  const end = text.indexOf('## 4. ', start);
  assert.ok(start > 0 && end > start, 'section 3 found');
  const out: Array<[string, number]> = [];
  for (const line of text.slice(start, end).split('\n')) {
    if (!line.startsWith('| `')) continue;
    const cells = line.split('|').map((c) => c.trim());
    const keys = [...cells[1]!.matchAll(/`([a-z0-9_]+)`/g)].map((m) => m[1]!);
    const values = cells[2]!.replace(/\(.*$/, '').split(' / ').map((v) => Number.parseFloat(v));
    assert.equal(values.length, keys.length, `one value per key in: ${cells[1]}`);
    keys.forEach((k, i) => out.push([k, values[i]!]));
  }
  return out;
}

test('every key of the document is in the table once, in the same order, with the same value', () => {
  const doc = documentTable();
  assert.equal(doc.length, 92);
  assert.equal(new Set(doc.map(([k]) => k)).size, doc.length, 'the document names each key once');
  assert.deepEqual(raw.rows.map((r) => r.key), doc.map(([k]) => k));
  assert.deepEqual([...THRESHOLD_KEYS], doc.map(([k]) => k));
  assert.deepEqual(raw.rows.map((r) => [r.key, r.value]), doc);
  for (const [k, v] of doc) assert.equal(OBSERVATION_THRESHOLDS.values[k as keyof typeof OBSERVATION_THRESHOLDS.values], v, k);
});

test('the table records the approval of D-030, and every value traces to it', () => {
  assert.deepEqual([raw.version, raw.approvedBy, raw.approvedOn, raw.decision], [1, 'owner', '2026-10-22', 'D-030']);
  for (const r of raw.rows) assert.equal(r.source, 'D-030', r.key);
  const d030 = read('docs/DECISIONS.md').split('## D-030')[1]!.split('\n## ')[0]!;
  assert.match(d030, /from 35%/);
  assert.match(d030, /very high stays at 50%/);
  assert.match(d030, /from 65% to 95%/);
  assert.match(d030, /from 50% to 70%/);
  const v = OBSERVATION_THRESHOLDS.values;
  assert.deepEqual([v.overlap_pair_high_pct, v.overlap_pair_very_high_pct, v.open_ended_positive_pct, v.debt_quality_hq_pct], [35, 50, 95, 70]);
});

test('units: fractions lie in 0 to 1, and the coverage gates are fractions', () => {
  const units = Object.fromEntries(raw.rows.map((r) => [r.key, r.unit]));
  for (const k of ['coverage_qualify', 'coverage_silent', 'overlap_cluster_share_high']) assert.equal(units[k], 'fraction', k);
  for (const k of ['index_outcome_gap_bp', 'perf_ahead_bp', 'perf_in_line_bp']) assert.equal(units[k], 'bp', k);
  for (const r of raw.rows) if (r.key.endsWith('_pp')) assert.equal(r.unit, 'pp', r.key);
  for (const r of raw.rows) if (r.key.endsWith('_pct')) assert.equal(r.unit, 'pct', r.key);
});

test('the parser refuses a repeated, missing or unknown key, a bad value and a missing approval', () => {
  const rows = structuredClone(raw.rows);
  assert.throws(() => parseThresholdTable({ ...raw, rows: [...rows, rows[0]] }), /small_position_pct appears twice/);
  assert.throws(() => parseThresholdTable({ ...raw, rows: rows.slice(1) }), /key small_position_pct is missing/);
  assert.throws(() => parseThresholdTable({ ...raw, rows: [...rows, { ...rows[0], key: 'invented_pct' }] }), /unknown key invented_pct/);
  assert.throws(() => parseThresholdTable({ ...raw, rows: rows.map((r, i) => (i === 0 ? { ...r, value: null } : r)) }), /finite/);
  assert.throws(() => parseThresholdTable({ ...raw, rows: rows.map((r) => (r.key === 'coverage_silent' ? { ...r, value: 50 } : r)) }), /fraction/);
  assert.throws(() => parseThresholdTable({ ...raw, decision: '' }), /decision is missing/);
  assert.ok(Object.isFrozen(OBSERVATION_THRESHOLDS.values));
});
