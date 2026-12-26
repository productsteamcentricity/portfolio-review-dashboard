// The tables of the CIO pages when no risk profile is chosen (CR-0037, decision D302). A limit that is the framework's own stands in
// the table with its verdict, the one the page's sentences judge against; a column that exists only for a profile's limit is left
// out. So no cell is empty, and no reason is printed, because nobody chose a profile. With a profile the tables are the engine's.

import { aboveIpsMax } from '../insights/exposure.ts';
import { PART2_DEFAULTS } from '../insights/defaults.ts';
import { sharePct, sharePctBeside } from '../insights/language/format.ts';
import { withReasonCodes, type Cell, type EvidenceTable, type TableRow } from '../insights/pages-stage2-tables.ts';
import { OWN_LIMITS } from './profile-choice.ts';

/** The issuers read against the framework's limit for one issuer, as CIO-F1 judges them (tests/cio-f1.ts); a sovereign is not. */
function issuers(t: EvidenceTable): EvidenceTable {
  const limit = PART2_DEFAULTS.f1IssuerMinPctOfDebt;
  // the smaller issuers together come after the named ones, by share: each of them is at most the smallest share named. So their line
  // and the total are read too, and no page of the slide holds an empty column
  const named = t.rows.flatMap((r) => (r.kind === undefined && r.cells.share && 'n' in r.cells.share ? [r.cells.share.n] : []));
  const restWithin = named.length > 0 && !aboveIpsMax(Math.min(...named), limit);
  const above = t.rows.filter((r) => r.kind === undefined && r.cells.status && 'gap' in r.cells.status && r.cells.share && 'n' in r.cells.share && aboveIpsMax(r.cells.share.n, limit)).length;
  const read = (r: TableRow): TableRow => {
    const { share, limit: l, status } = r.cells;
    if (r.kind !== undefined) {
      if (!restWithin && t.rows.some((x) => x.kind === 'line')) return r;
      const words = r.kind === 'line' ? 'within, each of them' : above === 0 ? 'no issuer above it' : `${above} above it`;
      return { ...r, cells: { ...r.cells, limit: { n: limit, text: sharePct(limit) }, status: { t: words } } };
    }
    if (!share || !('n' in share) || !l || !('gap' in l)) return r;
    const cells: Record<string, Cell> = { ...r.cells, limit: { n: limit, text: sharePct(limit) } };
    if (status && 'gap' in status) {
      cells.share = { ...share, text: sharePctBeside(share.n, limit) };
      cells.status = { t: aboveIpsMax(share.n, limit) ? 'above' : 'within' };
    }
    return { ...r, cells };
  };
  return { ...t, columns: t.columns.map((c) => (c.key === 'limit' ? { ...c, base: OWN_LIMITS } : c)), rows: t.rows.map(read) };
}

/** The durations without the profile's ceiling: the framework has none. */
function durations(t: EvidenceTable): EvidenceTable {
  return { ...t, title: 'Modified duration by debt fund, and the portfolio\'s figure', columns: t.columns.filter((c) => c.key !== 'band') };
}

const points = (t: EvidenceTable): EvidenceTable => ({ ...t, columns: t.columns.map((c) => (c.key === 'beyond' ? { ...c, header: 'Beyond the limit', base: OWN_LIMITS } : c)) });

const OF: Readonly<Record<string, (t: EvidenceTable) => EvidenceTable>> = { 'debt.issuers': issuers, 'debt.duration': durations, 'points.list': points };

/** A page's tables without a profile, the reasons behind the dashes lettered again. */
export const tablesWithoutProfile = (ts: readonly EvidenceTable[]): EvidenceTable[] => ts.map((t) => { const of = OF[t.id]; return of ? withReasonCodes(of(t)) : t; });
