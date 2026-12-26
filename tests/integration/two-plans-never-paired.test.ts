// covers: E-132 PERF-06 PERF-07 KI-054
// W-108d through the REAL store (base file, MF Monitors, rules, composer, deck, workbook): the Regular plan and the Direct
// plan of ONE scheme are never a PERF-07 pair ("a fund lags the benchmark that the same fund beat"); when the only peer
// is the other plan the finding stays silent and nothing else on the deck or the workbook implies it; a pair with ANOTHER
// scheme still fires (D146 of Set 62, D153 (1) and (2) of Set 69, D154 of Set 70: the Moderator's decisions under the
// owner's delegation of 10 Dec 2026, he can overturn them; ticket check 28, amendments 2, 4 and 6). No new words.
// Monitors (31 Oct 2026): Alpha Flexi Regular 3Y 6.60, its Direct plan 10.00 (3.40 pp apart; the bar is 3), the
// benchmark 8.00 (1.60 in the "below both" case). Invented names; Delta is a scheme the Regular block carries only as a
// Direct plan (read 'regular', its own scheme).

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import * as TF from '../helpers/two-families.ts';
import * as MM from '../fixtures/make-monitors.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { compositionFor } from '../../app/src/views/observations-vm.ts';

const C1 = 'Lyra Client One', C2 = 'Lyra Client Two', ADV = 'Lyra Adviser';
type Opt = Record<string, unknown>;
const AF = 'Alpha Flexi Cap Fund-Reg(G)', AFD = 'Alpha Flexi Cap Fund(G)-Direct Plan', BF = 'Beta Flexi Cap Fund-Reg(G)', BFD = 'Beta Flexi Cap Fund(G)-Direct Plan';
const DO = 'Delta Flexi Cap Fund(G)-Direct Plan';
let fo = 0;
const af = (n: string, mv: number, o: Opt = {}) => bookRow({ name: n, asset: 'Equity', mv, invested: mv * 0.8, client: C1, dist: ADV, amc: n.startsWith('Beta') ? 'Vela West Mutual Fund' : 'Vela South Mutual Fund', folio: 'M' + (++fo), cat: 'Flexi Cap Fund', ...o } as never);
type Mon = { aR: number; aD: number | null; bR?: number; bD?: number; dR?: number; tri: number };
function monitorsOf(m: Mon) {
  const r = MM.regularMonitor('31-Oct-2026') as { names: string[]; sheets: Record<string, unknown[][]> };
  const d = MM.directMonitor('31-Oct-2026') as { names: string[]; sheets: Record<string, unknown[][]> };
  for (const n of r.names) for (const x of r.sheets[n]!) {
    if (!Array.isArray(x)) continue;
    if (x[0] === AF && n === 'Flexi Cap Fund') x[7] = m.aR;
    if (x[0] === BF && n === 'Flexi Cap Fund' && m.bR !== undefined) x[7] = String(m.bR);
    if (x[0] === 'NIFTY 50 - TRI') { x[0] = 'NIFTY 500 - TRI'; x[7] = m.tri; }
  }
  if (m.dR !== undefined) {
    const fl = r.sheets['Flexi Cap Fund']!;
    const a = fl.find((x) => Array.isArray(x) && x[0] === AF) as unknown[];
    const c = [...a]; c[0] = DO; c[7] = m.dR;
    fl.splice(fl.indexOf(a) + 1, 0, c);
  }
  r.sheets.Gold = r.sheets.Gold!.filter((x) => !(Array.isArray(x) && x[0] === BF));
  for (const n of d.names) {
    d.sheets[n] = d.sheets[n]!.filter((x) => !(m.aD === null && Array.isArray(x) && x[0] === AFD));
    for (const x of d.sheets[n]!) {
      if (!Array.isArray(x)) continue;
      if (x[0] === AFD && m.aD !== null) x[7] = m.aD;
      if (x[0] === BFD && m.bD !== undefined) x[7] = m.bD;
    }
  }
  return [{ kind: 'mf-regular' as const, fileName: 'reg.xlsx', bytes: TF.xlsxOf(r.names, r.sheets, true) }, { kind: 'mf-direct' as const, fileName: 'dir.xlsx', bytes: TF.xlsxOf(d.names, d.sheets, true) }];
}

type Scoped = { scope: string; perf07: string; diagnosis: string | null; share: number | null };
/** Every scope's PERF-07 state (shown with its sentence, withheld, or silent); with `exportAt`, the deck and workbook
 * texts of that scope ('family' or the client's index). */
async function run(rows: unknown[], mon: Mon, exportAt?: 'family' | number): Promise<{ scopes: Scoped[]; deck: string; book: string }> {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'w108d.xlsx', bytes: baseWith(rows as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  for (const m of monitorsOf(mon)) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  const st = store.get();
  const review = st.review!;
  const keys = ['family', ...review.clients.map((c: { id: string }) => `client:${c.id}`)];
  const scopes: Scoped[] = keys.map((key) => {
    const comp = compositionFor(st.lookthrough as never, key, 'RO', '2026-09-30', { performance: st.performance, holdings: review.holdings } as never).composition as never as {
      shown: Array<{ observation: { ruleId: string; affectedShare: number }; text?: { parts: { diagnosis: string } } }>;
      suppressed: Array<{ observation: { ruleId: string; affectedShare: number } }>;
    };
    const shown = comp.shown.find((o) => o.observation.ruleId === 'PERF-07');
    const held = comp.suppressed.find((o) => o.observation.ruleId === 'PERF-07');
    if (shown) return { scope: key.split(':')[0]!, perf07: 'shown', diagnosis: shown.text?.parts.diagnosis ?? null, share: shown.observation.affectedShare };
    if (held) return { scope: key.split(':')[0]!, perf07: 'withheld', diagnosis: null, share: held.observation.affectedShare };
    return { scope: key.split(':')[0]!, perf07: 'silent', diagnosis: null, share: null };
  });
  if (exportAt === undefined) return { scopes, deck: '', book: '' };
  if (exportAt !== 'family') store.dispatch({ type: 'scope-picked', key: keys[exportAt + 1]! });
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  await store.exportFrameDeck({ kind: 'full' });
  await store.exportWorkbook();
  const inv = await slideInventory(saved.find((s) => s.kind === 'pptx')!.bytes, loadPptxGenJS().JSZip as never);
  const deck = inv.slides.flatMap((s) => [...s.shapes.map((y) => y.text), ...s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text).join(' | ')))]).join('\n').replace(/[ \t]+/g, ' ');
  const book = TF.bookText(saved.find((s) => s.kind === 'xlsx')!.bytes).cells.map((c) => String(c.v)).join('\n').replace(/\s+/g, ' ');
  return { scopes, deck, book };
}
const M: Mon = { aR: 6.6, aD: 10, tri: 8 };
const LAG = 'lag the same benchmark';
const SELF = `${AF} lag the same benchmark that ${AFD} beat.`;
const flat = (s: string) => s.replace(/\s+/g, ' ');

describe('W-108d two plans of one scheme are never a PERF-07 pair, through the store, deck and workbook', () => {
  test('P1: both plans in one client, the Regular heavier: PERF-07 silent everywhere; the snapshot falls to PERF-06\'s existing sentence', async () => {
    const r = await run([af(AF, 3e7), af(AFD, 1e7)], M, 'family');
    assert.deepEqual(r.scopes.map((s) => s.perf07), ['silent', 'silent']);
    assert.ok(!flat(r.deck).includes(LAG) && !r.book.includes(LAG), 'no PERF-07 sentence on the deck or the workbook');
    assert.ok(flat(r.deck).includes(`${AF} lags on the 3Y reading only, so it warrants continued monitoring.`));
    assert.ok(!flat(r.deck).includes('a finding fired; its text is not in this deck'));
  });

  test('P2: the plans in two clients: silent at the family scope and at each client scope', async () => {
    const r = await run([af(AF, 3e7), af(AFD, 1e7, { client: C2 })], M);
    assert.deepEqual(r.scopes.map((s) => `${s.scope} ${s.perf07}`), ['family silent', 'client silent', 'client silent']);
  });

  test('P8 at CLIENT scope (each client holds both plans): the client deck and workbook print no PERF-07 sentence', async () => {
    const r = await run([af(AF, 3e7), af(AFD, 1e7), af(AF, 1e7, { client: C2 }), af(AFD, 3e7, { client: C2 })], M, 0);
    assert.deepEqual(r.scopes.map((s) => `${s.scope} ${s.perf07}`), ['family silent', 'client silent', 'client silent']);
    assert.ok(!flat(r.deck).includes(LAG) && !r.book.includes(LAG));
    assert.ok(flat(r.deck).includes(`${AF} lags on the 3Y reading only, so it warrants continued monitoring.`));
  });

  test('P3: with another scheme in the category only the pair with the other scheme fires (share 2 of 6)', async () => {
    const r = await run([af(AF, 3e7), af(AFD, 1e7), af(BF, 2e7)], { ...M, bR: 3 }, 'family');
    const fam = r.scopes[0]!;
    assert.equal(fam.diagnosis, `${BF} lag the same benchmark that ${AFD} beat.`);
    assert.ok(Math.abs(fam.share! - 2 / 6) < 1e-9);
    assert.ok(flat(r.deck).includes(`${BF} lag the same benchmark that ${AFD} beat.`));
    assert.ok(r.book.includes(`${BF} lag the same benchmark that ${AFD} beat.`));
    assert.ok(!flat(r.deck).includes(SELF) && !flat(r.deck).includes(`${AF} and ${BF} ${LAG}`));
  });

  test('P9: the benchmark below both plans: the withheld pair is gone, the snapshot says no fund-quality finding', async () => {
    const r = await run([af(AF, 3e7), af(AFD, 1e7)], { ...M, tri: 1.6 }, 'family');
    assert.deepEqual(r.scopes.map((s) => s.perf07), ['silent', 'silent']);
    assert.ok(!flat(r.deck).includes('a finding fired; its text is not in this deck'));
    assert.ok(flat(r.deck).includes('Fund quality: no finding on the data supplied.'));
  });

  test('X1 and X3: a fund beside ANOTHER scheme\'s Direct plan stays a pair (D153 (2)); X1\'s own Direct plan drops out', async () => {
    const x1 = await run([af(AF, 3e7), af(AFD, 1e7), af(BFD, 2e7)], { ...M, bD: 12 });
    assert.equal(x1.scopes[0]!.diagnosis, `${AF} lag the same benchmark that ${BFD} beat.`);
    const x3 = await run([af(BF, 3e7), af(AFD, 1e7)], { aR: 6.6, aD: 10.2, bR: 7, tri: 8 });
    assert.equal(x3.scopes[0]!.diagnosis, `${BF} lag the same benchmark that ${AFD} beat.`);
  });

  test('a Direct holding with no Direct record, and a Direct-only scheme of the Regular block', async () => {
    assert.deepEqual((await run([af(AF, 3e7), af(AFD, 1e7)], { ...M, aD: null })).scopes.map((s) => s.perf07), ['silent', 'silent']);
    // Delta is its own scheme (its key names a Direct plan; read 'regular'): it still pairs with Alpha's Regular plan
    const d1 = await run([af(AF, 3e7), af(DO, 1e7)], { ...M, dR: 10 });
    assert.equal(d1.scopes[0]!.diagnosis, `${AF} lag the same benchmark that ${DO} beat.`);
  });
});
