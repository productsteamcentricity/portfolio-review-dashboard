// Section 3, Portfolio observations (A28, M5; parity rows U-22, U-59, U-61, E-121). The scope picker of section 4 (the same
// store key, the same component), the review mode selector, then the observations of the picked scope: the run of the
// registered rules over that scope's look-through, composed (views/observations-vm.ts), with the analyst's edits. Before a
// review: one "nothing yet" sentence. Without look-through data: every rule "not evaluated", each with its reason.
// The returns rules (PERF-06, PERF-07, PERF-10) read the store's performance tables and the review's holdings; the
// view-model builds each scope's returns from that scope's own holdings (views/observations-vm.ts, W-53b).
// DIV-08 and DIV-09 (W-60) read the page's index-fund proxies (data/index-proxy-sources.ts) and the review's holdings; the
// view-model builds each scope's index comparison from that scope's own holdings.
// Not here yet: the Review Snapshot facts strip and slots (C-07, A35), the slides C-13 and C-14, the Observations sheet.
// W-185: under the observations, the SWOT of the live page in four boxes (views/swot-vm.ts; the owner's ruling of 7 Dec 2026,
// item 21), in the mode picked (D211 (b)).

import type { AppState, Store } from '../store.ts';
import { rbChecksOf } from '../store.ts'; // W-177: the With Rebalancing checks
import { ScopePicker } from '../components/scope-picker.tsx';
import { scopeOptions } from '../../views/scope-options.ts';
import { ModeSelector } from '../components/mode-selector.tsx';
import { ObservationList } from '../components/observation-list.tsx';
import { compositionFor, indexStateOf, NO_AS_ON_LEAD, observationsVM, OBSERVATIONS_EMPTY } from '../../views/observations-vm.ts';
import { pageIndexProxies } from '../../data/index-proxy-sources.ts';
import { dayToIso } from '../../engine/dates.ts';
import { swotVM, type SwotVM } from '../../views/swot-vm.ts';
import { boxLines, SWOT_QUADRANTS, SWOT_TITLE } from '../../observations/swot.ts';

export function S3Observations({ store, state }: { store: Store; state: AppState }) {
  const review = state.review;
  if (!review) {
    return (
      <div class="empty-state">
        <p class="empty-lead" id="observations-empty">{OBSERVATIONS_EMPTY}</p>
      </div>
    );
  }
  const options = scopeOptions(state.lookthrough.result, state.irr.vm, review.clients);
  const picked = options.find((o) => o.key === state.scopeKey) ?? options[0] ?? null;
  const obs = state.observations;
  const asOn = review.asOn;
  let body;
  if (asOn.kind === 'missing') {
    body = <div class="empty-state"><p class="empty-lead" id="observations-no-as-on">{`${NO_AS_ON_LEAD}: ${asOn.reason}.`}</p></div>;
  } else {
    const { composition, lead } = compositionFor(state.lookthrough, state.scopeKey, 'RO', dayToIso(asOn.v), { performance: state.performance, holdings: review.holdings }, indexStateOf(pageIndexProxies(), review.holdings));
    const vm = observationsVM(composition, obs.edits);
    const swot = swotVM({ review, lookthrough: state.lookthrough, scopeKey: state.scopeKey, performance: state.performance, irrReturns: state.irr.returns, mode: obs.mode });
    body = (
      <>
      <ObservationList
        vm={vm} lead={lead} scopeLabel={picked?.label ?? ''}
        fns={{
          onSave: (card, text) => {
            if (card.text === null) return;
            store.dispatch({ type: 'observation-edit', key: card.key, scopeKey: vm.scopeKey, ruleId: card.ruleId, fingerprint: card.fingerprint, textGenerated: card.text, text });
          },
          onRevert: (card) => store.dispatch({ type: 'observation-revert', key: card.key }),
          onRemove: (key) => store.dispatch({ type: 'observation-revert', key }),
        }}
      />
      {swot ? <SwotBoxes vm={swot} /> : null}
      </>
    );
  }
  return (
    <>
      {options.length > 0
        ? <ScopePicker options={options} value={picked?.key ?? 'family'} onPick={(k) => store.dispatch({ type: 'scope-picked', key: k })} />
        : null}
      <ModeSelector mode={obs.mode} refusal={rbChecksOf(state)} onPick={(m) => store.dispatch({ type: 'review-mode', mode: m })} />
      {body}
    </>
  );
}

/** W-185: the four boxes of the SWOT, in the live page's colours (gold, grey, tan, ink). */
export function SwotBoxes({ vm }: { vm: SwotVM }) {
  return (
    <section class="swot" id="swot" aria-labelledby="swot-h">
      <h4 id="swot-h">SWOT analysis</h4>
      {vm.familyOnly !== null ? <p class="field-help" id="swot-family-only">{vm.familyOnly}</p> : null}
      <div class="swot-grid">
        {SWOT_QUADRANTS.map((q) => {
          const box = boxLines(vm.shown[q]);
          return (
            <div key={q} class={`swot-box swot-${q}`} id={`swot-${q}`}>
              <h5 class="swot-title">{SWOT_TITLE[q]}</h5>
              {box.sentences.length > 0
                ? <ul class="swot-list">{box.sentences.map((t, i) => <li key={`${i}:${t}`}>{t}</li>)}</ul>
                : <p class="swot-empty">{box.empty}</p>}
              {box.kept !== null ? <p class="swot-kept">{box.kept}</p> : null}
            </div>
          );
        })}
      </div>
      <p class="field-help swot-foot" id="swot-foot">{vm.footnote}</p>
    </section>
  );
}
