// covers: U-35
// CR-0073: the rebalancing plan as a file (views/plan-file.ts): what is written of it, what is read back, how its rows find their
// holdings in another review, what is left out and how that is said. Pure, by hand; the round trip through the real store, the deck and
// the workbook is tests/integration/plan-file-round-trip.test.ts, the buttons are tests/browser/plan-file.cdp.mjs. Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h as el } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../../app/src/model/ids.ts';
import type { ScenarioPlan, ScenarioRow } from '../../../app/src/model/scenario.ts';
import { present } from '../../../app/src/engine/value.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import type { FundListEntry } from '../../../app/src/views/worksheet-fund-list.ts';
import {
  joinPlan, PF, PLAN_FILE_KIND, planFileAsks, planFileName, planFileQuestion, planFileText, planLoadedSaid, planNotLoaded, planSavedSaid, readPlanFile,
  type PlanFile, type PlanLoad, type PlanReview,
} from '../../../app/src/views/plan-file.ts';

const SRC = 'a'.repeat(64) as SourceFileId;
const P = { sources: [SRC], method: 'test' };
const A = 'cl_a' as ClientId, B = 'cl_b' as ClientId;
const AS_ON = ymdToDay(2026, 9, 30)!;
function mk(id: string, name: string, client: ClientId, o: { distributor?: string; key?: string; label?: string } = {}): Holding {
  return {
    id: id as HoldingId, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: o.label ?? `Sample Client ${client === A ? 'Alpha' : 'Beta'}`, clientId: client,
    distributorLabel: o.distributor ?? 'North', distributorId: 'di_north' as Holding['distributorId'], accountId: `ac_${client}` as Holding['accountId'],
    productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: 'Sample Category', assetLabel: 'Equity', assetClass: 'Equity', amcLabel: 'Sample AMC',
    liquidity: 'T+3', folios: ['F-7788'], folioIds: [], purchaseDate: present(20000, 'date', P), units: present(100, 'units', P), invested: present(1, 'cr', P), cmv: present(1, 'cr', P),
    fileGain: present(0, 'cr', P), xirr: present(10, 'pct', P), bmXirr: present(9, 'pct', P), holdingDays: present(400, 'days', P), mergeGaps: [], inclusion: { status: 'included' },
  };
}
const listed = (key: string, held: HoldingId[] = []): FundListEntry => ({
  choice: { kind: 'listed', list: 'MF_PERF', key, name: key, productClass: 'MF', assetClass: 'Debt', product: 'Mutual Funds', category: 'Gilt Fund' },
  held: held.length > 0, heldHoldingIds: held, heldBy: [], notClassified: null,
});

// Alpha Fund with both clients, Bravo Fund with A at two distributors, Charlie Fund with B. Rows 2 and 4 are of one of Bravo's two holdings each.
const HELD = [mk('h1', 'Alpha Fund', A), mk('h2', 'Alpha Fund', B), mk('h3', 'Bravo Fund', A), mk('h4', 'Bravo Fund', A, { distributor: 'South' }), mk('h5', 'Charlie Fund', B)];
const CLIENTS = [{ id: A, label: 'Sample Client Alpha', displayLabel: 'The analyst\'s own name' }, { id: B, label: 'Sample Client Beta', displayLabel: null }];
const REVIEW: PlanReview = { holdings: HELD, clients: CLIENTS, asOn: AS_ON };
const LIST = [listed('Echo Gilt Fund(G)'), listed('Charlie Fund(G)', ['h5' as HoldingId])];
const ids = (...x: string[]): HoldingId[] => x as HoldingId[];
const PLAN: ScenarioPlan = {
  keepUnallocatedAsCash: true,
  rows: [
    {
      id: 'row:1', action: 'Exit', holdingIds: ids('h1', 'h2'), client: 'combined', rationale: 'Consolidate: "one fund", not two.', when: 'march',
      destinations: [
        { fund: { kind: 'held', holdingIds: ids('h5') }, share: { basis: 'pct', bp: 3333 } },
        { fund: LIST[0]!.choice, share: { basis: 'amount', paise: 1_234_567_891 } },
        { fund: { kind: 'typed', name: 'Typed Fund' }, share: { basis: 'pct', bp: 1 } },
      ],
    },
    { id: 'row:4', action: 'Partial Rebalance', holdingIds: ids('h4'), client: A, redeem: { basis: 'pct', bp: 2505 }, destinations: [], rationale: '' },
    { id: 'row:5', action: 'Top-Up', holdingIds: ids('h5'), client: B, add: { basis: 'amount', paise: 7 }, rationale: 'Known to ABCDE1234F' },
    { id: 'row:6', action: 'Retain', holdingIds: ids('h3'), client: A, rationale: 'Hold.' },
    { id: 'row:9', action: 'New Addition', fund: LIST[0]!.choice, client: A, add: { basis: 'pct', bp: 500 }, rationale: '' },
  ] as ScenarioRow[],
};
const META = { app: '0123456789abcdef', saved: '2026-12-30T08:00:00.000Z', profile: 'Growth' };
const TEXT = planFileText(PLAN, REVIEW, META);
const fileOf = (text: string): PlanFile => { const f = readPlanFile(text); assert.ok(!('refused' in f), JSON.stringify(f)); return f; };
/** The file with something changed in it, as a person with an editor would. */
const edited = (change: (x: any) => void): PlanFile => { const x = JSON.parse(TEXT); change(x); return fileOf(JSON.stringify(x)); };
const bare = (rows: readonly ScenarioRow[]): object[] => rows.map(({ id: _id, ...rest }) => rest);

describe('the file: what was typed, in words a person reads', () => {
  test('by hand: the head, and each kind of row', () => {
    const x = JSON.parse(TEXT) as Record<string, unknown> & { rows: Record<string, unknown>[] };
    assert.deepEqual(
      [x['file'], x['format'], x['version of the page'], x['saved'], x['portfolio as on'], x['risk profile'], x['unallocated balance kept as cash'], x.rows.length],
      [PLAN_FILE_KIND, 1, '0123456789abcdef', '2026-12-30T08:00:00.000Z', '2026-09-30', 'Growth', true, 5],
    );
    const named = (client: string, fund: string, distributor = 'North') => ({ client: `Sample Client ${client}`, fund, product: 'Mutual Funds', distributor });
    assert.deepEqual(x.rows, [
      {
        row: 1, action: 'Exit', 'all clients': true, holdings: [named('Alpha', 'Alpha Fund'), named('Beta', 'Alpha Fund')],
        'proposed funds': [
          { fund: 'Charlie Fund', 'held already as': [named('Beta', 'Charlie Fund')], percent: 33.33 },
          { fund: 'Echo Gilt Fund(G)', 'key in the fund lists': 'Echo Gilt Fund(G)', 'amount in rupees': 12_345_678.91 },
          { fund: 'Typed Fund', 'name typed by hand': true, percent: 0.01 },
        ],
        'when to sell': 'In March, once long term', rationale: 'Consolidate: "one fund", not two.',
      },
      { row: 2, action: 'Partial Rebalance', 'all clients': false, holdings: [named('Alpha', 'Bravo Fund', 'South')], 'only these of its holdings': true, percent: 25.05, 'proposed funds': [], 'when to sell': 'As soon as long term', rationale: '' },
      { row: 3, action: 'Top-Up', 'all clients': false, holdings: [named('Beta', 'Charlie Fund')], 'amount in rupees': 0.07, rationale: 'Known to [PAN removed]' },
      { row: 4, action: 'Retain', 'all clients': false, holdings: [named('Alpha', 'Bravo Fund')], 'only these of its holdings': true, rationale: 'Hold.' },
      { row: 5, action: 'New Addition', client: 'Sample Client Alpha', fund: 'Echo Gilt Fund(G)', 'key in the fund lists': 'Echo Gilt Fund(G)', percent: 5, rationale: '' },
    ]);
  });
  test('no PAN, no folio, no id of the review, no name the analyst gave a client, and nothing worked from the figures', () => {
    for (const not of ['ABCDE1234F', 'F-7788', 'h1', 'cl_a', 'row:', 'own name', 'units', '"paise"', '"bp"']) assert.ok(!TEXT.replace('Money and units are worked again', '').includes(not), not);
  });
  test('the file\'s name has the portfolio\'s date and no client', () => {
    assert.deepEqual([planFileName(AS_ON), planFileName(null)], ['Rebalancing-Plan_2026-09-30.json', 'Rebalancing-Plan.json']);
  });
});

describe('the file read again', () => {
  test('on the same review: the very rows, their figures as typed, the cash tick and the profile', () => {
    const load = joinPlan(fileOf(TEXT), REVIEW, LIST);
    const rows = bare(PLAN.rows);
    (rows[2] as { rationale: string }).rationale = 'Known to [PAN removed]';
    assert.deepEqual(load, { rows, cash: true, profile: 'Growth', total: 5, left: [], notes: [] });
  });
  test('every amount to the paisa and every percentage to two decimals comes back as it was', () => {
    const amounts = [0, 1, 99, 100, 101, 33_333_333, 999_999_999_999, 1_000_000_000_001, 99_999_999_999_999].flatMap((p) => [p, p * 7 + 3]);
    const plan = { keepUnallocatedAsCash: false, rows: [...amounts.map((paise) => ({ basis: 'amount', paise })), ...Array.from({ length: 10_001 }, (_, bp) => ({ basis: 'pct', bp }))]
      .map((add, i) => ({ id: `row:${i}`, action: 'Top-Up', holdingIds: ids('h5'), client: B, add, rationale: '' })) } as unknown as ScenarioPlan;
    assert.deepEqual(joinPlan(fileOf(planFileText(plan, REVIEW, META)), REVIEW, LIST).rows, bare(plan.rows));
  });
  test('on another reading of the same family (other ids, another order, a name in other letters): joined by the names, never by place', () => {
    const swap = new Map([['h1', 'n5'], ['h2', 'n4'], ['h3', 'n3'], ['h4', 'n2'], ['h5', 'n1']]);
    const again = HELD.map((x) => ({ ...x, id: swap.get(x.id) as HoldingId, clientId: `${x.clientId}_2` as ClientId, clientLabel: x.clientLabel!.toUpperCase().replace(' ', '  ') })).reverse();
    const clients = CLIENTS.map((c) => ({ ...c, id: `${c.id}_2` as ClientId, label: c.label.toUpperCase() })).reverse();
    const load = joinPlan(fileOf(TEXT), { holdings: again, clients, asOn: AS_ON }, [LIST[0]!, listed('Charlie Fund(G)', ids('n1'))]);
    assert.deepEqual(load.left, []);
    assert.deepEqual(load.rows.map((r) => [r.action, 'holdingIds' in r ? r.holdingIds : null, r.client]), [
      ['Exit', ['n5', 'n4'], 'combined'], ['Partial Rebalance', ['n2'], 'cl_a_2'], ['Top-Up', ['n1'], 'cl_b_2'], ['Retain', ['n3'], 'cl_a_2'], ['New Addition', null, 'cl_a_2'],
    ]);
    assert.deepEqual((load.rows[0] as { destinations: { fund: object }[] }).destinations[0]!.fund, { kind: 'held', holdingIds: ['n1'] });
  });
  test('two names that differ in their letters only: each the exact one, and none where neither is', () => {
    const review = { ...REVIEW, holdings: [...HELD, { ...HELD[4]!, id: 'h6' as HoldingId, instrumentName: 'CHARLIE FUND' }] };
    const plan = { keepUnallocatedAsCash: false, rows: [{ id: 'row:1', action: 'Retain', holdingIds: ids('h6', 'h5'), client: B, rationale: '' }] } as unknown as ScenarioPlan;
    const text = planFileText(plan, review, META);
    assert.deepEqual(joinPlan(fileOf(text), review, LIST).rows, bare(plan.rows));
    const load = joinPlan(fileOf(text.replace('CHARLIE FUND', 'charlie FUND')), review, LIST);
    assert.deepEqual([load.rows, load.left], [[], ['Row 1, Retain, charlie FUND: more than one holding of this review has these names.']]);
  });
  test('a proposed fund that another client holds by now: his money reaches his own holding of it', () => {
    const load = joinPlan(fileOf(TEXT), { ...REVIEW, holdings: [...HELD, mk('h6', 'Charlie Fund', A)] }, LIST);
    assert.deepEqual((load.rows[0] as { destinations: { fund: object }[] }).destinations[0]!.fund, { kind: 'held', holdingIds: ['h5', 'h6'] });
  });
  test('a fund as this page\'s lists give it: another class than when it was saved; a name typed by hand that they hold by now', () => {
    const now = { ...LIST[0]!, choice: { ...LIST[0]!.choice, assetClass: null, category: 'Another Category' } } as FundListEntry, new1 = listed('Typed Fund');
    const funds = (list: FundListEntry[]): object[] => (joinPlan(fileOf(TEXT), REVIEW, list).rows[0] as { destinations: { fund: object }[] }).destinations.slice(1).map((d) => d.fund);
    assert.deepEqual(funds([now, new1]), [now.choice, new1.choice]);
    assert.deepEqual(funds([now, listed('Typed Fund(G)')]), [now.choice, { kind: 'typed', name: 'Typed Fund' }], 'never by a similar name');
  });
});

describe('what cannot be joined is left out, row by row, never guessed', () => {
  test('a holding, a client and a fund of the lists that are gone', () => {
    const gone = joinPlan(fileOf(TEXT), { holdings: HELD.filter((x) => x.id !== 'h2' && x.id !== 'h5'), clients: [CLIENTS[1]!], asOn: ymdToDay(2026, 10, 31)! }, []);
    assert.deepEqual(gone.rows.map((r) => r.action), ['Partial Rebalance', 'Retain']);
    assert.deepEqual([gone.total, gone.left], [5, [
      'Row 1, Exit, Alpha Fund: Sample Client Beta does not hold it in this review.',
      'Row 3, Top-Up, Charlie Fund: Sample Client Beta does not hold it in this review.',
      'Row 5, New Addition, Echo Gilt Fund(G): Sample Client Alpha is not a client of this review.',
    ]]);
    assert.deepEqual(gone.notes, ['The plan was saved with the portfolio as on 30 Sep 2026; this review is as on 31 Oct 2026. Its figures are taken as typed.']);
  });
  test('proposed funds that are gone: the row is loaded without them, and says so', () => {
    const load = joinPlan(edited((x) => { x.rows[0]['proposed funds'][0]['held already as'][0].fund = 'Delta Fund'; x.rows[0]['proposed funds'][0].fund = 'Delta Fund'; }), REVIEW, []);
    assert.deepEqual((load.rows[0] as { destinations: object[] }).destinations, [{ fund: { kind: 'typed', name: 'Typed Fund' }, share: { basis: 'pct', bp: 1 } }]);
    assert.deepEqual(load.left, [
      'Row 1, Exit, Alpha Fund: the row is loaded without a proposed fund: Delta Fund is no longer held in this review.',
      'Row 1, Exit, Alpha Fund: the row is loaded without a proposed fund: Echo Gilt Fund(G) is not in the fund lists of this page.',
      'Row 5, New Addition, Echo Gilt Fund(G): Echo Gilt Fund(G) is not in the fund lists of this page.',
    ]);
  });
  test('a fund that has another holding by now, another client\'s or the same one\'s: the row says nothing of it', () => {
    const third = joinPlan(fileOf(TEXT), { ...REVIEW, holdings: [...HELD, mk('h6', 'Alpha Fund', 'cl_c' as ClientId, { label: 'Sample Client Gamma' }), mk('h7', 'Charlie Fund', B, { distributor: 'South' })] }, LIST);
    assert.deepEqual(third.rows.map((r) => r.action), ['Partial Rebalance', 'Retain', 'New Addition']);
    assert.deepEqual(third.left, [
      'Row 1, Exit, Alpha Fund: Sample Client Gamma has a holding of it in this review that the saved row does not name.',
      'Row 3, Top-Up, Charlie Fund: Sample Client Beta has a holding of it in this review that the saved row does not name.',
    ]);
  });
  test('a row whose holding was gone already when the plan was saved', () => {
    const plan = { keepUnallocatedAsCash: false, rows: [{ id: 'row:1', action: 'Retain', holdingIds: ids('h3', 'gone'), client: A, rationale: '' }] } as unknown as ScenarioPlan;
    assert.deepEqual(joinPlan(fileOf(planFileText(plan, REVIEW, META)), REVIEW, LIST).left, ['Row 1, Retain, Bravo Fund: the review it was saved from no longer had one of its holdings.']);
  });
  test('a holding left out of the review is in no plan (D116)', () => {
    const load = joinPlan(fileOf(TEXT), { ...REVIEW, holdings: HELD.map((x) => (x.id === 'h3' ? { ...x, inclusion: { status: 'excluded', reason: 'zero-value' } } as unknown as Holding : x)) }, LIST);
    assert.deepEqual(load.left, ['Row 4, Retain, Bravo Fund: Sample Client Alpha does not hold it in this review.']);
  });
  test('a figure or a row that cannot be read', () => {
    const load = joinPlan(edited((x) => {
      x.rows[0]['proposed funds'][1]['amount in rupees'] = 1.005; // no whole paisa
      x.rows[0]['when to sell'] = 'On a Monday';
      x.rows[1].percent = '25';
      x.rows[2].percent = 10; // an amount and a percentage: which was typed?
      x.rows[3].action = 'Hold';
      x.rows[4] = 7;
    }), REVIEW, LIST);
    assert.deepEqual([load.rows.length, load.left], [1, [
      'Row 1, Exit, Alpha Fund: the row is loaded without a proposed fund: the share of Echo Gilt Fund(G) cannot be read.',
      'Row 1, Exit, Alpha Fund: the row is loaded without its "When to sell": On a Monday is no choice of this page.',
      'Row 2, Partial Rebalance, Bravo Fund: its amount or percentage cannot be read.',
      'Row 3, Top-Up, Charlie Fund: its amount or percentage cannot be read.',
      'Row 4, Hold, not named: the row cannot be read.',
      'Row 5, not named, not named: the row cannot be read.',
    ]]);
  });
  test('a risk profile this page does not have: said, and the one on the screen stays', () => {
    const load = joinPlan(edited((x) => { x['risk profile'] = 'Daring'; }), REVIEW, LIST);
    assert.deepEqual([load.profile, load.rows.length, load.left], [null, 5, ['The risk profile Daring is not one of this page.']]);
    assert.equal(planFileAsks(load, { rows: 0, profile: 'Growth' }), false);
  });
  test('another family: nothing is loaded, and every row is named', () => {
    const other = HELD.map((x) => ({ ...x, clientLabel: 'Sample Client Gamma' }));
    const load = joinPlan(fileOf(TEXT), { holdings: other, clients: [{ id: A, label: 'Sample Client Gamma', displayLabel: null }], asOn: AS_ON }, LIST);
    assert.deepEqual([load.rows, load.left.length], [[], 5]);
  });
  test('what is no plan is refused in one sentence', () => {
    for (const t of ['', 'PK\u0003\u0004', '[]', 'null', '7', '{"rows":[]}', JSON.stringify({ file: PLAN_FILE_KIND })]) assert.deepEqual(readPlanFile(t), { refused: PF.noPlan }, t);
    const x = JSON.parse(TEXT);
    assert.deepEqual([readPlanFile(JSON.stringify({ ...x, format: 2 })), readPlanFile(JSON.stringify({ ...x, rows: [] }))], [{ refused: PF.otherVersion }, { refused: PF.empty }]);
    assert.ok(!('refused' in readPlanFile(`\ufeff${TEXT}`)), 'a byte order mark an editor put before it');
  });
});

describe('what section 6 says', () => {
  const load = (rows: number, total: number, o: Partial<PlanLoad> = {}): PlanLoad => ({ rows: Array(rows).fill({}) as never, cash: false, profile: null, total, left: [], notes: [], ...o });
  test('the question: only where something on the screen would go', () => {
    const none = { rows: 0, profile: null }, three = { rows: 3, profile: 'Balanced' };
    assert.deepEqual([[load(5, 5, { profile: 'Growth' }), none], [load(5, 5), { rows: 0, profile: 'Growth' }], [load(5, 5, { profile: 'Growth' }), { rows: 0, profile: 'Balanced' }], [load(5, 5), three]]
      .map(([l, now]) => planFileAsks(l as PlanLoad, now as typeof three)), [false, false, true, true]);
    assert.equal(planFileQuestion(load(5, 5, { profile: 'Balanced' }), three), 'Replace the plan on the screen (3 rows) with the saved one (5 rows)?');
    assert.equal(planFileQuestion(load(4, 5, { profile: 'Growth', left: ['Row 2.'], notes: ['A note.'] }), { ...three, rows: 1 }),
      'A note. Replace the plan on the screen (1 row) with the saved one (4 of its 5 rows)? The risk profile changes from Balanced to Growth. Left out:');
    assert.equal(planFileQuestion(load(1, 1, { profile: 'Growth' }), { rows: 0, profile: 'Balanced' }), 'Load the saved plan (1 row)? The risk profile changes from Balanced to Growth.');
  });
  test('after it: how many rows, and a line for each thing left out', () => {
    assert.deepEqual(planLoadedSaid(load(5, 5, { notes: ['A note.'] })), { file: null, said: 'The saved plan is loaded: 5 rows. A note.', bad: false, lines: [] });
    assert.deepEqual(planLoadedSaid(load(4, 5, { left: ['Row 2.'] })), { file: null, said: 'The saved plan is loaded: 4 of 5 rows. Left out:', bad: false, lines: ['Row 2.'] });
    assert.deepEqual(planLoadedSaid(load(1, 1, { left: ['Row 1: without a fund.'] })).said, 'The saved plan is loaded: 1 row. Left out:');
    assert.deepEqual(planNotLoaded(PF.none, ['Row 1.']), { file: null, said: PF.none, bad: true, lines: ['Row 1.'] });
    assert.equal(planSavedSaid('A.json', 1).said, 'The plan (1 row) went to this browser\'s downloads as A.json.');
  });
  test('the buttons: named, "Save plan" only with a plan, the question with its two answers', async () => {
    const mod = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'plan-file-bar.tsx'));
    const fns = { onSavePlan() {}, onPlanFile() {}, onReplacePlan() {}, onKeepPlan() {} };
    /** The bar as drawn: its texts by id, and the props of every element. */
    const draw = (vm: object): { text: Map<string, string>; props: Record<string, unknown>[] } => {
      const node = el(mod['PlanFileBar'] as never, { vm: { canSave: true, ask: null, said: null, bad: false, lines: [], ...vm }, fns } as never), props: Record<string, unknown>[] = [];
      const walk = (n: unknown): void => {
        if (Array.isArray(n)) return n.forEach(walk);
        const v = n as { type?: unknown; props?: Record<string, unknown> } | null;
        if (!v?.props) return;
        if (typeof v.type === 'function') return walk((v.type as (p: unknown) => unknown)(v.props));
        props.push(v.props);
        walk(v.props['children']);
      };
      walk(node);
      return { text: render(node).byId, props };
    };
    const by = (d: { props: Record<string, unknown>[] }, id: string): Record<string, unknown> => d.props.find((p) => p['id'] === id)!;
    const quiet = draw({ canSave: false });
    assert.deepEqual([quiet.props[0]!['role'], quiet.props[0]!['aria-label']], ['group', PF.group]);
    assert.deepEqual(['ws-save-plan', 'ws-load-plan'].map((id) => [quiet.text.get(id), by(quiet, id)['disabled'], by(quiet, id)['aria-describedby']]), [[PF.save, true, 'ws-file-help'], [PF.load, undefined, 'ws-file-help']]);
    assert.deepEqual([by(quiet, 'ws-plan-file')['type'], by(quiet, 'ws-plan-file')['hidden'], quiet.text.get('ws-file-help')], ['file', true, PF.help]);
    assert.ok(!['ws-file-said', 'ws-file-ask', 'ws-file-lines', 'ws-file-replace', 'ws-file-keep'].some((id) => quiet.text.has(id)));
    const asked = draw({ ask: 'Replace?', lines: ['Row 2.'] });
    assert.equal(by(asked, 'ws-save-plan')['disabled'], false);
    assert.deepEqual(['ws-file-ask', 'ws-file-lines', 'ws-file-replace', 'ws-file-keep'].map((id) => asked.text.get(id)), ['Replace?', 'Row 2.', PF.replace, PF.keep]);
    assert.ok(asked.props.some((p) => p['role'] === 'group' && p['aria-labelledby'] === 'ws-file-ask'), 'the two answers are named by the question');
    const refused = draw({ said: PF.noPlan, bad: true });
    assert.deepEqual([refused.text.get('ws-file-said'), by(refused, 'ws-file-said')['class'], by(refused, 'ws-file-status')['role']], [PF.noPlan, 'field-error', 'status']);
  });
});
