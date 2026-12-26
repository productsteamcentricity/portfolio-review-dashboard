// covers: U-26 KI-386 D24
// W-118c: the privacy scan of the decks made for ONE client or ONE adviser (D24, the Moderator's decision under the owner's
// delegation of 10 Dec 2026; he can overturn it): a deck made for a scope carries nothing of another scope. The model of the
// method is the workbook's scan (tests/workflows/w-118b-workbook-scope.test.ts); the fixture is built through the real store as
// tests/acceptance/ac-20-pptx-editability.test.ts does; every deck is read as zip/XML (tests/helpers/two-families.ts deckText),
// never by PowerPoint. Synthetic names and amounts only.
//
// THE FAMILY (invented; amounts in Crore, printed with two decimals; no two alike, none equal to a scope's total or a share).
// Clients: Zeno Alpha, Zeno Beta, Zeno Gamma. Advisers (the file's Distributor Name): Desk East, Desk West. Beta is split.
//   a1 Large Cap fund (committed name)  Alpha  East  1.31      b2 Corporate bond fund (committed name)  Beta   West  4.73
//   a2 Qua Alpha Income PMS             Alpha  East  2.47      b3 Qua Beta Negative PMS (NEGATIVE)      Beta   West -0.57
//   a3 Qua Alpha Excluded PMS (NA value; invested 8.43 Cr: EXCLUDED, OD-8)  Alpha East    g1 Qua Gamma Hybrid PMS  Gamma West 5.87
//   b1 Flexi Cap fund (committed name)  Beta   East  3.59      g2 Qua Gamma Unadvised PMS (NO ADVISER)  Gamma  --   7.29
//   o1 Qua Orphan Client PMS (NO CLIENT)  --   West  6.11
// WHAT BELONGS TO A SCOPE, by hand (the rule of the scope: a client's scope holds the holdings that name the client; an adviser's
// scope holds the holdings that name the adviser as distributor; the file's family label is the analyst's own and is in every deck):
//   scope   holdings in scope        client labels out   adviser label out   holdings out (names AND printed amounts)
//   Alpha   a1 a2 a3                 Beta Gamma          West                b1 b2 b3 g1 g2 o1
//   Beta    b1 b2 b3                 Alpha Gamma         none                a1 a2 a3 g1 g2 o1
//   Gamma   g1 g2                    Alpha Beta          East                a1 a2 a3 b1 b2 b3 o1
//   East    a1 a2 a3 b1              Gamma               West                b2 b3 g1 g2 o1   (Beta is in the scope ONLY through b1)
//   West    b2 b3 g1 o1              Alpha               East                a1 a2 a3 b1 g2   (Beta is in the scope ONLY through b2 and b3; o1 has no client but names West)
// An adviser's deck may name the clients that hold something with that adviser, and a client's deck the advisers of the client's
// holdings (V-129b: C-24 of a client deck names both advisers of a split client); that is "out" above only where nothing links.
// Printed amounts: the Crore figure as a slide prints it ("1.31") and as a number in a chart cell (1.31 Cr, or 13100000 rupees).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { tickEverySlide } from '../../helpers/every-slide.ts';
import type { Store } from '../../../app/src/ui/store.ts';
import { createStore, deckInputsOf, deckSourceOf, scopeKeys } from '../../../app/src/ui/store.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { baseWith, AS_ON } from '../../helpers/full-review.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { MF_NAME, MF2_NAME, deckText, familyWiring, pageLogos, type DeckText } from '../../helpers/two-families.ts';
import { committedLookthroughSources } from '../../helpers/lookthrough.ts';
import { buildPicker } from '../../../app/src/exports/pptx/deck-picker.ts';
import { deckPlanOf, R_C08_SCOPE, R_C09_SCOPE, R_C10_SCOPE } from '../../../app/src/views/deck-picker-vm.ts';

const CR = 10000000;
/** The figures the family's holdings print (figureOf of HOLDINGS below; checked there). */
const FAMILY_FIGURES = ['1.31', '2.47', '8.43', '3.59', '4.73', '0.57', '5.87', '7.29', '6.11'];
// The debt fund (b2): the first Corporate Bond Fund-Reg(G) of DEBT_ANALYTICS whose debt lines, as a slide prints them (each
// issuer, sector and rating share and each mix's "under 2%" fold, to two decimals), are none of the family's figures, so the
// scan never meets a reference-data share that reads like another scope's amount. Chosen by that property, not by name: in
// the 30 Nov 2026 data the first one by name (HSBC Corporate Bond Fund, the October choice) prints Ultratech Cement Ltd. and
// Kotak Mahindra Prime Ltd. at 1.31%, which is a1's amount.
const DEBT_NAME = ((): string => {
  const debt = committedLookthroughSources().DEBT_ANALYTICS as Record<string, Partial<Record<'issuer' | 'sector' | 'rating', Record<string, number>>>>;
  const prints = (r: (typeof debt)[string]): string[] => (['issuer', 'sector', 'rating'] as const).flatMap((m) => {
    const w = Object.values(r[m] ?? {});
    return [...w, w.filter((x) => x < 2).reduce((t, x) => t + x, 0)].map((x) => x.toFixed(2));
  });
  const k = Object.keys(debt).sort().find((n) => /Corporate Bond Fund-Reg\(G\)/.test(n) && !prints(debt[n]!).some((x) => FAMILY_FIGURES.includes(x)));
  if (!k) throw new Error('no Corporate Bond Fund in DEBT_ANALYTICS prints none of the family figures');
  return k;
})();

type H = { id: string; name: string; client: string; adviser: string; cr: number; invested?: number; excluded?: boolean; fund?: 'equity' | 'debt' };
const ALPHA = 'Zeno Alpha', BETA = 'Zeno Beta', GAMMA = 'Zeno Gamma', EAST = 'Desk East', WEST = 'Desk West';
const HOLDINGS: H[] = [
  { id: 'a1', name: MF_NAME, client: ALPHA, adviser: EAST, cr: 1.31, fund: 'equity' },
  { id: 'a2', name: 'Qua Alpha Income PMS', client: ALPHA, adviser: EAST, cr: 2.47 },
  { id: 'a3', name: 'Qua Alpha Excluded PMS', client: ALPHA, adviser: EAST, cr: 0, invested: 8.43, excluded: true },
  { id: 'b1', name: MF2_NAME, client: BETA, adviser: EAST, cr: 3.59, fund: 'equity' },
  { id: 'b2', name: DEBT_NAME, client: BETA, adviser: WEST, cr: 4.73, fund: 'debt' },
  { id: 'b3', name: 'Qua Beta Negative PMS', client: BETA, adviser: WEST, cr: -0.57 },
  { id: 'g1', name: 'Qua Gamma Hybrid PMS', client: GAMMA, adviser: WEST, cr: 5.87 },
  { id: 'g2', name: 'Qua Gamma Unadvised PMS', client: GAMMA, adviser: '', cr: 7.29 },
  { id: 'o1', name: 'Qua Orphan Client PMS', client: '', adviser: WEST, cr: 6.11 },
];
/** The figure a holding prints as: its market value, or its invested value when excluded. */
const figureOf = (h: H): number => Math.abs(h.excluded ? h.invested! : h.cr);
const BOOK = HOLDINGS.map((h) => bookRow({
  name: h.name, client: h.client, dist: h.adviser, folio: `ZQ-${h.id.toUpperCase()}`,
  asset: h.fund === 'debt' ? 'Debt' : 'Equity',
  product: h.fund ? 'Mutual Funds' : 'PMS', cat: h.fund === 'debt' ? 'Corporate Bond Fund' : h.fund ? 'Large Cap Fund' : '',
  amc: h.fund ? 'Zeno Mutual Fund' : '',
  mv: Math.round(h.cr * CR), invested: Math.round((h.invested ?? Math.abs(h.cr) * 0.8) * CR),
}));
const NA_ROW = HOLDINGS.findIndex((h) => h.excluded);
const BASE = baseWith(BOOK, { [NA_ROW]: { 'Market Value (₹)': 'NA' } });
const FAMILY_LABEL = 'Quill Estate';

type ScopeDef = { name: string; key: string; kind: 'family' | 'client' | 'adviser'; label: string; inHoldings: string[]; clientsOut: string[]; advisersOut: string[] };
const BY_HAND: Array<Omit<ScopeDef, 'key'>> = [
  { name: 'family', kind: 'family', label: 'Family', inHoldings: HOLDINGS.map((h) => h.id), clientsOut: [], advisersOut: [] },
  { name: 'Alpha', kind: 'client', label: ALPHA, inHoldings: ['a1', 'a2', 'a3'], clientsOut: [BETA, GAMMA], advisersOut: [WEST] },
  { name: 'Beta', kind: 'client', label: BETA, inHoldings: ['b1', 'b2', 'b3'], clientsOut: [ALPHA, GAMMA], advisersOut: [] },
  { name: 'Gamma', kind: 'client', label: GAMMA, inHoldings: ['g1', 'g2'], clientsOut: [ALPHA, BETA], advisersOut: [EAST] },
  { name: 'East', kind: 'adviser', label: EAST, inHoldings: ['a1', 'a2', 'a3', 'b1'], clientsOut: [GAMMA], advisersOut: [WEST] },
  { name: 'West', kind: 'adviser', label: WEST, inHoldings: ['b2', 'b3', 'g1', 'o1'], clientsOut: [ALPHA], advisersOut: [EAST] },
];

// ---- a session: one store, every scope, decks read back ---------------------------------------------------------------------
type Deck = { what: string; scope: string; text: DeckText; bytes: Uint8Array; slideIds: string[] };
type Session = { store: Store; scopes: ScopeDef[]; decks: Deck[]; w: ReturnType<typeof familyWiring>['w'] };

function openStore(file: Uint8Array = BASE): { store: Store; w: ReturnType<typeof familyWiring>['w'] } {
  const { w } = familyWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: pageLogos() });
  store.dispatch({ type: 'file-picked', fileName: 'zeno-family.xlsx', bytes: file });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: AS_ON });
  assert.equal(store.get().upload.stage, 'review', JSON.stringify(store.get().upload.error));
  return { store, w };
}

/** The scope definitions with their store keys (clients and advisers matched by label). */
function scopesOf(store: Store): ScopeDef[] {
  const s = store.get();
  const keys = [...scopeKeys(s)];
  return BY_HAND.map((d) => {
    if (d.kind === 'family') return { ...d, key: 'family' };
    const id = d.kind === 'client' ? s.review!.clients.find((c) => c.label === d.label)?.id : s.review!.distributors.find((x) => x.label === d.label)?.id;
    const key = keys.find((k) => k.endsWith(`:${id}`));
    assert.ok(id && key, `scope ${d.label}`);
    return { ...d, key };
  });
}

async function made(store: Store, w: Session['w'], scope: string, what: string, run: () => Promise<{ kind: string; slideIds?: string[] }>): Promise<Deck> {
  const out = await run();
  assert.equal(out.kind, 'deck', `${scope} ${what}: a deck`);
  const bytes = w.last.pptx!.bytes;
  return { what, scope, text: await deckText(bytes), bytes, slideIds: out.slideIds ?? [] };
}

async function session(familyLabel: string | null, withSections: boolean): Promise<Session> {
  const { store, w } = openStore();
  if (familyLabel !== null) store.dispatch({ type: 'family-label', label: familyLabel });
  const scopes = scopesOf(store);
  const decks: Deck[] = [];
  for (const sc of scopes) {
    store.dispatch({ type: 'scope-picked', key: sc.key });
    assert.equal(store.get().scopeKey, sc.key);
    acknowledgeAllCatalogue(store);
    tickEverySlide(store); // CR-0035: the scan reads every slide, the analyst toggles too
    decks.push(await made(store, w, sc.name, 'full', () => store.exportFrameDeck({ kind: 'full' }) as never));
    if (!withSections) continue;
    const plan = deckPlanOf(deckInputsOf(store.get())!);
    for (const d of buildPicker(plan.manifest).downloads) {
      const src = deckSourceOf(store.get(), { kind: 'section', sectionId: d.sectionId })!;
      decks.push(await made(store, w, sc.name, `section ${d.sectionId}`, () => w.exportFrameDeck!(src.input, src.req, src.logo) as never));
    }
  }
  return { store, scopes, decks, w };
}

const SESSIONS = (() => {
  let p: Promise<{ typed: Session; untyped: Session }> | null = null;
  return () => (p ??= (async () => ({ typed: await session(FAMILY_LABEL, true), untyped: await session(null, false) }))());
})();

// ---- the scan ----------------------------------------------------------------------------------------------------------------
export type Leak = { kind: string; where: string; what: string };
const xml = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A figure as a standalone number: not part of a longer number (11.31, 1.311, 2,1.31). */
const figureRe = (fig: string): RegExp => new RegExp(`(?<![\\d.,])${esc(fig)}(?!\\d)`);
const partKind = (n: string): string => /^docProps\//.test(n) ? 'docProps' : /^ppt\/notesSlides\//.test(n) ? 'speaker note' : /^ppt\/slides\//.test(n) ? 'slide text' : /^ppt\/charts\//.test(n) ? 'chart cache' : `other part`;

export type Probe = { texts: string[]; figures: string[]; numbers: number[] };

/** Every place of a deck that holds a probe text, a printed figure or a number: slide text, speaker notes, alt text (descr), chart
 * caches, every cell and part of each chart workbook, docProps, and the tables and notes by the slide inventory. */
export function scanDeck(t: DeckText, p: Probe): Leak[] {
  const out: Leak[] = [];
  const scanText = (kind: string, where: string, s: string): void => {
    for (const m of p.texts) if (s.includes(m) || s.includes(xml(m))) out.push({ kind, where, what: m });
    for (const f of p.figures) if (figureRe(f).test(s)) out.push({ kind, where, what: f });
  };
  for (const [n, s] of Object.entries(t.parts)) {
    if (/^ppt\/slides\/[^/]+\.xml$/.test(n)) {
      scanText('alt text', n, [...s.matchAll(/\bdescr="([^"]*)"/g)].map((m) => m[1]).join('\n'));
      scanText('slide text', n, s.replace(/\bdescr="[^"]*"/g, ''));
    } else scanText(partKind(n), n, s);
  }
  for (const [n, b] of Object.entries(t.embedded)) {
    for (const [pn, s] of Object.entries(b.parts)) scanText('chart workbook cell', `${n}>${pn}`, s);
    for (const c of b.cells) {
      if (typeof c.v === 'string') scanText('chart workbook cell', `${n}>${c.at}`, c.v);
      else if (typeof c.v === 'number' && p.numbers.some((x) => Math.abs(x - (c.v as number)) < 1e-6)) out.push({ kind: 'chart workbook cell', where: `${n}>${c.at}`, what: String(c.v) });
    }
  }
  for (const s of t.slides) { scanText('speaker note', `slide ${s.index} notes`, s.notes); scanText('slide text', `slide ${s.index} tables`, s.tables); }
  return out;
}

/** The probe of a scope: what must not be anywhere in its deck. */
function probeOf(sc: ScopeDef): Probe {
  const out = HOLDINGS.filter((h) => !sc.inHoldings.includes(h.id));
  const texts = [...sc.clientsOut, ...sc.advisersOut, ...out.map((h) => h.name)];
  return {
    texts,
    figures: out.map((h) => figureOf(h).toFixed(2)),
    numbers: out.flatMap((h) => [figureOf(h), figureOf(h) * CR]),
  };
}
const inScopeHolding = (sc: ScopeDef): H[] => HOLDINGS.filter((h) => sc.inHoldings.includes(h.id));

describe('W-118c: the scan itself (hand-worked, before it is used)', () => {
  test('the figures of the family are distinct, and no two print alike', () => {
    const figs = HOLDINGS.map((h) => figureOf(h).toFixed(2));
    assert.equal(new Set(figs).size, HOLDINGS.length);
    assert.deepEqual(figs, FAMILY_FIGURES, 'the list the debt fund is chosen against');
    // scope totals by hand (Cr): Alpha 1.31+2.47 = 3.78; Beta 3.59+4.73-0.57 = 7.75; Gamma 5.87+7.29 = 13.16; East 1.31+2.47+3.59 = 7.37;
    // West 4.73-0.57+6.11+5.87 = 16.14; family 3.78+7.75+13.16+6.11 = 30.80 (the excluded holding counts nowhere)
    const total = (ids: string[]): number => Math.round(HOLDINGS.filter((h) => ids.includes(h.id) && !h.excluded).reduce((a, h) => a + h.cr, 0) * 100) / 100;
    const totals = [total(['a1', 'a2']), total(['b1', 'b2', 'b3']), total(['g1', 'g2']), total(['a1', 'a2', 'b1']), total(['b2', 'b3', 'g1', 'o1']), total(HOLDINGS.map((h) => h.id))];
    assert.deepEqual(totals, [3.78, 7.75, 13.16, 7.37, 16.14, 30.8]);
    for (const x of totals) assert.ok(!figs.includes(x.toFixed(2)), `a total equals a holding's figure: ${x}`);
  });
  test('the figure pattern takes a standalone figure only', () => {
    assert.ok(figureRe('1.31').test('Equity\t1.31\t3.78'));
    assert.ok(figureRe('1.31').test('(1.31)') && figureRe('1.31').test('-1.31') && figureRe('1.31').test('1.31%'));
    for (const no of ['11.31', '1.311', '2,1.31', '0.1.31']) assert.ok(!figureRe('1.31').test(no), no);
  });
});

describe('W-118c: a deck made for one client or one adviser holds nothing of another scope (D24)', () => {
  test('12 full decks (6 scopes x family label typed and untyped) and every section download of the typed ones are made', async () => {
    const { typed, untyped } = await SESSIONS();
    const full = (s: Session): number => s.decks.filter((d) => d.what === 'full').length;
    assert.equal(full(typed), 6);
    assert.equal(full(untyped), 6);
    const sections = typed.decks.filter((d) => d.what !== 'full');
    // by hand, the section downloads the picker offers (a section with a producible content slide): the family and the two full clients have
    // review snapshot, portfolio overview, observations, analytics and overlap, holdings and performance (5); Gamma (PMS only: no fund, no
    // allocation, no analytics) has the snapshot and the holdings sheet (2); an adviser has no holdings sheet (C-21 is a client's) nor C-22: 4;
    // W-175: the family adds the Annexure (C-25, drawn for the family only): 6
    const per = (sc: string): number => sections.filter((d) => d.scope === sc).length;
    // W-186 (D213 (5)): Gamma's PMS has a base-file XIRR, so its contributors slide (C-24) is drawn without an IRR file, as
    // live, and the analytics section is offered: 3. W-185: its SWOT has a sentence, so the observations section is offered too: 4
    // CR-0020 (the eight further CIO pages, drawn at every scope): an adviser's holdings and performance section now carries a
    // CIO page with a line ticked by default (C-46, fund quality and risk), so it is offered: 5
    // CR-0035: the owner's sections (Portfolio Update, Portfolio Holdings & Analytics, Annexure): the family 3, every other scope the first 2
    assert.deepEqual(['family', 'Alpha', 'Beta', 'Gamma', 'East', 'West'].map(per), [3, 2, 2, 2, 2, 2]);
  });

  for (const which of ['typed', 'untyped'] as const) {
    for (const def of BY_HAND) {
      test(`${which} family label, scope ${def.name}: no out-of-scope label, holding name or amount in any slide, note, alt text, chart cell or docProps`, async () => {
        const s = (await SESSIONS())[which];
        const sc = s.scopes.find((x) => x.name === def.name)!;
        const decks = s.decks.filter((d) => d.scope === sc.name);
        assert.ok(decks.length >= 1);
        const probe = probeOf(sc);
        const found: string[] = [];
        for (const d of decks) for (const l of scanDeck(d.text, probe)) found.push(`${d.what} | ${l.kind} | ${l.where} | ${l.what}`);
        assert.deepEqual(found, [], `${sc.name}: ${decks.length} decks scanned`);
      });
    }
  }
});

// ---- controls: the scan is not blind -----------------------------------------------------------------------------------------
const PLANT_ALT = 'Qua Gamma Unadvised PMS';
describe('W-118c: the scan finds what is there (controls), and in each kind of part (negative controls)', () => {
  test('control: the family deck holds every client and adviser label, every holding name but the excluded one, and the figures, in slide text, chart caches and chart workbook cells', async () => {
    const { typed } = await SESSIONS();
    const fam = typed.decks.find((d) => d.scope === 'family' && d.what === 'full')!;
    const names = HOLDINGS.filter((h) => !h.excluded).map((h) => h.name);
    const hits = scanDeck(fam.text, { texts: [ALPHA, BETA, GAMMA, EAST, WEST, ...names, HOLDINGS.find((h) => h.excluded)!.name], figures: HOLDINGS.map((h) => figureOf(h).toFixed(2)), numbers: [] });
    for (const t of [ALPHA, BETA, GAMMA, EAST, WEST, ...names]) assert.ok(hits.some((h) => h.what === t), `found in the family deck: ${t}`);
    // the excluded holding (OD-8) is named nowhere, not even at the family, and its invested figure 8.43 is printed nowhere
    assert.ok(!hits.some((h) => h.what === HOLDINGS.find((x) => x.excluded)!.name), 'the excluded holding is not named');
    assert.ok(!hits.some((h) => h.what === '8.43'), 'the excluded holding\'s invested value is not printed');
    for (const f of ['1.31', '2.47', '3.59', '4.73', '6.11', '7.29']) assert.ok(hits.some((h) => h.what === f), `figure ${f} is printed by the family deck`);
    // by hand: the client labels and the advisers are the categories of C-09's and C-10's charts, so they are in the chart caches and the chart workbooks
    for (const kind of ['slide text', 'chart cache', 'chart workbook cell']) assert.ok(hits.some((h) => h.kind === kind), `a hit in ${kind}`);
  });

  test('control: every scope deck holds its own label (a scan of a scope deck is not of an empty deck)', async () => {
    const { typed, untyped } = await SESSIONS();
    for (const s of [typed, untyped]) for (const sc of s.scopes.filter((x) => x.kind !== 'family')) {
      const d = s.decks.find((x) => x.scope === sc.name && x.what === 'full')!;
      assert.ok(scanDeck(d.text, { texts: [sc.label], figures: [], numbers: [] }).some((h) => h.kind === 'slide text'), `${sc.name}: its own label on a slide`);
      // and a holding of the scope by name: the client's holdings sheet (C-21), or the performance/observation slides of an adviser
      const own = inScopeHolding(sc).filter((h) => !h.excluded);
      const found = scanDeck(d.text, { texts: own.map((h) => h.name), figures: own.map((h) => figureOf(h).toFixed(2)), numbers: [] });
      assert.ok(found.length > 0, `${sc.name}: a holding or an amount of the scope is read`);
    }
  });

  /** A deck with a leak planted in each kind of part: the bytes are changed and read again by the same reader. */
  async function planted(bytes: Uint8Array): Promise<{ text: DeckText; plants: Array<{ kind: string; what: string }> }> {
    const JSZip = loadPptxGenJS().JSZip as never as { new (): never; loadAsync(b: Uint8Array): Promise<{ file(n: string): { async(t: 'string'): Promise<string> } | null; file(n: string, d: string | Uint8Array): unknown; generateAsync(o: unknown): Promise<Uint8Array> }> };
    const z = await JSZip.loadAsync(bytes);
    const edit = async (name: string, f: (s: string) => string): Promise<void> => {
      const s = await z.file(name)!.async('string');
      const t = f(s);
      assert.notEqual(t, s, `${name} changed`);
      z.file(name, t);
    };
    const sp = (id: number, text: string, descr = ''): string => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="planted ${id}"${descr}/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp>`;
    await edit('ppt/slides/slide2.xml', (s) => s.replace('</p:spTree>', `${sp(990, 'Amounts of 5.87 Crore')}</p:spTree>`));
    await edit('ppt/slides/slide4.xml', (s) => s.replace('</p:spTree>', `${sp(991, 'x', ` descr="${HOLDINGS[11 - 4]!.name}"`)}</p:spTree>`));
    await edit('ppt/notesSlides/notesSlide3.xml', (s) => s.replace('</p:spTree>', `${sp(992, 'Qua Gamma Hybrid PMS')}</p:spTree>`));
    await edit('docProps/core.xml', (s) => s.replace('<dc:subject>Portfolio review</dc:subject>', `<dc:subject>${BETA}</dc:subject>`));
    const X = loadSheetJS() as unknown as { utils: { aoa_to_sheet(a: unknown[][]): unknown; book_new(): unknown; book_append_sheet(b: unknown, s: unknown, n: string): void }; write(b: unknown, o: Record<string, unknown>): ArrayBuffer };
    const wb = X.utils.book_new();
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Series', 'Value'], ['Qua Beta Negative PMS', 3.59]]), 'Sheet1');
    z.file('ppt/embeddings/Planted_Worksheet9.xlsx', new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })));
    return {
      text: await deckText(await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })),
      plants: [
        { kind: 'slide text', what: '5.87' }, { kind: 'alt text', what: PLANT_ALT }, { kind: 'speaker note', what: 'Qua Gamma Hybrid PMS' },
        { kind: 'docProps', what: BETA }, { kind: 'chart workbook cell', what: 'Qua Beta Negative PMS' }, { kind: 'chart workbook cell', what: '3.59' },
      ],
    };
  }

  test('NEGATIVE CONTROL: a leak planted in a slide, an alt text, a speaker note, core.xml and a chart workbook cell is named by the scan, each in its own kind', async () => {
    const { typed } = await SESSIONS();
    const alpha = typed.scopes.find((x) => x.name === 'Alpha')!;
    const clean = typed.decks.find((d) => d.scope === 'Alpha' && d.what === 'full')!;
    const probe = probeOf(alpha);
    assert.deepEqual(scanDeck(clean.text, probe), [], 'the unchanged deck is clean');
    const { text, plants } = await planted(clean.bytes);
    const leaks = scanDeck(text, probe);
    for (const p of plants) assert.ok(leaks.some((l) => l.kind === p.kind && l.what === p.what), `the scan names the planted ${p.what} in ${p.kind}; found ${JSON.stringify(leaks)}`);
    // nothing else: the plants and their by-products only (the embedded workbook's own strings part and the number cell)
    const planted4 = new Set(plants.map((p) => p.what));
    for (const l of leaks) assert.ok(planted4.has(l.what) || l.what === '3.59', `unexpected hit ${JSON.stringify(l)}`);
  });

  test('NEGATIVE CONTROL: the same plants at an adviser scope (East): the scan reads the out-of-scope set of that scope, not the one of another', async () => {
    const { typed } = await SESSIONS();
    const east = typed.scopes.find((x) => x.name === 'East')!;
    const clean = typed.decks.find((d) => d.scope === 'East' && d.what === 'full')!;
    const { text } = await planted(clean.bytes);
    const leaks = scanDeck(text, probeOf(east));
    // East's out set: Gamma, West, b2 b3 g1 g2 o1. Of the plants: Beta's label (in scope: found by no one), "Qua Gamma Hybrid PMS" (g1, out), "Qua Gamma Unadvised PMS" (g2, out), "Qua Beta Negative PMS" (b3, out), 5.87 (g1, out), 3.59 (b1: IN scope for East)
    assert.ok(leaks.some((l) => l.what === 'Qua Gamma Hybrid PMS' && l.kind === 'speaker note'));
    assert.ok(leaks.some((l) => l.what === PLANT_ALT && l.kind === 'alt text'));
    assert.ok(leaks.some((l) => l.what === '5.87' && l.kind === 'slide text'));
    assert.ok(leaks.some((l) => l.what === 'Qua Beta Negative PMS' && l.kind === 'chart workbook cell'));
    assert.ok(!leaks.some((l) => l.what === BETA && l.kind === 'docProps'), 'Beta is in East\'s scope (through b1): not a leak there');
    assert.ok(!leaks.some((l) => l.what === '3.59'), 'b1\'s 3.59 is East\'s own');
  });
});

// ---- the allocation slides and the slides that speak of the family ---------------------------------------------------------------
describe('W-118c: the allocation slides are unavailable at a scope (D24, R_C08_SCOPE, R_C09_SCOPE, R_C10_SCOPE)', () => {
  const REASONS: Record<string, string> = { 'C-08': R_C08_SCOPE, 'C-09': R_C09_SCOPE, 'C-10': R_C10_SCOPE };
  for (const which of ['typed', 'untyped'] as const) {
    test(`${which} family label: at every client and adviser scope C-08, C-09 and C-10 are not in the deck, not offered, with their reason; at the family they are`, async () => {
      const s = (await SESSIONS())[which];
      for (const sc of s.scopes) {
        const d = s.decks.find((x) => x.scope === sc.name && x.what === 'full')!;
        s.store.dispatch({ type: 'scope-picked', key: sc.key });
        const plan = deckPlanOf(deckInputsOf(s.store.get())!);
        const picker = buildPicker(plan.manifest);
        for (const id of Object.keys(REASONS)) {
          const row = plan.manifest.slides.find((x) => x.id === id)!;
          const entry = picker.groups.flatMap((g) => g.entries).find((e) => e.id === id)!;
          const offered = picker.downloads.some((x) => x.slideIds.includes(id));
          if (sc.kind === 'family') {
            assert.equal(row.dataPresent, true, `${id} at the family`);
            assert.ok(d.slideIds.includes(id), `${id} is in the family deck`);
            assert.equal(entry.state, 'selectable');
            assert.equal(offered, id !== 'C-09', `${id} is offered at the family (CR-0035: C-09 is an analyst toggle, in the section when ticked)`);
          } else {
            assert.equal(row.dataPresent, false, `${sc.name}: ${id} has no data`);
            assert.equal(row.reason, REASONS[id], `${sc.name}: ${id} reason`);
            assert.equal(entry.state, 'unavailable', `${sc.name}: ${id} cannot be ticked`);
            assert.equal(entry.reason, REASONS[id]);
            assert.ok(!offered, `${sc.name}: ${id} is in no section download`);
            assert.ok(!d.slideIds.includes(id), `${sc.name}: ${id} is not in the full deck`);
          }
        }
        // and no slide of the built deck carries their titles
        const inv = await slideInventory(d.bytes, loadPptxGenJS().JSZip as never);
        const titles = inv.slides.map((x) => x.shapes.map((y) => y.text).join('|'));
        for (const t of ['ASSET ALLOCATION: CLIENT LEVEL', 'ASSET ALLOCATION: DISTRIBUTOR LEVEL', 'ASSET ALLOCATION']) {
          assert.equal(titles.some((x) => x.split('|').some((p) => p.startsWith(t))), sc.kind === 'family', `${sc.name}: a slide titled ${t} is ${sc.kind === 'family' ? '' : 'not '}in the deck`);
        }
      }
      s.store.dispatch({ type: 'scope-picked', key: 'family' });
    });
  }
});

describe('W-118c: a slide of a scoped deck whose own words say "family" is listed, not skipped', () => {
  /** The sentences of every slide text and note of a deck that contain the word family (the typed family label is "Quill Estate": not the word). */
  async function familySentences(d: Deck): Promise<Array<{ slide: number; sentence: string }>> {
    const inv = await slideInventory(d.bytes, loadPptxGenJS().JSZip as never);
    const out: Array<{ slide: number; sentence: string }> = [];
    for (const s of inv.slides) {
      for (const text of [...s.shapes.map((x) => x.text), s.notes]) {
        for (const sentence of text.split(/(?<=\.)\s+|\n/)) if (/\bfamily\b/i.test(sentence)) out.push({ slide: s.index, sentence: sentence.trim() });
      }
    }
    return out;
  }
  test('at every client and adviser scope: the sentences that name the family, each accounted for by hand', async () => {
    const { typed } = await SESSIONS();
    // By hand, the three sentences a scoped deck may hold, each true of the scope and none a statement that the slide shows the family:
    //  P1 (C-07, every scope): the asset allocation is drawn for the family only: C-08 is unavailable at a scope (R_C08_SCOPE).
    //  P2 (C-07 only since CR-0038, whose C-11 at a scope draws no cap at all; where the deck has the fund-house slide): the cap is tested on the family only; the scope shows shares with no cap test.
    // W-115a1 re-pin (D106 "drawn for the family only" without "in this build"; D109 and ticket check 19 amendment 6: the rule
    // family's "no rule of this family fired ... (evaluated: DIV-03)" is gone (P3 no longer printed); D119 (2), (3): the count of
    // tests not run on a client or adviser scope, true of the scope (CON-01, CON-02 run on the family only, ruleRunsOnScope):
    //  P4 (C-07's concentration row at every client and adviser scope): "2 tests are run on the family only.", led by
    //      "Concentration: " where nothing else of the family could not be assessed (Beta, East);
    //  P5 (C-07's footnote at Gamma, the deck with no Observations slide; E8): "... and 2 are run on the family only."
    const P1 = 'A dash marks a fact left blank, the asset allocation is drawn for the family only: Asset allocation.';
    const P2 = 'The fund-house cap is tested on the family only: this portfolio shows shares with no cap test.';
    const P4 = ['Beta', 'East'];
    const P5 = 'No finding for this portfolio; of the 10 tests, 8 could not be assessed on the data supplied and 2 are run on the family only.';
    for (const sc of typed.scopes.filter((x) => x.kind !== 'family')) {
      const d = typed.decks.find((x) => x.scope === sc.name && x.what === 'full')!;
      const found = await familySentences(d);
      const distinct = [...new Set(found.map((x) => x.sentence))].sort();
      const p4 = P4.includes(sc.name) ? 'Concentration: 2 tests are run on the family only.' : '2 tests are run on the family only.';
      const expected = [P1, p4, ...(d.slideIds.includes('C-11') ? [P2] : []), ...(sc.name === 'Gamma' ? [P5] : [])].sort();
      assert.deepEqual(distinct, expected, `${sc.name}: the sentences that say family`);
      // the slides that carry them: C-07's slide (third of the deck), and not C-11's (CR-0038)
      const slides = [...new Set(found.filter((x) => x.sentence === P2).map((x) => x.slide))];
      assert.deepEqual(slides, d.slideIds.includes('C-11') ? [d.slideIds.indexOf('C-07') + 1] : [], `${sc.name}: P2 on the snapshot`);
    }
  });
});

// ---- the title slide (C-02) of a scoped deck (W-118a: D44, D54, D55, D58; read at 5b2fa12) ------------------------------------
/** Slide 2's text boxes, the file title property, and what the deck's plan says. */
async function titleOf(d: { bytes: Uint8Array }): Promise<{ boxes: string[]; title: string }> {
  const inv = await slideInventory(d.bytes, loadPptxGenJS().JSZip as never);
  const t = await deckText(d.bytes);
  return { boxes: inv.slides[1]!.shapes.map((x) => x.text).filter((x) => x !== '' && x !== 'Preview build, not for client use'), title: /<dc:title>([^<]*)<\/dc:title>/.exec(t.parts['docProps/core.xml']!)![1]! };
}

describe('W-118c: the title slide of a scoped deck names its scope and nobody else (D24, D54)', () => {
  test('one client or one adviser: "Client: <label>" / "Adviser: <label>" and the date line, no other name; the file property holds the position, never a name', async () => {
    const { typed, untyped } = await SESSIONS();
    // by hand: the file's first client is Alpha (first row), its first adviser East; so the positions are Client 1..3 in the order
    // Alpha, Beta, Gamma and Adviser 1, 2 in the order East, West (the file names carry the same numbers)
    const position: Record<string, string> = { Alpha: 'Client 1', Beta: 'Client 2', Gamma: 'Client 3', East: 'Adviser 1', West: 'Adviser 2' };
    for (const [s, label] of [[typed, FAMILY_LABEL], [untyped, null]] as const) {
      for (const sc of s.scopes.filter((x) => x.kind !== 'family')) {
        const d = s.decks.find((x) => x.scope === sc.name && x.what === 'full')!;
        const { boxes, title } = await titleOf(d);
        const word = sc.kind === 'client' ? 'Client' : 'Adviser';
        assert.ok(boxes.includes(`${word}: ${sc.label}\nPortfolio as on 30 Sep 2026`), `${sc.name}: the scope line and the date line, in one box; boxes ${JSON.stringify(boxes)}`);
        assert.deepEqual(boxes.filter((b) => b !== `${word}: ${sc.label}\nPortfolio as on 30 Sep 2026`), label === null ? ['Portfolio Review'] : ['Portfolio Review', FAMILY_LABEL], `${sc.name}: nothing else on the slide`);
        for (const other of [ALPHA, BETA, GAMMA, EAST, WEST].filter((x) => x !== sc.label)) assert.ok(!boxes.join('\n').includes(other), `${sc.name}: ${other} is not on the title slide`);
        assert.equal(title, `${label === null ? '' : `${label} `}Portfolio review, ${position[sc.name]}`, `${sc.name}: the property holds the position only`);
        for (const n of [ALPHA, BETA, GAMMA, EAST, WEST]) assert.ok(!title.includes(n), `no name in the file title: ${n}`);
      }
    }
    // the family deck: no scope line; the typed label is the property's first words as before (W-120)
    const fam = await titleOf(typed.decks.find((x) => x.scope === 'family' && x.what === 'full')!);
    assert.deepEqual(fam.boxes, ['Portfolio Review', FAMILY_LABEL, 'Portfolio as on 30 Sep 2026']);
    assert.equal(fam.title, `${FAMILY_LABEL} Portfolio review`);
  });

  // EXPECTED GAP (V-129b F2, read 11 Dec 2026; the wording is for decision D59 in a later piece): when the analyst relabels a client like another
  // client, the picker tells the two apart by an ending, "(in the base file: <the file's own spelling>)", and the title slide prints the picker's label
  // (screen-deck.ts scopeLabel = plan.scope.label; scope-options.ts). A client reading its own deck sees a working ending, and the file's spelling is the
  // very name the relabel was meant to replace. What the rule wants: "no picker ending on the title slide": "Client: Zeno Alpha" alone (the position
  // word of the file property is already the only disambiguation a deck needs). Asserted as it is today so that the suite stays green.
  // The other ending, "(1 of 2)", needs two clients that are alike after the file's spelling is added; the file keys its clients on the spelling
  // (D-039), so two clients of one file are never alike there and the ending cannot be reached through the store: not tested.
  test('EXPECTED GAP: two clients with the same label: the title slide prints the picker\'s "(in the base file: ...)" ending; the property still holds the position only (D54)', async () => {
    const { store, w } = openStore();
    const beta = store.get().review!.clients.find((c) => c.label === BETA)!;
    const alpha = store.get().review!.clients.find((c) => c.label === ALPHA)!;
    store.dispatch({ type: 'client-label', clientId: beta.id, label: ALPHA });
    const expected: Array<[string, string, string]> = [[beta.id, 'Zeno Beta', 'Client 2'], [alpha.id, 'Zeno Alpha', 'Client 1']];
    for (const [id, spelling, position] of expected) {
      store.dispatch({ type: 'scope-picked', key: `client:${id}` });
      assert.equal(store.get().scopeKey, `client:${id}`);
      acknowledgeAllCatalogue(store);
      store.dispatch({ type: 'deck-pick', id: 'C-02', on: true }); // a toggle since CR-0037
      const d = await made(store, w, 'alike', 'full', () => store.exportFrameDeck({ kind: 'full' }) as never);
      const { boxes, title } = await titleOf(d);
      assert.deepEqual(boxes, ['Portfolio Review', `Client: Zeno Alpha (in the base file: ${spelling})\nPortfolio as on 30 Sep 2026`], `${position}: the ending is printed today (EXPECTED GAP)`);
      assert.equal(title, `Portfolio review, ${position}`, 'the property: the position, never the name (D54)');
      assert.ok(!/\(\d of \d\)/.test(boxes.join('')), 'no numbered ending');
    }
    // a client that is not alike prints no ending (the earlier test); the scan of out-of-scope names is not affected: Gamma is in neither deck
    const inv = await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip as never);
    assert.ok(!inv.slides.some((x) => x.shapes.some((y) => y.text.includes(GAMMA))), 'Gamma is on no slide of an alike client\'s deck');
  });
});
