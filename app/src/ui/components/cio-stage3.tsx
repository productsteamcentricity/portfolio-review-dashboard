// W-232 (CR-0020 stage 3): the "CIO reading" block of a stage-3 page, in the section each concerns: Discussion points in
// section 3 after Portfolio Observations, Economic look-through in section 4 with the equity look-through, Liquidity and cash
// flow in section 5 after the holdings, Data and methodology at the end of the annexure (section 9). Stage 2's block
// (cio-reading.tsx), part for part: the page's sentences under their headings, each as a page-1 item (its tick "in the deck",
// "Show evidence" where the page data carries evidence, "Edit"); page 14's points as a numbered list of such items; then the
// page's display first (its chart or its table) and its other tables, each with at most seven columns on screen and the rest
// under "More columns", a reason code in a cell with its reason listed under the table. Every string and number is the
// view-model's (views/cio-stage3-vm.ts): no arithmetic here.

import type { S3PageVM } from '../../views/cio-stage3-vm.ts';
import { cioStage3PageVM, S3_POINTS_HEADING } from '../../views/cio-stage3-vm.ts';
import { S2_BLOCK_WORD } from '../../views/cio-stage2-vm.ts';
import type { Stage3PageId } from '../../insights/pages-stage3.ts';
import { cioEditOf } from '../../views/cio-pages-vm.ts';
import { scopeOptions } from '../../views/scope-options.ts';
import { cioStage3OfState, cioStateOf, type AppState, type Store } from '../store.ts';
import { CioItem, type CioFns } from './cio-page1.tsx';
import { S2Chart, S2Table } from './cio-reading.tsx';
import { Group } from './group.tsx';

/** The block of one stage-3 page. */
export function CioStage3Block({ vm, scopeLabel, fns, open = {} }: { vm: S3PageVM; scopeLabel: string; fns: CioFns; open?: Readonly<Record<string, true>> }) {
  return (
    <Group id={`group-cio-${vm.id}`} title={`${S2_BLOCK_WORD}: ${vm.title}`} note={scopeLabel}>
      <p class="field-help cio-purpose" id={`cio-${vm.id}-purpose`}>{vm.purpose}</p>
      {vm.sections.map((s) => {
        const List = s.kind === 'attention' ? 'ol' : 'ul';
        return (
          <section key={s.kind} class="cio-part" id={`cio-${vm.id}-part-${s.kind}`} aria-labelledby={`cio-${vm.id}-part-${s.kind}-h`}>
            <h4 id={`cio-${vm.id}-part-${s.kind}-h`}>{s.heading}</h4>
            <List class={`cio-items cio-items-${s.kind}`}>
              {s.items.map((it, i) => <CioItem key={`${i}:${it.key}`} item={it} n={`${vm.id}-${s.kind}-${i + 1}`} numbered={s.kind === 'attention'} fns={fns} shown={open[it.key] === true} evidence={it.hasEvidence} />)}
            </List>
          </section>
        );
      })}
      {vm.parts.map((d) => {
        if (d.kind === 'list') {
          return (
            <section key="points" class="cio-part" id={`cio-${vm.id}-part-points`} aria-labelledby={`cio-${vm.id}-part-points-h`}>
              <h4 id={`cio-${vm.id}-part-points-h`}>{S3_POINTS_HEADING}</h4>
              <ol class="cio-items cio-items-point">
                {vm.points.map((it) => <CioItem key={it.key} item={it} n={`${vm.id}-point-${it.n}`} numbered fns={fns} shown={open[it.key] === true} evidence={it.hasEvidence} />)}
              </ol>
            </section>
          );
        }
        if (d.kind === 'chart') { const c = vm.charts.find((x) => x.id === d.id); return c ? <S2Chart key={`c:${c.id}`} c={c} page={vm.id} /> : null; }
        const t = vm.tables.find((x) => x.id === d.id);
        return t ? <S2Table key={`t:${t.id}`} t={t} page={vm.id} /> : null;
      })}
    </Group>
  );
}

/** The block as a section draws it, from the store: the stage-3 run of the state's scope, the analyst's edits and ticks, and
 * (where the section has no scope picker of its own, `picker`) a scope choice that is the page's one scope switch. */
export function CioStage3For({ store, state, page, picker = false }: { store: Store; state: AppState; page: Stage3PageId; picker?: boolean }) {
  const review = state.review;
  if (!review) return null;
  const s3 = cioStage3OfState(state);
  if (!s3) return null;
  // W-238 (F10): the fault behind the note, under it (the Audit Log sheet's detail carries it too)
  if ('why' in s3) return (
    <>
      <p class="muted" id={`cio-${page}-none`}>{s3.why}</p>
      {s3.fault ? <p class="field-help" id={`cio-${page}-fault`}>{`What failed: ${s3.fault}`}</p> : null}
    </>
  );
  const options = scopeOptions(state.lookthrough.result, state.irr.vm, review.clients);
  const pickedOpt = options.find((o) => o.key === s3.scopeKey) ?? options[0] ?? null;
  const cio = cioStateOf(state);
  const vm = cioStage3PageVM(s3, page, cio);
  return (
    <>
      {picker && options.length > 1 ? (
        <p class="cio-scope">
          <label class="field-label" for={`cio-${page}-scope`}>CIO reading of</label>{' '}
          <select id={`cio-${page}-scope`} value={pickedOpt?.key ?? 'family'} onChange={(e) => store.dispatch({ type: 'scope-picked', key: (e.currentTarget as HTMLSelectElement).value })}>
            {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </p>
      ) : null}
      <CioStage3Block
        vm={vm} scopeLabel={pickedOpt?.label ?? ''} open={cio.evidence ?? {}}
        fns={{
          onSave: (item, text) => store.dispatch({ type: 'cio-edit', ...cioEditOf(item, vm.scopeKey, text) }),
          onRevert: (item) => store.dispatch({ type: 'cio-revert', key: item.key }),
          onTick: (item, on) => store.dispatch({ type: 'cio-tick', key: item.key, on }),
          onEvidence: (item, open) => store.dispatch({ type: 'cio-evidence', key: item.key, open }),
        }}
      />
    </>
  );
}
