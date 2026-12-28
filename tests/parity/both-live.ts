// The live page run whole, headless, on one book (W-184): its own UI script (11_app_ui.js of index.html) is evaluated in Node
// against a small stand-in for the browser's page, so every figure its exporters read (window.__COST_DATA, the IPS rows, the
// Current vs Sample snapshot, the AI Analyst's plan, the rebalancing data) is put there by the page's own code, in the page's
// own order. The deck is then E.buildPPTX and the workbook E.buildXLSX, as its two download buttons call them. Nothing is
// copied by hand; the script is read from index.html and one line is added in memory, before its last line, that hands the
// page's own functions to the test. Test code only: synthetic books.

import { clearTimeout as clearOwnTimer, setTimeout as ownTimer } from 'node:timers';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { REPO } from '../helpers/sheetjs.ts';
import { uiBlock } from './legacy-ui.ts';

const require = createRequire(import.meta.url);
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript

/** One plan both pages are given: percentages are whole numbers of percent. */
export type PlanRow = {
  fund: string;
  client: string;
  action: 'Exit' | 'Partial Rebalance' | 'Retain';
  /** The share of the holding redeemed (Exit: 100). */
  pct: number;
  to: Array<{ fund: string; pct: number }>;
};
export type BookInput = { id: string; base: Uint8Array; irr?: Uint8Array | null; asOn: { text: string; day: number }; family: string; plan?: readonly PlanRow[];
  /** W-251: the page's saved settings before it loads (localStorage keys, e.g. cost_overrides, the analyst's ratios). */
  storage?: Readonly<Record<string, string>>;
  /** V-226 F9: how long a run waits for the page's timers (30 s). */
  timerCapMs?: number };
export type LiveRun = { deck: Uint8Array; book: Uint8Array; model: Any; html: Record<string, string>; errors: string[] };

type El = Record<string, Any>;

/** A page that accepts everything: an element per id, whose inputs take the value their HTML gives them. */
function page(): { document: Any; html: Record<string, string> } {
  const els = new Map<string, El>();
  const html: Record<string, string> = Object.create(null) as Record<string, string>;
  const mk = (id: string): El => {
    let inner = '';
    let ident = id;
    const e: El = {
      style: {}, dataset: {}, attrs: {}, value: '', checked: false, textContent: '', className: '', files: [], options: [], children: [],
      classList: { add() {}, remove() {}, toggle: () => false, contains: () => false },
      setAttribute(k: string, v: unknown) { e.attrs[k] = String(v); }, getAttribute: (k: string) => e.attrs[k] ?? null, removeAttribute() {},
      addEventListener() {}, removeEventListener() {}, appendChild(c: unknown) { return c; }, removeChild() {}, remove() {}, focus() {}, click() {},
      insertAdjacentHTML(_w: string, h: string) { e.innerHTML = inner + h; }, insertBefore(c: unknown) { return c; },
      querySelector: () => mk(''), querySelectorAll: () => [], closest: () => null, scrollIntoView() {}, getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
      getContext: () => null, contains: () => false,
    };
    Object.defineProperty(e, 'id', { get: () => ident, set: (v: string) => { ident = v; els.set(v, e); } });
    Object.defineProperty(e, 'innerHTML', {
      get: () => inner,
      set: (v: unknown) => {
        inner = String(v);
        if (ident) html[ident] = inner;
        for (const m of inner.matchAll(/<[a-z]+[^>]*\bid="([^"]+)"[^>]*>/g)) {
          const x = byId(m[1]!);
          const val = /\bvalue="([^"]*)"/.exec(m[0]);
          if (val) x.value = val[1];
        }
      },
    });
    return e;
  };
  const byId = (id: string): El => { let e = els.get(id); if (!e) { e = mk(id); els.set(id, e); } return e; };
  const document = {
    getElementById: byId, createElement: () => mk(''), createElementNS: () => mk(''), createTextNode: (t: string) => t, querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {}, body: mk(''), head: mk(''), documentElement: mk(''), activeElement: null,
  };
  return { document, html };
}

const HOOK = `
;globalThis.__BOTH__={
  load:function(rows,family,asOn,irr){ if(currentRows) resetFamilyState(); if(irr) activeRef.IRR=irr; currentRows=rows; currentFamily=family; currentDate=asOn; loadModel(); return model; },
  plan:function(rows){
    rows.forEach(function(r){ var e=REBAL_FUNDS.list.filter(function(x){return x.name===r.fund;})[0]; if(!e) throw new Error('live plan: no fund '+r.fund);
      REBAL_STATE[e.key]={action:r.action,client:r.client,pctAlloc:r.pct,proposed:r.to.map(function(t){return {fund:t.fund,pct:t.pct};}),rationale:rbDraftFor(e),rationaleEdited:false,newAmtCr:0,newName:''}; });
    renderRebal(); cvsFlush(); },
  pick:function(){ try{ cvsFlush(); }catch(e){} model.overlapView=null; return slidePickArg(); },
  model:function(){ return model; }
};
`;

let script: vm.Script | null = null;
let host: Any = null;

const cap30 = (b: BookInput): number => b.timerCapMs ?? 30_000;

/** Loads a book into the live page and takes its deck and its workbook. */
export async function runLive(b: BookInput): Promise<LiveRun> {
  const g = globalThis as Any;
  host ??= require(path.join(REPO, 'tools', 'engine-host.js')).load();
  if (!script) {
    const ui = uiBlock();
    const at = ui.lastIndexOf('})();');
    if (at < 0) throw new Error('the UI script has no last line');
    script = new vm.Script(ui.slice(0, at) + HOOK + ui.slice(at), { filename: 'index.html#11_app_ui' });
  }
  const { document, html } = page();
  const errors: string[] = [];
  const store = new Map<string, string>(Object.entries(b.storage ?? {}));
  const keep = { document: g.document, Chart: g.Chart, console: g.console, scrollTo: g.scrollTo, setTimeout: g.setTimeout, clearTimeout: g.clearTimeout };
  // (window.MFA_GATE belongs to the parsers block and stays)
  for (const k of Object.keys(g)) if (/^(__|_cvs|_mfa|COST_OVERRIDES|MARKET_UPDATE_EDIT)/.test(k) && k !== '__BOTH__') delete g[k];
  g.document = document;
  Object.defineProperty(g, 'localStorage', { configurable: true, writable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, String(v)); }, removeItem: (k: string) => { store.delete(k); } } });
  g.Chart = Object.assign(function Chart(this: Any) { this.destroy = () => {}; this.update = () => {}; }, { register() {} });
  g.scrollTo = () => {};
  // W-258: what the page schedules (loadModel's scroll 120 ms after drawing, a refresh of section 6) runs while the page's
  // stand-ins are here, never after the test: every timer set during the run is counted, and the run ends when none waits.
  const waiting = new Set<unknown>();
  let quiet: (() => void) | null = null;
  const settle = (): void => { if (waiting.size === 0) quiet?.(); };
  g.setTimeout = (f: (...a: unknown[]) => void, ms?: number, ...a: unknown[]) => {
    const t = keep.setTimeout.call(g, () => { waiting.delete(t); try { f(...a); } finally { settle(); } }, ms);
    waiting.add(t);
    return t;
  };
  g.clearTimeout = (t: unknown) => { keep.clearTimeout.call(g, t); if (waiting.delete(t)) settle(); };
  g.addEventListener ??= () => {};
  const log = (...a: unknown[]): void => { errors.push(a.map((x) => (x instanceof Error ? x.stack ?? x.message : String(x))).join(' ')); };
  g.console = { ...keep.console, error: log, warn: log };
  try {
    script.runInThisContext();
    const { XLSX, E, Ppt } = host;
    const aoa = (bytes: Uint8Array) => XLSX.read(bytes, { type: 'array', cellDates: true });
    // CR-0056: the base file as the page's upload reads it, each cell's format kept
    const wb = XLSX.read(b.base, { type: 'array', cellDates: true, cellNF: true });
    const rows = E.parseBaseRows(E.baseAoa(XLSX, wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]]));
    let irr = null;
    if (b.irr) {
      const iw = aoa(b.irr);
      irr = E.parsers.parseIRR(iw.SheetNames, (n: string) => XLSX.utils.sheet_to_json(iw.Sheets[n], { header: 1, raw: true }));
    }
    const ui = g.__BOTH__;
    ui.load(rows, b.family, b.asOn.text, irr);
    if (b.plan?.length) ui.plan(b.plan);
    const pick = ui.pick();
    const model = ui.model();
    const deck = new Uint8Array(await E.buildPPTX(model, Ppt, pick).write({ outputType: 'nodebuffer' }));
    const out = XLSX.write(E.buildXLSX(model, XLSX), { type: 'array', bookType: 'xlsx', cellStyles: true });
    return { deck, book: new Uint8Array(out), model, html: { ...html }, errors };
  } finally {
    // a timer of the page that sets itself again for ever would hold the run without a word: it ends after 30 s, by name.
    // The cap is this harness's timer, not the page's: it goes past the global setTimeout, which a test may be watching
    let endless = false;
    if (waiting.size > 0) {
      await new Promise<void>((done) => {
        const cap = ownTimer(() => { endless = true; for (const t of waiting) keep.clearTimeout.call(g, t); waiting.clear(); done(); }, cap30(b));
        quiet = () => { clearOwnTimer(cap); done(); };
      });
    }
    g.setTimeout = keep.setTimeout; g.clearTimeout = keep.clearTimeout;
    g.document = keep.document; g.Chart = keep.Chart; g.console = keep.console; g.scrollTo = keep.scrollTo;
    if (endless) throw new Error(`runLive: a timer of the page was still waiting after ${cap30(b)} ms (book ${b.id})`);
  }
}

/** The bytes of a file outside the repository (a synthetic sample). */
export const fileBytes = (p: string): Uint8Array => new Uint8Array(fs.readFileSync(p));
