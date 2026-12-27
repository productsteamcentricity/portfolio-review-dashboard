// W-178: the AI Analyst of both pages on the same synthetic book. The live page's own aiaCompute runs on its own model of the
// book (tools/engine-host.js, from a script file); the new engine runs on the new store's review of the same bytes. Both read
// the same ranks: the live page's embedded FUND_RANKS stands in for an MF Screener data pack the analyst loaded (D-026: the
// new app never embeds them; tests/fixtures/make-screener-pack.ts covers the pack reader itself). Synthetic data only.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { REPO } from './sheetjs.ts';
import type { Store } from '../../app/src/ui/store.ts';
import type { AiaRank, AiaRefs, AiaResult } from '../../app/src/engine/ai-analyst/types.ts';
import { aiaCompute } from '../../app/src/engine/ai-analyst/plan.ts';
import { aiaInputOf, aiaRefsOf } from '../../app/src/engine/ai-analyst/inputs.ts';
import { mfaSources } from '../../app/src/data/mfa-sources.ts';
import { FILE_BLOCK_TEXT, fixtureById, nodeWiring, type NodeWiring } from './node-wiring.ts';
import { createStore } from '../../app/src/ui/store.ts';
import type { ScreenerPort } from '../../app/src/ui/wiring.ts';
import type { AcceptedPack } from '../../app/src/ingest/screener-pack/types.ts';
import { sha256Hex } from '../../app/src/services/sha256.ts';
import { memoryPrefs } from './sample-review.ts';
import { acknowledgeAllCatalogue } from './catalogue-ack.ts';

const require = createRequire(import.meta.url);

export type LiveHost = { E: { parseBaseRows(aoa: unknown[]): unknown[]; computeReview(rows: unknown[], REF: unknown, meta: unknown): LiveModel; aiaCompute(m: LiveModel, REF: unknown, o: unknown): LiveAia }; REF: Record<string, unknown>; XLSX: { read(b: Buffer, o: unknown): { Sheets: Record<string, unknown>; SheetNames: string[] }; utils: { sheet_to_json(s: unknown, o: unknown): unknown[] } } };
export type LiveModel = { holdings: unknown[]; totalCMV: number };
export type LiveAia = AiaResult & { recs: Array<AiaResult['recs'][number]> };

let host: LiveHost | null = null;
export function liveHost(): LiveHost {
  if (!host) host = require(path.join(REPO, 'tools', 'engine-host.js')).load() as LiveHost;
  return host;
}

/** The live page's plan of a base file's bytes. */
export function liveAia(bytes: Uint8Array, asOnDate = '31 Jul 2026'): { P: LiveAia; model: LiveModel } {
  const h = liveHost();
  const wb = h.XLSX.read(Buffer.from(bytes), { type: 'buffer', cellDates: true });
  const sh = wb.Sheets['Base File'] ? 'Base File' : wb.SheetNames[0]!;
  const aoa = h.XLSX.utils.sheet_to_json(wb.Sheets[sh], { header: 1, raw: true });
  const rows = h.E.parseBaseRows(aoa);
  const model = h.E.computeReview(rows, h.REF, { familyName: 'Parity Family', asOnDate });
  return { P: h.E.aiaCompute(model, h.REF, {}), model };
}

/** The live page's embedded ranks, as a loaded pack would give them. */
export function liveRanks(): { ranks: Record<string, AiaRank>; listed: number; ranked: number; cycle: string } {
  const R = liveHost().REF as { FUND_RANKS: Record<string, AiaRank>; FUND_RANKS_META: { cycle: string; listed: number; ranked: number } };
  return { ranks: R.FUND_RANKS, listed: R.FUND_RANKS_META.listed, ranked: R.FUND_RANKS_META.ranked, cycle: R.FUND_RANKS_META.cycle };
}

const block = (n: string): unknown => { const t = FILE_BLOCK_TEXT(`refdata-${n}`); return t === null ? null : JSON.parse(t); };

/** The new engine's plan of the store's review; `ranks` null for "no pack loaded". */
export function newAia(store: Store, ranks: ReturnType<typeof liveRanks> | null): AiaResult {
  const s = store.get();
  const review = s.review!;
  const family = s.lookthrough.result?.scopes.find((x) => x.basis.key === 'family') ?? null;
  const live = liveHost().REF as { DATA_DATES: Record<string, string> };
  const D = live.DATA_DATES;
  const refs: AiaRefs = aiaRefsOf({ MF_PERF: block('MF_PERF'), MF_RISK: block('MF_RISK'), FUND_MGR: block('FUND_MGR'), FUND_MGR_META: block('FUND_MGR_META') },
    ranks, { ranks: ranks ? D.ranks! : '', fmgr: D.fmgr!, performance: D.performance!, analytics: D.analytics!, risk: mfaSources('', FILE_BLOCK_TEXT).riskDate }); // as the app passes it (data/ai-analyst-sources.ts)
  return aiaCompute(aiaInputOf(review, family, null, ranks !== null), refs);
}

export const readBytes = (p: string): Uint8Array => new Uint8Array(fs.readFileSync(p));

/** An MF Screener data pack in memory whose funds.json carries the live page's ranks under their AMFI codes (never written to
 * the repository: D-026), so the store reads them as it reads a pack the analyst loaded. */
export function liveRanksPack(): AcceptedPack {
  const R = liveHost().REF as { FUND_RANKS: Record<string, AiaRank & { code?: string }>; FUND_RANKS_META: { cycle: string } };
  const codes = JSON.parse(FILE_BLOCK_TEXT('refdata-FUND_RANKS_CODES')!) as Record<string, string>;
  const records: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const [name, r] of Object.entries(R.FUND_RANKS)) {
    const code = codes[name];
    if (!code || seen.has(code)) continue;
    seen.add(code);
    records.push({ scheme_code: Number(code), centricity_category: r.cat ?? null, centricity_rank_in_category: r.rank ?? null, rank_of_count: r.of ?? null,
      centricity_score_frac: r.score == null ? null : r.score / 100, centricity_score_status: r.status ?? null, status_in_cycle: 'active' });
  }
  const bytes = new TextEncoder().encode(JSON.stringify({ records }));
  const cycle = R.FUND_RANKS_META.cycle;
  return {
    summary: { sha256: sha256Hex(bytes), fileName: `synthetic_${cycle}.zip`, kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle, exporterVersion: null,
      counts: { 'funds.json': records.length }, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: {}, warnings: [] },
    files: [{ name: 'funds.json', bytes, sha256: sha256Hex(bytes), records: records.length }],
    validationReport: null,
  };
}

/** A Screener port that only serves `pack` as the current one (a function: read at each refresh). */
export function packPort(pack: AcceptedPack | null | (() => AcceptedPack | null)): ScreenerPort {
  return {
    intake: async () => ({ status: 'stored' }) as never,
    state: async () => ({ current: null, history: [] }) as never,
    removeCurrent: async () => {},
    currentPack: async () => (typeof pack === 'function' ? pack() : pack),
  };
}

/** family-a accepted in the real store with the real wiring and the live ranks as the pack in use. */
export async function familyAWithPack(w: NodeWiring = nodeWiring(), pack: AcceptedPack | null | (() => AcceptedPack | null) = liveRanksPack()): Promise<Store> {
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [], screener: packPort(pack) });
  await store.screenerRefresh();
  const f = fixtureById('family-a');
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: 20726 });
  acknowledgeAllCatalogue(store);
  return store;
}
