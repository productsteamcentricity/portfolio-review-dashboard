// The observation threshold table (docs/new-build/observation-rule-bank.md §3; approved by the owner in D-030,
// 22 Oct 2026). One place: thresholds.json beside this file holds every value with its unit and its source; this
// module types it and refuses a table that is not whole. No value is set here, and a rule reads only the keys it
// declares (framework.ts). Each later change is a versioned edit of the JSON with its own approval (D-030).
//
// Units: 'pct' a percent number (35 means 35 %), 'pp' percentage points, 'bp' basis points, 'fraction' a share from
// 0 to 1, 'ratio' a plain ratio, 'count', 'months', 'days'.

import table from './thresholds.json' with { type: 'json' };

/** Every key of the rule bank's table, in its order. */
export const THRESHOLD_KEYS = [
  'small_position_pct', 'amc_cap_pct', 'amc_top2_watch_pct', 'amc_near_cap_pp', 'overlap_pair_high_pct',
  'overlap_pair_very_high_pct', 'overlap_cluster_min_funds', 'overlap_cluster_mean_pct',
  'overlap_cluster_share_high', 'overlap_hub_ratio', 'low_overlap_pct', 'low_overlap_min_weight_pct',
  'multiplicity_flag', 'multiplicity_headline', 'multiplicity_many_schemes', 'label_drift_large_pct',
  'label_drift_min_funds', 'label_drift_min_book_pct', 'fund_active_share_low_pct', 'sleeve_active_share_low_pct',
  'sleeve_as_drop_pp', 'index_outcome_gap_bp', 'index_outcome_active_min_pct', 'top10_high_pct', 'top10_low_pct',
  'single_stock_pct', 'top3_sector_pct', 'top2_sector_pct', 'single_sector_pct', 'large_cap_led_pct',
  'mid_small_tilt_pct', 'asset_dominance_pct', 'effective_equity_dominance_pct', 'effective_equity_gap_pp',
  'asset_absent_pct', 'asset_under_pct', 'low_yield_debt_pct', 'debt_material_pct', 'debt_quality_hq_pct',
  'debt_quality_min_pct', 'small_credit_sleeve_pct', 'credit_heavy_pct', 'debt_duplicate_min_schemes',
  'single_product_pct', 'multi_book_min_products', 'multi_book_min_pct', 'entity_dominance_pct',
  'account_largest_pct', 'account_laggard_gap_pp', 'open_ended_positive_pct', 'locked_attention_pct',
  'class_present_pct', 'diversified_min_classes', 'class_max_pct', 'mcap_tier_min_pct', 'at_benchmark_share_pct',
  'passive_blend_min_pct', 'passive_blend_max_pct', 'passive_heavy_pct', 'index_core_large_pct',
  'index_core_midsmall_max_pct', 'rotation_big_sleeve_pct', 'rotation_gap_pp', 'top_n_small_list_pct',
  'amc_quality_min_book_pct', 'st_gain_share_pct', 'harvestable_loss_min_pct', 'rebalance_gap_months',
  'thematic_pct', 'perf_ahead_bp', 'perf_in_line_bp', 'return_concentration_top2_pct',
  'return_concentration_weight_pct', 'single_contrib_pct', 'laggard_gap_pp', 'persistence_tenors',
  'weight_quality_gap_pp', 'peer_ratio_min_count', 'materiality_min_weight_pct', 'winner_xirr_pct',
  'winner_weight_pct', 'direct_equity_min_pct', 'direct_vs_mf_gap_pp', 'recent_money_pct', 'young_holding_months',
  'cluster_purchase_days', 'cluster_min_funds', 'stale_valuation_days', 'coverage_qualify', 'coverage_silent',
  'per_slide_max', 'per_slide_min',
] as const;

export type ThresholdKey = (typeof THRESHOLD_KEYS)[number];
export type ThresholdUnit = 'pct' | 'pp' | 'bp' | 'fraction' | 'ratio' | 'count' | 'months' | 'days';
export const THRESHOLD_UNITS: readonly ThresholdUnit[] = ['pct', 'pp', 'bp', 'fraction', 'ratio', 'count', 'months', 'days'];

/** One row of the table. `source` is the decision that approved the value. */
export type ThresholdRow = { key: ThresholdKey; value: number; unit: ThresholdUnit; source: string; note?: string };

/** The whole table with its approval record. */
export type ThresholdTable = {
  version: number;
  approvedBy: string;
  approvedOn: string;
  decision: string;
  rows: readonly ThresholdRow[];
  values: Readonly<Record<ThresholdKey, number>>;
};

/** The values by key. */
export type Thresholds = ThresholdTable['values'];

const KEY_SET: ReadonlySet<string> = new Set(THRESHOLD_KEYS);

/**
 * Checks a table read from JSON: an approval record, every key of THRESHOLD_KEYS exactly once and no other, each value a
 * finite number in a known unit (a fraction within 0 to 1) with its source. Throws with every problem listed.
 */
export function parseThresholdTable(raw: unknown): ThresholdTable {
  const problems: string[] = [];
  const o = (raw ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(o['version']) || (o['version'] as number) < 1) problems.push('version must be a positive integer');
  for (const f of ['approvedBy', 'approvedOn', 'decision'] as const) {
    if (typeof o[f] !== 'string' || o[f] === '') problems.push(`${f} is missing`);
  }
  const rowsIn = Array.isArray(o['rows']) ? (o['rows'] as unknown[]) : [];
  if (!Array.isArray(o['rows'])) problems.push('rows is missing');
  const rows: ThresholdRow[] = [];
  const seen = new Set<string>();
  for (const [i, r] of rowsIn.entries()) {
    const x = (r ?? {}) as Record<string, unknown>;
    const key = String(x['key']);
    if (!KEY_SET.has(key)) problems.push(`row ${i + 1}: unknown key ${key}`);
    else if (seen.has(key)) problems.push(`row ${i + 1}: key ${key} appears twice`);
    seen.add(key);
    const v = x['value'];
    if (typeof v !== 'number' || !Number.isFinite(v)) problems.push(`${key}: value must be a finite number`);
    if (!THRESHOLD_UNITS.includes(x['unit'] as ThresholdUnit)) problems.push(`${key}: unknown unit ${String(x['unit'])}`);
    if (x['unit'] === 'fraction' && typeof v === 'number' && !(v >= 0 && v <= 1)) problems.push(`${key}: a fraction lies in 0 to 1`);
    if (typeof x['source'] !== 'string' || x['source'] === '') problems.push(`${key}: source is missing`);
    const row: ThresholdRow = { key: key as ThresholdKey, value: v as number, unit: x['unit'] as ThresholdUnit, source: x['source'] as string };
    if (typeof x['note'] === 'string') row.note = x['note'];
    rows.push(row);
  }
  for (const k of THRESHOLD_KEYS) if (!seen.has(k)) problems.push(`key ${k} is missing`);
  if (problems.length > 0) throw new Error(`observation threshold table: ${problems.join('; ')}`);
  const values = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<ThresholdKey, number>;
  return Object.freeze({
    version: o['version'] as number,
    approvedBy: o['approvedBy'] as string,
    approvedOn: o['approvedOn'] as string,
    decision: o['decision'] as string,
    rows: Object.freeze(rows.map((r) => Object.freeze(r))),
    values: Object.freeze(values),
  });
}

/** The approved table (version 1, D-030). */
export const OBSERVATION_THRESHOLDS: ThresholdTable = parseThresholdTable(table);
