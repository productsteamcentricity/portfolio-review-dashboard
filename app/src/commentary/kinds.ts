// CR-0051: every kind of observation the commentary can print, in one place: what it is about, which headed part of the page it stands
// in and where. The ids of the engine's findings (CIO-...) are the engine's own; an OBS- kind is a COMBINED insight: it is written from
// two or more findings or figures (combined.ts) and says what follows from them together. An id is stable: other slides (the Review
// Snapshot) and the analyst's edits refer to it. `rank`: the order inside the argument, the lowest first; the lead goes before all.

/** The headed parts of the page, in order. */
export const PARTS = { structure: 'Portfolio Structure and Diversification', performance: 'Portfolio Performance Analysis', direction: 'Recommended Direction' } as const;
export type Part = keyof typeof PARTS;
export const PART_ORDER: readonly Part[] = ['structure', 'performance', 'direction'];
/** `name`: a short title, for a caption beside the finding. */
export type Kind = { part: Part; rank: number; name: string };

const structure = (rank: number, name: string): Kind => ({ part: 'structure', rank, name });
const performance = (rank: number, name: string): Kind => ({ part: 'performance', rank, name });

export const KINDS = {
  // the lead when most equity funds are active and the return is close to, or below, the benchmarks'
  'OBS-FEES': structure(1, 'Active fees against the return earned'),
  // the cause: how many ideas the funds really hold
  'CIO-A1': structure(10, 'Fund count against unique companies'), 'CIO-A2': structure(11, 'Funds that hold the same shares'), 'CIO-A3': structure(12, 'Funds in one category'),
  'OBS-SLEEVE': structure(13, 'The weakest of the most crowded category'), 'OBS-LABELS': structure(14, 'Different labels, one exposure'),
  'CIO-C2': structure(15, 'Direct shares the funds also hold'), 'CIO-A4': structure(16, 'Small positions'),
  // concentration
  'CIO-B4': structure(20, 'Fund-house concentration'), 'OBS-HOUSE': structure(21, 'One fund house in several findings'),
  'CIO-B5': structure(22, 'Size of the largest positions'), 'CIO-B1': structure(23, 'Exposure to one company'),
  'OBS-TILT': structure(24, 'Sector tilt against stock concentration'), 'CIO-B3': structure(25, 'Largest sector'), 'OBS-SMALL': structure(26, 'Small caps against the evidence'),
  // the shape and its protection
  overall: structure(30, 'Downside protection'), 'CIO-E1': structure(31, 'Effective equity exposure'), 'CIO-E2': structure(32, 'Asset mix against the profile'),
  'OBS-DEBT': structure(33, 'Debt held indirectly'), 'CIO-F1': structure(34, 'Debt quality and issuers'),
  // cost
  'CIO-H1': structure(40, 'Cost of Regular plans'), 'CIO-H2': structure(41, 'Cost'), 'CIO-H2C': structure(42, 'Cost against the ceiling'), 'CIO-A5': structure(43, 'One scheme in two plans'), 'CIO-A7': structure(44, 'One scheme through several distributors'),
  // performance
  'OBS-RETURN': performance(50, 'Return against the benchmarks'), 'OBS-SOURCE': performance(51, 'Where the return comes from'), 'CIO-D4': performance(52, 'Concentration of the gain'),
  'CIO-D1P': performance(53, 'Funds level with their benchmarks'), 'CIO-D2': performance(54, 'Funds against their peers'), 'CIO-D1': performance(55, 'Funds behind their benchmarks'),
  'OBS-TRAIL': performance(56, 'Holdings behind since purchase'), 'CIO-C3': performance(57, 'A large position behind its benchmark'), 'CIO-X1': performance(58, 'Size against quality'),
  'OBS-GAPS': { part: 'direction', rank: 71, name: 'Gaps in the allocation' },
  // what follows
  'OBS-PRINCIPLE': { part: 'direction', rank: 70, name: 'Fewer funds, each with a distinct role' }, 'OBS-PLAN': { part: 'direction', rank: 72, name: 'What the plan addresses and leaves open' },
} as const satisfies Readonly<Record<string, Kind>>;
export type KindId = keyof typeof KINDS;
export type CombinedId = Extract<KindId, `OBS-${string}`>;

/** The kind of an item; an item of the engine with a test this table does not know stands last in the structure. */
export const kindOf = (id: string): Kind => (KINDS as Readonly<Record<string, Kind>>)[id] ?? structure(45, 'Other finding');

/** Which finding stays when a page is too full, the lowest first: the rank, but the performance the client has had, and the asset classes
 * not held, stay before the small positions. */
export const importanceOf = (id: string): number => ({ 'OBS-RETURN': 15.1, 'CIO-D1': 15.2, 'OBS-TRAIL': 15.4, 'OBS-GAPS': 15.6 } as Readonly<Record<string, number>>)[id] ?? kindOf(id).rank;

/** What can open the page (D385, for the Observations and the Snapshot alike), as the owner orders his pages (28 Dec 2026): the active fees
 * against the result; the duplication, with weak results or as many funds that hold the same shares; a breach of a stated limit, the one furthest over its limit first; the
 * crowding itself; the shape of the portfolio. Within the other groups, the order of this list. */
export type LeadGroup = 'fees' | 'duplication' | 'breach' | 'crowding' | 'shape';
/** `overlap`: only where the funds also hold the same shares (CIO-A2 is a finding of the review). */
export const LEADS: ReadonlyArray<{ id: string; group: LeadGroup; needs?: 'overlap' }> = [
  { id: 'OBS-FEES', group: 'fees' }, { id: 'OBS-SLEEVE', group: 'duplication' }, { id: 'CIO-A1', group: 'duplication', needs: 'overlap' },
  ...(['CIO-E2', 'CIO-B4', 'CIO-B5', 'CIO-B1', 'CIO-B3', 'CIO-F1'] as const).map((id) => ({ id, group: 'breach' as const })),
  ...(['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-A4'] as const).map((id) => ({ id, group: 'crowding' as const })),
  ...(['no-cushion', 'CIO-E1', 'overall'] as const).map((id) => ({ id, group: 'shape' as const })),
];
const over = (x: unknown, limit: unknown): number | null => (typeof x === 'number' && typeof limit === 'number' && limit > 0 && x > limit ? x / limit : null);
/** How far a finding is over its stated limit, as a multiple of it (1.8: 80% over); null: it is within it, or has none. A company, a
 * manager or the five largest lines together have a figure and no breach, unless the figures say so. */
export function breachOf(testId: string, figures: unknown): number | null {
  const x = (figures ?? {}) as Record<string, unknown>;
  switch (testId) {
    case 'CIO-B4': return x['kind'] === 'house' ? over(x['pctOfMfBook'], x['capPct']) : null;
    case 'CIO-B5': return x['rule'] === 'line' ? over(((x['largestNonLiquid'] ?? x['largest']) as { pct?: number } | null)?.pct, x['limitPct']) : null;
    case 'CIO-B1': return x['aboveLimit'] === true ? over(x['pctOfEquity'], x['limitPct']) : null;
    case 'CIO-B3': return over(x['pctOfEquity'], x['limitPct']);
    case 'CIO-F1': return over(x['pctOfDebt'], x['limitPct']);
    case 'CIO-E2': {
      // below a range: the missing part of its lower end; above a range that allows none: its share in tenths of the portfolio
      const all = ((x['out'] ?? []) as Array<{ side: string; pct: number; minPct: number; maxPct: number }>).flatMap((o) => (o.side === 'below' ? [1 + (o.minPct - o.pct) / o.minPct] : o.side === 'above' ? [o.maxPct > 0 ? o.pct / o.maxPct : 1 + o.pct / 10] : []));
      return all.length > 0 ? Math.max(...all) : null;
    }
    default: return null;
  }
}
/** The finding that opens the Observations and "Our view" of the Review Snapshot: its kind, and its group in LEADS (null: it is in none).
 * The overall view is 'no-cushion' or 'shape' here: 'overall' is the Snapshot's own row on a value below its cost. */
export type Lead = { id: string; group: LeadGroup | null; /** CR-0061: the funds or lines the finding is about, where the page knows them. */ subjects?: readonly string[] };
export function leadOf(x: { id: string; breach: number | null; noCushion?: boolean; overlap?: boolean }): Lead {
  if (x.id === 'overall') return { id: x.noCushion === true ? 'no-cushion' : 'shape', group: 'shape' };
  if (x.breach !== null) return { id: x.id, group: 'breach' };
  return { id: x.id, group: LEADS.find((l) => l.id === x.id && l.group !== 'breach' && (l.needs === undefined || x.overlap === true))?.group ?? null };
}
/** The place of the item that opens the page, or -1; a strength opens none but as the overall view. */
export function leadAt(items: ReadonlyArray<{ id: string; positive: boolean; /** breachOf. */ breach: number | null; /** The overall view says that no debt cushions the equity. */ noCushion?: boolean; /** The review has a finding CIO-A2, which is no strength. */ overlap?: boolean }>): number {
  let best = -1, at: readonly [number, number] = [Infinity, 0];
  items.forEach((x, i) => {
    const n = LEADS.findIndex((l) => (l.id === 'no-cushion' ? x.id === 'overall' && x.noCushion === true : l.id === x.id && (l.needs === undefined || x.overlap === true))), l = LEADS[n];
    if (!l || (x.positive && x.id !== 'overall') || (l.group === 'breach' && x.breach === null)) return;
    const key = l.group === 'breach' ? ([LEADS.findIndex((q) => q.group === 'breach'), -x.breach!] as const) : ([n, 0] as const);
    if (key[0] < at[0] || (key[0] === at[0] && key[1] < at[1])) { best = i; at = key; }
  });
  return best;
}
