/* ============================================================================
   CR-0021: the new dashboard's records for every spelling of the union
   measurement: Regular (resolveInstrument over the MF universe), the Direct
   plan (directTwin, else the single-plan rule) and SIF. The look-through,
   risk, expense-ratio and manager blocks are keyed by the Regular record.

   node tools/cr0021-union/app.mts <root> <spellings.json> <out.json>
   ========================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, inp, out] = process.argv.slice(2);
if (!root || !inp || !out) { console.error('usage: node tools/cr0021-union/app.mts <root> <spellings.json> <out.json>'); process.exit(2); }
const imp = (p: string) => import(pathToFileURL(path.resolve(root, p)).href);
const { buildMatchContext } = await imp('app/src/engine/match/resolve-holdings.ts');
const { resolveInstrument } = await imp('app/src/engine/match/crosswalk.ts');
const rk = await imp('app/src/engine/match/rekey.ts');
const block = (n: string) => { const p = path.resolve(root, 'data', 'refdata', n + '.json'); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}; };
const ownerFile = path.resolve(root, 'data', 'owner', 'fund-aliases.json');
const ctx = buildMatchContext({
  MF_PERF: block('MF_PERF'), SIF_PERF: block('SIF_PERF'), AIF_PERF: block('AIF_PERF'), PMS_PERF: block('PMS_PERF'), STOCK_RET: block('STOCK_RET'),
  FUND_RANKS_CODES: block('FUND_RANKS_CODES'), PRODUCT_CLASS_RULES: block('PRODUCT_CLASS_RULES'),
  OWNER_FUND_ALIASES: fs.existsSync(ownerFile) ? JSON.parse(fs.readFileSync(ownerFile, 'utf8')) : undefined,
});
const idx = rk.directTwinIndex(Object.keys(block('MF_PERF_DIRECT')));
const single = (name: string, k: string): boolean => (rk.singlePlanFor ? rk.singlePlanFor(name, k) : rk.singlePlanKey ? rk.singlePlanKey(k) : (/(^| )etfs?( |$)/i.test(k) && !/fof/i.test(k)));
const spellings: { name: string }[] = JSON.parse(fs.readFileSync(inp, 'utf8'));
const t0 = Date.now();
/* CR-0023: the look-through record of a mutual fund in each analytics block, as provider.ts recordIn reads it (the
   record of the resolved fund's scheme, else an exact or pinned name among the records no MF_PERF scheme has) */
const lt = await imp('app/src/engine/lookthrough/provider.ts');
const LTB: Record<string, string> = { EQ: 'EQUITY_ANALYTICS', DB: 'DEBT_ANALYTICS', HY: 'HYBRID_ANALYTICS' };
const ltx = lt.buildLookthroughContext({ EQUITY_ANALYTICS: block('EQUITY_ANALYTICS'), DEBT_ANALYTICS: block('DEBT_ANALYTICS'), HYBRID_ANALYTICS: block('HYBRID_ANALYTICS'),
  STOCK_INFO: null, STOCK_RET: null, MF_PERF: block('MF_PERF'), asOn: {} }, ctx);
const ltOf = (b: string, name: string, R: string | null): string | null => {
  const p = ltx.pools[LTB[b]!];
  if (R) { const k = lt.recordOfFund(R, p); if (k !== null) return k; }
  const r = resolveInstrument({ name, amc: '' }, p.unlisted, ctx.crosswalk, ctx.options);
  return r.vendorKey !== undefined && (r.resolution.confidence === 'exact' || r.resolution.confidence === 'pinned') ? r.vendorKey : null;
};
const res: Record<string, { R: string | null; D: string | null; SIF: string | null; EQ: string | null; DB: string | null; HY: string | null }> = {};
for (const o of spellings) {
  const R = resolveInstrument({ name: o.name, amc: '' }, ctx.universes.MF, ctx.crosswalk, ctx.options).vendorKey ?? null;
  const D = R ? (rk.directTwin(R, idx) ?? (single(o.name, R) ? R : null)) : null;
  const SIF = ctx.universes.SIF ? (resolveInstrument({ name: o.name, amc: '' }, ctx.universes.SIF, ctx.crosswalk, ctx.options).vendorKey ?? null) : null;
  res[o.name] = { R, D, SIF, EQ: ltOf('EQ', o.name, R), DB: ltOf('DB', o.name, R), HY: ltOf('HY', o.name, R) };
}
fs.writeFileSync(out, JSON.stringify(res));
console.log('app', spellings.length, 'spellings', ((Date.now() - t0) / 1000).toFixed(1) + 's');
