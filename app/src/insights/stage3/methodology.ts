// Stage 3, page 15 "Data and methodology" (W-215; the owner's Part H section 16 page 15 and Part E: every figure traceable).
// One structured record per review, collected, never judged: the valuation date; every source the facts name with its
// as-on dates (a source with no date says so); the coverage of each analysis in rupees and share of a named base; every
// named gap the findings of stages 1, 2 and 3 carry (the inputs they lacked), each once, heaviest first by the rupees it
// leaves unread; and the defaults in force. The gaps here are exactly the gaps the findings carry (tested): a gap named by
// two tests is one gap, with both tests, its rupees counted once.

import type { PortfolioFacts } from '../facts.ts';
import type { CioTestId, TestResult } from '../finding.ts';
import { D030, INSIGHT_DEFAULTS, PAGE1_DEFAULTS, PART2_DEFAULTS, STAGE2_DEFAULTS } from '../defaults.ts';
import { exposures, ipsOf } from '../exposure.ts';
import { planPricedAt } from '../tests/cio-h2.ts';
import { clean, fundCr, val } from '../shared.ts';
import { gapInputOf, READING_CODES, STAGE3_DEFAULTS } from './defaults.ts';
import { liquidityCaveats, type LiquidityData } from './liquidity.ts';
import type { LookThroughData } from './lookthrough.ts';

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export type SourceRecord = {
  /** The source as the facts name it (a register id, a reference table or the base file's id); a value with no source is
   * named by the method that made it. */
  source: string;
  asOfs: string[];
  /** True when no value from this source carries a date (and none is given it, below). */
  noDate: boolean;
  /** W-225 (V-206 item 10): where `asOfs` comes from when the values carry no date of their own: the base file the holdings
   * are valued from is as on the valuation date. Null when the dates are the values' own. */
  datedBy: 'the valuation date (the base file the holdings are valued from)' | null;
  /** False for a source no screen, slide or sheet may name (the analyst's Screener pack: never printed); the record keeps
   * it so the page can say a source was used without naming it. */
  onScreen: boolean;
  /** The facts that come from it (paths without ids). */
  facts: string[];
};

export type CoverageRecord = {
  analysis: string; base: string;
  baseCr: number | null; coveredCr: number | null; share: number | null; notCoveredCr: number | null;
  /** Why the row has no figure (the fact block is missing). */
  why: string | null;
};

export type GapRecord = {
  /** A finding's gap code (any code READING_CODES does not name), 'data-limited' for the input a data-limited finding's class
   * names, or 'missing' for a fact a test could not be evaluated without (never one NOT APPLICABLE to the scope: a book with
   * no bond lacks no bond data). */
  code: string;
  /** The input that was lacking, in words. */
  input: string;
  /** A missing fact's reason (not-evaluated tests); null for a code. */
  reason: string | null;
  /** The holdings, funds or lines it concerns, each once. */
  subjects: string[];
  /** The rupees of those subjects (each once); null when none of them is a holding or a fund (the whole book, a company). */
  rupeesUnreadCr: number | null;
  /** Subjects that are no holding or fund and carry no value here. */
  unvalued: number;
  tests: CioTestId[];
};

export type MethodologyRecord = {
  scopeKey: string;
  valuationDate: string;
  sources: SourceRecord[];
  coverage: CoverageRecord[];
  gaps: GapRecord[];
  /** The notes on how a figure was read (READING_CODES), each once with its subjects and tests: listed, never a gap. */
  readings: Array<{ code: string; note: string; subjects: string[]; tests: CioTestId[] }>;
  defaults: Array<{ group: string; key: string; value: unknown }>;
};

// ------------------------------------------------------------------------------------------------- sources

/** Every present value of the facts with its provenance: walked in key order, ids taken out of the paths. */
export function sourcesOf(facts: PortfolioFacts): SourceRecord[] {
  const by = new Map<string, { asOfs: Set<string>; facts: Set<string> }>();
  const note = (src: string, asOf: string | undefined, path: string): void => {
    let r = by.get(src);
    if (!r) by.set(src, (r = { asOfs: new Set(), facts: new Set() }));
    if (asOf) r.asOfs.add(asOf.slice(0, 10));
    r.facts.add(path);
  };
  const walk = (node: unknown, path: string, idKeys: boolean): void => {
    if (node === null || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const x of node) walk(x, path, false); return; }
    const o = node as Record<string, unknown>;
    if (o.kind === 'value' && o.prov && typeof o.prov === 'object') {
      const p = o.prov as { sources?: string[]; method?: string; asOf?: string };
      const srcs = p.sources && p.sources.length > 0 ? p.sources : [`method: ${p.method ?? 'not named'}`];
      for (const s of srcs) note(s, p.asOf, path || 'facts');
      walk(o.v, path, false);
      return;
    }
    for (const k of Object.keys(o).sort()) {
      const child = idKeys ? path : path ? `${path}.${k}` : k;
      // the records keyed by holding id or fund key: their keys are ids, kept out of the path
      walk(o[k], child, !idKeys && (k === 'holdings' || k === 'funds') && !Array.isArray(o[k]));
    }
  };
  walk(facts, '', false);
  return [...by.entries()].map(([source, r]) => {
    // the base file: the source the holdings' values come from; with no date of its own it is as on the valuation date
    const base = r.asOfs.size === 0 && r.facts.has('holdings.valueCr');
    const asOfs = base ? [facts.asOf.slice(0, 10)] : [...r.asOfs].sort();
    return { source, asOfs, noDate: asOfs.length === 0, datedBy: base ? 'the valuation date (the base file the holdings are valued from)' as const : null, onScreen: !/screener/i.test(source), facts: [...r.facts].sort() };
  }).sort((a, b) => byText(a.source, b.source));
}

// ------------------------------------------------------------------------------------------------- coverage

const row = (analysis: string, base: string, baseCr: number, coveredCr: number): CoverageRecord => ({
  analysis, base, baseCr: clean(baseCr), coveredCr: clean(coveredCr), share: baseCr > 0 ? clean(coveredCr / baseCr) : null, notCoveredCr: clean(baseCr - coveredCr), why: null,
});
const none = (analysis: string, base: string, why: string): CoverageRecord => ({ analysis, base, baseCr: null, coveredCr: null, share: null, notCoveredCr: null, why });

export function coverageOf(facts: PortfolioFacts, liquidity: LiquidityData | null): CoverageRecord[] {
  const out: CoverageRecord[] = [];
  const pos = facts.holdings.filter((h) => (val(h.valueCr) ?? 0) > 0);
  const holdCr = (ids: Iterable<string>): number => { const s = new Set(ids); return pos.filter((h) => s.has(h.id)).reduce((t, h) => t + val(h.valueCr)!, 0); };
  const all = pos.reduce((t, h) => t + val(h.valueCr)!, 0);
  const d = facts.detail;
  if (d) {
    const ex = exposures(facts, d);
    out.push(row('equity look-through (companies)', 'the lines with an equity route, at their value', ex.equityEligibleCr, ex.equityCoveredCr));
    out.push(row('debt look-through (issuers)', 'the debt held through funds and directly', ex.debtCr, ex.debtWithIssuersCr));
  } else {
    out.push(none('equity look-through (companies)', 'the lines with an equity route', 'the facts carry no look-through detail'));
    out.push(none('debt look-through (issuers)', 'the debt held through funds and directly', 'the facts carry no look-through detail'));
  }
  const fundsOf = (ps: readonly string[]) => facts.funds.filter((f) => f.product.kind === 'value' && ps.includes(f.product.v));
  const mf = fundsOf(['MF', 'ETF', 'SIF']);
  out.push(row('fund returns against benchmark', 'the mutual funds, ETFs and SIFs', mf.reduce((t, f) => t + fundCr(f), 0), mf.filter((f) => f.perf.kind === 'value').reduce((t, f) => t + fundCr(f), 0)));
  const fundBy = new Map(facts.funds.map((f) => [f.key, f]));
  const mfIds = new Set(mf.flatMap((f) => f.holdingIds));
  // W-244: the cost is read on the facts the cost page reads. With the IPS cost row (the cost section's own pricing, on the
  // plan it has chosen where a holding states none): the funds it prices by an expense ratio, read where the ratio is
  // disclosed and not read where it counts a fund with no ratio at nil, the two amounts the cost page prints. Without it:
  // CIO-H2's rule, the ratio of the plan each holding is priced at.
  const ipsCost = d ? ipsOf(d)?.cost ?? null : null;
  if (ipsCost) out.push(row('cost (the disclosed expense ratios the cost section reads)', 'the funds the cost section prices by an expense ratio', ipsCost.disclosed.cr + (ipsCost.nilFundCr ?? 0), ipsCost.disclosed.cr));
  else {
    const withTer = pos.filter((h) => mfIds.has(h.id)).filter((h) => {
      const f = fundBy.get(h.fundKey ?? '');
      const plan = planPricedAt(h);
      return !!f && plan !== null && f.ter[plan].kind === 'value';
    }).map((h) => h.id);
    out.push(row('cost (expense ratio of the plan held)', 'the holdings of mutual funds, ETFs and SIFs', holdCr(mfIds), holdCr(withTer)));
  }
  const dq = facts.stage2?.debtQuality;
  // W-227 (after the merge of stage 2's W-217): a bucket the source does not carry is null, never 0, so the coverage is not
  // known then and the row says which fields are not on file.
  if (dq && dq.kind === 'value' && dq.v.notRatedCr !== null && dq.v.unmappedCr !== null) out.push(row('ratings of the debt looked through', 'the debt exposure of the rating mix', dq.v.exposureCr, dq.v.exposureCr - dq.v.notRatedCr - dq.v.unmappedCr));
  else if (dq && dq.kind === 'value') out.push(none('ratings of the debt looked through', 'the debt exposure of the rating mix', `the rating source does not carry ${(dq.v.notOnFile ?? ['the not-rated or unmapped money']).join(', ')}`));
  else out.push(none('ratings of the debt looked through', 'the debt exposure of the rating mix', dq ? dq.reason : 'the facts carry no stage-2 debt quality'));
  if (d) {
    out.push(row('own returns (XIRR) of each holding', 'the portfolio', all, holdCr(pos.filter((h) => d.holdings[h.id]?.returns.xirr.kind === 'value').map((h) => h.id))));
    const matched = pos.filter((h) => {
      if (h.fundKey === null) return d.holdings[h.id]?.company.kind === 'value';
      const f = fundBy.get(h.fundKey);
      return !!f && (f.companies.kind === 'value' || f.perf.kind === 'value' || f.ter.regular.kind === 'value' || f.ter.direct.kind === 'value');
    }).map((h) => h.id);
    out.push(row('matched to the reference data (a company list, returns or an expense ratio)', 'the portfolio', all, holdCr(matched)));
  } else {
    out.push(none('own returns (XIRR) of each holding', 'the portfolio', 'the facts carry no returns detail'));
    out.push(none('matched to the reference data (a company list, returns or an expense ratio)', 'the portfolio', 'the facts carry no look-through detail'));
  }
  if (liquidity) out.push(row('liquidity placed in a bucket', 'the holdings of positive value', liquidity.placements.reduce((t, p) => t + p.cr, 0), liquidity.placedCr));
  else out.push(none('liquidity placed in a bucket', 'the holdings of positive value', 'no portfolio total'));
  return out;
}

// ------------------------------------------------------------------------------------------------- gaps

/** The value of a finding's subject: a fund key, a holding id or a line key ('holding:<id>'); null for anything else. */
export function subjectCr(facts: PortfolioFacts, s: string): number | null {
  const f = facts.funds.find((x) => x.key === s);
  if (f) return fundCr(f);
  const id = s.startsWith('holding:') ? s.slice('holding:'.length) : s;
  const h = facts.holdings.find((x) => x.id === id);
  return h ? val(h.valueCr) ?? 0 : null;
}

type Carrier = { code: string; subjects: string[] };
const carriersOf = (f: { guards: ReadonlyArray<Carrier>; figures: Record<string, unknown> }): Carrier[] =>
  [...f.guards, ...(Array.isArray(f.figures.caveats) ? (f.figures.caveats as Carrier[]) : [])];
/** The gap codes one finding carries: every code of its guards and caveats (stage 2 and 3) that READING_CODES does not name
 * (W-225: a deny-list; an unknown code is a gap). */
export function gapCodesOf(f: { guards: ReadonlyArray<Carrier>; figures: Record<string, unknown> }): Carrier[] {
  return carriersOf(f).filter((g) => !(g.code in READING_CODES));
}

/** Gaps of the stage-3 pages whatever their test's result (W-225, V-206 item 7): the money page 12 does not place, the
 * inputs its placements lack, and the equity page 3 cannot look through. */
export type PageGaps = { liquidity?: LiquidityData | null; lookThrough?: LookThroughData | null };

export function gapsOf(facts: PortfolioFacts, results: readonly TestResult[], pages: PageGaps = {}): GapRecord[] {
  const by = new Map<string, { code: string; input: string; reason: string | null; subjects: Set<string>; tests: Set<CioTestId> }>();
  const get = (key: string, code: string, input: string, reason: string | null) => {
    let g = by.get(key);
    if (!g) by.set(key, (g = { code, input, reason, subjects: new Set(), tests: new Set() }));
    return g;
  };
  const add = (code: string, subjects: readonly string[], test: CioTestId): void => {
    const g = get(code, code, gapInputOf(code), null);
    g.tests.add(test);
    for (const s of subjects) g.subjects.add(s);
  };
  for (const r of results) {
    // a fact NOT APPLICABLE to the scope (no bond held, no share) is no lacking input: not a gap
    if (r.kind === 'not-evaluated') for (const m of r.missing) if (m.status !== 'NOT APPLICABLE') get(`missing\u0000${m.fact}\u0000${m.reason}`, 'missing', m.fact, m.reason).tests.add(r.testId);
    if (r.kind === 'fired') for (const f of r.findings) {
      for (const c of gapCodesOf(f)) add(c.code, c.subjects, r.testId);
      // every data-limited finding names the input that would settle it (CIO-D5 carries it in its class, not a guard)
      if (f.evidenceClass === 'data-limited') for (const w of f.classWhy) {
        const g = get(`data-limited\u0000${w}`, 'data-limited', w, null);
        g.tests.add(r.testId);
        for (const s of f.subjects) g.subjects.add(s);
      }
    }
  }
  if (pages.liquidity) for (const c of liquidityCaveats(pages.liquidity)) add(c.code, c.subjects, 'CIO-E3' as CioTestId);
  if (pages.lookThrough && pages.lookThrough.equity.notLooked.length > 0) add('not-looked-through', pages.lookThrough.equity.notLooked.map((n) => n.line), 'CIO-B7' as CioTestId);
  return [...by.values()].map((g) => {
    const subjects = [...g.subjects].sort();
    // a holding named by its id and by its line key ('holding:<id>') is one subject, and a holding of a fund named too is
    // inside the fund: each counted once
    const seen = new Set<string>();
    const fundKeys = new Set(subjects.filter((s) => facts.funds.some((f) => f.key === s)));
    let cr = 0; let valued = 0; let unvalued = 0;
    for (const s of subjects) {
      const v = subjectCr(facts, s);
      const id = s.startsWith('holding:') ? s.slice(8) : s;
      if (v === null) { unvalued++; continue; }
      const h = facts.holdings.find((x) => x.id === id);
      if (h && h.fundKey !== null && fundKeys.has(h.fundKey) && !fundKeys.has(id)) continue;
      if (seen.has(id)) continue;
      seen.add(id); cr += v; valued++;
    }
    return { code: g.code, input: g.input, reason: g.reason, subjects, rupeesUnreadCr: valued > 0 ? clean(cr) : null, unvalued, tests: [...g.tests].sort() };
  }).sort((a, b) => (b.rupeesUnreadCr ?? -1) - (a.rupeesUnreadCr ?? -1) || byText(a.code, b.code) || byText(a.input, b.input) || byText(a.reason ?? '', b.reason ?? ''));
}

/** The reading notes the findings carry (READING_CODES), each once. */
export function readingsOf(results: readonly TestResult[]): MethodologyRecord['readings'] {
  const by = new Map<string, { subjects: Set<string>; tests: Set<CioTestId> }>();
  for (const r of results) if (r.kind === 'fired') for (const f of r.findings) for (const c of carriersOf(f)) {
    if (!(c.code in READING_CODES)) continue;
    let g = by.get(c.code);
    if (!g) by.set(c.code, (g = { subjects: new Set(), tests: new Set() }));
    g.tests.add(r.testId);
    for (const s of c.subjects) g.subjects.add(s);
  }
  return [...by.entries()].sort((a, b) => byText(a[0], b[0])).map(([code, g]) => ({ code, note: READING_CODES[code]!, subjects: [...g.subjects].sort(), tests: [...g.tests].sort() }));
}

// ------------------------------------------------------------------------------------------------- defaults

export function defaultsInForce(): MethodologyRecord['defaults'] {
  const groups: Array<[string, Readonly<Record<string, unknown>>]> = [
    ['D-030 (approved)', D030], ['INSIGHT_DEFAULTS', INSIGHT_DEFAULTS], ['PART2_DEFAULTS', PART2_DEFAULTS], ['PAGE1_DEFAULTS', PAGE1_DEFAULTS],
    ['STAGE2_DEFAULTS', STAGE2_DEFAULTS], ['STAGE3_DEFAULTS', STAGE3_DEFAULTS],
  ];
  return groups.flatMap(([group, o]) => Object.keys(o).map((key) => ({ group, key, value: o[key] })));
}

export function methodologyOf(facts: PortfolioFacts, results: readonly TestResult[], liquidity: LiquidityData | null, lookThrough: LookThroughData | null = null): MethodologyRecord {
  return {
    scopeKey: facts.scopeKey, valuationDate: facts.asOf, sources: sourcesOf(facts), coverage: coverageOf(facts, liquidity),
    gaps: gapsOf(facts, results, { liquidity, lookThrough }), readings: readingsOf(results), defaults: defaultsInForce(),
  };
}
