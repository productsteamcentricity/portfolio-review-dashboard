// Section 5, Portfolio quants (C-20a; parity row E-132): for the scope picked at the top of section 3 or 4, the number of
// funds, the weighted 3Y and 5Y returns of current holdings, one row per category and the sentences that make each figure
// true, all from views/quants-vm.ts (D131, D134, D135: the Moderator's decisions under the owner's delegation of 10 Dec
// 2026, he can overturn them). When the block is absent its one reason line is shown, so the group is always there
// (ticket check 24 amendment 8).

import { useMemo } from 'preact/hooks';
import type { AppState } from '../store.ts';
import { buildQuantsVM, P1_REASON, P1_SCREEN_LINE, SCOPE_NOTE, type QuantsVM } from '../../views/quants-vm.ts';
import { scopeOptions } from '../../views/scope-options.ts';
import { STATUS_PHRASE } from '../../views/format.ts';
import { MISSING_MARKER } from '../../config/formats.ts';
import { Group } from '../components/group.tsx';
import { NotesFold } from '../components/notes-fold.tsx';
import { NOTE_MARK } from '../../views/note-mark.ts';

export function S5Quants({ state }: { state: AppState }) {
  const review = state.review;
  const lt = state.lookthrough.result;
  const returns = state.irr.vm;
  const vm = useMemo(() => {
    if (review === null) return null;
    const options = scopeOptions(lt, returns, review.clients);
    const picked = options.find((o) => o.key === state.scopeKey) ?? options[0] ?? null;
    const scopeKey = picked?.key ?? 'family';
    return buildQuantsVM({ performance: state.performance, holdings: review.holdings, lookthrough: lt, scopeKey, scopeLabel: picked?.label ?? 'Family' });
  }, [review, lt, returns, state.performance, state.scopeKey]);
  return vm === null ? null : <QuantsBlock vm={vm} />;
}

/** The block itself. Hook-free, so a test renders it (as PerformanceBucket). */
export function QuantsBlock({ vm }: { vm: QuantsVM }) {
  return (
    <Group id="group-portfolio-quants" title="Portfolio quants" note={`${vm.scopeLabel}. ${SCOPE_NOTE}`}>
      {/* D164 (3)(d): P1 does not repeat the Performance group's own line above */}
      {!vm.present ? <p class="muted" id="quants-absent">{`${vm.reason === P1_REASON ? P1_SCREEN_LINE : vm.reason}.`}</p> : (
        <>
          <ul class="ledger" aria-label="Portfolio quants figures">
            {vm.tiles.map((k) => (
              <li class="ledger-cell" key={k.id}>
                <span class="ledger-label">{k.label}</span>
                <span class={k.display.negative ? 'ledger-value neg' : 'ledger-value'}>
                  {k.display.text}{k.display.marker ? <span class="marker">{NOTE_MARK}</span> : null}
                </span>
              </li>
            ))}
          </ul>
          <div class="table-scroll" tabIndex={0} role="region" aria-label="Portfolio quants by category">
            <table class="data quants">
              <caption>Portfolio quants by category</caption>
              <thead><tr>{vm.cols.map((c, i) => <th scope="col" key={c} class={i === 0 ? undefined : 'num'}>{c}</th>)}</tr></thead>
              <tbody>
                {/* two categories can print alike once cleaned, so the key is the position */}
                {vm.rows.map((r, ri) => (
                  <tr key={`q${ri}`} class={r.kind === 'total' ? 'row-total' : 'row-item'}>
                    <th scope="row">{r.name}</th>
                    {r.cells.map((d, i) => (
                      <td key={vm.cols[i + 1]} class={d.negative ? 'num neg' : 'num'}>
                        {d.text}{d.marker ? <span class="marker">{NOTE_MARK}</span> : null}
                        {d.text === MISSING_MARKER && d.footnoteStatus ? <span class="sr-only"> ({STATUS_PHRASE[d.footnoteStatus]})</span> : null}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <NotesFold n={vm.sentences.length}><ul class="plain-list notes">{vm.sentences.map((s) => <li key={s.id} data-sentence={s.id}>{s.text}</li>)}</ul></NotesFold>
          <NotesFold n={vm.reasons.length} label="What is left out, and why"><ul class="plain-list notes quants-reasons">{vm.reasons.map((n, ni) => <li key={`r${ni}`}>{n}</li>)}</ul></NotesFold>
        </>
      )}
    </Group>
  );
}
