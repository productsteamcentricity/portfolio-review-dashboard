// The live page's own UI functions that compute a figure (renderCost, getIPSData), run headless on a legacy model (W-175).
// The UI script of index.html (11_app_ui.js) is located by its marker, the slice between two of its own comments is taken
// whole and run with stand-ins for the page (localStorage, an element to draw into, the download bar); nothing is copied by
// hand. Test code only.

import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../helpers/sheetjs.ts';
import type { LegacyHost } from '../fixtures/make-books.ts';

let uiText: string | null = null;
/** The UI script block of index.html (the one that defines renderCost). */
export function uiBlock(): string {
  if (uiText !== null) return uiText;
  const text = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
  const re = /<script([^>]*)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const end = text.indexOf('</script>', m.index);
    if (end < 0) break;
    const body = text.slice(m.index + m[0].length, end);
    if (body.includes('function renderCost()')) return (uiText = body);
    re.lastIndex = end;
  }
  throw new Error('the UI script of index.html was not found');
}

export function slice(from: string, to: string): string {
  const b = uiBlock();
  const a = b.indexOf(from);
  const e = b.indexOf(to, a + 1);
  if (a < 0 || e <= a) throw new Error(`slice ${from} .. ${to} not found in the UI script`);
  return b.slice(a, e);
}

/** A legacy model of a base file's bytes (computeReview), as the performance parity reads one. */
export function legacyModel(host: LegacyHost, bytes: Uint8Array): any {
  const wb = host.XLSX.read(bytes, { type: 'array', cellDates: true });
  const sh = wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]];
  const rows = host.E.parseBaseRows(host.XLSX.utils.sheet_to_json(sh, { header: 1, raw: true }));
  return rows.length ? host.E.computeReview(rows, host.REF, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' }) : null;
}

export type LegacyCost = {
  schemes: Array<{ name: string; cmv: number; wt: number; er: number | null; contrib: number | null; perfSrc: string; cat: string }>;
  wtdSum: number; totalCMV: number; isRegular: boolean; dist: string | null; fullWtdSum: number;
  /** The HTML the tab drew (its KPI tiles and table), for the screen's words. */
  html: string;
};

function storage(items: Record<string, string>) {
  const s = { ...items };
  return { getItem: (k: string) => (k in s ? s[k] : null), setItem: (k: string, v: string) => { s[k] = String(v); }, removeItem: (k: string) => { delete s[k]; } };
}

/**
 * The live renderCost on a model, for a plan, a distributor and the analyst's ratios (fractions by instrument name), with
 * the Expense Ratio table the page embeds (engine-host loads it as window.MF_ER_TABLE). Returns window.__COST_DATA.
 */
export function legacyCost(host: LegacyHost, model: any, opt: { direct: boolean; distributor?: string; overrides?: Record<string, number> }): LegacyCost {
  const g = globalThis as any;
  const ls = storage({ cost_mode: opt.direct ? 'direct' : 'regular', ...(opt.distributor ? { cost_distributor: opt.distributor } : {}), cost_overrides: JSON.stringify(opt.overrides ?? {}) });
  const el = { innerHTML: '' };
  const doc = { getElementById: (id: string) => (id === 's-cost' ? el : null), querySelectorAll: () => [] };
  const code = slice('/* ======== renderCost ======== */', '/* ======== renderCVS');
  const saved = g.localStorage;
  g.localStorage = ls;
  try {
    // eslint-disable-next-line no-new-func
    const run = new Function('model', 'activeRef', 'document', 'dlBar', 'renderIPS', `${code}\nrenderCost();`);
    g.__COST_DATA = null;
    run(model, host.REF, doc, () => '', undefined);
  } finally {
    g.localStorage = saved;
  }
  return { ...(g.__COST_DATA as Omit<LegacyCost, 'html'>), html: el.innerHTML };
}

export type LegacyIps = { profs: string[]; rows: any[]; actuals: Record<string, number | null>; fmtActual(v: number | null, unit: string, band?: string): string; getDeviation(v: number | null, band: string, unit: string): string;
  /** CR-0024: the Single Scheme row's Particulars and its evidence (optional: a page without CR-0024 has neither). */
  schemeParticulars?(base: string): string; schemeEvidence?(): string | null;
  /** CR-0027 round 2: the Hybrid holdings with no split on file (crore, share of the book) and the sentence (optional). */
  unsplitHybrid?: { cr: number; share: number }; unsplitNote?: string | null;
  /** CR-0027 round 3: the holdings in no asset class the IPS rows read (crore, share of the book) and the sentence (optional). */
  unclassed?: { cr: number; share: number }; unclassedNote?: string | null;
  classCMV?: { equity: number; debt: number; hybrid: number; reit: number; commodity: number } };

/**
 * W-180: the live getIPSData on a model, with the Portfolio Cost tab's full-book weighted cost (window.__PORT_COST_FULL, as
 * renderCost leaves it for the plan chosen). The slice is the page's whole getIPSData, run as it is.
 */
export function legacyIps(host: LegacyHost, model: any, portCostFull: number | null): LegacyIps {
  const code = slice('/* ======== renderIPS ======== */', '  function renderIPS(){');
  const win: Record<string, unknown> = { __PORT_COST_FULL: portCostFull, __COST_DATA: null };
  // eslint-disable-next-line no-new-func
  const run = new Function('window', 'E', 'activeRef', `${code}\nreturn window.getIPSData;`);
  const get = run(win, host.E, host.REF) as (m: any) => LegacyIps;
  return get(model);
}

export type LegacyMfa = {
  /** The HTML the tab drew. */
  html: string;
  /** window._mfaRat: each fund row's rationale window (name, category line, CMV, paragraphs as HTML). */
  rationale: Record<string, { name: string; cat: string; cmv: string; html: string }>;
};

/** W-181: the live renderMFAnalysis on a model (REFDATA's MF_RISK, MF_BENCHMARKS and MF_PERF, the page's MFA_GATE). */
export function legacyMfa(host: LegacyHost, model: any): LegacyMfa {
  const g = globalThis as any;
  const el = { innerHTML: '' };
  const doc = { getElementById: (id: string) => (id === 's-mfanalysis' ? el : null), querySelectorAll: () => [] };
  const code = slice('  function renderMFAnalysis(){', '/* ── supplementary proposed-fund universe');
  // eslint-disable-next-line no-new-func
  const run = new Function('model', 'activeRef', 'document', `${code}\nrenderMFAnalysis();`);
  g._mfaRat = {};
  run(model, host.REF, doc);
  return { html: el.innerHTML, rationale: { ...(g._mfaRat as LegacyMfa['rationale']) } };
}
