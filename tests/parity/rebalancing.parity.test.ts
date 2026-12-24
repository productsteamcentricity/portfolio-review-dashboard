// covers: U-35 BR-3.6 U-37 U-39
// W-177: the Portfolio Rebalancing tab after a plan, against the live page's OWN functions. The live UI block of index.html
// is read as text and its rebalancing functions (rbK, rbDeltaMap, rbClientTotals, rbInstTotals, rbShare, rbHoldSheetRows,
// rbCmpTable, rbDraft, rbJoin, rbN, rbF) are run in a sandbox on the same holdings and the same plan that the new store applies
// (family-a, written by tools/make-sample-base.js). Every figure of the Rebalancing Holding Sheet is compared, row by row; the
// impact view's pairing and order; the drafted rationale's clauses 1, 2 and 4. A plan the two pages read differently (a
// fund held by two clients sending money to a fund only one holds; a fund not held) is not in this test: those are the
// departures the W-177 report lists (D68 M3, M6).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { REPO } from '../helpers/sheetjs.ts';
import { familyA, planned } from '../helpers/rebalancing-plan.ts';
import { holdSheetVM, pairRows, draftRationale } from '../../app/src/views/rebalancing-after.ts';
import { formerNamesOf, mfAnalysis, type InceptionTable, type MfBenchTable, type MfRiskTable } from '../../app/src/engine/mf-analysis.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import type { LtTable } from '../../app/src/views/lookthrough-vm.ts';

/** The live UI script of index.html (the block that defines rbHoldSheetRows). */
function liveUi(): string {
  const html = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const re = /<script([^>]*)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const end = html.indexOf('</script>', m.index);
    const body = html.slice(m.index + m[0].length, end);
    if (body.includes('function rbHoldSheetRows(')) return body;
    re.lastIndex = end;
  }
  throw new Error('the live UI block is not in index.html');
}

/** A function's source, by brace matching from `function name(`. */
function fnSource(block: string, name: string): string {
  const start = block.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`${name} is not in the live UI block`);
  let depth = 0;
  for (let i = block.indexOf('{', start); i < block.length; i++) {
    if (block[i] === '{') depth++;
    else if (block[i] === '}' && --depth === 0) return block.slice(start, i + 1);
  }
  throw new Error(`${name} has no end`);
}

const LIVE_FNS = ['rbK', 'rbDeltaMap', 'rbClientTotals', 'rbInstTotals', 'rbShare', 'rbHoldSheetRows', 'rbCmpTable', 'rbEsc2', 'rbDraft', 'rbJoin', 'rbN', 'rbF'];

type LiveRow = { level: string; client: string; label: string; inv: number | null; cmv: number; alloc: number; prop: number; reb: number; rebAlloc: number; dev: number; action: string | null };
type Live = {
  rbHoldSheetRows(rows: unknown[]): { rows: LiveRow[]; totDelta: number; note: string };
  rbCmpTable(title: string, cur: unknown[], post: unknown[], l: string, v: string): string;
  rbDraft(h: unknown, perfIdx: unknown, xirrIdx: unknown): string;
};

function liveSandbox(currentRows: unknown[], totalCMV: number, mfaData: unknown = null): Live {
  const block = liveUi();
  const src = LIVE_FNS.map((n) => fnSource(block, n)).join('\n');
  const ctx = vm.createContext({ currentRows, model: { totalCMV, unit: { m: (v: number) => `${v.toFixed(2)} Cr` } }, activeRef: {}, window: { __MFA_DATA: mfaData }, E: {} });
  vm.runInContext(`${src}\nthis.out = { rbHoldSheetRows, rbCmpTable, rbDraft };`, ctx);
  return (ctx as unknown as { out: Live }).out;
}

describe('W-177 parity: the Rebalancing Holding Sheet against the live rbHoldSheetRows', () => {
  test('family-a, one plan: every figure of every row, the grand total and the reconcile sign', () => {
    const store = planned();
    const s = store.get();
    const review = s.review!;
    const after = s.afterPlan!;
    assert.ok(after, 'the plan is applied');
    const ours = holdSheetVM(review, after.plan, after.outcome);
    // the live page's inputs: currentRows as its model gives them, and its plan rows (rbBuildRows) for the same plan
    const currentRows = review.holdings.filter((h) => h.inclusion.status === 'included').map((h) => ({
      name: h.instrumentName, client: h.clientLabel, cmvCr: h.cmv.kind === 'value' ? h.cmv.v : 0, invCr: h.invested.kind === 'value' ? h.invested.v : null,
      asset: h.assetClass ?? h.assetLabel, product: h.product,
    }));
    const byId = new Map(review.holdings.map((h) => [h.id as string, h] as const));
    const liveRows = after.plan.rows.map((row) => {
      if (row.action === 'New Addition') throw new Error('not in this plan');
      const hs = row.holdingIds.map((id) => byId.get(id)!);
      const base = hs.reduce((a, h) => a + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
      const pct = row.action === 'Exit' ? 100 : row.action === 'Partial Rebalance' ? (row.redeem.basis === 'pct' ? row.redeem.bp / 100 : NaN) : NaN;
      const amtCr = row.action === 'Top-Up' ? (row.add.basis === 'amount' ? row.add.paise / 1e9 : NaN) : base * pct / 100;
      const dests = row.action === 'Exit' || row.action === 'Partial Rebalance' ? row.destinations : [];
      const proposed = dests.map((d) => ({ fund: d.fund.kind === 'held' ? byId.get(d.fund.holdingIds[0]!)!.instrumentName : '', pct: d.share.basis === 'pct' ? d.share.bp / 100 : NaN }));
      return { isNew: false, name: hs[0]!.instrumentName, amtCr, propAmts: proposed.map((p) => amtCr * p.pct / 100), st: { action: row.action, client: hs[0]!.clientLabel, proposed } };
    });
    const live = liveSandbox(currentRows, currentRows.reduce((a, h) => a + h.cmvCr, 0)).rbHoldSheetRows(liveRows);
    const f2 = (v: number): string => { const t = Math.abs(v).toFixed(2); return v < 0 && !/^[0.]*$/.test(t) ? `-${t}` : t; };
    assert.equal(ours.rows.length, live.rows.length, 'the same rows');
    live.rows.forEach((l, i) => {
      const o = ours.rows[i]!;
      const at = `${i} ${l.level} ${l.label}`;
      assert.deepEqual([o.level, o.client, o.label], [l.level, l.client, l.label], at);
      assert.deepEqual(
        [o.cmv, o.alloc, o.prop, o.reb, o.rebAlloc, o.dev, o.inv],
        [f2(l.cmv), `${f2(l.alloc)}%`, f2(l.prop), f2(l.reb), `${f2(l.rebAlloc)}%`, `${f2(l.dev)}%`, l.inv === null ? '—' : f2(l.inv)],
        at,
      );
      assert.equal(o.action, l.action, at);
    });
    // fresh money: the live page and the new page both say more is invested than released (0.05 Crore)
    assert.ok(live.totDelta > 0 && ours.warn);
    assert.match(ours.note, /^More is being invested \(0\.05 Crore\) than is being released/);
  });

  test('the impact view pairs and orders the lines as the live rbCmpTable', () => {
    const t = (rows: Array<[string, number]>): LtTable => ({ rows: rows.map(([label, v]) => ({ key: label, label, pct: { value: { kind: 'value', v } } })) } as unknown as LtTable);
    const cur: Array<[string, number]> = [['Large Cap', 60.5], ['Mid Cap', 25.25], ['Small Cap', 14.25]];
    const post: Array<[string, number]> = [['Large Cap', 52], ['Mid Cap', 30], ['Others', 18]];
    const live = liveSandbox([], 1).rbCmpTable('Market-Cap Allocation', cur.map(([k, pct]) => ({ k, pct })), post.map(([k, pct]) => ({ k, pct })), 'k', 'pct');
    const cells = [...live.matchAll(/<tr><td[^>]*>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><td[^>]*>([^<]*)<\/td><\/tr>/g)].map((m) => [m[1], m[2], m[3], m[4]]);
    const ours = pairRows(t(cur), t(post)).map((r) => [r.label, r.cur, r.post, r.change]);
    assert.deepEqual(ours, cells);
    assert.deepEqual(cells.map((c) => c[0]), ['Large Cap', 'Mid Cap', 'Others', 'Small Cap']);
  });

  test('the drafted rationale: clause 1 (share of the portfolio, the 10% comfort level) and clause 4 (XIRR) as the live rbDraft', () => {
    const store = familyA();
    const review = store.get().review!;
    const total = review.holdings.reduce((a, h) => a + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
    const live = liveSandbox([], total);
    for (const name of ['Aditya Birla SL Large Cap Fund-Reg(G)', '360 ONE Flexicap Fund-Reg(G)']) {
      const hs = review.holdings.filter((h) => h.instrumentName === name);
      const cmv = hs.reduce((a, h) => a + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
      const xirrIdx = { [name]: hs.map((h) => ({ client: h.clientLabel, xirr: h.xirr.kind === 'value' ? h.xirr.v : null, bmxirr: h.bmXirr.kind === 'value' ? h.bmXirr.v : null })) };
      const want = live.rbDraft({ name, cmvCr: cmv, client: hs[0]!.clientLabel }, {}, xirrIdx);
      assert.equal(draftRationale(hs, review, null), want, name);
    }
  });

  test('the drafted rationale, clause 2: the MF Analysis ratios against the category average, as the live rbDraft', () => {
    const review = familyA().get().review!;
    const total = review.holdings.reduce((a, h) => a + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
    const mfa = mfAnalysis({ holdings: review.holdings, risk: refdataBlock('MF_RISK') as MfRiskTable, benchmarks: refdataBlock('MF_BENCHMARKS') as MfBenchTable, inception: refdataBlock('MF_PERF') as InceptionTable, riskDate: '30 Nov 2026', formerNames: formerNamesOf(JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'owner', 'fund-aliases.json'), 'utf8'))) });
    assert.ok(mfa.present);
    let said = 0;
    let silent = 0;
    for (const c of mfa.categories) for (const f of c.funds) {
      const hs = review.holdings.filter((h) => h.instrumentName === f.name);
      const cmv = hs.reduce((a, h) => a + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
      const live = liveSandbox([], total, { byName: { [f.name]: { rd: f.rd, rrCat: f.rrCat, uni: c.uni } } });
      const xirrIdx = { [f.name]: hs.map((h) => ({ client: h.clientLabel, xirr: h.xirr.kind === 'value' ? h.xirr.v : null, bmxirr: h.bmXirr.kind === 'value' ? h.bmXirr.v : null })) };
      const ours = draftRationale(hs, review, null, mfa);
      assert.equal(ours, live.rbDraft({ name: f.name, cmvCr: cmv, client: hs[0]!.clientLabel }, {}, xirrIdx), f.name);
      if (/universe average/.test(ours)) said++; else silent++;
    }
    assert.ok(said >= 1 && silent >= 1, `${said} with the ratios, ${silent} without (the age gate)`);
  });
});
