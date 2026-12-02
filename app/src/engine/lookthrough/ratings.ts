// Credit ratings: the three buckets with the two lines beside them, and the seven-group detail (parity rows E-37, E-115;
// Q-46; KI-129 (N-1); contract I-33 RatingBuckets). The mapping is data, data/owner/rating-map.json: the Moderator's
// default, pending the owner. Pure: the caller passes the parsed file.
//
// The legacy page placed a label by its first letters (07_engine.js ratingGroup), so "Derivatives" (D) and "ADR/GDR" (A)
// counted as credit rated "AA & Below". Here every label has one written place, and a label without one is shown on its
// own line.

import type { RatingBucketId, RatingBucketLine, RatingBuckets, RatingGroupId, RatingMapping, NonCreditId } from '../../model/lookthrough.ts';
import type { Provenance, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { REST_MIN_PCT, type Amount } from './others-rule.ts';

export const BUCKETS: ReadonlyArray<{ id: RatingBucketId; label: string }> = [
  { id: 'sovereign-aaa-cash', label: 'Sovereign, AAA/A1+ and cash' },
  { id: 'unrated', label: 'Unrated' },
  { id: 'aa-plus-and-below', label: 'AA+ and below' },
];
export const BESIDE: ReadonlyArray<{ id: NonCreditId; label: string }> = [
  { id: 'derivatives', label: 'Derivatives and hedges' },
  { id: 'non-credit', label: 'Non-credit holdings' },
];
/** The live page's order of the seven groups (07_engine.js rgrank). */
export const GROUP_ORDER: readonly RatingGroupId[] = ['SOV', 'AAA/A1+', 'AA+', 'AA & Below', 'Others', 'UNRATED', 'Cash & Equivalents'];
/** The group line of labels the map does not carry. */
export const UNMAPPED_GROUP = 'Rating label not in the map';

export type RatingMap = {
  version: string;
  /** The date of the owner's approval; null while the map is a default. */
  approved: string | null;
  byKey: ReadonlyMap<string, RatingMapping>;
};

/** The lookup key of a label: letter case ignored, spaces collapsed, none before a bracket. */
export function ratingKey(label: unknown): string {
  return String(label ?? '').replace(/\s+/g, ' ').trim().replace(/ \(/g, '(').toUpperCase();
}

const PLACES: ReadonlySet<string> = new Set([...BUCKETS, ...BESIDE].map((b) => b.id));
const GROUPS: ReadonlySet<string> = new Set(GROUP_ORDER);

/** Reads data/owner/rating-map.json; a malformed file is refused whole (a wrong place is worse than none). */
export function parseRatingMap(raw: unknown): RatingMap {
  const o = raw as { version?: unknown; approved?: unknown; suffixes?: unknown; grades?: unknown; labels?: unknown } | null;
  if (!o || typeof o !== 'object' || typeof o.version !== 'string' || o.version === '') throw new Error('rating map: no version');
  if (o.approved !== null && typeof o.approved !== 'string') throw new Error('rating map: approved is a date or null');
  const suffixes = o.suffixes;
  if (!Array.isArray(suffixes) || !suffixes.every((s): s is string => typeof s === 'string' && s !== '')) throw new Error('rating map: suffixes');
  if (!Array.isArray(o.grades) || !Array.isArray(o.labels)) throw new Error('rating map: grades and labels');
  const byKey = new Map<string, RatingMapping>();
  const add = (label: string, r: Record<string, unknown>): void => {
    const key = ratingKey(label);
    if (key === '' || byKey.has(key)) throw new Error(`rating map: "${label}" is blank or listed twice`);
    byKey.set(key, { place: r.place as RatingMapping['place'], group: r.group as RatingGroupId, inDefault: r.inDefault === true });
  };
  for (const [rows, withSuffix] of [[o.grades, true], [o.labels, false]] as const) {
    for (const row of rows as unknown[]) {
      const r = row as Record<string, unknown> | null;
      if (!r || typeof r.label !== 'string' || !PLACES.has(String(r.place)) || !GROUPS.has(String(r.group))) {
        throw new Error(`rating map: bad row ${JSON.stringify(row)}`);
      }
      add(r.label, r);
      if (withSuffix) for (const s of suffixes) add(r.label + s, r);
    }
  }
  return { version: o.version, approved: o.approved, byKey };
}

export function ratingOf(map: RatingMap, label: string): RatingMapping | null {
  return map.byKey.get(ratingKey(label)) ?? null;
}

/** The seven groups' exposure, with a group of its own for labels the map does not carry. */
export function groupAmounts(ratings: readonly Amount[], map: RatingMap): Amount[] {
  const m = new Map<string, Amount>();
  for (const r of ratings) {
    const g = ratingOf(map, r.label)?.group ?? UNMAPPED_GROUP;
    const a = m.get(g);
    if (a) a.cr += r.cr;
    else m.set(g, { key: g, label: g, cr: r.cr });
  }
  return [...m.values()];
}

/** The buckets of one block. `ratings` are the block's raw rating labels with their exposure. */
export function ratingBuckets(ratings: readonly Amount[], exposure: number, map: RatingMap, prov: Provenance): RatingBuckets {
  const has = exposure > 0;
  const none = missing(STATUS.NOT_APPLICABLE, 'the scope has no debt exposure with look-through data', prov);
  const cr = (x: number): Value<number> => (has ? present(x, 'cr', prov) : none);
  const pct = (x: number): Value<number> => (has ? present((x / exposure) * 100, 'pct', prov) : none);
  const sums = new Map<string, { cr: number; ratings: Amount[] }>();
  const add = (id: string, a: Amount): void => {
    const s = sums.get(id);
    if (s) { s.cr += a.cr; s.ratings.push(a); } else sums.set(id, { cr: a.cr, ratings: [a] });
  };
  let inDefault = 0;
  for (const a of ratings) {
    const m = ratingOf(map, a.label);
    add(m ? m.place : 'unmapped', a);
    if (m?.inDefault) inDefault += a.cr;
  }
  const labelsOf = (id: string): string[] => [...(sums.get(id)?.ratings ?? [])].sort((a, b) => b.cr - a.cr || (a.label < b.label ? -1 : 1)).map((a) => a.label);
  const crOf = (id: string): number => sums.get(id)?.cr ?? 0;
  let credit = 0;
  for (const b of BUCKETS) credit += crOf(b.id);
  const line = (b: { id: RatingBucketLine['id']; label: string }, isCredit: boolean): RatingBucketLine => ({
    id: b.id, label: b.label, cr: cr(crOf(b.id)), pct: pct(crOf(b.id)),
    pctOfCredit: !isCredit ? missing(STATUS.NOT_APPLICABLE, 'the line is not credit exposure', prov)
      : has && credit > 0 ? present((crOf(b.id) / credit) * 100, 'pct', prov)
        : has ? missing(STATUS.NOT_APPLICABLE, 'the scope has no credit exposure', prov) : none,
    ratings: labelsOf(b.id),
  });
  const un = sums.get('unmapped');
  const rest = exposure - ratings.reduce((s, a) => s + a.cr, 0);
  return {
    creditExposure: cr(credit),
    buckets: BUCKETS.map((b) => line(b, true)),
    beside: BESIDE.map((b) => line(b, false)),
    unmapped: un ? { ratings: labelsOf('unmapped'), cr: cr(un.cr), pct: pct(un.cr) } : null,
    notRated: has && Math.abs((rest / exposure) * 100) >= REST_MIN_PCT ? { cr: cr(rest), pct: pct(rest) } : null,
    inDefault: { cr: cr(inDefault), pct: pct(inDefault) },
    map: { version: map.version, approved: map.approved },
  };
}
