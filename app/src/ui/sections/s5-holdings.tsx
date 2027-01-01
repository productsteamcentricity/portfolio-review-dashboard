// Section 5, Holdings and performance (BR-3.5; M3b, test build 1): the per-client holding tables (U-23) with column
// chips, rendered from views/holdings.ts, then the performance tables (U-41, s5-performance.tsx). With an accepted IRR
// file the subtotals' XIRR and BMXIRR come from it (KI-048), through the same hook as the workbook's client sheets.

import { useMemo, useState } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import type { HoldingsClientVM, HoldingsColumnId } from '../../views/holdings.ts';
import { buildHoldingsVM } from '../../views/holdings.ts';
import { Group } from '../components/group.tsx';
import { S5Performance } from './s5-performance.tsx';
import { S5MfAnalysis } from './s5-mf-analysis.tsx'; // W-181: MF Analysis, below Performance
import { CioReadingFor } from '../components/cio-reading.tsx'; // W-211: the supporting CIO pages
import { CioStage3For } from '../components/cio-stage3.tsx'; // W-232: Liquidity and cash flow, after the holdings
import { screenerAbsence } from '../../views/screener-slot.ts'; // M10 (W-45)
import { NotesFold } from '../components/notes-fold.tsx';
import { NOTE_MARK } from '../../views/note-mark.ts';

const LEVEL_CLASS: Readonly<Record<string, string>> = { asset: 'row-asset', product: 'row-product', item: 'row-item', grand: 'row-total' };

/** CR-0086: "XIRR by category", under the client's table. */
export function ByCategory({ c }: { c: HoldingsClientVM }) {
  const t = c.byCategory, { rows } = t;
  if (rows.length === 0) return null;
  return (
    <>
      <div class="table-scroll" tabIndex={0} role="region" aria-label={`${t.title}, ${c.title}`}>
        <table class="data holdings-by-category">
          <caption>{t.title}</caption>
          <thead><tr>{t.columns.map((h, i) => <th scope="col" key={h} class={i > 1 ? 'num' : undefined}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.asset}</td>
                <th scope="row">{r.category}{r.kinds.length ? <span class="marker">{NOTE_MARK}</span> : null}</th>
                {(['cmv', 'xirr', 'bmXirr'] as const).map((k) => <td key={k} class={r.cells[k].negative ? 'num neg' : 'num'}>{r.cells[k].text}{r.cells[k].marker ? <span class="marker">{NOTE_MARK}</span> : null}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <NotesFold n={t.notes.length}><ul class="plain-list notes">{t.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></NotesFold>
    </>
  );
}

export function S5Holdings({ store, state }: { store: Store; state: AppState }) {
  const review = state.review;
  const irrReturns = state.irr.returns;
  const vm = useMemo(() => (review ? buildHoldingsVM(review, { returns: irrReturns }) : null), [review, irrReturns]);
  const [hidden, setHidden] = useState<ReadonlySet<HoldingsColumnId>>(new Set());
  // M10 (W-45): Screener scores and ranks arrive in this section (sections.json); without a stored pack it says so.
  const absence = screenerAbsence(state.screener);
  const absenceLine = absence ? <p class="screener-absence" id="s5-screener-absence">{absence}</p> : null;
  if (!review || !vm) {
    return <>{absenceLine}<p class="muted">The holdings appear once a base file is accepted in section 1.</p></>;
  }
  const cols = vm.columns.filter((c) => !hidden.has(c.id));
  const toggle = (id: HoldingsColumnId): void => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setHidden(next);
  };
  return (
    <>
      {absenceLine}
      <Group id="group-holdings" title="Holdings" note={`${vm.clients.length} ${vm.clients.length === 1 ? 'client' : 'clients'}`}>
        <div class="chips" role="group" aria-label="Columns shown">
          {vm.columns.filter((c) => !c.locked).map((c) => (
            <button type="button" key={c.id} class={`chip-toggle${hidden.has(c.id) ? '' : ' on'}`} aria-pressed={hidden.has(c.id) ? 'false' : 'true'}
              onClick={() => toggle(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        {vm.empty ? <p class="muted">{vm.empty}</p> : null}
      </Group>
      {vm.clients.map((c) => (
        <Group key={c.key} id={`holdings-${c.key}`} title={c.title} note={c.caption}>
          <div class="table-scroll" tabIndex={0} role="region" aria-label={`Holdings of ${c.title}`}>
            <table class="data holdings">
              <caption>Holdings of {c.title}</caption>
              <thead><tr>{cols.map((col) => <th scope="col" key={col.id} class={col.numeric ? 'num' : undefined}>{col.label}</th>)}</tr></thead>
              <tbody>
                {c.rows.map((r, i) => (
                  <tr key={`${i}-${r.name}`} class={LEVEL_CLASS[r.level]}>
                    {cols.map((col) => {
                      if (col.id === 'name') return <th scope="row" key={col.id}>{r.name}{r.markers.length ? <span class="marker">{NOTE_MARK}</span> : null}</th>;
                      if (col.id === 'purchaseDate') return <td key={col.id}>{r.purchaseDate}</td>;
                      if (col.id === 'distributor') return <td key={col.id}>{r.distributor}</td>;
                      const d = r.cells[col.id];
                      return <td key={col.id} class={d.negative ? 'num neg' : 'num'}>{d.text}{d.marker ? <span class="marker">{NOTE_MARK}</span> : null}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <NotesFold n={c.notes.length}><ul class="plain-list notes">{c.notes.map((n, ni) => <li key={`n${ni}`}>{n}</li>)}</ul></NotesFold>
          <ByCategory c={c} />
        </Group>
      ))}
      <CioStage3For store={store} state={state} page="liquidity" picker /> {/* W-232: Liquidity and cash flow, after the holdings */}
      <S5Performance store={store} state={state} /> {/* W-180: the shared plan switch */}
      <CioReadingFor store={store} state={state} page="quality" picker /> {/* W-211 (D257): Fund quality and risk, with MF Analysis */}
      <S5MfAnalysis state={state} />
    </>
  );
}
