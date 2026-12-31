// covers: CR-0076 E-51 E-68 U-17 W-3
// CR-0076 (D527, D528, D530): whole reviews with an arbitrage fund, on the committed reference data. A judgment on a size, a sector or a company is
// read on the shares held, without the cash of arbitrage funds, and every place that prints it prints the same figure: the IPS table (the page and slide
// C-12), Portfolio Observations, the Review Snapshot with its strip, the page's cards and the CIO sheets of the workbook, before a plan and after it.
// What they should print is worked out from the vendor's own rows (tests/helpers/arbitrage-books.ts handShares), with none of the engine's
// code; the figures written out below are a reviewer's, worked out apart from both.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { deckOfBook, move, storeOf, type BookDeck } from '../helpers/deck-books-run.ts';
import { NODE_BUILD, nodeWiring } from '../helpers/node-wiring.ts';
import { slidesOf } from '../helpers/commentary-checks.ts';
import { observationFaults } from '../helpers/varied-books.ts';
import { bookText } from '../helpers/two-families.ts';
import { besideBanks, besideDebt, besideLargeCaps, besideMidCaps, BONDS, fifthInArbitrage, handShares, KOTAK, LARGE, largest, MID, mostInArbitrage, two, without, type HandShares } from '../helpers/arbitrage-books.ts';
import { deckFacts, disagreements } from '../acceptance/deck-acceptance-checks.ts';
import { equityInsight } from '../../app/src/views/insights.ts';
import { ipsVMOf } from '../../app/src/views/ips-vm.ts';
import { equityVM } from '../../app/src/views/lookthrough.ts';
import { afterPlanScreenVM } from '../../app/src/views/rebalancing-after-screen.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import type { Store } from '../../app/src/ui/store.ts';

const CONSERVATIVE = 0, BALANCED = 1;
type Case = { book: DeckBook; profile: number; plan: (s: Store) => void; /** Lakh of a fund after the plan, where it moves. */ after: Record<string, number> };
const CASES = {
  /* the two plans on one book: one sells shares into an arbitrage fund, the other sells bonds into it, and no share */
  sellsShares: { book: fifthInArbitrage(), profile: BALANCED, plan: move(LARGE, 5000, [[KOTAK, 10000]]), after: { [LARGE]: 125 } },
  sellsBonds: { book: fifthInArbitrage(), profile: BALANCED, plan: move(BONDS, 6250, [[KOTAK, 10000]]), after: {} },
  banks: { book: besideBanks(), profile: BALANCED, plan: move(MID, 5000, [[KOTAK, 10000]]), after: { [MID]: 50 } },
  midCaps: { book: besideMidCaps(), profile: BALANCED, plan: move(KOTAK, 4000, [[MID, 10000]]), after: { [MID]: 580 } },
  most: { book: mostInArbitrage(), profile: CONSERVATIVE, plan: move(KOTAK, 4000, [[BONDS, 10000]]), after: {} },
  largeCaps: { book: besideLargeCaps(), profile: CONSERVATIVE, plan: move(LARGE, 10000, [[KOTAK, 10000]]), after: { [LARGE]: 0 } },
  debt: { book: besideDebt(), profile: CONSERVATIVE, plan: move(BONDS, 5000, [[LARGE, 10000]]), after: { [LARGE]: 100 } },
} satisfies Record<string, Case>;
type Id = keyof typeof CASES;
/** The IPS table and the impact of the plan are slides the analyst ticks. */
const ticked = (s: Store): void => { for (const id of ['C-12', 'C-29']) s.dispatch({ type: 'deck-pick', id, on: true }); };
const kept = new Map<string, Promise<BookDeck>>();
const deckOf = (id: Id, mode: 'RO' | 'RB' = 'RB'): Promise<BookDeck> => {
  const key = `${id} ${mode}`, c: Case = CASES[id];
  if (!kept.has(key)) kept.set(key, deckOfBook(c.book, { channel: 'release', profile: c.profile, after: ticked, ...(mode === 'RB' ? { rebalance: c.plan } : {}) }));
  return kept.get(key)!;
};
const nowOf = (id: Id): HandShares => handShares(CASES[id].book.book);
/** The funds after the plan: those it moves at their new value, and a large cap fund it brings. */
const thenOf = (id: Id): HandShares => {
  const c: Case = CASES[id], own = c.book.book, bought = Object.keys(c.after).filter((n) => !own.some((r) => r.name === n));
  const rows = [...own, ...bought.map((name) => ({ ...own[0]!, name, asset: 'Equity' as const }))];
  return handShares(rows.filter((r) => c.after[r.name] !== 0), (r) => (c.after[r.name] ?? r.mv! / 1e5) / 100);
};

/** The five rows of the IPS table by hand: the share of the shares held, and its distance from the band the row prints. */
const NAMES = { lgCap: 'Large Cap', mdCap: 'Mid Cap', smCap: 'Small Cap', snSector: 'Single Sector', snStock: 'Single Stock' } as const;
type Five = keyof typeof NAMES;
const FIVE = Object.keys(NAMES) as Five[];
const byHand = (s: HandShares, k: Five): number => (k === 'snSector' ? largest(s.sectors)[0]![1] : k === 'snStock' ? largest(s.companies)[0]![1] : s.caps.get(NAMES[k]) ?? 0);
const distance = (v: number, band: string): string => {
  const [lo, hi] = band.replace('%', '').split('-').map(Number) as [number, number], edge = v < lo ? lo : v > hi ? hi : null;
  return edge === null ? 'Within' : `${v > edge ? '+' : ''}${two(v - edge)}`;
};
const ipsOf = (d: BookDeck, id: Id) => { const s = d.store.get(); return ipsVMOf({ review: s.review!, lookthrough: s.lookthrough.result!, choice: s.cost, erTable: null, profile: CASES[id].profile }); };
const c12Rows = (d: BookDeck): string[][] => slidesOf(d, 'C-12').flatMap((s) => s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text))));
/** Every line of text of a slide: its boxes, and its tables row by row. */
const textOf = (d: BookDeck, id: string): string[] => slidesOf(d, id).flatMap((s) => [...s.shapes.filter((x) => x.kind !== 'table').map((x) => x.text.replace(/\s+/g, ' ')), ...s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text).join(' | ')))]);
const deckText = (d: BookDeck): string[] => [...new Set(d.ofSlide)].flatMap((id) => textOf(d, id).map((t) => `${id}: ${t}`));

describe('CR-0076 (D528): the IPS table reads sizes, sectors and stocks on the shares held', () => {
  /** The reviewer's figures, each with its distance. */
  const SAID: Partial<Record<Id, Partial<Record<Five, [string, string]>>>> = {
    most: { lgCap: ['85.90%', 'Within'] }, midCaps: { mdCap: ['71.08%', '+41.08%'] }, sellsShares: { lgCap: ['61.01%', 'Within'] },
    banks: { snSector: ['49.83%', '+14.83%'], snStock: ['11.74%', '+1.74%'] },
  };
  for (const id of Object.keys(CASES).filter((x) => x !== 'debt') as Id[]) test(`${CASES[id].book.title} (${id}): the page and slide C-12 print the shares of the vendor's own rows`, async () => {
    const d = await deckOf(id), s = nowOf(id), vm = ipsOf(d, id), slide = c12Rows(d);
    for (const k of FIVE) {
      const r = vm.rows.find((x) => x.key === k)!, v = byHand(s, k), want = [two(v), distance(v, r.band)];
      assert.deepEqual([r.actual, r.status], want, `${k} on the page`);
      assert.deepEqual(slide.find((x) => x[2]?.startsWith(NAMES[k]))!.slice(4, 6), want, `${k} on C-12`);
      const said = SAID[id]?.[k];
      if (said) assert.deepEqual(want, said, `${k}: the reviewer's figure`);
    }
  });
  test('an arbitrage fund beside debt funds: no figure, with the reason, and never a distance', async () => {
    const d = await deckOf('debt'), vm = ipsOf(d, 'debt'), slide = c12Rows(d);
    for (const k of FIVE) {
      const r = vm.rows.find((x) => x.key === k)!;
      assert.deepEqual([r.actual, r.status, r.state, r.why], ['—', '—', 'none', 'the only shares of the portfolio are those of arbitrage funds, which are counted as cash'], k);
      assert.deepEqual(slide.find((x) => x[2]?.startsWith(NAMES[k]))!.slice(4, 6), ['NA', 'NA'], `${k} on C-12`);
    }
  });
});

describe('CR-0076 (D530): a finding reads the shares of the IPS table, and names them', () => {
  test('one sector and one company above their limits: Observations and the Snapshot say what the table says, before the plan and after it', async () => {
    const d = await deckOf('banks'), now = nowOf('banks'), then = thenOf('banks');
    const [sector, share] = largest(now.sectors)[0]!, [first, second] = largest(now.companies);
    assert.deepEqual([sector, two(share), first![0], two(first![1]), second![0], two(second![1])], ['Bank', '49.83%', 'ICICI Bank Ltd.', '11.74%', 'HDFC Bank Ltd.', '10.57%']);
    const own = textOf(d, 'C-44').join('\n'), shot = textOf(d, 'C-07').join('\n');
    assert.match(own, /Bank exceeds the limit for one sector\. It is over the 35% of the shares held permitted by 14\.83%/);
    assert.match(shot, /49\.83%/);
    assert.match(shot, /of the shares held, one sector/);
    assert.match(shot, /Bank is over the 35% of the shares held allowed for one sector by 14\.83%\./);
    const after = two(then.sectors.get('Bank')!);
    assert.ok(then.sectors.get('Bank')! > share, 'the plan sells mid caps, so the bank shares weigh more');
    assert.match(shot, new RegExp(`(?:Raises|Brings) it to ${after.replace('.', '\\.')} of the shares held`));
  });
  test('the page\'s line under Insights and the workbook\'s CIO sheets say the same share, of the shares held', async () => {
    const w = nodeWiring({ ...NODE_BUILD, channel: 'release' } as typeof NODE_BUILD), store = storeOf(CASES.banks.book, w);
    store.dispatch({ type: 'ips-profile', profile: BALANCED });
    await store.exportWorkbook();
    const family = store.get().lookthrough.result!.scopes[0]!, line = equityInsight(equityVM(family, { unit: 'crore', holdingLabel: () => 'a fund' }), family.equity.sectorTop3.keys[0] ?? null)!;
    assert.match(line, /^Bank is the largest sector, at 49\.83% of the shares held, and the ten largest stocks are [\d.]+% of them\.$/);
    const cells = bookText(w.last.xlsx!.bytes).cells.map((c) => `${c.at}: ${String(c.v)}`), told = cells.filter((c) => /of the shares held/.test(c)).join('\n');
    for (const re of [/^Portfolio Observations!.*It is over the 35% of the shares held permitted by 14\.83%/m, /^Portfolio Observations!.*11\.74% of the shares held, above the limit of 10% for one stock/m,
      /^Economic Look-through!.*Bank is the largest sector, 49\.8% of the shares held, through two products\./m, /^Observations!.*the top 3 sectors \(Bank 49\.83%, .* of the shares held, /m]) assert.match(told, re);
    assert.deepEqual(cells.filter((c) => /[\d.]+% of the equity(?! (?:part|fund|sleeve))/.test(c)), []);
  });
});

describe('CR-0076 (D530): the Snapshot\'s cards on the sizes and on the largest sector (CR-0061)', () => {
  const cards = (d: BookDeck): string[] => slidesOf(d, 'C-07').flatMap((s) => s.shapes.filter((x) => /^C-07 card \d+$/.test(x.name)).map((x) => x.text.replace(/\s+/g, ' ').replace(/&amp;/g, '&')));
  test('a size outside its range: the largest sector has the card to itself, with its share of the shares held', async () => {
    const [sector, share] = largest(nowOf('midCaps').sectors)[0]!;
    assert.ok(share < 35, 'within the limit');
    assert.ok(cards(await deckOf('midCaps', 'RO')).includes(`${two(share)} of the shares held are in ${sector}, the largest sector: within the limit of 35% for one sector.`), cards(await deckOf('midCaps', 'RO')).join('\n'));
    // the same money without the arbitrage fund: the same share, of the equity, in the words of before
    const plain = await deckOfBook(without(besideMidCaps()), { channel: 'release', profile: BALANCED });
    assert.ok(cards(plain).includes(`${two(share)} of the equity is in ${sector}, the largest sector: within the limit of 35% for one sector.`), cards(plain).join('\n'));
  });
  test('every size inside its range: the card names the cash beside the sizes, and the largest sector is of the shares held', async () => {
    const d = await deckOf('most', 'RO'), [sector, share] = largest(nowOf('most').sectors)[0]!, card = cards(d).find((x) => /cap share of the equity/.test(x))!;
    const m = /^([\d.]+)% \/ ([\d.]+)% \/ ([\d.]+)% Large, mid and small cap share of the equity, beside ([\d.]+)% in cash of arbitrage funds\. The largest sector is (.+): ([\d.]+%) of the shares held, within the limit of 35% for one sector\.$/.exec(card);
    assert.ok(m, card);
    assert.deepEqual([m[5], m[6]], [sector, two(share)]);
    // the three sizes on the slide are those of the table: each share of the shares held, times what the cash leaves
    const left = 1 - Number(m[4]) / 100, s = nowOf('most');
    (['Large Cap', 'Mid Cap', 'Small Cap'] as const).forEach((k, i) => assert.ok(Math.abs(Number(m[i + 1]) - (s.caps.get(k) ?? 0) * left) < 0.0101, `${k}: ${m[i + 1]} on the slide`));
  });
});

describe('CR-0076 (D527): the strip "What the plan changes"', () => {
  const strip = (d: BookDeck): string[] => slidesOf(d, 'C-07').flatMap((s) => s.shapes.filter((x) => /^C-07 measure \d+$/.test(x.name)).map((x) => x.text.replace(/\s+/g, ' ')));
  test('shares sold into an arbitrage fund lower the large caps of the shares held; bonds sold into it leave them as they are', async () => {
    const large = (s: HandShares): string => two(s.caps.get('Large Cap')!);
    assert.deepEqual([large(nowOf('sellsShares')), large(thenOf('sellsShares')), large(thenOf('sellsBonds'))], ['61.01%', '52.14%', '61.01%'], 'the reviewer\'s figures');
    const sold = strip(await deckOf('sellsShares')), bonds = strip(await deckOf('sellsBonds'));
    assert.ok(sold.some((x) => /^Large caps, of the shares held 61\.01% \u2192 52\.14%$/.test(x)), sold.join('\n'));
    for (const x of bonds.filter((y) => /large cap/i.test(y))) assert.match(x, /^Large caps, of the shares held 61\.01% \u2192 61\.01%$/);
    assert.ok(![...sold, ...bonds].some((x) => /Large cap share/.test(x)));
  });
  test('no measure where a side holds no shares but those of arbitrage funds', async () => {
    for (const id of ['largeCaps', 'debt'] as const) assert.ok(!strip(await deckOf(id)).some((x) => /large cap/i.test(x)), id);
  });
});

describe('CR-0076: every book of the list as a whole', () => {
  /** The reviewer's plan leaves the large cap fund at the very share it moves, 12.50%, and the check of a figure's parts reads the first of two equal figures: this one moves less. */
  const less = (): Promise<BookDeck> => deckOfBook(CASES.sellsShares.book, { channel: 'release', profile: BALANCED, after: ticked, rebalance: move(LARGE, 4000, [[KOTAK, 10000]]) });
  for (const id of Object.keys(CASES) as Id[]) test(`${CASES[id].book.title} (${id}): every figure of the Snapshot and the Observations is a slide's, and no two slides disagree`, async () => {
    const d = await (id === 'sellsShares' ? less() : deckOf(id)), f = observationFaults(d);
    assert.deepEqual([f.bad, f.engine], [[], []]);
    assert.deepEqual(disagreements(deckFacts({ name: id, inv: d.inv, ofSlide: d.ofSlide })).filter((x) => x.kind === 'value').map((x) => x.text), []);
    // a share of a size, a sector or a company names the shares held; the other shares of "the equity" are of equity fund money
    const text = deckText(d).filter((x) => /^C-(?:07|12|44|46|48|50)\b/.test(x));
    assert.deepEqual(text.filter((x) => /[\d.]+% of the equity\b(?! (?:part|fund|sleeve))/.test(x)), []);
  });
  test('the same books without their arbitrage funds say it in the words of before', async () => {
    const book = without(besideBanks()), d = await deckOfBook(book, { channel: 'release', profile: BALANCED }), all = deckText(d);
    assert.deepEqual(all.filter((x) => /shares held(?! by| inside| in)|arbitrage/i.test(x)), []);
    assert.ok(all.some((x) => /over the 35% of the equity allowed for one sector by 14\.83%/.test(x)), 'the same share, of the equity');
  });
});

describe('CR-0076: whose cash it is, on the page after a plan', () => {
  test('one line under the heading Equity where the cash of an arbitrage fund is on either side; none where neither has it', async () => {
    const { RebalancingAfter } = await loadTsx('app/src/ui/components/rebalancing-after.tsx') as { RebalancingAfter: never };
    const line = (d: BookDeck): string | null => {
      const s = d.store.get();
      return render(h(RebalancingAfter, { vm: afterPlanScreenVM(s.afterPlan!, s.review, { thresholdPct: 0, selected: null }) } as never)).byId.get('rb-impact-cash') ?? null;
    };
    const CASH = 'Cash & Equivalents: the shares and cash of arbitrage funds, counted as cash.';
    assert.equal(line(await deckOf('sellsBonds')), CASH);
    const plain = await deckOfBook(without(besideBanks()), { channel: 'release', profile: BALANCED, rebalance: move(MID, 5000, [[BONDS, 10000]]) });
    assert.equal(line(plain), null);
  });
});
