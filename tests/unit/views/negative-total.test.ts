// covers: E-21 E-22 E-24 E-52 E-77 E-79 U-47 U-48 AC-19
// W-144: no percent of a total below zero. A share of a total that is below zero means nothing (-30 / -30 reads 100.00%),
// so it is NOT APPLICABLE and prints the dash, with "The total market value is below zero, so each share of it is not
// applicable." (a family or scope total) or "The client's total market value is below zero, so each share of it is not
// applicable." (a client's own total). This is the Moderator's decision D124 (3) as corrected by D128 (4), under the
// owner's delegation of 10 Dec 2026 (he can overturn it); the old single-file dashboard prints the share, so the new build
// departs from it here by that decision. A share of a total above zero that holds a negative line still prints (a true
// share of a net total), and a total of exactly 0 keeps its own sentence. Families through the real store, the screen
// view-models, the full deck and the workbook (synthetic, invented names).
// Not here: the Contributors allocation (W-144b) and the worksheet's own percent function (the worksheet lane).

import { tickEverySlide } from '../../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import * as TF from '../../helpers/two-families.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { pctOf } from '../../../app/src/engine/aggregate/totals.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { buildHoldingsVM, CLIENT_NEGATIVE_TOTAL_NOTE } from '../../../app/src/views/holdings.ts';
import { NEGATIVE_TOTAL_NOTE, ZERO_TOTAL_NOTE } from '../../../app/src/views/notes.ts';
import * as mb from '../../fixtures/make-books.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { computeReview } from '../../../app/src/engine/review.ts';
import { reconcile } from '../../../app/src/engine/validate/reconcile.ts';

const FAMILY = 'The total market value is below zero, so each share of it is not applicable.';
const CLIENT = "The client's total market value is below zero, so each share of it is not applicable.";
const ZERO = 'The total market value is 0.00, so each share of it is not applicable.';
const DASH = String.fromCharCode(0x2014);

const row = (name: string, asset: string, mv: number, o: Record<string, unknown> = {}) =>
  bookRow({ name, asset, mv, invested: 1e6, client: 'Dev Nair', dist: 'Vela Adviser North', amc: 'Orion Invented Mutual Fund', ...o });
const BOOKS = {
  // the family total -0.30 Cr: Dev Nair 0.00, Esha Pal -0.30 Cr
  N1: [row('Orion Invented Liquid Fund-Reg(G)', 'Debt', 0, { folio: 'Z1', cat: 'Liquid Fund', invested: 1e5 }), row('Orion Invented Credit Fund-Reg(G)', 'Debt', -3e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Credit Risk Fund' })],
  // the family total +0.90 Cr; Esha Pal's own total -0.10 Cr (Credit -0.20, Gilt +0.10)
  N2: [row(TF.MF_NAME, 'Equity', 1e7, { folio: 'Z3', amc: 'Vela North Mutual Fund', cat: 'Large Cap Fund' }), row('Orion Invented Credit Fund-Reg(G)', 'Debt', -2e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Credit Risk Fund' }), row('Orion Invented Gilt Fund-Reg(G)', 'Debt', 1e6, { client: 'Esha Pal', folio: 'Z4', cat: 'Gilt Fund' })],
  // the family total exactly 0.00 (Dev Nair +0.20, Esha Pal -0.20)
  N3: [row('Orion Invented Liquid Fund-Reg(G)', 'Debt', 2e6, { folio: 'Z1', cat: 'Liquid Fund' }), row('Orion Invented Credit Fund-Reg(G)', 'Debt', -2e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Credit Risk Fund' })],
  // Equity +0.20, Debt -0.50: the family total -0.30 (the pie drew "Debt 166.7%" as the whole pie)
  N4: [row('Orion Invented Equity Fund-Reg(G)', 'Equity', 2e6, { folio: 'Z1', cat: 'Large Cap Fund' }), row('Orion Invented Credit Fund-Reg(G)', 'Debt', -5e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Credit Risk Fund' })],
  // a positive family
  P1: [row(TF.MF_NAME, 'Equity', 1e7, { folio: 'Z3', amc: 'Vela North Mutual Fund', cat: 'Large Cap Fund' }), row('Orion Invented Gilt Fund-Reg(G)', 'Debt', 4e6, { client: 'Esha Pal', folio: 'Z4', cat: 'Gilt Fund' })],
};
type Fam = keyof typeof BOOKS;
type Out = { deck: string[]; book: Map<string, string> };

function storeOf(id: Fam) {
  const { w, saved } = TF.familyWiring();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: TF.screenerPort().port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: baseWith(BOOKS[id]) });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  acknowledgeAllCatalogue(store);
  return { store, saved };
}

/** The full deck (every text, table row and chart, slide by slide) and every workbook cell of the current scope. */
async function exportsOf(store: ReturnType<typeof storeOf>['store'], saved: ReturnType<typeof storeOf>['saved']): Promise<Out> {
  saved.length = 0;
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const r = await store.exportFrameDeck({ kind: 'full' });
  assert.equal((r as { kind: string }).kind, 'deck');
  await store.exportWorkbook();
  const deck = saved.find((s) => s.kind === 'pptx')!;
  const book = saved.find((s) => s.kind === 'xlsx')!;
  const inv = await slideInventory(deck.bytes, loadPptxGenJS().JSZip as never);
  const lines: string[] = [];
  const t = (x: string) => x.replace(/\s+/g, ' ').trim();
  for (const s of inv.slides) {
    for (const sh of s.shapes) if (sh.kind !== 'table') lines.push(`${s.index} ${sh.name}: ${t(sh.text)}`);
    for (const tb of s.tables) for (const rr of tb.rows) lines.push(`${s.index} table: ${rr.cells.map((c) => t(c.text)).join(' | ')}`);
    for (const ch of s.charts) lines.push(`${s.index} chart ${ch.name}: ${JSON.stringify(ch.categories)} ${JSON.stringify(ch.values)}`);
    lines.push(`${s.index} notes: ${t(s.notes)}`);
  }
  const cells = new Map<string, string>();
  for (const c of TF.bookText(book.bytes).cells) cells.set(c.at, String(c.v));
  return { deck: lines, book: cells };
}
const sheetRows = (o: Out, sheet: string): string[][] => {
  const rows: string[][] = [];
  for (const [at, v] of o.book) {
    const m = new RegExp(`^${sheet.replace(/[()]/g, '\\$&')}!R(\\d+)C(\\d+)$`).exec(at);
    if (!m) continue;
    ((rows[Number(m[1]) - 1] ??= [])[Number(m[2]) - 1] = v);
  }
  return Array.from(rows, (r) => r ?? []);
};
const col = (rows: string[][], header: string): number => rows[0]!.indexOf(header);
const clientKeyOf = (store: ReturnType<typeof storeOf>['store'], label: string): string => {
  const c = store.get().review!.clients.find((x) => x.label === label)!;
  const key = (store.get().lookthrough.result?.scopes ?? []).map((x) => x.basis.key).find((k) => k === `client:${c.id}`);
  assert.ok(key, `a scope for ${label}`);
  return key!;
};

describe('W-144: the share function', () => {
  const v = (x: number) => ({ kind: 'value' as const, v: x, unit: 'cr' as const, prov: { sources: [], method: 't' } });
  test('a total below zero: NOT APPLICABLE with its reason; a total above zero: the share, also of a negative line', () => {
    const neg = pctOf(v(-5), v(-10));
    assert.equal(neg.kind, 'missing');
    assert.equal(neg.kind === 'missing' && neg.status, STATUS.NOT_APPLICABLE);
    assert.equal(neg.kind === 'missing' && neg.reason, 'the total market value is below zero');
    assert.equal(pctOf(v(5), v(-10)).kind, 'missing');
    const pos = pctOf(v(5), v(10));
    assert.equal(pos.kind === 'value' && pos.v, 50);
    const negLine = pctOf(v(-5), v(10));
    assert.equal(negLine.kind === 'value' && negLine.v, -50);
    const zero = pctOf(v(5), v(0));
    assert.equal(zero.kind === 'missing' && zero.reason, 'the total market value is 0');
  });
  test('the two sentences, word for word as decided', () => {
    assert.equal(NEGATIVE_TOTAL_NOTE, FAMILY);
    assert.equal(CLIENT_NEGATIVE_TOTAL_NOTE, CLIENT);
  });
});

describe('W-144: a family total below zero (N1: -0.30 Cr; N4: Equity +0.20, Debt -0.50)', () => {
  test('N1 screen: every share is the dash with the family sentence; the pies are not drawn (not applicable); a client total of 0 has no note', () => {
    const { store } = storeOf('N1');
    const vm = store.get().vm!;
    for (const r of vm.allocation.rows) { assert.equal(r.pct.display.text, DASH, r.label); assert.deepEqual(r.pct.notes, ['negative-total']); }
    // TC-22 amendment 1: the invested coverage of a line is not a share of the total: it keeps its figure and notes
    for (const r of vm.allocation.rows) assert.notDeepEqual(r.investedCoverage.notes, ['negative-total']);
    for (const m of [vm.matrices.client, vm.matrices.distributor]) for (const c of m.columns) {
      assert.equal(c.share.display.text, DASH, c.label);
      assert.deepEqual(c.share.notes, ['negative-total']);
    }
    assert.equal(vm.charts.asset.slices.length, 0);
    assert.equal(vm.charts.asset.emptyStatus, STATUS.NOT_APPLICABLE);
    // TC-22 amendment 5: the liquidity pie said NOT AVAILABLE before
    assert.equal(vm.charts.liquidity.emptyStatus, STATUS.NOT_APPLICABLE);
    assert.deepEqual(vm.notes.filter((n) => /below zero|is 0\.00/.test(n.text)).map((n) => n.text), [FAMILY]);
    const hv = buildHoldingsVM(store.get().review!);
    const esha = hv.clients.find((c) => c.title === 'Esha Pal')!;
    for (const r of esha.rows) assert.equal(r.cells.allocation.text, DASH);
    assert.deepEqual(esha.notes, [CLIENT]);
    // TC-22 amendment 4 pinned the gap (bare dashes, no note); W-153 re-pin (ticket check 28 amendment 3; D153 (6) as D154
    // corrects it, the Moderator's decisions under the owner's delegation of 10 Dec 2026): a client total of exactly 0 now
    // takes the existing zero sentence.
    const dev = hv.clients.find((c) => c.title === 'Dev Nair')!;
    for (const r of dev.rows) assert.equal(r.cells.allocation.text, DASH);
    assert.deepEqual(dev.notes, [ZERO_TOTAL_NOTE]);
  });

  test('N1 deck and workbook: no share of the negative total; the dash and the sentence where the share stood', async () => {
    const { store, saved } = storeOf('N1');
    const o = await exportsOf(store, saved);
    const f4 = o.deck.find((l) => l.includes('C-07 F4 value'))!;
    assert.match(f4, /: Debt —$/);
    // C-08's table: label | invested | market value | share
    const c08 = o.deck.filter((l) => /^\d+ table: (Debt|Mutual Funds|Grand Total) \| 11\.00 \| -30\.00 \| [^|]+$/.test(l));
    assert.equal(c08.length, 3);
    for (const l of c08) assert.match(l, /\| NA$/); // CR-0038: the deck prints "NA", never an em dash
    assert.ok(o.deck.some((l) => l.includes('C-08 asset pie empty: Chart not drawn: not applicable.')));
    assert.ok(!o.deck.some((l) => l.includes('chart C-08 asset pie')), 'no asset pie drawn');
    assert.ok(o.deck.some((l) => /table: % of total CMV \| NA \| NA \|/.test(l)), 'C-09 share row');
    const withSentence = o.deck.filter((l) => l.includes('chrome footnote') && l.includes(FAMILY));
    assert.equal(withSentence.length, 2, 'C-08 and C-09 footnotes');
    // W-180: a row of C-12 prints its IPS band ("35-100%"), which is a limit and no share
    // W-187: the family deck holds each client's Holdings (C-21), whose shares are of that client's own total: left to its own tests
    const ofC21 = new Set(o.deck.filter((l) => l.includes('C-21')).map((l) => l.split(' ')[0]));
    assert.ok(ofC21.size > 0);
    assert.ok(!o.deck.filter((l) => !ofC21.has(l.split(' ')[0])).some((l) => /(?<!\d-)\b(100|166\.67|-66\.67)\.?\d*%/.test(l) && /table: (Debt|Mutual Funds|Grand Total|% of total CMV)/.test(l)));
    // the workbook: no share is written; the status says NOT APPLICABLE; the note is on Read Me and Controls
    const po = sheetRows(o, 'Portfolio Overview');
    const pc = col(po, '% CMV');
    for (const r of po.slice(1)) if (r[pc] !== undefined) assert.fail(`Portfolio Overview writes a share: ${r[pc]}`);
    // W-160 (D186 (2)): each line's own market value is below zero, so its invested coverage is not applicable too
    assert.ok(po.slice(1).filter((r) => r.some((x) => x === '% CMV: NOT APPLICABLE; Invested Coverage: NOT APPLICABLE')).length >= 3);
    const ca = sheetRows(o, 'Client Allocation');
    const share = ca.find((r) => r[0] === 'Share of family (%)')!;
    assert.deepEqual(share.slice(3, 6).filter((x) => x !== undefined), []);
    assert.ok(share.includes('Dev Nair: NOT APPLICABLE; Esha Pal: NOT APPLICABLE'));
    const hl = sheetRows(o, 'Holdings (as loaded)');
    const ac = col(hl, 'Allocation (% CMV)');
    for (const r of hl.slice(1)) assert.equal(r[ac], undefined);
    const es = sheetRows(o, 'Esha Pal');
    const ec = col(es, 'Allocation (%)');
    for (const r of es.slice(1)) assert.equal(r[ec], undefined);
    assert.ok([...o.book.values()].includes(CLIENT));
    assert.ok([...o.book.values()].includes(FAMILY));
  });

  test('N4 screen: no slice (the pie drew "Debt 166.7%" before), the matrix and the allocation rows are dashes', () => {
    const { store } = storeOf('N4');
    const vm = store.get().vm!;
    assert.equal(vm.charts.asset.slices.length, 0);
    assert.equal(vm.charts.asset.emptyStatus, STATUS.NOT_APPLICABLE);
    for (const c of vm.matrices.client.columns) assert.equal(c.share.display.text, DASH);
    for (const r of vm.allocation.rows) assert.equal(r.pct.display.text, DASH);
    assert.ok(vm.notes.some((n) => n.id === 'negative-total' && n.text === FAMILY));
  });
});

describe('W-144: a client total below zero inside a family total above zero (N2)', () => {
  test('screen: the family shares keep their true figures (Equity 111.11%, Debt -11.11%); Esha Pal\'s own shares are dashes with the client sentence', () => {
    const { store } = storeOf('N2');
    const vm = store.get().vm!;
    const byLabel = (k: string, l: string) => vm.allocation.rows.find((r) => r.kind === k && r.label === l)!.pct.display.text;
    assert.equal(byLabel('asset', 'Equity'), '111.11%');
    assert.equal(byLabel('asset', 'Debt'), '-11.11%');
    assert.ok(!vm.notes.some((n) => n.id === 'negative-total'));
    const hv = buildHoldingsVM(store.get().review!);
    const esha = hv.clients.find((c) => c.title === 'Esha Pal')!;
    assert.deepEqual(esha.rows.map((r) => r.cells.allocation.text), [DASH, DASH, DASH, DASH, DASH]);
    assert.equal(esha.notes[0], CLIENT);
    assert.equal(esha.notes.filter((n) => n === CLIENT).length, 1);
    const dev = hv.clients.find((c) => c.title === 'Dev Nair')!;
    assert.ok(!dev.notes.includes(CLIENT));
    assert.ok(dev.rows.every((r) => r.cells.allocation.text === '100.00%'));
  });

  test('Esha Pal\'s scope: C-21, the client sheet and Portfolio Overview print no "200.00%", "-100.00%" or "100.00%" share', async () => {
    const { store, saved } = storeOf('N2');
    store.dispatch({ type: 'scope-picked', key: clientKeyOf(store, 'Esha Pal') });
    acknowledgeAllCatalogue(store);
    const o = await exportsOf(store, saved);
    const c21 = o.deck.filter((l) => /table: (Debt|Mutual Funds|Grand Total|Orion Invented (Gilt|Credit) Fund-Reg\(G\)) \|/.test(l));
    assert.equal(c21.length, 5);
    for (const l of c21) assert.equal(l.split(' | ')[6], DASH, l);
    // the sentence travels with the client's notes (here to the slide notes: C-21's footnote is full; see GATEA)
    assert.ok(o.deck.some((l) => l.includes(CLIENT)));
    const po = sheetRows(o, 'Portfolio Overview');
    const pc = col(po, '% CMV');
    for (const r of po.slice(1)) assert.equal(r[pc], undefined);
    assert.equal(po.slice(1).filter((r) => r.includes('% CMV: NOT APPLICABLE')).length, 3);
    const es = sheetRows(o, 'Esha Pal');
    const ec = col(es, 'Allocation (%)');
    for (const r of es.slice(1)) assert.equal(r[ec], undefined);
    assert.ok([...o.book.values()].includes(CLIENT));
  });
});

describe('W-144: a family total of exactly 0 (N3) and a positive family (P1)', () => {
  test('N3: the zero sentence only, never the below-zero family sentence; the negative client gets the client sentence', () => {
    const { store } = storeOf('N3');
    const vm = store.get().vm!;
    for (const r of vm.allocation.rows) assert.deepEqual(r.pct.notes, ['zero-total']);
    assert.deepEqual(vm.notes.filter((n) => /below zero|is 0\.00/.test(n.text)).map((n) => n.text), [ZERO]);
    const hv = buildHoldingsVM(store.get().review!);
    assert.deepEqual(hv.clients.find((c) => c.title === 'Esha Pal')!.notes, [CLIENT]);
    assert.ok(!hv.clients.find((c) => c.title === 'Dev Nair')!.notes.includes(CLIENT));
  });

  test('P1: no sentence of W-144 anywhere; the shares print', async () => {
    const { store, saved } = storeOf('P1');
    const vm = store.get().vm!;
    assert.ok(vm.allocation.rows.every((r) => r.pct.value.kind === 'value'));
    const o = await exportsOf(store, saved);
    const all = [...o.deck, ...o.book.values(), ...vm.notes.map((n) => n.text)];
    assert.ok(!all.some((x) => x.includes('below zero')));
  });
});

describe('W-144 fix round: the client sentence stays on the C-21 slide (D139)', () => {
  /** The slide text (every shape but the slide notes) and the slide notes of the C-21 slides of a client scope. */
  async function c21Of(id: Fam, client: string) {
    const { store, saved } = storeOf(id);
    store.dispatch({ type: 'scope-picked', key: clientKeyOf(store, client) });
    acknowledgeAllCatalogue(store);
    const o = await exportsOf(store, saved);
    const slides = new Set(o.deck.filter((l) => / C-21 section label: /.test(l)).map((l) => l.split(' ')[0]));
    const of = (n: string) => o.deck.filter((l) => l.startsWith(`${n} `));
    return {
      onSlide: [...slides].flatMap((n) => of(n).filter((l) => !l.startsWith(`${n} notes:`))),
      notes: [...slides].flatMap((n) => of(n).filter((l) => l.startsWith(`${n} notes:`))),
      tableRows: [...slides].flatMap((n) => of(n).filter((l) => l.startsWith(`${n} table:`))).length,
      pages: slides.size,
    };
  }
  test('N2 Esha Pal (a total below zero and the "both signs" XIRR note): the sentence is on the slide, not only in the slide notes; same rows and pages', async () => {
    const c = await c21Of('N2', 'Esha Pal');
    assert.ok(c.onSlide.some((l) => l.includes(CLIENT)), 'on the slide');
    assert.ok(!c.notes.some((l) => l.includes(CLIENT)), 'not in the slide notes');
    // CR-0036: the Grand Total is one of the NA rows, so their reason (CR-0028's) stands on the slide: the caption is short enough now
    assert.ok(c.onSlide.some((l) => l.includes('Grand Total: XIRR and benchmark XIRR are NA. A holding on the row has a negative market value')), JSON.stringify([c.onSlide, c.notes]));
    assert.equal(c.tableRows, 6); // the header and five rows, as before the fix round
    assert.equal(c.pages, 1);
  });
  for (const id of ['N1', 'N3', 'N4'] as const) {
    test(`${id} Esha Pal (a client total below zero): the sentence is on the slide`, async () => {
      const c = await c21Of(id, 'Esha Pal');
      assert.ok(c.onSlide.some((l) => l.includes(CLIENT)));
    });
  }
});

describe('W-144 fix round: the export gate (engine/validate/reconcile.ts) for a total below zero', () => {
  const host = mb.loadLegacyHost();
  const NOW = () => '2026-10-24T00:00:00.000Z';
  const reviewOf = (id: Fam) => {
    const loaded = loadBaseFile(baseWith(BOOKS[id]), `${id}.xlsx`, host.XLSX, { now: NOW });
    if (!isLoaded(loaded)) throw new Error('base refused');
    return computeReview({ loaded, asOn: ymdToDay(2026, 9, 30)!, labels: { family: 'Family', clients: {} }, acknowledged: [], answers: {} } as never,
      { now: NOW, build: { buildId: 'x', channel: 'preview', libraries: [] } } as never);
  };
  const blocking = (r: unknown): string[] => reconcile(r as never).filter((x) => x.severity === 'Blocking').map((x) => x.message.replace(' No deck or workbook can be exported until the totals reconcile.', ''));
  const pctValue = (v: number) => ({ kind: 'value' as const, v, unit: 'pct' as const, prov: { sources: [], method: 't' } });
  type R = ReturnType<typeof reviewOf>;
  const edit = (r: R, f: (x: any) => void): R => { const t = structuredClone(r) as any; f(t); return t; };
  test('a total below zero with no share given passes; a class share given is refused with its message', () => {
    const r = reviewOf('N4');
    assert.ok(r.totals.cmv.kind === 'value' && r.totals.cmv.v < 0);
    assert.deepEqual(blocking(r), []);
    assert.deepEqual(blocking(edit(r, (t) => { t.assets.assets[0].line.pct = pctValue(60); })),
      ['Percentages are given although the total market value is below zero.']);
  });
  test('a total of 0: as before', () => {
    const r = reviewOf('N3');
    assert.deepEqual(blocking(r), []);
    assert.deepEqual(blocking(edit(r, (t) => { t.assets.assets[0].line.pct = pctValue(60); })),
      ['Percentages are given although the total market value is 0 or missing.']);
  });
  test('a total above zero (also with a negative line): class or client shares that do not add up are still refused', () => {
    for (const id of ['P1', 'N2'] as const) {
      const r = reviewOf(id);
      assert.deepEqual(blocking(r), [], id);
      const cls = blocking(edit(r, (t) => { const l = t.assets.assets[1].line; l.pct = pctValue(l.pct.v + 1); }));
      assert.ok(cls.some((m) => /^The class percentages add up to 101/.test(m)), `${id}: ${cls}`);
      const cli = blocking(edit(r, (t) => { const c = t.byClient.columns[0]; c.sharePct = pctValue(c.sharePct.v + 1); }));
      assert.ok(cli.includes('The client shares do not add up to 100.'), `${id}: ${cli}`);
    }
  });
});
