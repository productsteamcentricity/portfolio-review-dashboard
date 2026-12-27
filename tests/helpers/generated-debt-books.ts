// CR-0040 (V-234 D3): small debt books made up by a rule, on both dashboards: one debt fund whose look-through record is written
// here (government paper, companies around the 15% limit, repo and gold lines) and, in some, a bond held directly. The current
// page is its own engine and IPS table on the book; the new dashboard is its store with the same record. Made-up names only.

import { createStore } from '../../app/src/ui/store.ts';
import { printPage, type InsightRun } from '../../app/src/insights/index.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { AMC_CAP_PCT } from '../../app/src/engine/aggregate/amc.ts';
import type { LookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { bookBytes, loadLegacyHost } from '../fixtures/make-books.ts';
import { bookRow, committedLookthroughContext, committedRatingMap } from './lookthrough.ts';
import { AS_ON_30_SEP_2026, nodeWiring } from './node-wiring.ts';
import { memoryPrefs } from './sample-review.ts';
import { eightPagesOf } from './cio-ten-outputs.ts';
import { liveSide, newRun, REFS, type LiveSide } from '../parity/cio-both.ts';
import { runLive, type BookInput } from '../parity/both-live.ts';
import { secondInput } from '../fixtures/deck-data-book-2.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
export type DebtBook = { id: string; issuer: Record<string, number>; rating: Record<string, number>; bond: boolean };
export type Side = { side: 'page' | 'new'; facts: PortfolioFacts; run: InsightRun; texts: string[] };

const NAMES = ['Sigma Bank Ltd.', 'Omega Finance Ltd.', 'Kappa Power Ltd.', 'Theta Housing Ltd.', 'Lambda Ports Ltd.'];
const SHARES = [[14.2, 9, 15, 6, 12.6], [15.8, 14.2, 9, 15, 6], [15.8, 15.4, 9, 6, 3]];
/** Government paper from 0 to 30% in steps of 3, one to five companies, none, one or two of them over the limit, with and without Treasury Bills, repo and gold. */
export function debtBooks(): DebtBook[] {
  const out: DebtBook[] = [];
  for (let gov = 0; gov <= 30; gov += 3) for (let n = 1; n <= 5; n++) for (const [s, shares] of SHARES.entries()) {
    const extra = (gov / 3 + n + s) % 2 === 1;
    const issuer: Record<string, number> = {};
    for (let i = 0; i < n; i++) issuer[NAMES[(i + n) % 5]!] = shares[i]!;
    if (n === 2) issuer['Embassy Office Parks REIT'] = s === 1 ? 15.6 : 7; // a REIT is an issuer (KI-578, CR-0046)
    if (gov > 0) issuer['Government of India'] = extra ? gov * 0.6 : gov;
    if (extra) { if (gov > 0) issuer['Treasury Bills'] = gov * 0.4; issuer['Tri-Party Repo (TREPS)'] = 6; issuer['Omega Gold ETF'] = 2; }
    out.push({ id: `government ${gov}%, ${n} companies${['', ', one above', ', two above'][s]}${extra ? ', bills, repo and gold' : ''}`, issuer,
      rating: { SOV: gov, AAA: 90 - gov, 'Cash & Equivalent': 6, 'AA+': 4 }, bond: n === 3 });
  }
  return out;
}

const host = loadLegacyHost() as Any;
const FUND = Object.keys(host.REF.DEBT_ANALYTICS)[0]!;
let live: LiveSide | null = null;

export async function bothSides(b: DebtBook): Promise<Side[]> {
  const rec = { ...host.REF.DEBT_ANALYTICS[FUND], sector: { Finance: 100 }, rating: b.rating, issuer: b.issuer };
  const rows = [bookRow({ name: FUND, asset: 'Debt', product: 'Mutual Fund', mv: 1e8, folio: 'F1' }), ...(b.bond ? [bookRow({ name: 'Omega Finance NCD 2031', asset: 'Debt', product: 'Bonds', mv: 5e6, folio: 'F2' })] : [])];
  const bytes = bookBytes(host.XLSX, rows);
  live ??= await liveSide('family-a');
  const g = live.g, E = g.ENGINE, ref = { ...g.REFDATA, DEBT_ANALYTICS: { ...g.REFDATA.DEBT_ANALYTICS, [FUND]: rec } };
  const wb = g.XLSX.read(bytes, { type: 'array', cellDates: true });
  const model = E.computeReview(E.parseBaseRows(g.XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true })), ref, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' });
  const p = E.insights.run({ ...live.input(model, 'family'), ref, cost: null });

  const c = committedLookthroughContext();
  const ctx = { ...c, sources: { ...c.sources, DEBT_ANALYTICS: { ...c.sources.DEBT_ANALYTICS, [FUND]: rec } } } as LookthroughContext;
  const wiring = { ...nodeWiring(), lookthrough: (review: Any) => lookthroughForReview(review, ctx, { ratingMap: committedRatingMap(), amcCapPct: AMC_CAP_PCT }) } as ReturnType<typeof nodeWiring>;
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes }); store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'ips-profile', profile: 1 }); store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  const n = newRun(store);
  const e = eightPagesOf(store.get(), b.id, REFS);
  const items = [...e.s2, ...e.s3].flatMap((vm: Any) => [...vm.sections.flatMap((x: Any) => x.items), ...(vm.points ?? [])]).map((it: Any) => String(it.text));
  return [
    { side: 'page', facts: p.facts, run: p.run, texts: E.insights.pagesText(p).split('\n') },
    { side: 'new', facts: n.facts, run: n.run, texts: [n.run.text.page1, n.run.text.page2].flatMap((t) => (t ? printPage(t).split('\n') : [])).concat(items) },
  ];
}

/** The reviewer's case on the current page, with the committed records: the book two-irr, its Client A, one fund's line at `part` of its market value. */
export async function twoIrrWithLineAt(fund: string, part: number): Promise<Side> {
  const b = secondInput('irr'), X = host.XLSX;
  const wb = X.read(b.base, { type: 'array', cellDates: true }), at = wb.SheetNames.includes('Base File') ? 'Base File' : wb.SheetNames[0];
  const ws = wb.Sheets[at], [head] = X.utils.sheet_to_json(ws, { header: 1, raw: true }) as Any[][];
  const mv = head!.findIndex((h) => /market value/i.test(String(h))), name = head!.findIndex((h) => /instrument/i.test(String(h)));
  let hit = 0;
  for (let r = 1; ; r++) {
    const n = ws[X.utils.encode_cell({ r, c: name })];
    if (!n) break;
    if (n.v === fund) { ws[X.utils.encode_cell({ r, c: mv })].v *= part; hit++; }
  }
  if (hit !== 1 || mv < 0) throw new Error(`${hit} lines of ${fund}`);
  const run = await runLive({ ...b, base: new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })), plan: [] } as BookInput);
  live = null; // the run replaces the page's globals
  const g = globalThis as Any, E = g.ENGINE;
  const w2 = g.XLSX.read(X.write(wb, { type: 'array', bookType: 'xlsx' }), { type: 'array', cellDates: true });
  const rows = E.parseBaseRows(g.XLSX.utils.sheet_to_json(w2.Sheets[at], { header: 1, raw: true })).filter((h: Any) => String(h.client).trim() === 'Sample Client A');
  const m = E.computeReview(rows, g.REFDATA, { familyName: 'Sample Client A', asOnDate: b.asOn.text }), ips = g.getIPSData(m);
  const p = E.insights.run({ model: m, familyModel: run.model, scopeKey: 'client:Sample Client A', asOf: new Date(b.asOn.day * 86400000).toISOString().slice(0, 10), ref: g.REFDATA, stocks: REFS.stocks!, erTable: g.MF_ER_TABLE ?? null,
    ips: { profileIdx: 2, profs: ips.profs, rows: ips.rows, actuals: ips.actuals, schemeLine: ips.snSchemeOf ?? null }, cost: null });
  return { side: 'page', facts: p.facts, run: p.run, texts: E.insights.pagesText(p).split('\n') };
}
