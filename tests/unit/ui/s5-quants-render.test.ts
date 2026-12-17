// covers: E-132 DA-05 AC-20
// C-20a test 4: section 5's Portfolio quants block rendered in Node (tests/helpers/render-tsx.ts, the page's own compile),
// hook-free as PerformanceBucket: the group "group-portfolio-quants" with the scope label and the scope note; present, the
// tiles, the table and every sentence and reason line of the view-model, word for word and nothing else; absent, its one
// reason line (ticket check 24 amendment 8: the group is there in every state). D131, D134, D135: the Moderator's
// decisions under the owner's delegation of 10 Dec 2026 (he can overturn them). Invented names.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import * as TF from '../../helpers/two-families.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { buildQuantsVM, cellText, P1_REASON, P1_SCREEN_LINE, R_NO_RETURN, SCOPE_NOTE, type QuantsVM } from '../../../app/src/views/quants-vm.ts';
import { scopeOptions } from '../../../app/src/views/scope-options.ts';
import type { ReviewLookthrough } from '../../../app/src/model/lookthrough.ts';

const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's5-quants.tsx');
type Block = (p: { vm: QuantsVM }) => unknown;

const row = (name: string, asset: string, mv: number, o: Record<string, unknown> = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: 'Vela Client One', dist: 'Vela Adviser North', ...o } as never);
/* Alpha Liquid Direct with no Direct record 0.6 Cr (client One) and Alpha Liquid Regular 0.4 Cr (client Two): the family
   is present (1Y 6.90 p at 40%), client One is absent (no fund with a return) */
const BOOK = [
  row('Alpha Liquid Fund(G)-Direct Plan', 'Debt', 6e6, { amc: 'Vela South Mutual Fund', folio: 'L1', cat: 'Liquid Fund' }),
  row('Alpha Liquid Fund-Reg(G)', 'Debt', 4e6, { amc: 'Vela South Mutual Fund', folio: 'L2', cat: 'Liquid Fund', client: 'Vela Client Two' }),
];

function vms(): { fam: QuantsVM; one: QuantsVM } {
  const { w } = TF.familyWiring();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: TF.screenerPort().port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'quants.xlsx', bytes: baseWith(BOOK as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  const st = store.get();
  const lt = st.lookthrough.result as ReviewLookthrough | null;
  const options = scopeOptions(lt, st.irr.vm, st.review!.clients);
  const of = (label: string): QuantsVM => {
    const o = options.find((x) => x.label === label)!;
    return buildQuantsVM({ performance: st.performance, holdings: st.review!.holdings, lookthrough: lt, scopeKey: o.key, scopeLabel: o.label });
  };
  return { fam: of('Family'), one: of('Client: Vela Client One') };
}

describe('C-20a test 4: the Portfolio quants block on screen', () => {
  test('present: the group, its note, the tiles, the table and every sentence and reason line of the view-model, in order', async () => {
    const QuantsBlock = (await loadTsx(FILE))['QuantsBlock'] as Block;
    const { fam } = vms();
    assert.ok(fam.present);
    const r = render(QuantsBlock({ vm: fam }));
    assert.ok(r.byId.has('group-portfolio-quants'));
    assert.equal(r.byId.get('group-portfolio-quants-heading'), 'Portfolio quants');
    assert.ok(r.elements.includes('table.data quants') && r.elements.includes('ul.ledger'), r.elements.join(' '));
    const want = [
      `Family. ${SCOPE_NOTE}`,
      ...fam.tiles.flatMap((t) => [t.label, cellText(t.display)]),
      'Portfolio quants by category', ...fam.cols,
      ...fam.rows.flatMap((x) => [x.name, ...x.cells.map((c) => (c.text === '—' ? '— (' : cellText(c)))]),
      ...fam.sentences.map((s) => s.text),
      ...fam.reasons,
    ];
    let at = 0;
    for (const w of want) {
      const i = r.text.indexOf(w, at);
      assert.ok(i >= 0, `"${w}" after position ${at} in: ${r.text}`);
      at = i + w.length;
    }
    assert.ok(r.text.includes('Liquid Fund 2 100.00 6.90p'), r.text);
    assert.ok(!r.byId.has('quants-absent'));
  });

  test('absent: the same group, holding its one reason line and nothing else', async () => {
    const QuantsBlock = (await loadTsx(FILE))['QuantsBlock'] as Block;
    const { one } = vms();
    assert.ok(!one.present);
    const r = render(QuantsBlock({ vm: one }));
    assert.equal(r.byId.get('quants-absent'), `${R_NO_RETURN}.`);
    assert.equal(r.text, `Portfolio quants Client: Vela Client One. ${SCOPE_NOTE} ${R_NO_RETURN}.`);
    assert.ok(!r.elements.some((e) => e.startsWith('table')));
  });

  test('W-172 (D164 (3)(d)): P1 prints its screen line, not the Performance group\'s line again; the view-model keeps the picker\'s words', async () => {
    const QuantsBlock = (await loadTsx(FILE))['QuantsBlock'] as Block;
    const p1: QuantsVM = { present: false, scopeKey: 'family', scopeLabel: 'Family', reason: P1_REASON };
    const r = render(QuantsBlock({ vm: p1 }));
    assert.equal(r.byId.get('quants-absent'), `${P1_SCREEN_LINE}.`);
    assert.ok(!/performance tables \(section 5\)|could not be computed/.test(r.text), r.text);
  });
});
